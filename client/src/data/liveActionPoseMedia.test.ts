import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LIVE_ACTION_POSE_SLUGS,
  LIVE_ACTION_PREVIEW_LABEL,
  isLiveActionPoseMedia,
  liveActionClipShouldLoop,
} from "./liveActionPoseMedia.ts";
import { hasMovementDemo, poseDemoAvailability } from "./poseDemoAvailability.ts";
import { REVIEWED_MOVEMENT_DEMOS } from "./poseDemoAvailability.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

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
  it("lists the eight starter and featured slugs", () => {
    assert.deepEqual([...LIVE_ACTION_POSE_SLUGS], [
      "tadasana",
      "uttanasana",
      "savasana",
      "urdhva-hastasana",
      "vrksasana",
      "virabhadrasana-ii",
      "balasana",
      "salamba-balasana",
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
});
