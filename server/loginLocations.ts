import { countOf } from "../client/src/lib/plural";
import type { LoginKind, NewLoginEvent } from "@shared/schema";

/** Windows the operator report always prints. */
export const LOGIN_REPORT_WINDOWS = [7, 30] as const;

export type CoarsePlace = {
  country: string | null;
  region: string | null;
  city: string | null;
};

export type LoginEventRow = {
  userId: number;
  createdAt: string;
  kind: string;
  country: string | null;
  region: string | null;
  city: string | null;
};

export type PlaceCount = CoarsePlace & {
  signIns: number;
  distinctUsers: number;
};

export type CountryCount = {
  country: string | null;
  signIns: number;
  distinctUsers: number;
};

export type LoginWindowSummary = {
  days: number;
  since: string;
  signIns: number;
  distinctUsers: number;
  byKind: Record<LoginKind, number>;
  byCountry: CountryCount[];
  byCity: PlaceCount[];
};

export type LoginLocationReport = {
  generatedAt: string;
  note: string;
  windows: LoginWindowSummary[];
};

const KINDS: LoginKind[] = ["login", "signup", "verify", "reset"];

export const LOGIN_REPORT_NOTE =
  "Coarse sign-in places (country, region, city). No email addresses or network addresses.";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** ISO country code, or null. Anything else is dropped so a bad row cannot carry an address. */
export function countryCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/** A city or region name. Rejects addresses, emails, and control characters. */
export function placeName(value: string | null | undefined): string | null {
  if (!value) return null;
  const name = value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  if (!name || name.length > 80) return null;
  if (name.includes("@")) return null;
  if (/^[\d.]+$/.test(name) || name.includes(":")) return null;
  return name;
}

export function coarsePlace(input: {
  country?: string | null;
  region?: string | null;
  city?: string | null;
}): CoarsePlace {
  return {
    country: countryCode(input.country),
    region: placeName(input.region),
    city: placeName(input.city),
  };
}

export function blankPlace(): CoarsePlace {
  return { country: null, region: null, city: null };
}

/** ISO timestamp `days` before `now`. Rows are stored with `toISOString`, which sorts in this order. */
export function loginReportSince(now: Date, days: number): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

function emptyKinds(): Record<LoginKind, number> {
  return { login: 0, signup: 0, verify: 0, reset: 0 };
}

function isKind(kind: string): kind is LoginKind {
  return (KINDS as string[]).includes(kind);
}

/**
 * Counts of sign-ins and distinct accounts by country and by city.
 * A person who signs in from two countries is counted in both, and once in the window total.
 */
export function summarizeLoginEvents(events: LoginEventRow[], now: Date): LoginLocationReport {
  const windows = LOGIN_REPORT_WINDOWS.map((days) => summarizeWindow(events, now, days));
  return { generatedAt: now.toISOString(), note: LOGIN_REPORT_NOTE, windows };
}

function summarizeWindow(events: LoginEventRow[], now: Date, days: number): LoginWindowSummary {
  const since = loginReportSince(now, days);
  const rows = events.filter((event) => {
    if (!isKind(event.kind)) return false;
    if (!Number.isFinite(Date.parse(event.createdAt))) return false;
    return event.createdAt >= since && event.createdAt <= now.toISOString();
  });
  const byKind = emptyKinds();
  const users = new Set<number>();
  const countries = new Map<string, { country: string | null; users: Set<number>; signIns: number }>();
  const cities = new Map<string, { place: CoarsePlace; users: Set<number>; signIns: number }>();

  for (const event of rows) {
    byKind[event.kind as LoginKind] += 1;
    users.add(event.userId);
    const place = coarsePlace(event);
    const countryKey = place.country ?? "";
    const country = countries.get(countryKey) ?? { country: place.country, users: new Set<number>(), signIns: 0 };
    country.signIns += 1;
    country.users.add(event.userId);
    countries.set(countryKey, country);

    const cityKey = `${countryKey}\0${place.region ?? ""}\0${place.city ?? ""}`;
    const city = cities.get(cityKey) ?? { place, users: new Set<number>(), signIns: 0 };
    city.signIns += 1;
    city.users.add(event.userId);
    cities.set(cityKey, city);
  }

  return {
    days,
    since,
    signIns: rows.length,
    distinctUsers: users.size,
    byKind,
    byCountry: [...countries.values()]
      .map((row) => ({ country: row.country, signIns: row.signIns, distinctUsers: row.users.size }))
      .sort(bySignIns),
    byCity: [...cities.values()]
      .map((row) => ({ ...row.place, signIns: row.signIns, distinctUsers: row.users.size }))
      .sort(bySignIns),
  };
}

function bySignIns<T extends { signIns: number; country: string | null; region?: string | null; city?: string | null }>(
  a: T,
  b: T,
): number {
  return (
    b.signIns - a.signIns ||
    (a.country ?? "").localeCompare(b.country ?? "") ||
    (a.region ?? "").localeCompare(b.region ?? "") ||
    (a.city ?? "").localeCompare(b.city ?? "")
  );
}

export function countryLabel(code: string | null): string {
  if (!code) return "unknown";
  try {
    const name = regionNames.of(code);
    return name ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

function cityLabel(place: CoarsePlace): string {
  const where = [place.city, place.region, countryLabel(place.country)].filter((part) => part && part !== "unknown");
  if (!place.city) where.unshift("unknown city");
  return where.join(", ");
}

/** Plain-text report for `npm run report:login-locations`. */
export function formatLoginLocationReport(report: LoginLocationReport): string {
  const lines = [
    "Sign-in places",
    `Generated: ${report.generatedAt}`,
    report.note,
    "",
  ];
  for (const window of report.windows) {
    lines.push(`Last ${window.days} days — since ${window.since}`);
    lines.push(`Sign-ins: ${countOf(window.signIns, "sign-in")}`);
    lines.push(`Distinct users: ${countOf(window.distinctUsers, "user")}`);
    lines.push(
      KINDS.map((kind) => `${kind} ${window.byKind[kind]}`).join(", "),
    );
    lines.push("By country:");
    if (window.byCountry.length === 0) lines.push("  (none)");
    for (const row of window.byCountry) {
      lines.push(`  ${countryLabel(row.country)} — ${countOf(row.signIns, "sign-in")}, ${countOf(row.distinctUsers, "user")}`);
    }
    lines.push("By city:");
    if (window.byCity.length === 0) lines.push("  (none)");
    for (const row of window.byCity) {
      lines.push(`  ${cityLabel(row)} — ${countOf(row.signIns, "sign-in")}, ${countOf(row.distinctUsers, "user")}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

/** Columns the report is allowed to read. Kept here so the script cannot grow a select list that includes email. */
export const LOGIN_EVENTS_SINCE_SQL = `
  SELECT user_id, created_at, kind, country, region, city
  FROM login_events
  WHERE created_at >= $1
`;

export function loginEventFromDbRow(row: {
  user_id: number;
  created_at: string;
  kind: string;
  country: string | null;
  region: string | null;
  city: string | null;
}): LoginEventRow {
  const place = coarsePlace(row);
  return {
    userId: row.user_id,
    createdAt: row.created_at,
    kind: row.kind,
    country: place.country,
    region: place.region,
    city: place.city,
  };
}

export function toNewLoginEvent(
  userId: number,
  kind: LoginKind,
  place: CoarsePlace,
  createdAt: string,
): NewLoginEvent {
  const clean = coarsePlace(place);
  return { userId, kind, createdAt, ...clean };
}
