import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ASANAS, asanaBySlug } from "../data/content.ts";
import { formatHoldLabel } from "./formatDuration.ts";
import { libraryHoldLabel, libraryHoldSeconds } from "./libraryHold.ts";
import { buildPoseLesson } from "./poseLesson.ts";
import { openingPoseLevel, writePoseLevel } from "./poseLevelPrefs.ts";

function withStorage(run: () => void) {
  const store = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  try {
    run();
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

describe("library card hold", () => {
  it("is the hold the pose page opens with, for every pose", () => {
    withStorage(() => {
      for (const asana of ASANAS) {
        const hold = asana.variations[openingPoseLevel(asana)].holdSeconds;
        const sides = /each side/i.test(asana.hold) ? "each" : "once";
        assert.equal(libraryHoldLabel(asana), formatHoldLabel(hold, sides), asana.slug);
      }
    });
  });

  it("follows a level chosen earlier, and names it when the badge does not", () => {
    withStorage(() => {
      const tree = asanaBySlug("vrksasana")!;
      assert.equal(libraryHoldLabel(tree), "Hold 20 sec each side");
      writePoseLevel("vrksasana", "advanced");
      assert.equal(libraryHoldLabel(tree), "Hold 45 sec each side · Advanced");
      const hold = buildPoseLesson({ slug: "vrksasana", level: "advanced" })!.segments.find(
        (s) => s.phase === "hold",
      )!;
      assert.ok(Math.abs(hold.durationSec - libraryHoldSeconds(tree)) < 0.2);
    });
  });
});
