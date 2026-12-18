/**
 * Video class library: the rules shared by the API and the client.
 *
 * Pure so filtering, the Plus lock, resume and completion are unit-tested in
 * one place. The server is the only thing that decides whether a viewer gets
 * playback info — `presentClass` strips it for locked classes — so a free
 * account never receives a Plus playback id, not even inside a thumbnail URL.
 */
import { z } from "zod";
import { wrongTypeMessage } from "./validation";

export const CLASS_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type ClassLevel = (typeof CLASS_LEVELS)[number];

export const CLASS_TIERS = ["free", "plus"] as const;
export type ClassTier = (typeof CLASS_TIERS)[number];

/**
 * Mux playback policy of a class's playback id. A public id streams on its
 * own; a signed one only with a JWT minted by the server for that viewer.
 */
export const CLASS_PLAYBACK_POLICIES = ["public", "signed"] as const;
export type ClassPlaybackPolicy = (typeof CLASS_PLAYBACK_POLICIES)[number];

/** How long signed class tokens live. The player refreshes before this. */
export const CLASS_TOKEN_SECONDS = 60 * 60;

/** The focus chips offered on /classes. Classes may carry other tags too. */
export const CLASS_FOCUS_TAGS = ["flexibility", "back pain", "morning", "stress", "strength", "sleep"] as const;

export const CLASS_DURATION_RANGES = [
  { id: "under-15", label: "Under 15 min", minMinutes: 0, maxMinutes: 14 },
  { id: "15-30", label: "15–30 min", minMinutes: 15, maxMinutes: 30 },
  { id: "30-plus", label: "30+ min", minMinutes: 31, maxMinutes: undefined },
] as const;
export type ClassDurationRangeId = (typeof CLASS_DURATION_RANGES)[number]["id"];

/** Watching this much of a class counts as finishing it. */
export const CLASS_COMPLETE_FRACTION = 0.9;
/** Below this, there is nothing worth resuming. */
export const CLASS_RESUME_MIN_SECONDS = 5;
/** The player saves progress this often while playing. */
export const CLASS_PROGRESS_SAVE_INTERVAL_MS = 15_000;
export const CLASS_PAGE_SIZE_DEFAULT = 24;
export const CLASS_PAGE_SIZE_MAX = 50;

/**
 * A chapter of a class: where it starts, what it is called, and optionally the
 * catalog pose it teaches (shown as the on-screen pose cue). Authored in a
 * chapters.json file (docs/classes.md) and stored on the class row.
 */
export type ClassChapter = { startSec: number; title: string; poseSlug?: string };

export const CLASS_CHAPTERS_MAX = 100;

const chapterSchema = z.object({
  startSec: z.number({ error: wrongTypeMessage("startSec must be a number of seconds") }).finite().min(0, "startSec cannot be negative"),
  title: z.string().trim().min(1, "title is required").max(120, "title is longer than 120 characters"),
  poseSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "poseSlug must be a catalog slug like adho-mukha-svanasana").optional(),
}).strict();

export type ChapterParseResult = { ok: true; chapters: ClassChapter[] } | { ok: false; errors: string[] };

/**
 * Validate chapters (already JSON-parsed). Chapters must be in time order
 * with distinct starts, and — when the video length is known — start before
 * it ends. `knownPose` rejects pose slugs that are not in the catalog.
 */
export function parseChapters(
  value: unknown,
  options: { durationSec?: number; knownPose?: (slug: string) => boolean } = {},
): ChapterParseResult {
  const list = Array.isArray(value) ? value : value && typeof value === "object" && Array.isArray((value as { chapters?: unknown }).chapters)
    ? (value as { chapters: unknown[] }).chapters
    : null;
  if (!list) return { ok: false, errors: ["chapters must be an array (or { \"chapters\": [...] })"] };
  if (list.length > CLASS_CHAPTERS_MAX) return { ok: false, errors: [`at most ${CLASS_CHAPTERS_MAX} chapters`] };
  const errors: string[] = [];
  const chapters: ClassChapter[] = [];
  list.forEach((item, index) => {
    const parsed = chapterSchema.safeParse(item);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`chapter ${index + 1}${issue.path.length ? ` ${issue.path.join(".")}` : ""}: ${issue.message}`);
      return;
    }
    const chapter: ClassChapter = { startSec: parsed.data.startSec, title: parsed.data.title };
    if (parsed.data.poseSlug) {
      if (options.knownPose && !options.knownPose(parsed.data.poseSlug)) errors.push(`chapter ${index + 1}: unknown poseSlug "${parsed.data.poseSlug}"`);
      chapter.poseSlug = parsed.data.poseSlug;
    }
    const previous = chapters[chapters.length - 1];
    if (previous && chapter.startSec <= previous.startSec) errors.push(`chapter ${index + 1}: startSec must be after chapter ${chapters.length}'s (${previous.startSec})`);
    if (options.durationSec !== undefined && chapter.startSec >= options.durationSec) {
      errors.push(`chapter ${index + 1}: starts at ${chapter.startSec}s, after the video ends (${Math.floor(options.durationSec)}s)`);
    }
    chapters.push(chapter);
  });
  return errors.length ? { ok: false, errors } : { ok: true, chapters };
}

/** Stored chapters, read defensively: anything invalid reads as no chapters. */
export function storedChapters(value: unknown): ClassChapter[] {
  const parsed = parseChapters(value ?? []);
  return parsed.ok ? parsed.chapters : [];
}

/** Index of the chapter playing at `seconds`, or -1 before the first one. */
export function currentChapterIndex(chapters: readonly ClassChapter[], seconds: number): number {
  if (!Number.isFinite(seconds)) return -1;
  let index = -1;
  for (let i = 0; i < chapters.length; i++) {
    if (chapters[i].startSec <= seconds) index = i;
    else break;
  }
  return index;
}

/** Mux Player's chapter shape: each runs until the next starts (the last, to the end). */
export function muxChapters(chapters: readonly ClassChapter[], durationSec?: number) {
  return chapters.map((chapter, i) => ({
    startTime: chapter.startSec,
    endTime: chapters[i + 1]?.startSec ?? (durationSec && durationSec > chapter.startSec ? durationSec : undefined),
    value: chapter.title,
  }));
}

/** A row of the `classes` table (see shared/schema.ts). */
export type ClassRecord = {
  id: number;
  slug: string;
  title: string;
  description: string;
  instructorName: string;
  level: ClassLevel;
  durationMinutes: number;
  focusTags: string[];
  muxPlaybackId: string | null;
  thumbnailUrl: string | null;
  tier: ClassTier;
  playbackPolicy: ClassPlaybackPolicy;
  /** Stored JSON; read through `storedChapters`. */
  chapters?: unknown;
  /** Poster frame for public playback; null for the default. */
  thumbnailTimeSec?: number | null;
  published: boolean;
  createdAt: string;
};

export type ClassProgressRecord = {
  classId: number;
  secondsWatched: number;
  completed: boolean;
  updatedAt: string;
};

/** What a viewer is allowed to see of a class. */
export type ClassSummary = {
  id: number;
  slug: string;
  title: string;
  description: string;
  instructorName: string;
  level: ClassLevel;
  durationMinutes: number;
  focusTags: string[];
  thumbnailUrl: string | null;
  tier: ClassTier;
  chapters: ClassChapter[];
  thumbnailTimeSec: number | null;
  /** True when the class is Plus and the viewer is not. */
  locked: boolean;
  /** Present only when the viewer may watch, and only on the class detail for signed classes. */
  playback: ClassPlayback | null;
  /**
   * True when the stored video is not a recording of this class (Mux's public
   * test clip on the placeholder rows). Playback, poster and chapters are then
   * withheld, and the page says no approved class video is available yet.
   */
  noApprovedVideo: boolean;
  progress: { secondsWatched: number; completed: boolean; updatedAt: string } | null;
};

export type ViewerPlan = "free" | "plus";

/** Short-lived Mux JWTs for one signed playback id (audiences v, t and s). */
export type ClassPlaybackTokens = { playback: string; thumbnail: string; storyboard: string };

export type ClassPlayback =
  | { provider: "mux"; policy: "public"; playbackId: string }
  | { provider: "mux"; policy: "signed"; playbackId: string; tokens: ClassPlaybackTokens; expiresAt: number };

/**
 * Mints tokens for a signed playback id, or returns null when signing is not
 * configured (or fails). Injected so the shared rules stay pure.
 */
export type ClassTokenSigner = (playbackId: string) => { tokens: ClassPlaybackTokens; expiresAt: number } | null;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const classSlugSchema = z.string().min(1).max(120).regex(slugPattern, "Invalid class slug");

const csv = z
  .string()
  .max(400)
  .transform((value) => value.split(",").map((part) => part.trim().toLowerCase()).filter(Boolean));

/** Query string for GET /api/classes. */
export const classListQuerySchema = z
  .object({
    level: z.enum(CLASS_LEVELS).optional(),
    tier: z.enum(CLASS_TIERS).optional(),
    focus: csv.optional(),
    minMinutes: z.coerce.number().int().min(0).max(600).optional(),
    maxMinutes: z.coerce.number().int().min(0).max(600).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    pageSize: z.coerce.number().int().min(1).max(CLASS_PAGE_SIZE_MAX).default(CLASS_PAGE_SIZE_DEFAULT),
  })
  .refine((q) => q.minMinutes === undefined || q.maxMinutes === undefined || q.minMinutes <= q.maxMinutes, {
    message: "minMinutes must not exceed maxMinutes",
  });
export type ClassListQuery = z.infer<typeof classListQuerySchema>;

/** Body for POST /api/classes/:slug/progress. */
export const classProgressBodySchema = z.object({
  secondsWatched: z.number().finite().min(0).max(24 * 60 * 60),
  /** The media's real length, when the player knows it. */
  durationSeconds: z.number().finite().positive().max(24 * 60 * 60).optional(),
  completed: z.boolean().optional(),
});
export type ClassProgressBody = z.infer<typeof classProgressBodySchema>;

export type ClassFilters = Omit<ClassListQuery, "page" | "pageSize">;

/** Published classes matching every given facet. Focus matches any listed tag. */
export function filterClasses<T extends Pick<ClassRecord, "level" | "tier" | "durationMinutes" | "focusTags"> & { published?: boolean }>(
  rows: readonly T[],
  filters: ClassFilters,
): T[] {
  const focus = (filters.focus ?? []).map((tag) => tag.toLowerCase());
  return rows.filter((row) => {
    if (row.published === false) return false;
    if (filters.level && row.level !== filters.level) return false;
    if (filters.tier && row.tier !== filters.tier) return false;
    if (filters.minMinutes !== undefined && row.durationMinutes < filters.minMinutes) return false;
    if (filters.maxMinutes !== undefined && row.durationMinutes > filters.maxMinutes) return false;
    if (focus.length && !row.focusTags.some((tag) => focus.includes(tag.toLowerCase()))) return false;
    return true;
  });
}

export function paginate<T>(rows: readonly T[], page: number, pageSize: number) {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  return { items: rows.slice(start, start + pageSize), page, pageSize, total, pageCount, hasMore: page < pageCount };
}

/** Stable library order: free before Plus, then oldest first, then title. */
export function sortClasses<T extends Pick<ClassRecord, "tier" | "createdAt" | "title">>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) =>
    (a.tier === b.tier ? 0 : a.tier === "free" ? -1 : 1) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.title.localeCompare(b.title));
}

export function isClassLocked(row: Pick<ClassRecord, "tier">, viewerPlan: ViewerPlan): boolean {
  return row.tier === "plus" && viewerPlan !== "plus";
}

/**
 * What a viewer may play, if anything.
 *
 * - Locked, or no playback id: nothing.
 * - A Plus class is only ever served signed. A Plus row still on a public id
 *   (a pre-`playback_policy` row, or a mistake) is withheld from everyone,
 *   Plus members included, because the id alone would stream for anyone it
 *   was forwarded to.
 * - Signed ids are only sent together with tokens, and only when a signer is
 *   given (the class detail). With no signer, or signing unconfigured, the
 *   class stays unplayable rather than falling back to anything public.
 */
/**
 * Mux's public demo asset ("Ed with Mux" talking about provisioning, ~4 min).
 * It was seeded onto the placeholder classes so the player could be built
 * before filming. It is not yoga and must never play as a class.
 */
export const MUX_PUBLIC_TEST_PLAYBACK_ID = "EcHgOK9coz5K4rjSwOkoE7Y7O01201YMIC200RI6lNxnhs";

/** Playback ids known not to be recordings of the class they are attached to. */
const NOT_CLASS_FOOTAGE: ReadonlySet<string> = new Set([MUX_PUBLIC_TEST_PLAYBACK_ID]);

/** Sentence the placeholder seed used to write into stored descriptions. */
const LEGACY_PLACEHOLDER_NOTE = "Placeholder class: the video is Mux's public test clip until this class is filmed.";
export const PLACEHOLDER_CLASS_NOTE = "Placeholder class: no approved class video is available yet.";

/**
 * Rows seeded before the gate still carry the old sentence in Postgres. It is
 * rewritten at presentation so a stored row cannot claim a clip that no longer
 * plays. Only that exact sentence changes; any other description is kept.
 */
export function presentedDescription(description: string): string {
  return description.includes(LEGACY_PLACEHOLDER_NOTE)
    ? description.replace(LEGACY_PLACEHOLDER_NOTE, PLACEHOLDER_CLASS_NOTE)
    : description;
}

export function isNotClassFootage(playbackId: string | null | undefined): boolean {
  const id = playbackId?.trim();
  return !!id && NOT_CLASS_FOOTAGE.has(id);
}

export function classPlayback(
  row: Pick<ClassRecord, "tier" | "muxPlaybackId" | "playbackPolicy">,
  viewerPlan: ViewerPlan,
  sign?: ClassTokenSigner,
): ClassPlayback | null {
  const playbackId = row.muxPlaybackId?.trim() || null;
  if (!playbackId || isNotClassFootage(playbackId) || isClassLocked(row, viewerPlan)) return null;
  const policy: ClassPlaybackPolicy = row.playbackPolicy === "signed" ? "signed" : "public";
  if (policy === "public") return row.tier === "plus" ? null : { provider: "mux", policy, playbackId };
  const signed = sign?.(playbackId) ?? null;
  return signed ? { provider: "mux", policy, playbackId, ...signed } : null;
}

/**
 * Same-origin URL for a signed class's poster frame. The server signs a Mux
 * `t` token and relays the image, so neither the playback id nor the token
 * reaches the browser — locked cards get a real poster without breaking the
 * "no Plus id for free viewers" rule.
 */
export function classThumbnailPath(slug: string): string {
  return `/api/classes/${slug}/thumbnail.webp`;
}

/**
 * A signed class whose stored thumbnail is missing, or is Mux's own URL
 * (unusable without a token, and it embeds the id), is served through
 * `classThumbnailPath`. A custom thumbnail (`--thumbnail`) is kept as is.
 */
export function usesSignedThumbnail(row: Pick<ClassRecord, "muxPlaybackId" | "playbackPolicy" | "thumbnailUrl">): boolean {
  const playbackId = row.muxPlaybackId?.trim();
  if (row.playbackPolicy !== "signed" || !playbackId) return false;
  return !row.thumbnailUrl || row.thumbnailUrl.includes(playbackId);
}

/** Mux's standard poster frame for a public (or already-tokenised) playback id. */
export function muxPosterUrl(playbackId: string, timeSec?: number | null): string {
  const id = playbackId.trim();
  const q = typeof timeSec === "number" && timeSec >= 0 ? `?time=${timeSec}` : "";
  return `https://image.mux.com/${id}/thumbnail.webp${q}`;
}

function viewerThumbnail(
  row: ClassRecord,
  locked: boolean,
  signedThumbnails: boolean,
  fillMissingMuxPoster: boolean,
): string | null {
  if (usesSignedThumbnail(row)) {
    if (signedThumbnails) return classThumbnailPath(row.slug);
    // Signing unavailable: keep a custom non-Mux poster if the row has one.
    const custom = row.thumbnailUrl?.trim() || null;
    const playbackId = row.muxPlaybackId?.trim() || null;
    if (custom && !(playbackId && custom.includes(playbackId))) return custom;
    return null;
  }
  const playbackId = row.muxPlaybackId?.trim() || null;
  // The test clip's poster is a man at a desk with the Mux logo, not yoga.
  if (isNotClassFootage(playbackId)) {
    const custom = row.thumbnailUrl?.trim() || null;
    return custom && !custom.includes(playbackId!) && !custom.includes("image.mux.com") ? custom : null;
  }
  const leaksPlayback = !!playbackId && !!row.thumbnailUrl?.includes(playbackId);
  if (locked && leaksPlayback) return null;
  if (row.thumbnailUrl) return row.thumbnailUrl;
  // Library cards may fill a missing public Mux poster; schema.org / page-head
  // callers leave this off so VideoObject still requires an authored poster.
  if (fillMissingMuxPoster && playbackId && row.playbackPolicy !== "signed") {
    return muxPosterUrl(playbackId, row.thumbnailTimeSec);
  }
  return null;
}

/**
 * The viewer's view of a class. Locked classes carry no playback id, and a
 * thumbnail URL that embeds it (Mux's `image.mux.com/<id>/…`) is dropped too —
 * with a public playback policy, the id alone is enough to stream. Signed
 * classes get `classThumbnailPath` when `signedThumbnails` says the server can
 * sign; otherwise null, and the client shows its placeholder.
 */
export function presentClass(
  row: ClassRecord,
  viewerPlan: ViewerPlan,
  progress?: ClassProgressRecord | null,
  sign?: ClassTokenSigner,
  options: { signedThumbnails?: boolean; fillMissingMuxPoster?: boolean } = {},
): ClassSummary {
  const locked = isClassLocked(row, viewerPlan);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: presentedDescription(row.description),
    instructorName: row.instructorName,
    level: row.level,
    durationMinutes: row.durationMinutes,
    focusTags: [...row.focusTags],
    thumbnailUrl: viewerThumbnail(
      row,
      locked,
      options.signedThumbnails ?? false,
      options.fillMissingMuxPoster ?? false,
    ),
    tier: row.tier,
    // Placeholder chapters describe yoga that the stored clip does not show.
    chapters: isNotClassFootage(row.muxPlaybackId) ? [] : storedChapters(row.chapters),
    thumbnailTimeSec: typeof row.thumbnailTimeSec === "number" && row.thumbnailTimeSec >= 0 ? row.thumbnailTimeSec : null,
    locked,
    playback: classPlayback(row, viewerPlan, sign),
    noApprovedVideo: isNotClassFootage(row.muxPlaybackId),
    progress: progress ? { secondsWatched: progress.secondsWatched, completed: progress.completed, updatedAt: progress.updatedAt } : null,
  };
}

export function isCompleteAt(secondsWatched: number, durationSeconds: number | undefined): boolean {
  return !!durationSeconds && durationSeconds > 0 && secondsWatched / durationSeconds >= CLASS_COMPLETE_FRACTION;
}

/**
 * The stored progress after a save. Idempotent: the same body twice gives the
 * same row. Position is whatever was sent (rewinding moves it back), clamped
 * to the media length; completion is sticky once earned.
 */
export function nextProgress(
  existing: Pick<ClassProgressRecord, "completed"> | null | undefined,
  body: ClassProgressBody,
  classDurationMinutes: number,
): { secondsWatched: number; completed: boolean } {
  const duration = body.durationSeconds ?? classDurationMinutes * 60;
  const seconds = Math.round(Math.min(body.secondsWatched, duration));
  return {
    secondsWatched: seconds,
    completed: !!existing?.completed || !!body.completed || isCompleteAt(seconds, duration),
  };
}

/** Where the player should start: the saved position, unless finished or barely begun. */
export function resumeFrom(progress: ClassSummary["progress"] | undefined): number {
  if (!progress || progress.completed || progress.secondsWatched < CLASS_RESUME_MIN_SECONDS) return 0;
  return progress.secondsWatched;
}

/** Started, unfinished classes, most recently watched first. */
export function continueWatching(classes: readonly ClassSummary[], limit = 10): ClassSummary[] {
  return classes
    .filter((row) => row.progress && !row.progress.completed && row.progress.secondsWatched >= CLASS_RESUME_MIN_SECONDS)
    .sort((a, b) => (b.progress!.updatedAt).localeCompare(a.progress!.updatedAt))
    .slice(0, limit);
}

/**
 * The Continue watching list after one save, before the server confirms it.
 * Applies the same rules the server will (`nextProgress`, then
 * `continueWatching`), so Today shows a class the moment it is left instead
 * of waiting for — or racing — the save that records it.
 */
export function withSavedProgress(
  items: readonly ClassSummary[],
  saved: ClassSummary,
  body: ClassProgressBody,
  nowIso: string,
): ClassSummary[] {
  const progress = { ...nextProgress(saved.progress, body, saved.durationMinutes), updatedAt: nowIso };
  const updated: ClassSummary = { ...saved, playback: null, progress };
  return continueWatching([updated, ...items.filter((item) => item.slug !== saved.slug)]);
}

/**
 * "Next class": one the viewer can watch and hasn't finished, sharing the most
 * focus tags, then the same level, then library order. Falls back to a locked
 * class (its card leads to /plus) only when nothing open remains.
 */
export function nextClassSuggestion(current: ClassSummary, all: readonly ClassSummary[]): ClassSummary | null {
  const tags = new Set(current.focusTags.map((tag) => tag.toLowerCase()));
  const candidates = all.filter((row) => row.slug !== current.slug && !row.progress?.completed);
  const score = (row: ClassSummary) =>
    row.focusTags.filter((tag) => tags.has(tag.toLowerCase())).length * 2 + (row.level === current.level ? 1 : 0);
  const best = (rows: ClassSummary[]) =>
    rows.map((row, index) => ({ row, index, score: score(row) }))
      .sort((a, b) => b.score - a.score || a.index - b.index)[0]?.row ?? null;
  return best(candidates.filter((row) => !row.locked)) ?? best(candidates);
}

/** Filters for a duration chip. */
export function durationRange(id: ClassDurationRangeId | undefined): Pick<ClassFilters, "minMinutes" | "maxMinutes"> {
  const range = CLASS_DURATION_RANGES.find((r) => r.id === id);
  return range ? { minMinutes: range.minMinutes, maxMinutes: range.maxMinutes } : {};
}

/** Which facet `closestClassMatches` had to give up to find anything. */
export type RelaxedClassFacet = "duration" | "focus" | "level" | "everything";

export type ClosestClassMatches<T> = { items: T[]; relaxed: RelaxedClassFacet };

/**
 * Closest classes when a filter combination matches nothing, so the most
 * common first-visit pick (Beginner + Under 15 min, in a catalog whose
 * shortest beginner class runs 15) ends at suggestions instead of a dead end.
 *
 * One facet is relaxed at a time — duration first, because length is the
 * easiest thing for a viewer to flex — while the other facets keep filtering.
 * Relaxed-duration results are ordered by how far they miss the requested
 * range, so "Under 15" offers the shortest classes first. If no single
 * relaxation finds anything, the shortest published classes stand in
 * (`relaxed: "everything"`). Returns null when the filters already match
 * something (no suggestions needed) or the library is empty.
 */
export function closestClassMatches<
  T extends Pick<ClassRecord, "level" | "tier" | "durationMinutes" | "focusTags"> & { published?: boolean },
>(rows: readonly T[], filters: ClassFilters, limit = 3): ClosestClassMatches<T> | null {
  if (filterClasses(rows, filters).length) return null;
  const durationActive = filters.minMinutes !== undefined || filters.maxMinutes !== undefined;
  const missBy = (minutes: number) => {
    const min = filters.minMinutes ?? 0;
    const max = filters.maxMinutes ?? Number.POSITIVE_INFINITY;
    return minutes < min ? min - minutes : minutes > max ? minutes - max : 0;
  };
  if (durationActive) {
    const { minMinutes: _min, maxMinutes: _max, ...rest } = filters;
    const matched = filterClasses(rows, rest);
    if (matched.length) {
      const items = [...matched]
        .sort((a, b) => missBy(a.durationMinutes) - missBy(b.durationMinutes) || a.durationMinutes - b.durationMinutes)
        .slice(0, limit);
      return { items, relaxed: "duration" };
    }
  }
  if (filters.focus?.length) {
    const { focus: _focus, ...rest } = filters;
    const matched = filterClasses(rows, rest);
    if (matched.length) return { items: matched.slice(0, limit), relaxed: "focus" };
  }
  if (filters.level) {
    const { level: _level, ...rest } = filters;
    const matched = filterClasses(rows, rest);
    if (matched.length) return { items: matched.slice(0, limit), relaxed: "level" };
  }
  const all = filterClasses(rows, {});
  if (!all.length) return null;
  const items = [...all].sort((a, b) => a.durationMinutes - b.durationMinutes).slice(0, limit);
  return { items, relaxed: "everything" };
}
