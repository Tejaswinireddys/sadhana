import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAiTrainerLesson } from "./aiTrainerLessons";
import { hasMovementDemo } from "./poseDemoAvailability";
import { asanaBySlug } from "./content";
import { studioPoseDrafts as studioPoseDemos } from "./studioPoseDrafts";
import { studioPoseDemos as available, featuredStudioSlugs } from "./studioPoseDemos";

test("unreviewed studio exports stay out of production and the public directory", () => {
  assert.equal(available.size, 0);
  assert.deepEqual(featuredStudioSlugs, []);
  assert.equal(existsSync("client/public/videos/studio"), false);
});

test("the first five studio poses have distinct tutorials, separate from timed instruction", () => {
  const batch = ["tadasana", "vrksasana", "virabhadrasana-ii", "virabhadrasana-i", "trikonasana"];
  for (const slug of batch) assert.ok(studioPoseDemos.has(slug), slug);
  const videoIds = new Set<string>();
  for (const [slug, demo] of studioPoseDemos) {
    assert.ok(asanaBySlug(slug), slug);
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

test("Mountain Pose captions follow all four guided breaths", () => {
  const demo = studioPoseDemos.get("tadasana");
  assert.ok(demo);
  assert.equal(demo.seconds, 60);
  assert.equal(demo.instructor, "AI-generated instructor");
  const captions = readFileSync(`media${demo.captions}`, "utf8");
  const changes = [...captions.matchAll(/^00:00:(\d+)\.000 --> [^\n]+\n(Inhale|Exhale)\./gm)];
  assert.deepEqual(changes.map(([, start, phase]) => [Number(start), phase]),
    Array.from({ length: 8 }, (_, index) => [20 + 4 * index, index % 2 ? "Exhale" : "Inhale"]));
});

test("Tree Pose has three guided breaths during each 30-second hold", () => {
  const demo = studioPoseDemos.get("vrksasana");
  assert.ok(demo?.portrait);
  assert.equal(demo.seconds, 110);
  const captions = readFileSync(`media${demo.captions}`, "utf8");
  const phases = [...captions.matchAll(/^00:(\d+):(\d+)\.000 --> [^\n]+\n(Inhale|Exhale)\./gm)];
  assert.deepEqual(phases.map(([, min, sec, phase]) => [60 * Number(min) + Number(sec), phase]),
    [20, 70].flatMap((start) => Array.from({ length: 6 }, (_, i) => [start + 5 * i, i % 2 ? "Exhale" : "Inhale"])));
});
