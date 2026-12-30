import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cueAt, parseVtt } from "./vttCaptions.ts";

const SAMPLE = `WEBVTT

1
00:00:00.300 --> 00:00:10.452
Mountain Pose, or Tadasana, builds steady posture.

2
00:00:10.752 --> 00:00:16.608
Stand tall with feet hip-width apart.
`;

describe("vtt captions", () => {
  it("parses timed cues and returns the line at a seek point", () => {
    const cues = parseVtt(SAMPLE);
    assert.equal(cues.length, 2);
    assert.match(cueAt(cues, 0) ?? "", /Mountain Pose/);
    assert.match(cueAt(cues, 1) ?? "", /Mountain Pose/);
    assert.match(cueAt(cues, 12) ?? "", /hip-width/);
    assert.equal(cueAt(cues, 10.5), null);
  });
});
