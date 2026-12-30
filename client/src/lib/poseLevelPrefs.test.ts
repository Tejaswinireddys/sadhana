import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { KEYS } from "./localPrefs.ts";
import { readPoseLevel, writePoseLevel } from "./poseLevelPrefs.ts";

const memory = new Map<string, string>();

describe("pose level persistence", () => {
  beforeEach(() => {
    memory.clear();
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      },
      clear: () => memory.clear(),
      key: () => null,
      length: 0,
    };
  });

  it("remembers the chosen path for one pose without changing another", () => {
    writePoseLevel("tadasana", "advanced");
    writePoseLevel("vrksasana", "beginner");
    assert.equal(readPoseLevel("tadasana"), "advanced");
    assert.equal(readPoseLevel("vrksasana"), "beginner");
    assert.equal(readPoseLevel("balasana"), null);
    assert.ok(memory.get(KEYS.poseLevels)?.includes("tadasana"));
  });
});
