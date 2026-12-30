/**
 * SPA navigations kept the previous page's scroll offset, so opening a related
 * pose landed at the bottom. Browser Back should still restore the prior spot.
 */

const positions = new Map<string, number>();

export function rememberScroll(path: string, y = window.scrollY): void {
  positions.set(path, y);
}

export function restoreScroll(path: string): boolean {
  const y = positions.get(path);
  if (y == null) return false;
  window.scrollTo(0, y);
  return true;
}

export function scrollToTop(): void {
  window.scrollTo(0, 0);
}
