import { isIP } from "node:net";

/**
 * The address to geolocate for a sign-in.
 *
 * On Render the public request path is client → Cloudflare → Render's proxy →
 * this process. Cloudflare sets `CF-Connecting-IP` to the address that connected
 * to it and overwrites a client-supplied value. `RENDER=true` is set by the
 * platform, not by the request, so that header is trusted only there.
 *
 * `X-Forwarded-For` is not read. Render keeps whatever the client sent and
 * appends to it, so the left-most entry is chosen by the caller. Taking it
 * would record a place the caller picked. A missing or unusable
 * `CF-Connecting-IP` leaves the place blank rather than guessing from that list.
 *
 * Off Render (local dev, tests) proxy headers are ignored. Only a public
 * address on the socket itself is used, which a client cannot spoof without
 * already being that address.
 */
export function resolveClientIp(input: {
  behindRender: boolean;
  cfConnectingIp?: string | null;
  socketAddress?: string | null;
}): string | null {
  if (input.behindRender) {
    const header = input.cfConnectingIp?.trim() ?? "";
    // A comma-separated list is the spoofable shape. Cloudflare sends one address.
    if (!header || header.includes(",")) return null;
    const ip = normalizeIp(header);
    return ip && isPublicIp(ip) ? ip : null;
  }
  const socket = normalizeIp(input.socketAddress);
  return socket && isPublicIp(socket) ? socket : null;
}

/** Strip a port, zone id, or IPv4-mapped prefix. Null when it is not an IP. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;
  if (value.startsWith("[") && value.includes("]")) {
    value = value.slice(1, value.indexOf("]"));
  } else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(value)) {
    value = value.slice(0, value.lastIndexOf(":"));
  }
  const zone = value.indexOf("%");
  if (zone !== -1) value = value.slice(0, zone);
  if (value.toLowerCase().startsWith("::ffff:")) {
    const mapped = value.slice("::ffff:".length);
    if (isIP(mapped) === 4) value = mapped;
  }
  return isIP(value) ? value : null;
}

/** Globally routable. Private, loopback, link-local and CGNAT are not a place we keep. */
export function isPublicIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPublicV4(ip);
  if (kind === 6) return isPublicV6(ip);
  return false;
}

function isPublicV4(ip: string): boolean {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts as [number, number, number, number];
  const value = ((a << 24) | (b << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
  const inBlock = (base: string, bits: number) => {
    const block = ipv4ToInt(base);
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (value & mask) === (block & mask);
  };
  if (inBlock("0.0.0.0", 8)) return false;
  if (inBlock("10.0.0.0", 8)) return false;
  if (inBlock("100.64.0.0", 10)) return false;
  if (inBlock("127.0.0.0", 8)) return false;
  if (inBlock("169.254.0.0", 16)) return false;
  if (inBlock("172.16.0.0", 12)) return false;
  if (inBlock("192.168.0.0", 16)) return false;
  if (inBlock("224.0.0.0", 4)) return false;
  if (inBlock("240.0.0.0", 4)) return false;
  return true;
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((part) => Number(part));
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
}

function isPublicV6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::" || lower === "::1") return false;
  const first = lower.startsWith("::") ? 0 : Number.parseInt(lower.split(":")[0] || "", 16);
  if (!Number.isInteger(first) || first < 0 || first > 0xffff) return false;
  if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 link local
  if ((first & 0xff00) === 0xff00) return false; // multicast
  return true;
}
