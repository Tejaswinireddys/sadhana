import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ASANAS, asanaBySlug } from "../data/content.ts";
import { POSE_PRACTICE_GUIDES } from "../data/posePracticeGuides.ts";
import { LIVE_ACTION_POSE_SLUGS } from "../data/liveActionPoseMedia.ts";
import { classifyBenefit } from "./benefitClaims.ts";
import { buildPosePracticeGuide } from "./posePracticeGuide.ts";

const PHASES = ["setup", "enter", "align", "modify", "exit"] as const;

describe("pose practice guide", () => {
  it("gives every catalog pose a why, a when, and all five how-to phases", () => {
    for (const asana of ASANAS) {
      const guide = buildPosePracticeGuide(asana);
      assert.ok(guide.why.length >= 40, `${asana.slug} why is too short`);
      assert.ok(guide.when.length >= 1, `${asana.slug} missing when-to-use`);
      assert.deepEqual(
        guide.phases.map((phase) => phase.id),
        [...PHASES],
        asana.slug,
      );
      for (const phase of guide.phases) {
        assert.ok(phase.lines.length >= 1, `${asana.slug} ${phase.id} is empty`);
        for (const line of phase.lines) {
          assert.ok(line.trim().length >= 8, `${asana.slug} ${phase.id} has a stub line`);
        }
      }
    }
  });

  it("gives other poses a why that names everyday use, not only the short summary", () => {
    const dog = asanaBySlug("adho-mukha-svanasana");
    assert.ok(dog);
    const why = buildPosePracticeGuide(dog).why;
    assert.match(why, /warm-up/i);
    assert.ok(why.length > dog.summary.length);
    assert.equal(classifyBenefit(why).risk, "sensation");
  });

  it("authors extra detail for the eight starter and featured poses", () => {
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      const copy = POSE_PRACTICE_GUIDES[slug];
      assert.ok(copy, slug);
      assert.ok(copy.why.length >= 80, `${slug} why should explain purpose and use`);
      assert.ok(copy.setup.length >= 2, slug);
      assert.ok(copy.align.length >= 2, slug);
      assert.equal(classifyBenefit(copy.why).risk, "sensation", `${slug} why adds a clinical claim`);
    }
  });

  it("keeps Warrior II beginner entry on the smaller knee bend", () => {
    const asana = asanaBySlug("virabhadrasana-ii");
    assert.ok(asana);
    const beginner = buildPosePracticeGuide(asana, "beginner");
    const enter = beginner.phases.find((phase) => phase.id === "enter")!.lines.join(" ");
    assert.match(enter, /partway/i);
    assert.doesNotMatch(enter, /toward 90°/);
    const setup = beginner.phases.find((phase) => phase.id === "setup")!.lines.join(" ");
    assert.doesNotMatch(setup, /feet wide/i);
  });

  it("does not tell beginner Tree to put the foot on the thigh", () => {
    const asana = asanaBySlug("vrksasana");
    assert.ok(asana);
    const beginner = buildPosePracticeGuide(asana, "beginner");
    const enter = beginner.phases.find((phase) => phase.id === "enter")!.lines.join(" ");
    const align = beginner.phases.find((phase) => phase.id === "align")!.lines.join(" ");
    assert.match(enter, /kickstand|toes of the lifted foot/i);
    assert.doesNotMatch(align, /inner thigh/i);
  });

  it("uses the lesson exit cue so Corpse Pose does not stand up in one jump", () => {
    const asana = asanaBySlug("savasana");
    assert.ok(asana);
    const exit = buildPosePracticeGuide(asana).phases.find((phase) => phase.id === "exit")!.lines[0]!;
    assert.match(exit, /roll gently onto your side/i);
  });

  it("does not contradict Mountain Pose beginner setup or bury the exit cue", () => {
    const asana = asanaBySlug("tadasana");
    assert.ok(asana);
    const beginner = buildPosePracticeGuide(asana, "beginner");
    const setup = beginner.phases.find((phase) => phase.id === "setup")!.lines.join(" ");
    const align = beginner.phases.find((phase) => phase.id === "align")!.lines.join(" ");
    const exit = beginner.phases.find((phase) => phase.id === "exit")!.lines.join(" ");
    assert.match(setup, /hip-width|wall/i);
    assert.doesNotMatch(setup, /feet together or hip-width/i);
    const enter = beginner.phases.find((phase) => phase.id === "enter")!.lines.join(" ");
    assert.doesNotMatch(enter, /feet together or hip-width/i);
    assert.doesNotMatch(enter, /hip-width/i);
    assert.doesNotMatch(align, /walk away/i);
    assert.doesNotMatch(align, /hip-width|wall/i);
    assert.match(exit, /soften (the|your) knees|walk away|neutral|move out/i);
    const blob = beginner.phases.flatMap((phase) => phase.lines).join(" | ").toLowerCase();
    const wallHits = blob.split("wall").length - 1;
    assert.ok(wallHits <= 2, `wall repeated too often: ${blob}`);
    const hipHits = blob.split("hip-width").length - 1;
    assert.ok(hipHits <= 1, `hip-width repeated too often: ${blob}`);
  });

  it("lowers the arms to leave Upward Salute instead of standing up from standing", () => {
    const asana = asanaBySlug("urdhva-hastasana");
    assert.ok(asana);
    const exit = buildPosePracticeGuide(asana).phases.find((phase) => phase.id === "exit")!.lines[0]!;
    assert.match(exit, /lower both arms/i);
    assert.doesNotMatch(exit, /come up to stand/i);
  });
});
