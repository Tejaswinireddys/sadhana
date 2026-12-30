import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseVtt, cueAtHoldingGaps } from "../lib/vttCaptions.ts";
import {
  buildPoseLesson,
  liveActionCaptionsForSegment,
  segmentAt,
} from "../lib/poseLesson.ts";
import { LIVE_ACTION_POSE_SLUGS } from "./liveActionPoseMedia.ts";
import { LIVE_ACTION_CUES, LIVE_ACTION_STEP_CUES } from "./liveActionLessonCues.ts";

describe("live-action lesson captions", () => {
  it("stores the inspected VTT text for every live-action pose", () => {
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      const parsed = parseVtt(readFileSync(`client/public/captions/poses/${slug}.vtt`, "utf8"));
      assert.deepEqual(
        LIVE_ACTION_CUES[slug]?.map((cue) => cue.text),
        parsed.map((cue) => cue.text),
        `${slug} cue map drifted from the VTT`,
      );
    }
  });

  it("shows a caption that belongs to the step on screen", () => {
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      const lesson = buildPoseLesson({ slug, level: "beginner" })!;
      const map = LIVE_ACTION_STEP_CUES[slug]!;
      assert.ok(map.steps.length >= 4, `${slug} step map`);
      const switchAt = lesson.segments.find((segment) => segment.phase === "side_change");
      for (const segment of lesson.segments) {
        const allowed = liveActionCaptionsForSegment(slug, segment);
        assert.ok(allowed.length > 0, `${slug} ${segment.id} has no mapped cues`);
        if (switchAt && segment.startSec >= switchAt.startSec) {
          assert.equal(allowed[0], segment.cue);
          continue;
        }
        const atStart = cueAtHoldingGaps(
          LIVE_ACTION_CUES[slug]!.map((cue) => ({ ...cue })),
          Math.min(segment.startSec + 0.05, segment.startSec + segment.durationSec - 0.05),
        );
        assert.ok(
          atStart && allowed.includes(atStart),
          `${slug} ${segment.phase} step ${segment.stepNumber} showed "${atStart}"`,
        );
        const mid = segmentAt(lesson, segment.startSec + segment.durationSec / 2);
        assert.equal(mid?.id, segment.id);
      }
    }
  });

  it("puts Mountain Step 2 on the move-in line, not the setup line", () => {
    const lesson = buildPoseLesson({ slug: "tadasana", level: "beginner" })!;
    const step2 = lesson.segments.find((segment) => segment.stepNumber === 2)!;
    const caption = cueAtHoldingGaps(LIVE_ACTION_CUES.tadasana!, step2.startSec + 0.05);
    assert.match(caption ?? "", /thighs|tailbone/i);
    assert.doesNotMatch(caption ?? "", /hip-width/i);
  });
});
