/**
 * Platform hardening: security headers, auth rate limits, and CSRF origin checks.
 * Implemented without extra dependencies so free-tier deploys stay lean.
 */
import { adsConfigFromEnv } from "../shared/adsConfig";
import type { Express, NextFunction, Request, Response } from "express";
import { streamCspHosts } from "./streamConfig";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "token",
  "authorization",
  "email",
  "body",
  "notes",
  "displayname",
  "display_name",
  "imagebase64",
]);

/** Strip or redact fields that must never appear in request logs. */
/**
 * Google's Cast sender SDK, which Mux Player loads in Chrome for the class
 * player's Chromecast button. Path-scoped rather than all of www.gstatic.com:
 * the bootstrap script (cv/js/sender), the sender it picks for this Chrome
 * (eureka/clank) and the Cast framework (cast/sdk/libs). AirPlay needs no
 * script — Safari provides it.
 */
export const CAST_SDK_SCRIPT_SOURCES = [
  "https://www.gstatic.com/cv/js/sender/",
  "https://www.gstatic.com/eureka/clank/",
  "https://www.gstatic.com/cast/sdk/libs/",
] as const;

export function redactForLog(value: unknown, depth = 0): unknown {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) {
    if (value.length > 20) return `[array:${value.length}]`;
    return value.slice(0, 5).map((v) => redactForLog(v, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[redacted]";
      } else if (typeof v === "string" && v.length > 200) {
        out[k] = `[string:${v.length}]`;
      } else {
        out[k] = redactForLog(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/**
 * Hosts AdSense loads from, per Google's CSP guidance. Added only when ads are
 * on with a valid AdSense client id; with ads off or on the house provider the
 * policy is exactly what it was.
 */
export function adsenseCspHosts(env: Record<string, string | undefined> = process.env) {
  const ads = adsConfigFromEnv(env);
  if (!ads.enabled || ads.provider !== "adsense") return { script: [], frame: [], connect: [] };
  return {
    script: [
      "https://pagead2.googlesyndication.com",
      "https://partner.googleadservices.com",
      "https://tpc.googlesyndication.com",
      "https://www.googletagservices.com",
      "https://*.adtrafficquality.google",
    ],
    frame: [
      "https://googleads.g.doubleclick.net",
      "https://tpc.googlesyndication.com",
      "https://www.google.com",
      "https://*.adtrafficquality.google",
    ],
    connect: ["https://pagead2.googlesyndication.com", "https://*.adtrafficquality.google", "https://*.doubleclick.net"],
  };
}

export function applySecurityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.removeHeader("X-Powered-By");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(self), microphone=(self), geolocation=(), payment=(self), usb=()",
  );
  // Theme boot script in client/index.html is hashed (no 'unsafe-inline' for scripts
  // in production). Vite's React-refresh preamble is an inline <script type="module">
  // in development — allow 'unsafe-inline' only outside production so HMR can boot.
  // style-src keeps 'unsafe-inline' because React `style={}` attributes cannot use
  // nonces/hashes in current browsers — migrating those to classes is the only path.
  const themeScriptHash = "'sha256-j8vcGdgVnZoGpKZl63DFAOCBCzW6WFpK9VyyQ9914XU='";
  const isProd = process.env.NODE_ENV === "production";
  // A CSP hash/nonce disables 'unsafe-inline' for scripts. In production we hash
  // the theme boot script; in development Vite injects an inline React-refresh
  // preamble that cannot share that hash — so drop the hash and allow inline.
  const ads = adsenseCspHosts();
  const scriptSrc = [
    "script-src",
    "'self'",
    ...(isProd ? [themeScriptHash] : ["'unsafe-inline'"]),
    ...CAST_SDK_SCRIPT_SOURCES,
    ...ads.script,
  ].join(" ");
  const streamHosts = [...new Set([...streamCspHosts(), ...streamCspHosts("mux")])];
  const connect = [
    "'self'",
    "https://*.posthog.com",
    "https://eu.i.posthog.com",
    "https://us.i.posthog.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.us.sentry.io",
    ...streamHosts,
    ...ads.connect,
  ];
  // `data:` is required for the silent-clip trick that unlocks autoplay on
  // iOS/WebKit before the first real narration clip plays (see audioUnlock.ts).
  const media = ["'self'", "blob:", "data:", ...streamHosts];
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      `media-src ${media.join(" ")}`,
      `connect-src ${connect.join(" ")}`,
      "worker-src 'self' blob:",
      ...(ads.frame.length ? [`frame-src ${ads.frame.join(" ")}`] : []),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );
  // HSTS only when the request arrived over TLS (or via a terminating proxy).
  const proto = _req.get("x-forwarded-proto") ?? _req.protocol;
  if (proto === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
}

type Bucket = { count: number; resetAt: number };

/** Simple sliding fixed-window limiter keyed by IP + route group. */
export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
}) {
  const buckets = new Map<string, Bucket>();
  const keyFn =
    opts.key ??
    ((req: Request) => {
      const forwarded = req.get("x-forwarded-for");
      const ip = forwarded?.split(",")[0]?.trim() || req.ip || "unknown";
      return ip;
    });

  return function rateLimit(req: Request, res: Response, next: NextFunction) {
    const key = `${keyFn(req)}:${req.path}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader("X-RateLimit-Limit", String(opts.max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, opts.max - bucket.count)));
    if (bucket.count > opts.max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ error: "Too many attempts. Please wait and try again." });
    }
    next();
  };
}

/** Exact webhook route only: retries are authenticated by Stripe signatures, not IP quotas. */
export function isStripeWebhookRequest(req: Pick<Request, "originalUrl">): boolean {
  return req.originalUrl.split("?")[0].replace(/\/+$/, "").toLowerCase() === "/api/billing/webhook";
}

/**
 * Reject cross-site state-changing requests that carry cookies.
 * SameSite=Lax helps; Origin/Referer checks close the remaining gap.
 */
export function requireSameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }
  // Platform API uses API keys rather than cookies — CSRF not applicable.
  if (req.path.startsWith("/v1") || req.originalUrl.startsWith("/api/v1")) {
    return next();
  }
  // Stripe webhooks are signed; Origin is absent by design.
  // Stripe webhooks + emailed one-click cancel links are cross-origin by design.
  if (
    isStripeWebhookRequest(req) ||
    req.originalUrl.startsWith("/api/billing/cancel-token") ||
    req.originalUrl.startsWith("/api/billing/dispatch-renewal-reminders")
  ) {
    return next();
  }
  if (req.get("x-api-key")) return next();

  const origin = req.get("origin");
  const referer = req.get("referer");
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host) return next();

  const allowed = new Set<string>();
  const proto = req.get("x-forwarded-proto") || req.protocol || "http";
  allowed.add(`${proto}://${host}`);
  // Local Vite / Express variants.
  allowed.add(`http://${host}`);
  allowed.add(`https://${host}`);
  if (process.env.PUBLIC_APP_URL) {
    try {
      allowed.add(new URL(process.env.PUBLIC_APP_URL).origin);
    } catch {
      /* ignore malformed */
    }
  }

  const candidate = origin || (referer ? safeOrigin(referer) : null);
  // Same-origin fetch from older browsers may omit Origin on POST; allow when
  // neither Origin nor Referer is present (typical non-browser / same-site).
  if (!candidate) return next();

  if (![...allowed].some((a) => candidate === a || candidate.startsWith(a + "/"))) {
    return res.status(403).json({ error: "Cross-origin request blocked" });
  }
  next();
}

function safeOrigin(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Wire common middleware onto the Express app. */
export function mountSecurity(app: Express) {
  app.disable("x-powered-by");
  app.use(applySecurityHeaders);
  app.use("/api", requireSameOrigin);

  const authLimit = createRateLimiter({ windowMs: 15 * 60_000, max: 30 });
  const authStrict = createRateLimiter({ windowMs: 15 * 60_000, max: 10 });
  // Session probe — generous but finite so rapid-fire scraping gets 429s.
  const authMeLimit = createRateLimiter({ windowMs: 60_000, max: 120 });
  // Mutating API abuse guard (journal/profile/sessions/etc.).
  const apiWriteLimit = createRateLimiter({ windowMs: 60_000, max: 90 });
  // Sensitive account export / wipe.
  const accountSensitiveLimit = createRateLimiter({ windowMs: 60 * 60_000, max: 20 });

  app.use("/api/auth/login", authStrict);
  app.use("/api/auth/signup", authStrict);
  app.use("/api/auth/forgot-password", authStrict);
  app.use("/api/auth/reset-password", authStrict);
  app.use("/api/auth/verify-email", authStrict);
  app.use("/api/auth/resend-verification", authStrict);
  app.use("/api/auth/me", authMeLimit);
  app.use("/api/auth", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") return next();
    return authLimit(req, res, next);
  });

  app.use("/api/account/export", accountSensitiveLimit);
  app.use("/api/account/data", accountSensitiveLimit);
  const importLimit = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });
  app.use("/api/account/import", importLimit);
  const geminiLimit = createRateLimiter({ windowMs: 60_000, max: 30 });
  app.use("/api/gemini", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") return next();
    return geminiLimit(req, res, next);
  });

  app.use("/api", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return next();
    }
    if (isStripeWebhookRequest(req)) return next();
    // Billing + auth already have tighter limiters; still count toward write budget.
    return apiWriteLimit(req, res, next);
  });
}
