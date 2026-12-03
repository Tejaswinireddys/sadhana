import { timingSafeEqual } from "node:crypto";

/**
 * The report reuses a key the deployment already has. No new secret.
 * Query strings are not accepted — they land in access logs.
 */
export function presentedLoginReportKey(getHeader: (name: string) => string | undefined): string | undefined {
  const apiKey = getHeader("x-api-key")?.trim();
  if (apiKey) return apiKey;
  const streamKey = getHeader("x-stream-admin-key")?.trim();
  if (streamKey) return streamKey;
  const authorization = getHeader("authorization")?.trim() ?? "";
  const bearer = /^bearer\s+(\S+)/i.exec(authorization);
  return bearer?.[1];
}

export function loginReportAuthorized(
  presented: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const expected = [env.SADHANA_API_KEY, env.STREAM_ADMIN_KEY]
    .map((key) => key?.trim())
    .filter((key): key is string => !!key);
  if (!presented || presented.length > 256 || expected.length === 0) return false;
  return expected.some((key) => safeEqual(presented, key));
}

function safeEqual(presented: string, expected: string): boolean {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}
