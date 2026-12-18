import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classListQuerySchema,
  classPlayback,
  isNotClassFootage,
  MUX_PUBLIC_TEST_PLAYBACK_ID,
  closestClassMatches,
  continueWatching,
  currentChapterIndex,
  muxChapters,
  parseChapters,
  storedChapters,
  durationRange,
  filterClasses,
  isClassLocked,
  isCompleteAt,
  nextClassSuggestion,
  nextProgress,
  paginate,
  presentClass,
  classThumbnailPath,
  muxPosterUrl,
  resumeFrom,
  sortClasses,
  withSavedProgress,
  type ClassRecord,
  type ClassSummary,
} from "./classLibrary";

let id = 0;
function row(overrides: Partial<ClassRecord> = {}): ClassRecord {
  id += 1;
  return {
    id, slug: `class-${id}`, title: `Class ${id}`, description: "", instructorName: "Team",
    level: "beginner", durationMinutes: 20, focusTags: ["flexibility"], muxPlaybackId: `pb${id}`,
    thumbnailUrl: `/poses/p${id}.webp`, tier: "free", playbackPolicy: "public", published: true, createdAt: `2026-01-0${(id % 9) + 1}T00:00:00Z`,
    ...overrides,
  };
}

describe("filterClasses", () => {
  const rows = [
    row({ slug: "a", level: "beginner", durationMinutes: 10, focusTags: ["morning"], tier: "free" }),
    row({ slug: "b", level: "intermediate", durationMinutes: 25, focusTags: ["Back Pain", "flexibility"], tier: "plus" }),
    row({ slug: "c", level: "advanced", durationMinutes: 45, focusTags: ["stress"], tier: "plus" }),
    row({ slug: "d", level: "beginner", durationMinutes: 15, focusTags: ["stress", "sleep"], tier: "free", published: false }),
  ];
  const slugs = (filters: Parameters<typeof filterClasses>[1]) => filterClasses(rows, filters).map((r) => r.slug);

  it("never lists unpublished classes", () => {
    assert.deepEqual(slugs({}), ["a", "b", "c"]);
  });
  it("filters by level, tier and duration bounds (inclusive)", () => {
    assert.deepEqual(slugs({ level: "beginner" }), ["a"]);
    assert.deepEqual(slugs({ tier: "plus" }), ["b", "c"]);
    assert.deepEqual(slugs({ minMinutes: 10, maxMinutes: 25 }), ["a", "b"]);
    assert.deepEqual(slugs({ minMinutes: 26 }), ["c"]);
  });
  it("matches any requested focus, case-insensitively", () => {
    assert.deepEqual(slugs({ focus: ["back pain"] }), ["b"]);
    assert.deepEqual(slugs({ focus: ["morning", "stress"] }), ["a", "c"]);
  });
  it("combines facets with AND", () => {
    assert.deepEqual(slugs({ tier: "plus", focus: ["stress"], maxMinutes: 30 }), []);
  });
  it("duration chips map to the same bounds", () => {
    assert.deepEqual(durationRange("under-15"), { minMinutes: 0, maxMinutes: 14 });
    assert.deepEqual(durationRange("30-plus"), { minMinutes: 31, maxMinutes: undefined });
    assert.deepEqual(durationRange(undefined), {});
  });
});

describe("closestClassMatches", () => {
  // The live catalog that motivated this: every beginner class runs 15–20
  // minutes, so Beginner + Under 15 — the most common first pick — was a dead
  // end.
  const rows = [
    row({ slug: "wake", level: "beginner", durationMinutes: 20, focusTags: ["morning"], tier: "free" }),
    row({ slug: "desk", level: "beginner", durationMinutes: 15, focusTags: ["back pain"], tier: "free" }),
    row({ slug: "strength", level: "intermediate", durationMinutes: 25, focusTags: ["strength"], tier: "plus" }),
    row({ slug: "long", level: "advanced", durationMinutes: 45, focusTags: ["stress"], tier: "plus" }),
    row({ slug: "draft", level: "beginner", durationMinutes: 5, focusTags: ["morning"], tier: "free", published: false }),
  ];

  it("returns null when the filters already match something", () => {
    assert.equal(closestClassMatches(rows, { level: "beginner" }), null);
    assert.equal(closestClassMatches(rows, {}), null);
  });

  it("relaxes duration first: Beginner + Under 15 offers the shortest beginner classes", () => {
    const got = closestClassMatches(rows, { level: "beginner", ...durationRange("under-15") });
    assert.equal(got?.relaxed, "duration");
    assert.deepEqual(got?.items.map((r) => r.slug), ["desk", "wake"]);
  });

  it("keeps the other facets while relaxing one", () => {
    const got = closestClassMatches(rows, { level: "intermediate", ...durationRange("under-15") });
    assert.equal(got?.relaxed, "duration");
    assert.deepEqual(got?.items.map((r) => r.slug), ["strength"]);
  });

  it("never suggests an unpublished class, even when it is the closest", () => {
    const got = closestClassMatches(rows, { level: "beginner", ...durationRange("under-15") });
    assert.equal(got?.items.some((r) => r.slug === "draft"), false);
  });

  it("relaxes focus, then level, when duration is not the blocker", () => {
    const focus = closestClassMatches(rows, { level: "beginner", focus: ["sleep"] });
    assert.equal(focus?.relaxed, "focus");
    assert.deepEqual(focus?.items.map((r) => r.slug), ["wake", "desk"]);

    const level = closestClassMatches([rows[0], rows[1]], { level: "advanced" });
    assert.equal(level?.relaxed, "level");
    assert.deepEqual(level?.items.map((r) => r.slug), ["wake", "desk"]);
  });

  it("falls back to the shortest classes when no single relaxation matches", () => {
    const got = closestClassMatches(rows, { level: "advanced", focus: ["sleep"], maxMinutes: 10 });
    assert.equal(got?.relaxed, "everything");
    assert.deepEqual(got?.items.map((r) => r.slug), ["desk", "wake", "strength"]);
  });

  it("respects the limit and returns null for an empty library", () => {
    const got = closestClassMatches(rows, { level: "beginner", ...durationRange("under-15") }, 1);
    assert.deepEqual(got?.items.map((r) => r.slug), ["desk"]);
    assert.equal(closestClassMatches([], { level: "beginner" }), null);
  });
});

describe("classListQuerySchema", () => {
  it("parses query strings, splits focus and applies paging defaults", () => {
    const q = classListQuerySchema.parse({ level: "advanced", focus: "Back pain, stress", minMinutes: "15" });
    assert.deepEqual(q, { level: "advanced", focus: ["back pain", "stress"], minMinutes: 15, page: 1, pageSize: 24 });
  });
  it("rejects unknown levels, inverted ranges and oversized pages", () => {
    assert.equal(classListQuerySchema.safeParse({ level: "expert" }).success, false);
    assert.equal(classListQuerySchema.safeParse({ minMinutes: "30", maxMinutes: "10" }).success, false);
    assert.equal(classListQuerySchema.safeParse({ pageSize: "500" }).success, false);
  });
});

describe("Plus lock", () => {
  const plus = row({ tier: "plus", muxPlaybackId: "secretPlusId", thumbnailUrl: "/poses/x.webp" });
  const free = row({ tier: "free", muxPlaybackId: "freeId" });

  it("locks Plus classes for free viewers only", () => {
    assert.equal(isClassLocked(plus, "free"), true);
    assert.equal(isClassLocked(plus, "plus"), false);
    assert.equal(isClassLocked(free, "free"), false);
  });

  it("a locked class carries no playback id anywhere", () => {
    const view = presentClass(plus, "free");
    assert.equal(view.locked, true);
    assert.equal(view.playback, null);
    assert.equal(JSON.stringify(view).includes("secretPlusId"), false);
    assert.equal(view.thumbnailUrl, "/poses/x.webp", "an unrelated thumbnail is kept");
  });

  it("drops a thumbnail that embeds the playback id while locked", () => {
    const leaky = row({ tier: "plus", muxPlaybackId: "secretPlusId", thumbnailUrl: "https://image.mux.com/secretPlusId/thumbnail.webp" });
    assert.equal(presentClass(leaky, "free").thumbnailUrl, null);
    assert.equal(presentClass(leaky, "plus").thumbnailUrl, leaky.thumbnailUrl);
  });

  it("muxPosterUrl builds the standard Mux thumbnail URL", () => {
    assert.equal(muxPosterUrl("abc"), "https://image.mux.com/abc/thumbnail.webp");
    assert.equal(muxPosterUrl("abc", 30), "https://image.mux.com/abc/thumbnail.webp?time=30");
  });

  it("free classes keep public playback for everyone", () => {
    assert.deepEqual(presentClass(free, "free").playback, { provider: "mux", policy: "public", playbackId: "freeId" });
    assert.deepEqual(presentClass(free, "plus").playback, { provider: "mux", policy: "public", playbackId: "freeId" });
    assert.equal(presentClass(row({ muxPlaybackId: null }), "plus").playback, null);
  });
});

describe("classPlayback (signed Plus)", () => {
  const tokens = { playback: "jwt-v", thumbnail: "jwt-t", storyboard: "jwt-s" };
  const signer = (id: string) => ({ tokens: { ...tokens, playback: `jwt-v:${id}` }, expiresAt: 1_900_000_000 });
  const signedPlus = row({ tier: "plus", muxPlaybackId: "signedPlusId", playbackPolicy: "signed" });
  const plus = row({ tier: "plus", muxPlaybackId: "secretPlusId" });

  it("a Plus viewer gets the signed id with its tokens", () => {
    assert.deepEqual(classPlayback(signedPlus, "plus", signer), {
      provider: "mux", policy: "signed", playbackId: "signedPlusId",
      tokens: { ...tokens, playback: "jwt-v:signedPlusId" }, expiresAt: 1_900_000_000,
    });
  });

  it("free viewers and guests get nothing, and no tokens are minted for them", () => {
    let minted = 0;
    const counting = (id: string) => { minted += 1; return signer(id); };
    assert.equal(classPlayback(signedPlus, "free", counting), null);
    assert.equal(minted, 0);
    const view = presentClass(signedPlus, "free", null, counting);
    assert.equal(view.locked, true);
    assert.equal(JSON.stringify(view).includes("signedPlusId"), false);
  });

  it("a Plus class on a public id is never served, even to Plus", () => {
    assert.equal(classPlayback(plus, "plus", signer), null);
    assert.equal(JSON.stringify(presentClass(plus, "plus", null, signer)).includes("secretPlusId"), false);
  });

  it("a signed class's poster is the same-origin relay when signing works, else none", () => {
    const relay = "/api/classes/x/thumbnail.webp";
    const bare = row({ slug: "x", tier: "plus", muxPlaybackId: "signedPlusId", playbackPolicy: "signed", thumbnailUrl: null });
    for (const plan of ["free", "plus"] as const) {
      assert.equal(presentClass(bare, plan, null, undefined, { signedThumbnails: true }).thumbnailUrl, relay);
      assert.equal(presentClass(bare, plan).thumbnailUrl, null);
    }
    const muxUrl = row({ ...bare, thumbnailUrl: "https://image.mux.com/signedPlusId/thumbnail.webp" });
    assert.equal(presentClass(muxUrl, "plus", null, undefined, { signedThumbnails: true }).thumbnailUrl, relay);
    const custom = row({ ...bare, thumbnailUrl: "/poses/x.webp" });
    assert.equal(presentClass(custom, "free", null, undefined, { signedThumbnails: true }).thumbnailUrl, "/poses/x.webp");
    // Without signing, a custom pose poster is still shown (not a gray empty tile).
    assert.equal(presentClass(custom, "free").thumbnailUrl, "/poses/x.webp");
    assert.equal(classThumbnailPath("x"), relay);
  });

  it("synthesises a Mux poster for library cards when asked, but not for page-head defaults", () => {
    const bare = row({
      slug: "morning",
      tier: "free",
      muxPlaybackId: "freeId",
      playbackPolicy: "public",
      thumbnailUrl: null,
      thumbnailTimeSec: 12,
    });
    assert.equal(presentClass(bare, "free").thumbnailUrl, null);
    assert.equal(
      presentClass(bare, "free", null, undefined, { fillMissingMuxPoster: true }).thumbnailUrl,
      muxPosterUrl("freeId", 12),
    );
  });

  it("without a signer (lists) or with signing unconfigured, a signed class is unplayable", () => {
    assert.equal(classPlayback(signedPlus, "plus"), null);
    assert.equal(classPlayback(signedPlus, "plus", () => null), null);
    assert.equal(JSON.stringify(presentClass(signedPlus, "plus")).includes("signedPlusId"), false);
  });

  it("a signed free class plays with tokens for anyone", () => {
    const signedFree = row({ tier: "free", muxPlaybackId: "signedFreeId", playbackPolicy: "signed" });
    assert.equal(classPlayback(signedFree, "free", signer)?.policy, "signed");
  });
});

describe("progress", () => {
  it("completes at 90% of the media", () => {
    assert.equal(isCompleteAt(539, 600), false);
    assert.equal(isCompleteAt(540, 600), true);
    assert.equal(isCompleteAt(540, undefined), false);
  });

  it("is idempotent, clamps to the media, prefers the real length, and keeps completion", () => {
    const body = { secondsWatched: 120.4, durationSeconds: 600 };
    assert.deepEqual(nextProgress(null, body, 10), nextProgress(null, body, 10));
    assert.deepEqual(nextProgress(null, body, 10), { secondsWatched: 120, completed: false });
    assert.deepEqual(nextProgress(null, { secondsWatched: 5000 }, 10), { secondsWatched: 600, completed: true });
    assert.deepEqual(nextProgress({ completed: true }, { secondsWatched: 3, durationSeconds: 600 }, 10), { secondsWatched: 3, completed: true });
    assert.equal(nextProgress(null, { secondsWatched: 10, completed: true }, 10).completed, true);
  });

  it("resumes from the saved position, but restarts finished or barely-started classes", () => {
    assert.equal(resumeFrom({ secondsWatched: 95, completed: false, updatedAt: "" }), 95);
    assert.equal(resumeFrom({ secondsWatched: 95, completed: true, updatedAt: "" }), 0);
    assert.equal(resumeFrom({ secondsWatched: 3, completed: false, updatedAt: "" }), 0);
    assert.equal(resumeFrom(null), 0);
  });
});

function summary(overrides: Partial<ClassSummary> & { slug: string }): ClassSummary {
  return { ...presentClass(row({ slug: overrides.slug }), "plus"), ...overrides };
}

describe("continueWatching", () => {
  it("lists started, unfinished classes, most recent first", () => {
    const rows = [
      summary({ slug: "old", progress: { secondsWatched: 60, completed: false, updatedAt: "2026-01-01" } }),
      summary({ slug: "new", progress: { secondsWatched: 60, completed: false, updatedAt: "2026-02-01" } }),
      summary({ slug: "done", progress: { secondsWatched: 600, completed: true, updatedAt: "2026-03-01" } }),
      summary({ slug: "blip", progress: { secondsWatched: 2, completed: false, updatedAt: "2026-03-01" } }),
      summary({ slug: "never", progress: null }),
    ];
    assert.deepEqual(continueWatching(rows).map((r) => r.slug), ["new", "old"]);
  });
});

describe("nextClassSuggestion", () => {
  const current = summary({ slug: "now", focusTags: ["stress", "sleep"], level: "beginner" });
  it("prefers shared focus, then level, skipping finished and the current class", () => {
    const all = [
      current,
      summary({ slug: "other", focusTags: ["strength"], level: "beginner" }),
      summary({ slug: "same-focus", focusTags: ["sleep"], level: "advanced" }),
      summary({ slug: "best", focusTags: ["stress", "sleep"], level: "beginner", progress: { secondsWatched: 999, completed: true, updatedAt: "" } }),
    ];
    assert.equal(nextClassSuggestion(current, all)?.slug, "same-focus");
  });
  it("prefers an open class over a locked one, falling back to locked when nothing else is left", () => {
    const locked = summary({ slug: "locked", focusTags: ["stress"], locked: true, playback: null });
    const open = summary({ slug: "open", focusTags: ["strength"] });
    assert.equal(nextClassSuggestion(current, [current, locked, open])?.slug, "open");
    assert.equal(nextClassSuggestion(current, [current, locked])?.slug, "locked");
    assert.equal(nextClassSuggestion(current, [current]), null);
  });
});

describe("library order and paging", () => {
  it("free before Plus, then oldest first", () => {
    const rows = [
      row({ title: "P", tier: "plus", createdAt: "2026-01-01" }),
      row({ title: "F2", tier: "free", createdAt: "2026-01-03" }),
      row({ title: "F1", tier: "free", createdAt: "2026-01-02" }),
    ];
    assert.deepEqual(sortClasses(rows).map((r) => r.title), ["F1", "F2", "P"]);
  });
  it("paginates with totals", () => {
    assert.deepEqual(paginate([1, 2, 3, 4, 5], 2, 2), { items: [3, 4], page: 2, pageSize: 2, total: 5, pageCount: 3, hasMore: true });
    assert.deepEqual(paginate([], 1, 24).pageCount, 1);
  });
});

describe("withSavedProgress (Today, before the save lands)", () => {
  const morning = { ...presentClass(row({ slug: "gentle-morning-wake-up", durationMinutes: 10 }), "plus"), progress: null };
  const older = { ...presentClass(row({ slug: "older" }), "plus"), progress: { secondsWatched: 300, completed: false, updatedAt: "2026-10-01T00:00:00Z" } };

  it("a 12-second watch of a class with no progress appears at the front", () => {
    const items = withSavedProgress([older], morning, { secondsWatched: 12, durationSeconds: 600 }, "2026-11-01T00:00:00Z");
    assert.deepEqual(items.map((item) => item.slug), ["gentle-morning-wake-up", "older"]);
    assert.deepEqual(items[0].progress, { secondsWatched: 12, completed: false, updatedAt: "2026-11-01T00:00:00Z" });
    assert.equal(items[0].playback, null, "lists never carry playback");
  });

  it("replaces the class's earlier entry instead of duplicating it", () => {
    const first = withSavedProgress([], morning, { secondsWatched: 12 }, "2026-11-01T00:00:00Z");
    const again = withSavedProgress(first, first[0], { secondsWatched: 40 }, "2026-11-01T00:01:00Z");
    assert.equal(again.length, 1);
    assert.equal(again[0].progress?.secondsWatched, 40);
  });

  it("follows the server's rules: finished classes leave, a barely-started one never joins", () => {
    const done = withSavedProgress([older], older, { secondsWatched: 590, durationSeconds: 600 }, "2026-11-01T00:00:00Z");
    assert.deepEqual(done.map((item) => item.slug), [], "90% completes it");
    assert.deepEqual(withSavedProgress([], morning, { secondsWatched: 3 }, "2026-11-01T00:00:00Z"), []);
  });
});

describe("chapters", () => {
  const known = (slug: string) => ["tadasana", "adho-mukha-svanasana"].includes(slug);

  it("accepts an ordered list, or { chapters: [...] }, keeping optional pose slugs", () => {
    const list = [{ startSec: 0, title: "Arrive" }, { startSec: 95.5, title: "Down dog", poseSlug: "adho-mukha-svanasana" }];
    assert.deepEqual(parseChapters(list, { knownPose: known }), { ok: true, chapters: list });
    assert.deepEqual(parseChapters({ chapters: list }), { ok: true, chapters: list });
    assert.deepEqual(parseChapters([]), { ok: true, chapters: [] });
  });

  it("reports every problem with its chapter number", () => {
    const result = parseChapters([
      { startSec: 10, title: "B" },
      { startSec: 5, title: "A" },
      { startSec: -1, title: "" },
      { startSec: 20, title: "C", poseSlug: "not-a-pose" },
      { startSec: 30, title: "D", extra: true },
    ], { knownPose: known, durationSec: 25 });
    assert.equal(result.ok, false);
    const errors = (result as { errors: string[] }).errors.join("\n");
    assert.match(errors, /chapter 2: startSec must be after chapter 1's \(10\)/);
    assert.match(errors, /chapter 3 startSec: startSec cannot be negative/);
    assert.match(errors, /chapter 3 title: title is required/);
    assert.match(errors, /chapter 4: unknown poseSlug "not-a-pose"/);
    assert.match(errors, /chapter 5: Unrecognized key/);
    assert.equal(parseChapters("nope").ok, false);
    assert.match((parseChapters([{ startSec: 30, title: "Late" }], { durationSec: 25 }) as { errors: string[] }).errors[0], /after the video ends/);
  });

  it("stored chapters read defensively: bad JSON in a row reads as none", () => {
    assert.deepEqual(storedChapters(null), []);
    assert.deepEqual(storedChapters([{ startSec: "x" }]), []);
    assert.deepEqual(presentClass(row({ chapters: [{ startSec: 0, title: "Arrive" }] }), "free").chapters, [{ startSec: 0, title: "Arrive" }]);
    assert.deepEqual(presentClass(row({}), "free").chapters, [], "existing rows without the column");
  });

  it("finds the current chapter, including before the first and at exact boundaries", () => {
    const chapters = [{ startSec: 5, title: "A" }, { startSec: 60, title: "B" }, { startSec: 120, title: "C" }];
    assert.equal(currentChapterIndex(chapters, 0), -1);
    assert.equal(currentChapterIndex(chapters, 5), 0);
    assert.equal(currentChapterIndex(chapters, 59.9), 0);
    assert.equal(currentChapterIndex(chapters, 60), 1);
    assert.equal(currentChapterIndex(chapters, 9999), 2);
    assert.equal(currentChapterIndex(chapters, Number.NaN), -1);
    assert.equal(currentChapterIndex([], 10), -1);
  });

  it("maps to Mux Player chapters, each ending where the next begins", () => {
    assert.deepEqual(muxChapters([{ startSec: 0, title: "A" }, { startSec: 60, title: "B" }], 300), [
      { startTime: 0, endTime: 60, value: "A" }, { startTime: 60, endTime: 300, value: "B" },
    ]);
  });
});

describe("placeholder classes on Mux's public test clip", () => {
  // The clip is a Mux staff demo about provisioning, not yoga. Seeing it on a
  // "10-minute beginner yoga" page is what this pins against.
  const placeholder = () =>
    row({
      slug: "gentle-morning-wake-up",
      muxPlaybackId: MUX_PUBLIC_TEST_PLAYBACK_ID,
      thumbnailUrl: null,
      chapters: [{ startSec: 402, title: "Cat-Cow", poseSlug: "marjaryasana-bitilasana" }],
    } as Partial<ClassRecord>);

  it("never returns playback, for free or Plus viewers", () => {
    assert.equal(classPlayback(placeholder(), "free"), null);
    assert.equal(classPlayback(placeholder(), "plus"), null);
    assert.equal(isNotClassFootage(MUX_PUBLIC_TEST_PLAYBACK_ID), true);
    assert.equal(isNotClassFootage("pb-real"), false);
  });

  it("withholds the Mux poster and yoga chapters, and says it is not filmed", () => {
    const s = presentClass(placeholder(), "plus", null, undefined, { fillMissingMuxPoster: true });
    assert.equal(s.playback, null);
    assert.equal(s.thumbnailUrl, null);
    assert.deepEqual(s.chapters, []);
    assert.equal(s.noApprovedVideo, true);
  });

  it("rewrites the stale test-clip sentence in stored descriptions only", () => {
    const legacy = "Easy floor work. Placeholder class: the video is Mux's public test clip until this class is filmed.";
    const s = presentClass(row({ muxPlaybackId: MUX_PUBLIC_TEST_PLAYBACK_ID, description: legacy }), "free");
    assert.equal(s.description, "Easy floor work. Placeholder class: no approved class video is available yet.");
    assert.doesNotMatch(s.description, /Mux/);
    const own = presentClass(row({ description: "A filmed class with Mux-hosted video." }), "free");
    assert.equal(own.description, "A filmed class with Mux-hosted video.");
  });

  // Release blocker, not a guarantee: any other id still plays. Class rows have
  // no provenance or review fields yet, so this cannot prove rights or safety.
  it("still plays any other playback id (no review gate exists yet)", () => {
    const s = presentClass(row({ muxPlaybackId: "pb-real" }), "free");
    assert.equal(s.noApprovedVideo, false);
    assert.ok(s.playback);
  });
});
