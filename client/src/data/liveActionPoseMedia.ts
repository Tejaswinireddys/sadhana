/**
 * Photorealistic pose clips shipped for the starter practice and featured
 * sessions. Same instructor, outfit, and studio in every file.
 *
 * These replace the illustration crossfades under `/videos/poses` for the
 * listed slugs. They are AI-generated previews, not reviewed movement
 * demonstrations: `REVIEWED_MOVEMENT_DEMOS` stays empty. The generator,
 * account, and rights are not recorded in this repo — see mediaProvenanceLedger.
 *
 * The three starter-practice slugs ship ~60s full-sequence clips with matching
 * neural voiceovers and WebVTT. Those may play in the guided starter player,
 * locked to the narration clock, and stay labelled as AI-generated previews.
 * The other five live-action clips are still ~6s entry journeys and stay off
 * the teaching path.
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

/** 6-minute starter practice: full-sequence ~60s clips with matching voice. */
export const STARTER_FULL_SEQUENCE_SLUGS = ["tadasana", "uttanasana", "savasana"] as const;

export type StarterFullSequenceSlug = (typeof STARTER_FULL_SEQUENCE_SLUGS)[number];

const LIVE_ACTION_POSE_SET = new Set<string>(LIVE_ACTION_POSE_SLUGS);
const STARTER_FULL_SEQUENCE_SET = new Set<string>(STARTER_FULL_SEQUENCE_SLUGS);

/** Honest consumer-facing label. Never "reviewed" or "filmed instructor". */
export const LIVE_ACTION_PREVIEW_LABEL = "AI-generated preview";

export const LIVE_ACTION_STILL_WIDTH = 720;
export const LIVE_ACTION_STILL_HEIGHT = 1280;

export function isLiveActionPoseMedia(slug: string): boolean {
  return LIVE_ACTION_POSE_SET.has(slug);
}

/** True for the three starter clips that match a ~60s voiceover and captions. */
export function isStarterFullSequencePose(slug: string): boolean {
  return STARTER_FULL_SEQUENCE_SET.has(slug);
}

/**
 * Entry journeys that must not loop. Tadasana stays in the pose, but its
 * first and last frames still differ (eyes / gaze), so it is treated the
 * same way.
 */
export function liveActionClipShouldLoop(slug: string): boolean {
  return !isLiveActionPoseMedia(slug);
}
