/**
 * Rules every finished pose has to keep, at every level. A pose joins this list
 * by being added to `POSE_LEVEL_GUIDES`, so the next batch is covered for free.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { asanaBySlug } from "./content.ts";
import { POSE_LEVEL_GUIDES, authoredLessonSteps, guidedPoseLevel } from "./poseLevelGuides.ts";
import {
  LIVE_ACTION_CUES,
  LIVE_ACTION_STEP_CUES,
  guidedPictureTime,
  liveActionHoldFrame,
} from "./liveActionLessonCues.ts";
import { isFullSequencePose } from "./liveActionPoseMedia.ts";
import { NARRATION_STEP_MARKS } from "./narrationWindows.generated.ts";
import { POSE_STILL_FRAMES } from "./poseStillFrames.ts";
import {
  buildPoseLesson,
  holdRemainingAt,
  lessonVoiceTime,
  liveActionCaptionAt,
  liveActionMediaTime,
  mirrorCue,
  nextStepStart,
  segmentAt,
  stepBoundaries,
} from "../lib/poseLesson.ts";
import {
  buildPosePracticeGuide,
  linesAreNearDuplicates,
  poseEquipmentLines,
} from "../lib/posePracticeGuide.ts";
import { buildPoseExplanation, practiceHoldCues } from "../lib/poseExplanation.ts";
import { buildSessionPreflight } from "../lib/sessionPreflight.ts";
import { poseEquipment } from "../lib/sessionEquipment.ts";
import { formatHold } from "../lib/formatDuration.ts";

const LEVELS = ["beginner", "intermediate", "advanced"] as const;
const LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;
const SLUGS = Object.keys(POSE_LEVEL_GUIDES);

function each(run: (slug: string, level: (typeof LEVELS)[number]) => void) {
  for (const slug of SLUGS) for (const level of LEVELS) run(slug, level);
}
const pose = (slug: string) => asanaBySlug(slug)!;
const isEach = (slug: string) => /each side/i.test(pose(slug).hold);

describe("finished poses: hold time", () => {
  it("the lesson, its label and /guided all hold for the level's own time", () => {
    each((slug, level) => {
      const hold = pose(slug).variations[level].holdSeconds;
      const lesson = buildPoseLesson({ slug, level })!;
      const holds = lesson.segments.filter((s) => s.phase === "hold");
      assert.equal(holds.length, isEach(slug) ? 2 : 1, `${slug}/${level} sides`);
      for (const segment of holds) {
        assert.ok(
          Math.abs(segment.durationSec - hold) < 0.2,
          `${slug}/${level} says ${hold}s but holds ${segment.durationSec}s`,
        );
        assert.equal(holdRemainingAt(lesson, segment.startSec), hold);
      }
      const plain = hold < 60 ? `${hold}s` : formatHold(hold);
      assert.equal(lesson.durationLabel, `Hold about ${plain}${isEach(slug) ? " each side" : ""}`);
    });
  });

  it("the segments tile the lesson, so the timer reaches zero with the exit", () => {
    each((slug, level) => {
      const lesson = buildPoseLesson({ slug, level })!;
      let t = 0;
      for (const segment of lesson.segments) {
        assert.ok(Math.abs(segment.startSec - t) < 0.01, `${segment.id} starts at ${segment.startSec}, not ${t}`);
        t += segment.durationSec;
      }
      assert.ok(Math.abs(lesson.totalSec - t) < 0.01);
    });
  });
});

describe("finished poses: captions, voice and picture", () => {
  it("Next and Back always land on the caption for that step", () => {
    each((slug, level) => {
      if (!isFullSequencePose(slug)) return;
      const lesson = buildPoseLesson({ slug, level })!;
      const lines = LIVE_ACTION_CUES[slug]!.map((c) => c.text);
      let t = 0;
      for (let i = 0; i < stepBoundaries(lesson).length; i++) {
        const segment = segmentAt(lesson, t)!;
        const caption = liveActionCaptionAt(lesson, t + 0.05)!;
        if (segment.phase === "side_change") {
          assert.match(caption, /switch sides/i);
        } else {
          const map = LIVE_ACTION_STEP_CUES[slug]!;
          const numbers = segment.stepNumber ? map.steps[segment.stepNumber - 1]! : map.exit;
          const allowed = numbers.map((n) => lines[n - 1]!).map((x) => (segment.voiced ? x : mirrorCue(x)));
          assert.ok(allowed.includes(caption), `${slug}/${level} ${segment.id}: "${caption}"`);
        }
        t = nextStepStart(lesson, t);
      }
      assert.equal(t, lesson.totalSec);
    });
  });

  it("a hold longer than the clip rests in the pose, quietly, on the breathing line", () => {
    each((slug, level) => {
      if (!isFullSequencePose(slug)) return;
      const lesson = buildPoseLesson({ slug, level })!;
      const hold = lesson.segments.find((s) => s.phase === "hold")!;
      const late = hold.startSec + hold.durationSec - 0.1;
      const exitStart = LIVE_ACTION_CUES[slug]![LIVE_ACTION_STEP_CUES[slug]!.exit[0]! - 1]!.start;
      assert.ok(liveActionMediaTime(lesson, late) < exitStart, `${slug} is already coming out`);
      if (hold.durationSec > 16) {
        assert.equal(lessonVoiceTime(lesson, late), null, `${slug}/${level} voice ran into the exit`);
        assert.equal(liveActionCaptionAt(lesson, late), LIVE_ACTION_CUES[slug]![4]!.text);
      }
    });
  });

  it("an illustrated pose speaks the sentence of the step on screen", () => {
    each((slug, level) => {
      if (isFullSequencePose(slug)) return;
      const lesson = buildPoseLesson({ slug, level })!;
      const marks = NARRATION_STEP_MARKS[slug]!;
      assert.equal(marks.length, lesson.steps.length + 1, `${slug}/${level} has a step with no sentence`);
      const switchAt = lesson.segments.find((s) => s.phase === "side_change")?.startSec ?? Infinity;
      for (const segment of lesson.segments) {
        const at = lessonVoiceTime(lesson, segment.startSec);
        const teaching = segment.stepNumber != null && segment.startSec < switchAt;
        assert.equal(at, teaching ? marks[segment.stepNumber! - 1]! : null, segment.id);
        if (teaching) {
          assert.ok(
            segment.durationSec >= marks[segment.stepNumber!]! - marks[segment.stepNumber! - 1]! - 0.01,
            `${segment.id} cuts its sentence off`,
          );
        }
      }
    });
  });

  it("/guided shows the finished pose while the hold timer runs, with or without the voice", () => {
    for (const slug of SLUGS.filter(isFullSequencePose)) {
      const common = { slug, stepIndex: 3, stepProgress: 1 };
      for (const recorded of [true, false]) {
        const at = guidedPictureTime({ ...common, phase: "hold", recorded, narrationTime: 57 });
        assert.equal(at, liveActionHoldFrame(slug));
        assert.ok(at > LIVE_ACTION_CUES[slug]![4]!.start && at < LIVE_ACTION_CUES[slug]![6]!.start);
      }
      assert.equal(guidedPictureTime({ ...common, phase: "instruction", recorded: true, narrationTime: 31 }), 31);
      const silentLast = guidedPictureTime({ ...common, phase: "instruction", recorded: false, narrationTime: 11 });
      assert.ok(silentLast >= LIVE_ACTION_CUES[slug]![4]!.start, `${slug} is still on its introduction`);
    }
  });
});

describe("finished poses: words", () => {
  it("each phase holds only its own kind of instruction", () => {
    each((slug, level) => {
      const guide = POSE_LEVEL_GUIDES[slug]!.levels[level];
      for (const line of [...guide.setup, ...guide.enter, guide.hold, ...guide.align]) {
        assert.doesNotMatch(
          line,
          /switch sides|other side|come out|to release|easier option|to exit/i,
          `${slug}/${level}: "${line}"`,
        );
      }
      assert.ok(guide.setup.length >= 2 && guide.align.length >= 2 && guide.modify.length >= 1);
    });
  });

  it("nothing on the page is said twice", () => {
    each((slug, level) => {
      const guide = buildPosePracticeGuide(pose(slug), level);
      const cues = buildPoseExplanation(pose(slug), LABEL[level]).formCues;
      const lines = [...guide.phases.flatMap((p) => p.lines), ...cues];
      lines.forEach((a, i) => {
        for (const b of lines.slice(i + 1)) {
          assert.ok(!linesAreNearDuplicates(a, b), `${slug}/${level}:\n  ${a}\n  ${b}`);
        }
      });
    });
  });

  it("the lesson steps are the how-to's own lines, in order", () => {
    each((slug, level) => {
      const steps = authoredLessonSteps(slug, level)!;
      const lines = buildPosePracticeGuide(pose(slug), level).phases.flatMap((p) => p.lines);
      let from = -1;
      for (const step of steps) {
        const at = lines.indexOf(step);
        assert.ok(at > from, `${slug}/${level} lost "${step}"`);
        from = at;
      }
      assert.deepEqual(buildPoseLesson({ slug, level })!.steps.map((s) => s.text), steps);
    });
  });

  it("no level asks for more and less of the same thing", () => {
    each((slug, level) => {
      const taught = authoredLessonSteps(slug, level)!.join(" ");
      if (/straightening your legs|legs straight/i.test(taught)) assert.doesNotMatch(taught, /knees bent|bend your knees/i);
      if (/partway/i.test(taught)) assert.doesNotMatch(taught, /parallel to the floor/i);
      if (/toes of the lifted foot/i.test(taught)) assert.doesNotMatch(taught, /inner (left )?thigh|calf/i);
    });
  });

  it("the second side is mirrored and quiet, never a repeat of the first", () => {
    for (const slug of SLUGS.filter(isEach)) {
      for (const level of LEVELS) {
        const { segments } = buildPoseLesson({ slug, level })!;
        const at = segments.findIndex((s) => s.phase === "side_change");
        const [first, second] = [segments.slice(0, at), segments.slice(at + 1)];
        assert.equal(first.length, second.length);
        second.forEach((segment, i) => {
          assert.equal(segment.cue, mirrorCue(first[i]!.cue));
          assert.equal(segment.voiced, false);
          assert.notEqual(segment.side, first[i]!.side);
        });
      }
    }
  });

  it("the exit line never disagrees with a breath line under it", () => {
    each((slug, level) => {
      for (const segment of buildPoseLesson({ slug, level })!.segments) {
        if (/inhale|exhale|breath/i.test(segment.cue)) {
          assert.ok(!/inhale|exhale/i.test(segment.breathCue ?? ""), `${segment.id}: ${segment.breathCue}`);
        }
      }
    });
  });
});

describe("finished poses: the page and /guided agree", () => {
  it("on props, difficulty, holds and cautions", () => {
    each((slug, level) => {
      const asana = pose(slug);
      const holdSeconds = asana.variations[level].holdSeconds;
      const preflight = buildSessionPreflight({ poses: [{ ...asana, holdSeconds }], level });
      const page = poseEquipmentLines(asana, level).join(" ");
      if (preflight.equipmentSentence) {
        assert.ok(page.includes(`You'll need ${preflight.equipmentSentence}.`), `${slug}/${level}: ${page}`);
      } else {
        assert.doesNotMatch(page, /You'll need/);
      }
      assert.equal(preflight.difficulty.level, LABEL[level]);
      assert.doesNotMatch(preflight.intensity.reason, /\b1 of 1\b|\b0 restful\b/);
      assert.deepEqual(practiceHoldCues(asana, LABEL[level]).slice(0, 1), [
        POSE_LEVEL_GUIDES[slug]!.levels[level].hold,
      ]);
    });
  });

  it("every prop the level names is in its equipment list", () => {
    each((slug, level) => {
      const listed = poseEquipment(pose(slug), level);
      const ids = new Set([...listed.required.flatMap((c) => c.options), ...listed.optional]);
      for (const prop of pose(slug).variations[level].props.filter((p) => p !== "none")) {
        assert.ok(ids.has(prop as never), `${slug}/${level} names a ${prop} the preflight leaves out`);
      }
    });
  });

  it("a session with no chosen level teaches the version in the picture", () => {
    for (const slug of SLUGS) {
      const taught = guidedPoseLevel(slug, null)!;
      assert.equal(POSE_LEVEL_GUIDES[slug]!.levels[taught].pictureDiffers, null, `${slug}/${taught}`);
      assert.equal(guidedPoseLevel(slug, "advanced"), "advanced");
    }
    assert.equal(guidedPoseLevel("trikonasana", null), null);
  });

  it("says plainly when a level differs from the picture", () => {
    each((slug, level) => {
      const note = buildPoseLesson({ slug, level })!.variationVisualMismatch;
      const differs = POSE_LEVEL_GUIDES[slug]!.levels[level].pictureDiffers;
      const always = POSE_LEVEL_GUIDES[slug]!.pictureNote;
      assert.equal(Boolean(note), Boolean(differs || always));
      if (always) assert.ok(note!.includes(always));
      if (differs) assert.match(note!, new RegExp(`not the ${level} variation`));
    });
  });
});

describe("cropped stills", () => {
  it("only trims blank paper, and never most of the drawing's figure area", () => {
    for (const [slug, frame] of Object.entries(POSE_STILL_FRAMES)) {
      assert.ok(asanaBySlug(slug), slug);
      assert.ok(frame.top >= 0 && frame.bottom <= 1 && frame.bottom - frame.top >= 0.25, slug);
    }
  });
});
