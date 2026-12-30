import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rememberScroll, restoreScroll, scrollToTop } from "./scrollRestoration.ts";

describe("scroll restoration", () => {
  it("stores a path offset and reports whether it could restore", () => {
    const scrolls: number[] = [];
    (globalThis as { window?: unknown }).window = {
      scrollY: 420,
      scrollTo: (_x: number, y: number) => {
        scrolls.push(y);
      },
    };
    rememberScroll("/asanas/tadasana", 420);
    assert.equal(restoreScroll("/asanas/tadasana"), true);
    assert.equal(restoreScroll("/asanas/vrksasana"), false);
    scrollToTop();
    assert.deepEqual(scrolls, [420, 0]);
  });
});
