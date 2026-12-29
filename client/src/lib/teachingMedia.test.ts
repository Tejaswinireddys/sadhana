/**
 * What the practitioner is shown while being taught a pose.
 *
 * The defect: the first instruction of "I'm tired" — Supported Child's Pose —
 * displayed someone sitting cross-legged in meditation. The generated clip for
 * a Restorative pose opens on sukhasana, and the guided player was playing
 * those clips as instruction.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { asanaBySlug } from "../data/content.ts";
import {
  blendedForeignShapes,
  hasMovementDemo,
  poseDemoAvailability,
  STATIC_REFERENCE_LABEL,
} from "../data/poseDemoAvailability.ts";
import { QUICK_SESSIONS } from "../data/quickSessions.ts";

describe("generated clips are not demonstrations", () => {
  it("names the foreign body the Supported Child's Pose clip would show", () => {
    const foreign = blendedForeignShapes(asanaBySlug("salamba-balasana")!);
    assert.deepEqual(foreign, ["sukhasana"]);
  });

  it("refuses to call any of them a movement demo", () => {
    for (const q of QUICK_SESSIONS) {
      for (const p of q.poses) {
        assert.equal(
          hasMovementDemo(p.slug),
          false,
          `${p.slug} claims a reviewed movement demo that does not exist`,
        );
        assert.equal(poseDemoAvailability(p.slug).kind, "static_reference", p.slug);
      }
    }
  });
});

describe("the teaching stage enforces that", () => {
  const src = readFileSync(resolve("client/src/components/PoseTrainerStage.tsx"), "utf8");

  it("only plays a clip when it is a reviewed movement demonstration or a full-sequence preview", () => {
    assert.match(src, /poseDemoAvailability\(slug\)\.kind === "movement"/);
    assert.match(src, /isFullSequencePose\(slug\)/);
    assert.match(
      src,
      /clipAllowed =\s*Boolean\(media\) && \(!isTeaching \|\| demoIsReviewedMovement \|\| fullSequence\)/,
    );
    assert.match(src, /wantPresentation =/);
    assert.match(src, /wantSyncedHowTo =/);
    assert.match(src, /fullSequencePracticeHold/);
  });

  it("treats the guided player as a teaching surface", () => {
    assert.match(src, /isTeaching = teaching \|\| variant === "practice"/);
    const player = readFileSync(resolve("client/src/pages/GuidedSession.tsx"), "utf8");
    assert.match(player, /variant="practice"/);
  });

  it("will not swap another pose's illustration into a step cue", () => {
    assert.match(src, /humanStepSlug\(slug, poseKey, stepPoseKey\) !== slug/);
    assert.match(src, /isTeaching && stepPoseIsForeign \? poseKey : stepPoseKey/);
  });

  it("plays the eight live-action 60s clips in the pose-page lesson", () => {
    const lesson = readFileSync(resolve("client/src/components/PoseLessonStage.tsx"), "utf8");
    assert.match(lesson, /isFullSequencePose\(demo\.slug\)/);
    assert.match(lesson, /pose-lesson-video-\$\{demo\.slug\}/);
    assert.match(lesson, /LIVE_ACTION_PREVIEW_LABEL/);
  });

  it("labels the still it falls back to", () => {
    assert.match(src, /STATIC_REFERENCE_LABEL/);
    assert.equal(
      STATIC_REFERENCE_LABEL,
      "Still image only. This is not a movement demonstration.",
    );
  });

  it("sequences own steps when teaching without a demo or AI preview", () => {
    assert.match(src, /TeachingStepSequence/);
    assert.match(src, /isTeaching && visual === "still"/);
  });
});

describe("the shared trainer fallback does not invent movement", () => {
  const src = readFileSync(resolve("client/src/components/HumanPoseTrainerMovie.tsx"), "utf8");
  it("uses a labelled reference without canvas warping or invented anatomical cues", () => {
    assert.match(src, /STATIC_REFERENCE_LABEL/);
    assert.match(src, /accurateImageAlt/);
    assert.match(src, /poseImageWithheld/);
    assert.doesNotMatch(src, /<canvas|requestAnimationFrame|resolveAnatomicalCallout|drawKinematicTrainer/);
  });
});

describe("guided PoseHumanStage shows the static-reference label once", () => {
  it("keeps the movie caption assistive-only when referenceNote is set", () => {
    const human = readFileSync(resolve("client/src/components/PoseHumanStage.tsx"), "utf8");
    assert.match(human, /captionMode=\{referenceNote \? "sr-only" : "visible"\}/);
  });

  it("does not paint a second copy of the still-image label", () => {
    const movie = readFileSync(resolve("client/src/components/HumanPoseTrainerMovie.tsx"), "utf8");
    assert.match(movie, /captionMode === "visible"/);
    assert.doesNotMatch(movie, /captionMode === "sr-only"\s*\?\s*"sr-only"/);
  });
});
