import maxmind, { type CityResponse } from "maxmind";
import { safeErrorText } from "./startup";
import { coarsePlace, type CoarsePlace } from "./loginLocations";

/**
 * Local GeoLite2-City lookup (geolite2-redist). No API key and no request to
 * MaxMind at sign-in time. The database is downloaded in the background after
 * listen — MaxMind's terms require that redistribution to keep updating — and
 * until it is open every lookup returns null. Sign-in does not wait on it.
 *
 * This product includes GeoLite2 data created by MaxMind, available from
 * https://www.maxmind.com.
 */
type CityReader = { get(ip: string): CityResponse | null };

let reader: CityReader | null = null;
let opening: Promise<void> | null = null;
let lookupOverride: ((ip: string) => CoarsePlace | null) | null = null;

/** Tests substitute a place without downloading the database. */
export function setLoginPlaceLookupForTests(fn: ((ip: string) => CoarsePlace | null) | null): void {
  lookupOverride = fn;
}

export function startLoginGeo(): Promise<void> {
  if (!opening) opening = openDatabase();
  return opening;
}

async function openDatabase(): Promise<void> {
  try {
    // Production runs as CommonJS (`dist/index.cjs`). esbuild rewrites a direct
    // import() of an external module into require(), and geolite2-redist is
    // ESM-only, so that require fails. A real import() is what Node can load.
    const dynamicImport = new Function("specifier", "return import(specifier)") as (
      specifier: string,
    ) => Promise<{
      open: (
        name: string,
        opener: (path: string) => Promise<CityReader>,
      ) => Promise<CityReader>;
    }>;
    const geolite2 = await dynamicImport("geolite2-redist");
    const opened = await geolite2.open("GeoLite2-City", (path) => maxmind.open<CityResponse>(path));
    try {
      opened.get("8.8.8.8");
    } catch {
      /* A miss on a warmup address is not a failed open. */
    }
    reader = opened;
    console.info("[login-geo] city database ready");
  } catch (error) {
    console.error(
      `[login-geo] database unavailable; sign-ins will record a blank place (${safeErrorText(error)})`,
    );
  }
}

/**
 * Country, region and city for a public IP. Null when the database is not
 * ready, the address is unknown, or the lookup throws. Never calls the network.
 */
export function lookupCoarsePlace(ip: string): CoarsePlace | null {
  if (lookupOverride) return lookupOverride(ip);
  if (!reader) return null;
  try {
    const hit = reader.get(ip);
    if (!hit) return null;
    const subdivision = hit.subdivisions?.[0];
    return coarsePlace({
      country: hit.country?.iso_code ?? null,
      region: subdivision?.names?.en ?? subdivision?.iso_code ?? null,
      city: hit.city?.names?.en ?? null,
    });
  } catch {
    return null;
  }
}
