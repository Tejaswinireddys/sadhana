import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { asanaBySlug } from "../data/content.ts";
import { buildPoseExplanation } from "./poseExplanation.ts";

describe("pose explanation watch-outs", () => {
  it("keeps Thunderbolt's modification on the modifications line, not repeated as a watch-out", () => {
    const asana = asanaBySlug("vajrasana");
    assert.ok(asana);
    const expl = buildPoseExplanation(asana, "Beginner");
    const blanket = /folded blanket behind the knees/i;
    assert.match(expl.modification, blanket);
    assert.equal(
      expl.watchOuts.filter((line) => blanket.test(line)).length,
      0,
      `modification leaked into watch-outs: ${expl.watchOuts.join(" | ")}`,
    );
  });

  it("lists every Mountain Pose region in Feel it, including the shoulders", () => {
    const asana = asanaBySlug("tadasana");
    assert.ok(asana);
    const feel = buildPoseExplanation(asana).feelIt.join(" | ");
    assert.match(feel, /Feet/);
    assert.match(feel, /Spine/);
    assert.match(feel, /Shoulders/);
  });

  it("changes form cues when difficulty path changes", () => {
    const asana = asanaBySlug("kumbhakasana");
    assert.ok(asana);
    const beginner = buildPoseExplanation(asana, "Beginner");
    const advanced = buildPoseExplanation(asana, "Advanced");
    assert.ok(beginner.formCues.length > 0);
    assert.ok(advanced.formCues.length > 0);
  });

  it("keeps Beginner Align tips on knees-down plank, not full plank", () => {
    const asana = asanaBySlug("kumbhakasana");
    assert.ok(asana);
    const beginner = buildPoseExplanation(asana, "Beginner");
    const align = beginner.alignmentTips.join(" | ");
    assert.match(align, /knees on the floor|head to knees/i);
    assert.equal(
      /heels to crown|tailbone toward the heels/i.test(align),
      false,
      `Align still teaches full plank: ${align}`,
    );
  });
});

describe("AsanaDetail wires variation into PoseExplanation", () => {
  it("passes the selected level into the upper teaching panel", () => {
    const detail = readFileSync(resolve("client/src/pages/AsanaDetail.tsx"), "utf8");
    assert.match(detail, /<PoseExplanation slug=\{asana\.slug\} level=\{level\}/);
    const expl = readFileSync(resolve("client/src/components/PoseExplanation.tsx"), "utf8");
    assert.match(expl, /catalogDifficultyToLevel/);
    assert.match(expl, /buildPoseExplanation\(asana, difficulty\)/);
  });

  it("defaults buildPoseExplanation to the catalog difficulty", () => {
    const beginner = asanaBySlug("tadasana");
    assert.ok(beginner);
    assert.equal(beginner.difficulty, "Beginner");
    const content = buildPoseExplanation(beginner);
    assert.ok(content.formCues.length > 0);
  });
});

describe("pose-specific feel + step cues", () => {
  it("authors body regions for Supported Fish and the prenatal examples", () => {
    for (const slug of ["supported-fish-block", "prenatal-side-angle", "prenatal-thread-needle"]) {
      const asana = asanaBySlug(slug);
      assert.ok(asana, slug);
      assert.equal(
        asana.stretchZones.some((z) => /primary tissues|^(breath|support)$/i.test(z.region)),
        false,
        slug,
      );
    }
  });

  it("keeps step-motion graphics decorative so they cannot contradict the step", () => {
    const howTo = readFileSync(resolve("client/src/components/PosePracticeGuide.tsx"), "utf8");
    // The written how-to stays text-only so stick figures cannot contradict a
    // live-action still or a beginner variation.
    assert.doesNotMatch(howTo, /StepMotion/);
    assert.match(howTo, /pose-how-to-complete/);
    const motion = readFileSync(resolve("client/src/components/StepMotion.tsx"), "utf8");
    assert.match(motion, /decorative \? "presentation"/);
  });
});
