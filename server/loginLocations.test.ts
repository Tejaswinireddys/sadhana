import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import express from "express";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword, hashResetToken, hashVerifyToken, newResetToken, newVerifyToken, verifyTokenExpiry } from "./auth";
import { MemoryStorage, initStorage, storage } from "./storage";
import { registerRoutes } from "./routes";
import { setLoginPlaceLookupForTests } from "./loginGeo";
import { recordSignInFromRequest } from "./loginRecord";
import { loginReportAuthorized, presentedLoginReportKey } from "./loginReportAuth";
import { emailDeliveryConfigured, requireEmailVerification } from "./email";
import {
  LOGIN_EVENTS_SINCE_SQL,
  coarsePlace,
  formatLoginLocationReport,
  summarizeLoginEvents,
  type LoginEventRow,
} from "./loginLocations";

const NOW = new Date("2026-12-03T00:00:00.000Z");

function event(partial: Partial<LoginEventRow> & Pick<LoginEventRow, "userId" | "createdAt">): LoginEventRow {
  return {
    kind: "login",
    country: null,
    region: null,
    city: null,
    ...partial,
  };
}

function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) keysOf(item, into);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      into.add(key);
      keysOf(child, into);
    }
  }
  return into;
}

test("place names keep a country code and a city, and drop addresses", () => {
  assert.deepEqual(coarsePlace({ country: "in", region: "Telangana", city: "Hyderabad" }), {
    country: "IN",
    region: "Telangana",
    city: "Hyderabad",
  });
  assert.deepEqual(coarsePlace({ country: "USA", region: "1.2.3.4", city: "a@b.com" }), {
    country: null,
    region: null,
    city: null,
  });
});

test("counts sign-ins and distinct users for 7 and 30 days, by country and by city", () => {
  const events: LoginEventRow[] = [
    event({ userId: 1, createdAt: "2026-12-02T00:00:00.000Z", kind: "login", country: "IN", region: "Telangana", city: "Hyderabad" }),
    event({ userId: 1, createdAt: "2026-12-01T00:00:00.000Z", kind: "login", country: "IN", region: "Telangana", city: "Hyderabad" }),
    event({ userId: 2, createdAt: "2026-11-20T00:00:00.000Z", kind: "verify", country: "US", region: "Georgia", city: "Atlanta" }),
    event({ userId: 2, createdAt: "2026-11-20T01:00:00.000Z", kind: "login", country: "IN", region: "Telangana", city: "Hyderabad" }),
    event({ userId: 3, createdAt: "2026-11-02T00:00:00.000Z", kind: "signup", country: null, region: null, city: null }),
    event({ userId: 4, createdAt: "2026-12-04T00:00:00.000Z", kind: "login", country: "US", region: "Georgia", city: "Atlanta" }),
    event({ userId: 5, createdAt: "2026-12-02T00:00:00.000Z", kind: "nope", country: "US", region: "Georgia", city: "Atlanta" }),
  ];
  const report = summarizeLoginEvents(events, NOW);
  assert.deepEqual([...keysOf(report)].sort(), [
    "byCity",
    "byCountry",
    "byKind",
    "city",
    "country",
    "days",
    "distinctUsers",
    "generatedAt",
    "login",
    "note",
    "region",
    "reset",
    "signIns",
    "signup",
    "since",
    "verify",
    "windows",
  ]);
  const week = report.windows.find((window) => window.days === 7)!;
  const month = report.windows.find((window) => window.days === 30)!;
  assert.equal(week.signIns, 2);
  assert.equal(week.distinctUsers, 1);
  assert.equal(week.byKind.login, 2);
  assert.deepEqual(week.byCountry, [{ country: "IN", signIns: 2, distinctUsers: 1 }]);
  assert.equal(week.byCity[0]?.city, "Hyderabad");

  // User 2 signed in from the US and from India: both places, one person in the total.
  assert.equal(month.signIns, 4);
  assert.equal(month.distinctUsers, 2);
  assert.equal(month.byKind.verify, 1);
  assert.equal(month.byKind.signup, 0);
  assert.equal(month.byCountry.find((row) => row.country === "US")?.distinctUsers, 1);
  assert.equal(month.byCountry.find((row) => row.country === "IN")?.signIns, 3);
  assert.equal(month.byCountry.find((row) => row.country === null)?.signIns, undefined);
  // The November 2 signup is outside 30 days (since November 3). December 4 is in the future.
  assert.equal(month.byCity.find((row) => row.city === "Atlanta")?.region, "Georgia");

  const text = formatLoginLocationReport(report);
  assert.match(text, /Last 7 days/);
  assert.match(text, /Last 30 days/);
  assert.match(text, /Hyderabad, Telangana, India \(IN\) — 2 sign-ins, 1 user/);
  assert.match(text, /Atlanta, Georgia, United States \(US\) — 1 sign-in, 1 user/);
  assert.match(text, /2 sign-ins/);
  assert.doesNotMatch(text, /@|userId|1\.2\.3\.4/);
  const keys = keysOf(report);
  for (const forbidden of ["userId", "email", "password", "ip", "ipHash"]) {
    assert.equal(keys.has(forbidden), false, forbidden);
  }
});

test("an unknown place is counted, and one sign-in is singular", () => {
  const report = summarizeLoginEvents(
    [event({ userId: 9, createdAt: "2026-12-02T00:00:00.000Z", kind: "reset" })],
    NOW,
  );
  const text = formatLoginLocationReport(report);
  assert.match(text, /1 sign-in/);
  assert.match(text, /1 user/);
  assert.match(text, /unknown — 1 sign-in, 1 user/);
  assert.match(text, /unknown city — 1 sign-in, 1 user/);
  assert.equal(report.windows[0]?.byKind.reset, 1);
});

test("the report query cannot select an email or a network address", () => {
  const normalized = LOGIN_EVENTS_SINCE_SQL.replace(/\s+/g, " ").trim();
  assert.equal(
    normalized,
    "SELECT user_id, created_at, kind, country, region, city FROM login_events WHERE created_at >= $1",
  );
});

test("the migration adds login_events and does not store a network address", () => {
  const sql = readFileSync(resolve("drizzle/schema.sql"), "utf8");
  const start = sql.indexOf("CREATE TABLE IF NOT EXISTS login_events");
  const end = sql.indexOf("CREATE INDEX IF NOT EXISTS login_events_created_at_idx");
  assert.ok(start > 0 && end > start);
  const block = sql.slice(start, end);
  assert.match(block, /country TEXT/);
  assert.match(block, /region TEXT/);
  assert.match(block, /city TEXT/);
  assert.match(block, /ON DELETE CASCADE/);
  assert.doesNotMatch(block, /\bip\b|user_agent|timezone|inet/i);
});

test("the privacy page says a sign-in place is stored and the address is not", () => {
  const privacy = readFileSync(resolve("client/src/pages/Privacy.tsx"), "utf8");
  assert.match(privacy, /Sign-in place/);
  assert.match(privacy, /network address itself is not stored/);
  assert.match(privacy, /maxmind\.com/);
});

test("the report stays locked unless an existing operator key matches", () => {
  assert.equal(loginReportAuthorized("secret", {}), false);
  assert.equal(loginReportAuthorized(undefined, { SADHANA_API_KEY: "secret" }), false);
  assert.equal(loginReportAuthorized("nope", { SADHANA_API_KEY: "secret" }), false);
  assert.equal(loginReportAuthorized("secret", { SADHANA_API_KEY: "secret" }), true);
  assert.equal(loginReportAuthorized("stream", { STREAM_ADMIN_KEY: "stream" }), true);
  assert.equal(presentedLoginReportKey(() => undefined), undefined);
  const headers: Record<string, string> = {
    "x-api-key": "from-api",
    "x-stream-admin-key": "from-stream",
    authorization: "Bearer from-bearer",
  };
  assert.equal(presentedLoginReportKey((name) => headers[name]), "from-api");
  delete headers["x-api-key"];
  assert.equal(presentedLoginReportKey((name) => headers[name]), "from-stream");
  delete headers["x-stream-admin-key"];
  assert.equal(presentedLoginReportKey((name) => headers[name]), "from-bearer");
});

test("recording keeps only the coarse place and still stores a sign-in when lookup fails", async () => {
  const seen: string[] = [];
  const stored: unknown[] = [];
  const req = {
    get(name: string) {
      const headers: Record<string, string> = {
        "cf-connecting-ip": "203.0.113.44",
        "x-forwarded-for": "1.2.3.4, 203.0.113.44",
      };
      return headers[name.toLowerCase()];
    },
    socket: { remoteAddress: "10.0.0.8" },
  };
  await recordSignInFromRequest(req, 4, "login", {
    behindRender: true,
    now: () => NOW,
    lookup: (ip) => {
      seen.push(ip);
      return { country: "US", region: "Georgia", city: "Atlanta" };
    },
    insert: async (row) => {
      stored.push(row);
    },
  });
  assert.deepEqual(seen, ["203.0.113.44"]);
  assert.deepEqual(stored, [{
    userId: 4,
    kind: "login",
    createdAt: NOW.toISOString(),
    country: "US",
    region: "Georgia",
    city: "Atlanta",
  }]);

  stored.length = 0;
  await recordSignInFromRequest(req, 4, "login", {
    behindRender: true,
    lookup: () => {
      throw new Error("geo database exploded");
    },
    insert: async (row) => {
      stored.push(row);
    },
  });
  assert.equal((stored[0] as { country: string | null }).country, null);

  await assert.doesNotReject(() => recordSignInFromRequest(req, 4, "signup", {
    behindRender: false,
    lookup: () => {
      throw new Error("should not be called for a private socket");
    },
    insert: async () => {
      throw new Error("database refused the insert");
    },
  }));
});

test("off Render a forwarded header cannot choose the place", async () => {
  let seen: string | null = null;
  await recordSignInFromRequest(
    {
      get: (name) => (name.toLowerCase() === "cf-connecting-ip" ? "8.8.8.8" : "1.2.3.4"),
      socket: { remoteAddress: "127.0.0.1" },
    },
    1,
    "login",
    {
      behindRender: false,
      lookup: (ip) => {
        seen = ip;
        return { country: "US", region: "Georgia", city: "Atlanta" };
      },
      insert: async () => undefined,
    },
  );
  assert.equal(seen, null);
});

test("deleting an account removes that account's sign-in places", async () => {
  const store = new MemoryStorage();
  const user = await store.createUser("bye@example.com", "hash");
  await store.insertLoginEvent({
    userId: user.id,
    kind: "login",
    createdAt: NOW.toISOString(),
    country: "IN",
    region: "Telangana",
    city: "Hyderabad",
  });
  await store.insertLoginEvent({
    userId: user.id + 1,
    kind: "login",
    createdAt: NOW.toISOString(),
    country: "US",
    region: "Georgia",
    city: "Atlanta",
  });
  await store.deleteUser(user.id);
  const remaining = await store.listLoginEventsSince("2000-01-01T00:00:00.000Z");
  assert.deepEqual(remaining.map((row) => row.userId), [user.id + 1]);
});

test("sign-in routes record a place and the report lists counts only", { timeout: 60_000 }, async () => {
  const previousDatabase = process.env.DATABASE_URL;
  const previousRender = process.env.RENDER;
  const previousKey = process.env.SADHANA_API_KEY;
  delete process.env.DATABASE_URL;
  process.env.RENDER = "true";
  process.env.SADHANA_API_KEY = "report-test-key";
  initStorage();
  const seen: string[] = [];
  setLoginPlaceLookupForTests((ip) => {
    seen.push(ip);
    return ip === "198.51.100.20"
      ? { country: "US", region: "Georgia", city: "Atlanta" }
      : { country: "IN", region: "Telangana", city: "Hyderabad" };
  });

  const app = express();
  app.use(express.json());
  const httpServer = createServer(app);
  let listening = false;
  try {
  await registerRoutes(httpServer, app);
  await new Promise<void>((resolveListen, rejectListen) => {
    httpServer.once("error", rejectListen);
    httpServer.listen(0, "127.0.0.1", () => resolveListen());
  });
  listening = true;
  const address = httpServer.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind");
  const base = `http://127.0.0.1:${address.port}`;
  const post = (path: string, body: unknown, ip = "203.0.113.44") =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": ip,
        "x-forwarded-for": "1.2.3.4",
      },
      body: JSON.stringify(body),
    });

    const user = await storage.createUser("place-report@example.com", await hashPassword("password123"));
    if (requireEmailVerification()) {
      const blocked = await post("/api/auth/login", { email: user.email, password: "password123" });
      assert.equal(blocked.status, 403);
      assert.deepEqual(seen, []);
    }
    await storage.markEmailVerified(user.id);

    const wrong = await post("/api/auth/login", { email: user.email, password: "not-the-password" });
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), { error: "Email or password is incorrect" });
    assert.deepEqual(seen, []);

    const login = await post("/api/auth/login", { email: user.email, password: "password123" });
    assert.equal(login.status, 200);
    assert.match(login.headers.get("set-cookie") ?? "", /sadhana_session=/);
    const loginBody = await login.json() as { user: { email: string }; deviceRows: number };
    assert.deepEqual(Object.keys(loginBody).sort(), ["deviceRows", "user"]);
    assert.equal(loginBody.user.email, user.email);
    assert.deepEqual(seen, ["203.0.113.44"]);

    const unverified = await storage.createUser("verify-place@example.com", await hashPassword("password123"));
    const verifyToken = newVerifyToken();
    await storage.createEmailVerificationToken(unverified.id, hashVerifyToken(verifyToken), verifyTokenExpiry());
    const verified = await post("/api/auth/verify-email", { token: verifyToken }, "198.51.100.20");
    assert.equal(verified.status, 200);
    const verifiedBody = await verified.json() as Record<string, unknown>;
    assert.equal("country" in verifiedBody, false);
    assert.equal("city" in verifiedBody, false);

    const resetToken = newResetToken();
    await storage.createPasswordResetToken(
      user.id,
      hashResetToken(resetToken),
      new Date(Date.now() + 60_000).toISOString(),
    );
    const reset = await post("/api/auth/reset-password", {
      email: user.email,
      token: resetToken,
      password: "password456",
    });
    assert.equal(reset.status, 200);
    const resetBody = await reset.json() as Record<string, unknown>;
    assert.equal("country" in resetBody, false);

    const beforeSignup = seen.length;
    const signup = await post("/api/auth/signup", { email: "new-place@example.com", password: "password123" });
    const signupBody = await signup.json() as { needsVerification?: boolean; user?: { email: string } };
    if (emailDeliveryConfigured()) {
      assert.equal(signupBody.needsVerification, true);
      assert.equal(seen.length, beforeSignup);
    } else {
      assert.equal(signup.status, 201);
      assert.equal(signupBody.user?.email, "new-place@example.com");
      assert.equal("country" in signupBody, false);
      assert.equal(seen.length, beforeSignup + 1);
    }

    const denied = await fetch(`${base}/api/admin/login-locations`);
    assert.equal(denied.status, 401);
    const wrongKey = await fetch(`${base}/api/admin/login-locations`, { headers: { "x-api-key": "nope" } });
    assert.equal(wrongKey.status, 401);
    const reportRes = await fetch(`${base}/api/admin/login-locations`, { headers: { "x-api-key": "report-test-key" } });
    assert.equal(reportRes.status, 200);
    assert.match(reportRes.headers.get("cache-control") ?? "", /no-store/);
    const report = await reportRes.json();
    const text = JSON.stringify(report);
    assert.equal(text.includes("place-report@example.com"), false);
    assert.equal(text.includes("verify-place@example.com"), false);
    assert.equal(text.includes("203.0.113.44"), false);
    assert.equal(text.includes("198.51.100.20"), false);
    assert.equal(text.includes("1.2.3.4"), false);
    assert.equal(text.includes("userId"), false);
    const week = report.windows.find((window: { days: number }) => window.days === 7);
    assert.ok(week.signIns >= 2);
    assert.equal(week.byCity.some((row: { city: string }) => row.city === "Hyderabad"), true);
    assert.equal(week.byCity.some((row: { city: string }) => row.city === "Atlanta"), true);
    assert.equal(week.byKind.login >= 1, true);
    assert.equal(week.byKind.verify, 1);
    assert.equal(week.byKind.reset, 1);

    await storage.deleteUser(user.id);
    const afterDelete = await (await fetch(`${base}/api/admin/login-locations`, {
      headers: { "x-api-key": "report-test-key" },
    })).json();
    const weekAfter = afterDelete.windows.find((window: { days: number; byKind: { login: number; reset: number } }) => window.days === 7);
    assert.equal(weekAfter.byKind.login, 0);
    // The deleted account's password login and reset are gone. Verify belongs to the other account.
    assert.equal(weekAfter.byKind.reset, 0);
    assert.equal(weekAfter.byKind.verify, 1);
  } finally {
    setLoginPlaceLookupForTests(null);
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
    if (previousRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = previousRender;
    if (previousKey === undefined) delete process.env.SADHANA_API_KEY;
    else process.env.SADHANA_API_KEY = previousKey;
    if (listening) {
      await new Promise<void>((resolveClose, rejectClose) => {
        httpServer.close((error) => (error ? rejectClose(error) : resolveClose()));
      });
    }
  }
});
