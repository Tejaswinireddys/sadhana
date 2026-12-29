/**
 * Cache-bust pose media URLs with a content hash.
 *
 * Stills, thumbs, clips, captions, and narration keep the same path when a
 * file is replaced. Appending `?v=<hash>` makes a changed file a new URL, so
 * a week-long Cache-Control and the service worker's cache-first store cannot
 * keep showing the previous poster, caption, or clip.
 */
import { POSE_MEDIA_VERSIONS } from "./poseMediaVersions.generated";

export const POSE_MEDIA_LONG_CACHE = "public, max-age=604800";
export const POSE_MEDIA_REVALIDATE = "no-cache";

const IMAGE_EXT = /\.(png|webp|jpe?g)$/i;
const VIDEO_EXT = /\.(mp4|webm|m3u8)$/i;

/** Pathname of a root-relative or absolute URL, without query or hash. */
export function poseMediaPathname(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    if (/^https?:\/\//i.test(trimmed)) return new URL(trimmed).pathname;
  } catch {
    /* fall through to manual split */
  }
  return trimmed.split("#")[0]!.split("?")[0]!;
}

/** True for catalog pose stills, thumbs, clips, captions, and narration. */
export function isPoseMediaPath(pathname: string): boolean {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (path.startsWith("/poses/") && IMAGE_EXT.test(path)) return true;
  if (path.startsWith("/videos/poses/") && VIDEO_EXT.test(path)) return true;
  if (path.startsWith("/captions/poses/") && path.toLowerCase().endsWith(".vtt")) return true;
  return /^\/(?:audio|voice)\/(?:human\/)?pose-[a-z0-9-]+\.mp3$/i.test(path);
}

export function poseMediaVersionFor(pathname: string): string | undefined {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return POSE_MEDIA_VERSIONS[path];
}

export function hasPoseMediaVersionQuery(search: string | undefined | null): boolean {
  if (!search) return false;
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const value = new URLSearchParams(raw).get("v");
  return Boolean(value && value.trim());
}

/**
 * Cache-Control for a pose media request. Versioned URLs keep the week-long
 * lifetime; bare paths revalidate with the ETag so a replaced file is visible
 * even to a client that still asks for the unversioned URL.
 */
export function poseMediaCacheControl(pathname: string, search?: string | null): string | undefined {
  if (!isPoseMediaPath(pathname)) return undefined;
  return hasPoseMediaVersionQuery(search) ? POSE_MEDIA_LONG_CACHE : POSE_MEDIA_REVALIDATE;
}

/**
 * Append `?v=<content hash>` to a local pose media URL. External streams,
 * already-versioned URLs, and paths with no hash stay unchanged.
 */
export function withPoseMediaVersion(url: string | null | undefined): string {
  if (!url) return "";
  const pathname = poseMediaPathname(url);
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (!isPoseMediaPath(normalized)) return url;
  if (/[?&]v=/.test(url)) return url;
  const hash = poseMediaVersionFor(normalized);
  if (!hash) return url;
  return url.includes("?") ? `${url}&v=${hash}` : `${url}?v=${hash}`;
}
