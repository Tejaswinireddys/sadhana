import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import {
  AI_TRAINER_ASSET_VERSION,
  AI_TRAINER_LESSONS,
  AI_TRAINER_LESSON_SLUGS,
  AI_TRAINER_RELEASE_HOLD,
  TEACHABLE_AI_TRAINER_SLUGS,
  AI_TRAINER_PREVIEW_LABEL,
  AI_TRAINER_WINDOW,
  aiTrainerCoverageLine,
  aiTrainerLessonFor,
  aiTrainerWindowStyle,
  hasAiTrainerLesson,
  teachingVisual,
} from "./aiTrainerLessons.ts";
import { asanaBySlug } from "./content.ts";
import { hasMovementDemo } from "./poseDemoAvailability.ts";

describe("AI trainer lesson catalog", () => {
  it("ships exactly the three pilot poses", () => {
    assert.deepEqual([...AI_TRAINER_LESSON_SLUGS].sort(), [
      "adho-mukha-svanasana",
      "tadasana",
      "virabhadrasana-ii",
    ]);
  });

  it(`maps each lesson to cache-busted ${AI_TRAINER_ASSET_VERSION} portrait assets`, () => {
    assert.equal(AI_TRAINER_ASSET_VERSION, "v3");
    for (const slug of AI_TRAINER_LESSON_SLUGS) {
      const lesson = AI_TRAINER_LESSONS[slug]!;
      assert.ok(asanaBySlug(slug), `${slug} missing from catalog`);
      assert.equal(lesson.label, AI_TRAINER_PREVIEW_LABEL);
      assert.equal(lesson.width, 720);
      assert.equal(lesson.height, 1280);
      assert.match(
        lesson.mp4,
        new RegExp(`/videos/ai-trainer/${slug}-${AI_TRAINER_ASSET_VERSION}\\.mp4$`),
      );
      assert.match(
        lesson.captionsVtt,
        new RegExp(`/captions/ai-trainer/${slug}-${AI_TRAINER_ASSET_VERSION}\\.vtt$`),
      );
      assert.match(
        lesson.poster,
        new RegExp(`/videos/ai-trainer/${slug}-${AI_TRAINER_ASSET_VERSION}-poster\\.jpg$`),
      );
      assert.ok(existsSync(resolve(`client/public${lesson.mp4}`)), lesson.mp4);
      assert.ok(existsSync(resolve(`client/public${lesson.captionsVtt}`)), lesson.captionsVtt);
      assert.ok(existsSync(resolve(`client/public${lesson.poster}`)), lesson.poster);
      const vtt = readFileSync(resolve(`client/public${lesson.captionsVtt}`), "utf8");
      assert.match(vtt, /^WEBVTT/m);
      assert.doesNotMatch(vtt, /\d{2}:\d{2}:\d{2},\d{3}/, "WebVTT must use '.' not ',' in cues");
      // Pilot lessons must not silently become "reviewed movement demos".
      assert.equal(hasMovementDemo(slug), false);
    }
  });

  it("uses US spelling in the welcome coverage line", () => {
    const line = aiTrainerCoverageLine();
    assert.match(line, /labeled still/);
    assert.doesNotMatch(line, /labelled/);
    const help = readFileSync(resolve("client/src/pages/Help.tsx"), "utf8");
    const privacy = readFileSync(resolve("client/src/pages/Privacy.tsx"), "utf8");
    assert.match(help, /labeled illustration/);
    assert.match(privacy, /labeled ad/);
    assert.doesNotMatch(help, /labelled illustration/);
    assert.doesNotMatch(privacy, /labelled ad/);
  });

  it("exposes lookup helpers without inventing lessons", () => {
    // v3 clips are on release hold: shipped files, never taught.
    assert.equal(AI_TRAINER_RELEASE_HOLD.held, true);
    assert.equal(hasAiTrainerLesson("tadasana"), false);
    assert.equal(aiTrainerLessonFor("tadasana"), undefined);
    assert.equal(teachingVisual("tadasana", false), "still");
    assert.deepEqual(TEACHABLE_AI_TRAINER_SLUGS, []);
    assert.equal(teachingVisual("tadasana", true), "movement");
    assert.equal(teachingVisual("balasana", false), "still");
    assert.equal(hasAiTrainerLesson("balasana"), false);
    assert.equal(aiTrainerLessonFor("balasana"), undefined);
    assert.equal(Object.keys(AI_TRAINER_LESSONS).length, 3);
  });
});

describe("AI trainer practice window", () => {
  it("crops past the caption column so the pill and watermark stay out of frame", () => {
    const w = AI_TRAINER_WINDOW;
    assert.equal(w.frameWidth, 720);
    assert.equal(w.frameHeight, 1280);
    // The pill and SADHANA watermark live in the left column, left of x≈304.
    assert.ok(w.x >= 308, `window starts at ${w.x}, inside the caption column`);
    assert.ok(w.y >= 500, `window starts at y=${w.y}, on the pill row`);
    assert.ok(w.x + w.width <= w.frameWidth);
    assert.ok(w.y + w.height <= w.frameHeight);
    const style = aiTrainerWindowStyle();
    assert.equal(style.position, "absolute");
    assert.equal(style.objectFit, "fill");
    assert.ok(parseFloat(style.left) < 0);
    assert.ok(parseFloat(style.top) < 0);
    assert.ok(parseFloat(style.width) > 100);
    assert.ok(parseFloat(style.height) > 100);
  });
});

describe("AI trainer portrait player layout", () => {
  const player = readFileSync(resolve("client/src/components/AiTrainerLesson.tsx"), "utf8");
  const stage = readFileSync(resolve("client/src/components/PoseTrainerStage.tsx"), "utf8");
  const lessons = readFileSync(resolve("client/src/data/aiTrainerLessons.ts"), "utf8");
  const videoPlayer = readFileSync(resolve("client/src/components/VideoPlayer.tsx"), "utf8");

  it("crops the slide to the centered 16:9 trainer instead of letterboxing the beige", () => {
    assert.match(lessons, /AI_TRAINER_PORTRAIT_VIDEO =/);
    assert.match(lessons, /aspect-video/);
    assert.match(lessons, /object-cover object-center/);
    assert.doesNotMatch(lessons, /aspect-\[9\/16\]/);
    assert.match(player, /AI_TRAINER_PORTRAIT_VIDEO/);
    assert.match(player, /videoClassName=\{AI_TRAINER_PORTRAIT_VIDEO\}/);
    assert.match(player, /data-aspect="16\/9"/);
    assert.match(player, /data-fit="cover-center"/);
    assert.match(stage, /aiTrainerWindowStyle/);
    assert.match(stage, /data-fit="trainer-window"/);
    assert.doesNotMatch(stage, /AI_TRAINER_PRACTICE_VIDEO|object-cover object-center/);
    assert.match(videoPlayer, /videoClassName\?:/);
    assert.match(videoPlayer, /DEFAULT_VIDEO_CLASS = "aspect-video/);
  });
});

describe("service worker leaves progressive video on the network", () => {
  const sw = readFileSync(resolve("client/public/sw.js"), "utf8");

  it("bumps the cache version and skips Range / media streams", () => {
    assert.match(sw, /const VERSION = "v10"/);
    assert.match(sw, /skipWaiting/);
    assert.match(sw, /clients\.claim/);
    assert.match(sw, /cache\.match\(request\)/);
    assert.match(sw, /X-Sadhana-Shell/);
    assert.match(sw, /isWelcomeShell/);
    assert.match(sw, /isMediaStream/);
    assert.match(sw, /request\.headers\.has\("Range"\)/);
    assert.match(sw, /OFFLINE_CACHE/);
    assert.match(sw, /url\.pathname\.startsWith\("\/videos\/"\)/);
    // Must not treat mp4/webm as cache-first assets anymore.
    assert.doesNotMatch(
      sw,
      /isAsset[\s\S]*\/\\\.\([^)]*mp4[^)]*\)\$\//,
      "mp4 must not remain in the cache-first extension list",
    );
  });
});
