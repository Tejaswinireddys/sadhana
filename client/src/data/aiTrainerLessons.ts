/**
 * AI trainer lesson previews — pilot MP4 + English captions.
 *
 * These are not reviewed movement demonstrations. They must not be entered in
 * REVIEWED_MOVEMENT_DEMOS or promoted through instructorMediaManifest to
 * `published`. The UI labels them "AI trainer preview".
 *
 * Adding a pose is data: one row in `aiTrainerLessons.manifest.json` plus
 * `client/public/videos/ai-trainer/{slug}-{version}.mp4`, a matching `.vtt`
 * under `client/public/captions/ai-trainer/`, and a `-poster.jpg`. See
 * `docs/ai-trainer-lessons.md`. Do not invent the media files.
 *
 * v3 files are 720×1280 slides. The trainer sits in a rectangle on the right
 * of the vertical middle (the same box on every poster). The left column is
 * captions, including a burned-in "AI-generated demonstration" pill that sits
 * on the SADHANA watermark. A centered 16:9 object-cover crop includes that
 * column, so the two collide. The practice player crops to the trainer window
 * instead, which leaves both outside the frame.
 */
// `with { type: "json" }` is required by Node's ESM loader (Playwright). Vite
// accepts the same attribute, so the client bundle still inlines the file.
import manifest from "./aiTrainerLessons.manifest.json" with { type: "json" };

export type AiTrainerLesson = {
  slug: string;
  english: string;
  sanskrit: string;
  /** Progressive MP4 under client/public (same-origin, Range-friendly). */
  mp4: string;
  captionsVtt: string;
  poster: string;
  /** Honest consumer-facing label — never "reviewed" or "instructor-approved". */
  label: string;
  durationHint: string;
  /** Native file size. The practice player crops to AI_TRAINER_WINDOW. */
  width: number;
  height: number;
};

export const AI_TRAINER_PREVIEW_LABEL = "AI trainer preview";

/** Asset revision baked into paths so deploy + hard-refresh pick up new media. */
export const AI_TRAINER_ASSET_VERSION = manifest.assetVersion;

type ManifestLesson = {
  slug: string;
  english: string;
  sanskrit: string;
  durationHint: string;
};

function lessonFrom(row: ManifestLesson): AiTrainerLesson {
  const version = AI_TRAINER_ASSET_VERSION;
  return {
    slug: row.slug,
    english: row.english,
    sanskrit: row.sanskrit,
    mp4: `/videos/ai-trainer/${row.slug}-${version}.mp4`,
    captionsVtt: `/captions/ai-trainer/${row.slug}-${version}.vtt`,
    poster: `/videos/ai-trainer/${row.slug}-${version}-poster.jpg`,
    label: AI_TRAINER_PREVIEW_LABEL,
    durationHint: row.durationHint,
    width: manifest.frame.width,
    height: manifest.frame.height,
  };
}

/**
 * Pilot lessons shipped for trainer testing. Keys are catalog asana slugs.
 * Paths are absolute from the site root so SPA deep links and static serving
 * both resolve them.
 */
export const AI_TRAINER_LESSONS: Record<string, AiTrainerLesson> = Object.fromEntries(
  (manifest.lessons as ManifestLesson[]).map((row) => [row.slug, lessonFrom(row)]),
);

/** Slugs whose v3 files ship in the repo (file checks and generator skips). */
export const AI_TRAINER_LESSON_SLUGS = Object.keys(AI_TRAINER_LESSONS);

/**
 * Release hold on the v3 clips. While `held`, no surface may play them —
 * not while teaching, not as a pose-page lesson, not as a library filter.
 *
 * Why: their generator, account, prompt and soundtrack are not recorded, no
 * instructor reviewed them, and commit 52d42a8 re-encoded the files without
 * the burned-in "AI-generated demonstration" label. Relabelling outside the
 * frame does not fix that. Every teaching surface falls back to the pose's
 * labeled still and the explicit "no movement demonstration" state.
 *
 * Lifting the hold is a human decision recorded in
 * docs/media-provenance-and-rights.md, not a code change made to restore a
 * feature. See mediaProvenanceLedger.ts (`ai-trainer-v3`).
 */
export const AI_TRAINER_RELEASE_HOLD = {
  held: true,
  reason:
    "Unknown provenance, no instructor review, and the in-frame AI disclosure was removed from the files.",
} as const;

/** Lessons a practitioner may actually be shown. Empty while the hold is on. */
const TEACHABLE_AI_TRAINER_LESSONS: Record<string, AiTrainerLesson> = AI_TRAINER_RELEASE_HOLD.held
  ? {}
  : AI_TRAINER_LESSONS;

/** Slugs a practitioner may be shown. Use this for any UI count or filter. */
export const TEACHABLE_AI_TRAINER_SLUGS = Object.keys(TEACHABLE_AI_TRAINER_LESSONS);

export function aiTrainerLessonFor(slug: string): AiTrainerLesson | undefined {
  return TEACHABLE_AI_TRAINER_LESSONS[slug];
}

export function hasAiTrainerLesson(slug: string): boolean {
  return Boolean(TEACHABLE_AI_TRAINER_LESSONS[slug]);
}

/** One honest sentence for marketing. Names real coverage; does not invent the rest. */
export function aiTrainerCoverageLine(): string {
  const lessons = TEACHABLE_AI_TRAINER_SLUGS.map((slug) => AI_TRAINER_LESSONS[slug]!).filter(Boolean);
  if (lessons.length === 0) {
    return "Most poses are a labeled still with a synthetic voice. The 6-minute starter practice plays AI-generated live-action previews for Mountain Pose, Standing Forward Fold, and Corpse Pose. No pose has a filmed or instructor-reviewed trainer video yet.";
  }
  const names = lessons.map((lesson) => lesson.english);
  const list = names.length <= 4 ? names.join(", ") : `${names.length} poses`;
  return `An AI-generated trainer preview, not reviewed by an instructor, on ${list}. Every other pose is a labeled still.`;
}

/**
 * What a teaching surface may show. A reviewed movement demo wins. An AI
 * preview is pilot video and must stay labeled as such. Otherwise a still.
 */
export function teachingVisual(slug: string, reviewedMovement: boolean): "movement" | "ai-preview" | "still" {
  if (reviewedMovement) return "movement";
  if (hasAiTrainerLesson(slug)) return "ai-preview";
  return "still";
}

/**
 * 16:9 frame used by the detail-page player, which has native controls and
 * cannot offset the video element without sending those controls out of view.
 * object-cover at object-center still includes the left caption column.
 */
export const AI_TRAINER_PORTRAIT_SHELL =
  "mx-auto flex w-full max-w-3xl items-center justify-center";

/** Detail / VideoPlayer. */
export const AI_TRAINER_PORTRAIT_VIDEO =
  "aspect-video h-auto w-full max-w-full rounded-xl bg-card object-cover object-center";

/**
 * Trainer picture on the v3 720×1280 slides, measured from the posters.
 * The same rectangle on Mountain Pose, Downward Dog, and Warrior II.
 * Inset from the teal divider (x≈304) and from the caption bar (y≈791)
 * so the burned-in pill and the SADHANA watermark stay outside the frame.
 */
export const AI_TRAINER_WINDOW = {
  frameWidth: 720,
  frameHeight: 1280,
  x: 312,
  y: 520,
  width: 400,
  height: 260,
} as const;

/**
 * Positions a 720×1280 slide so only AI_TRAINER_WINDOW is visible, at any
 * container size. Percentages, not object-cover: object-cover's center crop
 * is what pulled the pill onto the watermark.
 */
export function aiTrainerWindowStyle(): {
  position: "absolute";
  width: string;
  height: string;
  left: string;
  top: string;
  maxWidth: "none";
  objectFit: "fill";
} {
  const w = AI_TRAINER_WINDOW;
  return {
    position: "absolute",
    width: `${(w.frameWidth / w.width) * 100}%`,
    height: `${(w.frameHeight / w.height) * 100}%`,
    left: `${(-w.x / w.width) * 100}%`,
    top: `${(-w.y / w.height) * 100}%`,
    maxWidth: "none",
    // Video's used object-fit is contain. Contain letterboxes the slide inside
    // this box and pulls the caption bar (and the pill) back into the window.
    objectFit: "fill",
  };
}
