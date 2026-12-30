import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { backOpensAtTop, holdScroll, rememberedScroll, rememberScroll, scrollToTop } from "./scrollRestoration.ts";

describe("scroll restoration", () => {
  it("stores a path offset and reports whether it has one", () => {
    const scrolls: number[] = [];
    (globalThis as { window?: unknown }).window = {
      scrollY: 420,
      scrollTo: (_x: number, y: number) => {
        scrolls.push(y);
      },
    };
    rememberScroll("/asanas/tadasana", 420);
    assert.equal(rememberedScroll("/asanas/tadasana"), 420);
    assert.equal(rememberedScroll("/asanas/vrksasana"), null);
    scrollToTop();
    assert.deepEqual(scrolls, [0]);
  });

  it("keeps trying while the page is too short, and stops when the practitioner scrolls", () => {
    const frames: (() => void)[] = [];
    const listeners = new Map<string, () => void>();
    let pageEnd = 300;
    const win = {
      scrollY: 0,
      scrollTo: (_x: number, y: number) => {
        win.scrollY = Math.min(y, pageEnd);
      },
      requestAnimationFrame: (fn: () => void) => frames.push(fn),
      cancelAnimationFrame: () => {
        frames.length = 0;
      },
      addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
      removeEventListener: (name: string) => listeners.delete(name),
    };
    (globalThis as { window?: unknown }).window = win;
    holdScroll(900);
    assert.equal(win.scrollY, 300);
    pageEnd = 2000; // the later rows load
    frames.shift()!();
    assert.equal(win.scrollY, 900);
    listeners.get("wheel")!();
    assert.equal(frames.length, 0);
    assert.equal(listeners.size, 0);
  });

  it("opens a pose at the top after the player, and keeps your place everywhere else", () => {
    assert.equal(backOpensAtTop("/guided", "/asanas/tadasana"), true);
    assert.equal(backOpensAtTop("/practice", "/asanas/tadasana"), true);
    assert.equal(backOpensAtTop("/asanas/tadasana", "/asanas"), false);
    assert.equal(backOpensAtTop("/guided", "/asanas"), false);
    assert.equal(backOpensAtTop("/asanas/vrksasana", "/asanas/tadasana"), false);
  });
});
