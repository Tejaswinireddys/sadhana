import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LIVE_ACTION_POSE_SLUGS,
  LIVE_ACTION_PREVIEW_LABEL,
  isLiveActionPoseMedia,
  liveActionClipShouldLoop,
  isStarterFullSequencePose,
  STARTER_FULL_SEQUENCE_SLUGS,
  isFullSequencePose,
  FULL_SEQUENCE_POSE_SLUGS,
} from "./liveActionPoseMedia.ts";
import { hasMovementDemo, poseDemoAvailability } from "./poseDemoAvailability.ts";
import { REVIEWED_MOVEMENT_DEMOS } from "./poseDemoAvailability.ts";
import { asanaBySlug } from "./content.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function ffprobeDuration(file: string): number | null {
  try {
    const out = execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
      { encoding: "utf8" },
    ).trim();
    const duration = Number(out);
    return Number.isFinite(duration) ? duration : null;
  } catch {
    return null;
  }
}

function lastVttEndSeconds(vtt: string): number | null {
  const matches = [...vtt.matchAll(/-->\s*(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  const last = matches.at(-1);
  if (!last) return null;
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}

function ffprobeSize(file: string): { width: number; height: number } | null {
  try {
    const out = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "csv=p=0",
        file,
      ],
      { encoding: "utf8" },
    ).trim();
    const [width, height] = out.split(",").map(Number);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    return { width: width!, height: height! };
  } catch {
    return null;
  }
}

describe("live-action pose media", () => {
  it("lists the nine starter, featured and seated-forward-bend slugs", () => {
    assert.deepEqual([...LIVE_ACTION_POSE_SLUGS], [
      "tadasana",
      "uttanasana",
      "savasana",
      "urdhva-hastasana",
      "vrksasana",
      "virabhadrasana-ii",
      "balasana",
      "salamba-balasana",
      "paschimottanasana",
      "janu-sirsasana",
      "prasarita-padottanasana",
    ]);
    assert.equal(LIVE_ACTION_PREVIEW_LABEL, "AI-generated preview");
    assert.equal(isLiveActionPoseMedia("tadasana"), true);
    assert.equal(isLiveActionPoseMedia("adho-mukha-svanasana"), false);
  });

  it("does not treat the clips as reviewed movement demonstrations", () => {
    assert.deepEqual(REVIEWED_MOVEMENT_DEMOS, {});
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      assert.equal(hasMovementDemo(slug), false, slug);
      assert.equal(poseDemoAvailability(slug).kind, "static_reference", slug);
      assert.equal(liveActionClipShouldLoop(slug), false, slug);
    }
    assert.equal(liveActionClipShouldLoop("adho-mukha-svanasana"), true);
  });

  it("ships matching 9:16 video and stills for every live-action slug", () => {
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      for (const rel of [
        `client/public/videos/poses/${slug}.mp4`,
        `client/public/videos/poses/${slug}.webm`,
        `client/public/poses/${slug}.webp`,
        `client/public/poses/${slug}.png`,
      ]) {
        const file = path.join(ROOT, rel);
        assert.ok(existsSync(file) && statSync(file).size > 0, `${rel} missing`);
        const size = ffprobeSize(file);
        if (size) {
          assert.equal(size.width, 720, `${rel} width`);
          assert.equal(size.height, 1280, `${rel} height`);
        }
      }
    }
  });

  it("ships ~60s starter sequences with matching voiceovers and captions", () => {
    assert.deepEqual([...STARTER_FULL_SEQUENCE_SLUGS], ["tadasana", "uttanasana", "savasana"]);
    for (const slug of STARTER_FULL_SEQUENCE_SLUGS) {
      assert.equal(isStarterFullSequencePose(slug), true, slug);
    }
    assert.equal(isStarterFullSequencePose("vrksasana"), false);
  });

  it("ships ~60s live-action sequences with matching voiceovers and captions", () => {
    assert.deepEqual([...FULL_SEQUENCE_POSE_SLUGS], [...LIVE_ACTION_POSE_SLUGS]);
    for (const slug of FULL_SEQUENCE_POSE_SLUGS) {
      assert.equal(isFullSequencePose(slug), true, slug);
      assert.equal(hasMovementDemo(slug), false, slug);
      const mp4 = path.join(ROOT, `client/public/videos/poses/${slug}.mp4`);
      const webm = path.join(ROOT, `client/public/videos/poses/${slug}.webm`);
      const mp3 = path.join(ROOT, `client/public/voice/pose-${slug}.mp3`);
      const vttPath = path.join(ROOT, `client/public/captions/poses/${slug}.vtt`);
      const timingPath = path.join(ROOT, `client/public/voice/timings/${slug}.timing.json`);
      const videoDur = ffprobeDuration(mp4);
      const webmDur = ffprobeDuration(webm);
      const audioDur = ffprobeDuration(mp3);
      if (videoDur != null) assert.ok(videoDur >= 59 && videoDur <= 61, `${slug} video ${videoDur}`);
      if (webmDur != null) assert.ok(webmDur >= 59 && webmDur <= 61, `${slug} webm ${webmDur}`);
      if (audioDur != null) assert.ok(audioDur >= 57 && audioDur <= 61, `${slug} audio ${audioDur}`);
      const vtt = readFileSync(vttPath, "utf8");
      assert.match(vtt, /^WEBVTT/);
      const lastCue = lastVttEndSeconds(vtt);
      assert.ok(lastCue != null && lastCue > 50 && lastCue <= 60, `${slug} caption end ${lastCue}`);
      const timing = JSON.parse(readFileSync(timingPath, "utf8")) as {
        duration: number;
        steps: unknown[];
        cues: { t: number; text: string }[];
      };
      const catalogSteps = asanaBySlug(slug)?.steps.length ?? 0;
      assert.equal(timing.steps.length, catalogSteps, `${slug} catalog timing windows`);
      assert.equal(timing.cues.length, 8, `${slug} spoken cues`);
      assert.ok(timing.cues.every((cue) => cue.text.trim().length > 0), `${slug} cue text`);
      if (audioDur != null) {
        assert.ok(Math.abs(timing.duration - audioDur) < 0.05, `${slug} timing duration`);
      }
    }
    assert.equal(isFullSequencePose("adho-mukha-svanasana"), false);
  });
});
