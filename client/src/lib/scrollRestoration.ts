/**
 * SPA navigations kept the previous page's scroll offset, so opening a related
 * pose landed at the bottom. Browser Back should still restore the prior spot.
 */

const positions = new Map<string, number>();

export function rememberScroll(path: string, y = window.scrollY): void {
  positions.set(path, y);
}

/** Where this path was last scrolled to, or null if it has not been left yet. */
export function rememberedScroll(path: string): number | null {
  return positions.get(path) ?? null;
}

let wentBack = false;
let leavingY: number | null = null;

/**
 * Note browser Back and Forward. Call before the router mounts: it renders the
 * next page inside its own popstate listener, so a listener added later learned
 * of a Back only after the page had been treated as a fresh visit, and then
 * wrongly restored the scroll of the next link that was clicked.
 */
export function watchBackNavigation(): void {
  window.addEventListener("popstate", () => {
    wentBack = true;
    leavingY = window.scrollY;
  });
  // The router announces its own navigations with this event.
  window.addEventListener("pushState", () => {
    wentBack = false;
    leavingY = window.scrollY;
  });
}

/**
 * Where the page being left was scrolled to. Read before the next page renders:
 * a shorter page clamps the offset, so reading it afterwards stored the wrong
 * place.
 */
export function takeLeavingScroll(): number {
  const y = leavingY ?? window.scrollY;
  leavingY = null;
  return y;
}

/** True once per Back or Forward. */
export function takeBackNavigation(): boolean {
  const back = wentBack;
  wentBack = false;
  return back;
}

/** Full-screen players. Leaving one starts the page behind it afresh. */
const PLAYER_PATHS = new Set(["/guided", "/practice"]);

/**
 * Where a browser Back should land. Going back to a list keeps your place in
 * it. Coming back to a pose from the player opens at the top, where the picture
 * and the level are, instead of half way down the page you left.
 */
export function backOpensAtTop(from: string, to: string): boolean {
  return PLAYER_PATHS.has(from) && to.startsWith("/asanas/");
}

/**
 * Go to an offset and keep it while the page settles. After Back the browser
 * restores its own remembered offset a moment later, which undid a single
 * scroll to the top; and a long list is short until its later rows load, which
 * clamped a single scroll back into it. Stops as soon as the practitioner
 * scrolls. Returns a cleanup.
 */
export function holdScroll(y: number, settleMs = 600, giveUpMs = 4000): () => void {
  const userInput = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  let frame = 0;
  const started = performance.now();
  let reachedAt: number | null = null;
  const stop = () => {
    window.cancelAnimationFrame(frame);
    userInput.forEach((name) => window.removeEventListener(name, stop));
  };
  const keep = () => {
    const now = performance.now();
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    if (reachedAt == null && Math.abs(window.scrollY - y) <= 1) reachedAt = now;
    const done = reachedAt == null ? now - started > giveUpMs : now - reachedAt > settleMs;
    if (!done) frame = window.requestAnimationFrame(keep);
    else stop();
  };
  userInput.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  keep();
  return stop;
}

export function scrollToTop(): void {
  window.scrollTo(0, 0);
}
