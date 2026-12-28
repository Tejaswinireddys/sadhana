/**
 * Photorealistic pose clips shipped for the starter practice and featured
 * sessions. Same instructor, outfit, and studio in every file.
 *
 * These replace the illustration crossfades under `/videos/poses` for the
 * listed slugs. They are decorative entry clips (~6s, 720×1280, silent), not
 * reviewed movement demonstrations: teaching still shows the matching still
 * and `REVIEWED_MOVEMENT_DEMOS` stays empty. The generator, account, and
 * rights are not recorded in this repo — see mediaProvenanceLedger.
 *
 * Most of these clips open on a standing or kneeling setup and finish in the
 * named pose, so a loop jump-cuts back to the setup. Players play them once
 * and hold the last frame.
 */

export const LIVE_ACTION_POSE_SLUGS = [
  "tadasana",
  "uttanasana",
  "savasana",
  "urdhva-hastasana",
  "vrksasana",
  "virabhadrasana-ii",
  "balasana",
  "salamba-balasana",
] as const;

export type LiveActionPoseSlug = (typeof LIVE_ACTION_POSE_SLUGS)[number];

const LIVE_ACTION_POSE_SET = new Set<string>(LIVE_ACTION_POSE_SLUGS);

/** Honest consumer-facing label. Never "reviewed" or "filmed instructor". */
export const LIVE_ACTION_PREVIEW_LABEL = "AI-generated preview";

export const LIVE_ACTION_STILL_WIDTH = 720;
export const LIVE_ACTION_STILL_HEIGHT = 1280;

export function isLiveActionPoseMedia(slug: string): boolean {
  return LIVE_ACTION_POSE_SET.has(slug);
}

/**
 * Entry journeys that must not loop. Tadasana stays in the pose, but its
 * first and last frames still differ (eyes / gaze), so it is treated the
 * same way.
 */
export function liveActionClipShouldLoop(slug: string): boolean {
  return !isLiveActionPoseMedia(slug);
}
