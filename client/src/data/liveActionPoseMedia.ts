/**
 * Photorealistic pose clips shipped for the starter practice and featured
 * sessions. Same instructor, outfit, and studio in every file.
 *
 * These replace the illustration crossfades under `/videos/poses` for the
 * listed slugs. They are AI-generated previews, not reviewed movement
 * demonstrations: `REVIEWED_MOVEMENT_DEMOS` stays empty. The generator,
 * account, and rights are not recorded in this repo — see mediaProvenanceLedger.
 *
 * All eight live-action slugs ship ~60s full-sequence clips with matching
 * neural voiceovers and WebVTT. Those may play on the pose page and in the
 * guided player, locked to the narration clock, and stay labelled as
 * AI-generated previews. They are not reviewed movement demonstrations.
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
  "paschimottanasana",
  "janu-sirsasana",
  "prasarita-padottanasana",
] as const;

export type LiveActionPoseSlug = (typeof LIVE_ACTION_POSE_SLUGS)[number];

/** 6-minute starter practice: full-sequence ~60s clips with matching voice. */
export const STARTER_FULL_SEQUENCE_SLUGS = ["tadasana", "uttanasana", "savasana"] as const;

export type StarterFullSequenceSlug = (typeof STARTER_FULL_SEQUENCE_SLUGS)[number];

/**
 * Every live-action slug now ships a ~60s clip authored with its voiceover
 * and captions. Pose pages and the guided player follow that spoken clock.
 */
export const FULL_SEQUENCE_POSE_SLUGS = LIVE_ACTION_POSE_SLUGS;

export type FullSequencePoseSlug = LiveActionPoseSlug;

const LIVE_ACTION_POSE_SET = new Set<string>(LIVE_ACTION_POSE_SLUGS);
const STARTER_FULL_SEQUENCE_SET = new Set<string>(STARTER_FULL_SEQUENCE_SLUGS);
const FULL_SEQUENCE_POSE_SET = new Set<string>(FULL_SEQUENCE_POSE_SLUGS);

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

/** True for any live-action clip authored as a ~60s sequence with matching voice. */
export function isFullSequencePose(slug: string): boolean {
  return FULL_SEQUENCE_POSE_SET.has(slug);
}

/**
 * Entry journeys that must not loop. Tadasana stays in the pose, but its
 * first and last frames still differ (eyes / gaze), so it is treated the
 * same way.
 */
export function liveActionClipShouldLoop(slug: string): boolean {
  return !isLiveActionPoseMedia(slug);
}
