import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const RELOADED_AT_KEY = "sadhana.staleBuildReload";
/** One reload per minute at most: a file that is really missing must not loop. */
const RELOAD_COOLDOWN_MS = 60_000;

export type StaleBuildEnv = {
  online: boolean;
  now: number;
  read: () => string | null;
  write: (value: string) => void;
  reload: () => void;
};

function browserEnv(): StaleBuildEnv {
  return {
    online: navigator.onLine !== false,
    now: Date.now(),
    read: () => sessionStorage.getItem(RELOADED_AT_KEY),
    write: (value) => sessionStorage.setItem(RELOADED_AT_KEY, value),
    reload: () => window.location.reload(),
  };
}

/**
 * Load a page's code, and recover when a deploy has replaced it.
 *
 * Every build renames its page files. A tab that was open across a deploy
 * still asks for the old names, gets a 404, and used to land on "Something
 * went wrong" for every page it had not visited yet. That is how searching for
 * "Standing Forward Fold" crashed. The address has already changed by then, so
 * reloading once fetches the new build and opens the page that was asked for.
 */
export async function loadPage<T>(
  loader: () => Promise<T>,
  env: () => StaleBuildEnv = browserEnv,
): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    let reloading = false;
    try {
      const { online, now, read, write, reload } = env();
      const last = Number(read() ?? 0);
      if (online && !(now - last < RELOAD_COOLDOWN_MS)) {
        // Written first: if storage is blocked we must not reload unguarded.
        write(String(now));
        reload();
        reloading = true;
      }
    } catch {
      /* no storage: fall through to the error screen */
    }
    // Hold the loading state until the reload takes over.
    if (reloading) return new Promise<T>(() => undefined);
    throw error;
  }
}

/** `React.lazy` for a route, with {@link loadPage}'s recovery. */
export function lazyPage<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() => loadPage(loader));
}
