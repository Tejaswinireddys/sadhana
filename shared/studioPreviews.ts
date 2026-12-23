/** Standalone lessons run independently of the timed practice clock. */
export function studioPreview(slug: string, seconds: number, { version = 1, instructor = "AI-generated instructor", portrait = false } = {}) {
  const base = `/videos/studio/${slug}-v${version}`;
  return [slug, {
    seconds,
    instructor,
    mp4: `${base}.mp4`,
    poster: `${base}.jpg`,
    portrait: portrait ? { mp4: `${base}-portrait.mp4`, poster: `${base}-portrait.jpg` } : null,
    captions: `${base}.vtt`,
  }] as const;
}

/**
 * Only non-3D, versioned exports that pass `studioVideoAcceptance` are public.
 *
 * Mountain Pose `tadasana-v5` stays on disk as a rejected draft: the clip
 * opens and ends mid-stride, crops the feet, invents arm and chest cues, and
 * lets the body lag the caption. Unlisted files return JSON 404.
 * This list never authorizes timed teaching.
 *
 * Publish the next Mountain export only after `studioCaptionsPass("tadasana", captions)`
 * and a visual review of the frames in `MOUNTAIN_POSE_VIDEO_ACCEPTANCE.visualChecks`.
 */
export const studioPoseDemos = new Map<string, ReturnType<typeof studioPreview>[1]>([]);
