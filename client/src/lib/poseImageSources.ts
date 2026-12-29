/**
 * Pose image URL selection — keep thumb requests honest.
 * Pre-scaled /poses/thumbs/<slug>.{webp,png} assets are optional; only request
 * ones the generator listed in poseThumbsReady.generated.ts. Callers prefer
 * webpSrc via <picture>; src is the PNG fallback.
 */
import { POSE_THUMBS_READY_LIST } from "../data/poseThumbsReady.generated.ts";
import { withPoseMediaVersion } from "@shared/poseMediaVersion";

const POSE_THUMBS_READY = new Set(POSE_THUMBS_READY_LIST);

export function resolvePoseImageSources(
  slug: string,
  opts: { thumb?: boolean; baseUrl?: string } = {},
): { src: string; webpSrc: string; usesThumb: boolean } {
  const base = opts.baseUrl ?? "/";
  const fullPng = withPoseMediaVersion(`${base}poses/${slug}.png`);
  const fullWebp = withPoseMediaVersion(`${base}poses/${slug}.webp`);
  const usesThumb = Boolean(opts.thumb && POSE_THUMBS_READY.has(slug));
  if (!usesThumb) {
    return { src: fullPng, webpSrc: fullWebp, usesThumb: false };
  }
  return {
    src: withPoseMediaVersion(`${base}poses/thumbs/${slug}.png`),
    webpSrc: withPoseMediaVersion(`${base}poses/thumbs/${slug}.webp`),
    usesThumb: true,
  };
}
