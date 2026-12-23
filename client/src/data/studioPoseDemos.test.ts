import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAiTrainerLesson } from "./aiTrainerLessons";
import { hasMovementDemo } from "./poseDemoAvailability";
import { asanaBySlug } from "./content";
import { studioPoseDemos, featuredStudioSlugs } from "./studioPoseDemos";
import {
  MOUNTAIN_POSE_VIDEO_ACCEPTANCE,
  studioCaptionFailures,
  studioCaptionsPass,
} from "@shared/studioVideoAcceptance";

test("incorrect Mountain Pose v5 stays unpublished until a corrected export passes review", () => {
  assert.equal(studioPoseDemos.size, 0);
  assert.deepEqual(featuredStudioSlugs, []);
  assert.equal(studioPoseDemos.has("tadasana"), false);
  assert.equal(existsSync("client/public/videos/studio"), false);
  assert.equal(existsSync("media/videos/studio/tadasana-v5.mp4"), true);
});

test("studio pose previews have distinct tutorials without 3D models, separate from timed instruction", () => {
  const videoIds = new Set<string>();
  for (const [slug, demo] of studioPoseDemos) {
    assert.ok(asanaBySlug(slug), slug);
    assert.equal(/\b3d\b/i.test(demo.instructor), false, `${slug} must not use a 3D pose`);
    for (const url of [demo.mp4, demo.captions, demo.poster, ...Object.values(demo.portrait ?? {})]) {
      assert.ok(url.startsWith("/videos/studio/"));
      assert.ok(existsSync(`media${url}`), url);
    }
    assert.ok(demo.seconds > 0);
    assert.equal(hasAiTrainerLesson(slug), false, slug);
    assert.equal(hasMovementDemo(slug), false, slug);
    const captions = readFileSync(`media${demo.captions}`, "utf8");
    assert.equal(studioCaptionsPass(slug, captions), true, studioCaptionFailures(slug, captions).join("; "));
    videoIds.add(demo.mp4);
  }
  assert.equal(videoIds.size, studioPoseDemos.size);
});

test("Mountain Pose v5 captions fail the locked catalog gate", () => {
  const captions = readFileSync("media/videos/studio/tadasana-v5.vtt", "utf8");
  const failures = studioCaptionFailures("tadasana", captions);
  assert.ok(failures.length > 0);
  assert.ok(failures.some((line) => /hand on your chest/i.test(line)));
  assert.ok(failures.some((line) => /float your arms/i.test(line)));
  assert.ok(failures.some((line) => /open your arms/i.test(line)));
  assert.equal(studioCaptionsPass("tadasana", captions), false);
  assert.deepEqual(
    MOUNTAIN_POSE_VIDEO_ACCEPTANCE.catalogCues,
    asanaBySlug("tadasana")!.steps.map((step) => step.text),
  );
});
