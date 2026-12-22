import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAiTrainerLesson } from "./aiTrainerLessons";
import { hasMovementDemo } from "./poseDemoAvailability";
import { asanaBySlug } from "./content";
import { studioPoseDemos, featuredStudioSlugs } from "./studioPoseDemos";

test("only non-3D standalone previews are available outside the public bundle", () => {
  assert.equal(studioPoseDemos.size, 1);
  assert.deepEqual(featuredStudioSlugs, ["tadasana"]);
  assert.equal(existsSync("client/public/videos/studio"), false);
});

test("studio pose previews have distinct tutorials without 3D models, separate from timed instruction", () => {
  assert.ok(studioPoseDemos.has("tadasana"));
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
    videoIds.add(demo.mp4);
  }
  assert.equal(videoIds.size, studioPoseDemos.size);
});

test("Mountain Pose captions follow all four guided breaths without stepping-back errors", () => {
  const demo = studioPoseDemos.get("tadasana");
  assert.ok(demo);
  assert.equal(demo.seconds, 60);
  assert.equal(demo.instructor, "AI-generated instructor");
  const captions = readFileSync(`media${demo.captions}`, "utf8");
  assert.equal(/step one foot back/i.test(captions), false);
  const changes = [...captions.matchAll(/^00:00:(\d+)\.000 --> [^\n]+\n(Inhale|Exhale)\./gm)];
  assert.deepEqual(changes.map(([, start, phase]) => [Number(start), phase]),
    Array.from({ length: 8 }, (_, index) => [20 + 4 * index, index % 2 ? "Exhale" : "Inhale"]));
});
