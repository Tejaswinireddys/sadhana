import assert from "node:assert/strict";
import { test } from "node:test";
import { studioCaptionFailures, studioCaptionsPass } from "./studioVideoAcceptance";

const PASSING_MOUNTAIN_CAPTIONS = `WEBVTT

00:00:00.000 --> 00:00:08.000
Stand with feet together or hip-width apart, weight even across both feet.

00:00:08.000 --> 00:00:16.000
Engage the thighs and lengthen the tailbone down.

00:00:16.000 --> 00:00:24.000
Arms relaxed alongside the body, palms facing forward.

00:00:24.000 --> 00:00:32.000
Crown reaches upward. Soften the face and breathe steadily.
`;

test("Mountain Pose captions pass only when they stay inside the catalog cues", () => {
  assert.equal(studioCaptionsPass("tadasana", PASSING_MOUNTAIN_CAPTIONS), true);
  assert.deepEqual(studioCaptionFailures("tadasana", PASSING_MOUNTAIN_CAPTIONS), []);
});

test("invented Mountain Pose cues fail the caption gate", () => {
  const failures = studioCaptionFailures(
    "tadasana",
    `${PASSING_MOUNTAIN_CAPTIONS}\nExhale. Then rest one hand on your chest.\n`,
  );
  assert.ok(failures.some((line) => /hand on your chest/i.test(line)));
});
