/**
 * The part of a tall illustration that holds the figure.
 *
 * Every drawing is 600×1200, so a seated or folded pose is a small shape in the
 * middle of a lot of empty paper. Shown whole on a phone, the person in Seated
 * Forward Bend was about 90 pixels wide.
 *
 * `top` and `bottom` are fractions of the image height. Each row was set by
 * looking at the drawing and leaves clear paper above and below the figure, so
 * no part of the body is cut. Never add a row without looking at the picture:
 * a pose that is not listed is shown whole.
 */
export type StillFrame = { top: number; bottom: number };

export const POSE_STILL_FRAMES: Record<string, StillFrame> = {
  paschimottanasana: { top: 0.41, bottom: 0.71 },
  "prasarita-padottanasana": { top: 0.34, bottom: 0.84 },
};

export function poseStillFrame(slug: string): StillFrame | null {
  return POSE_STILL_FRAMES[slug] ?? null;
}
