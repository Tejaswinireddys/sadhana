/**
 * Which files `npm test` runs.
 *
 * `npm test` used to be a hand-maintained list of every `*.test.ts`, so a new
 * test nobody added to package.json never ran, locally or in CI, and the suite
 * still looked green. Node 20 (the CI version) cannot expand glob patterns given
 * to `node --test`, so discovery lives here, the same on every OS. Tests can
 * import this to assert they are actually run.
 */
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Not unit tests (e2e = Playwright) or not source (deps, build output, media). */
export const SKIPPED_DIRS: ReadonlySet<string> = new Set([
  ".git",
  "node_modules",
  "dist",
  "e2e",
  "test-results",
  "playwright-report",
  ".data",
  ".qa",
  ".venv-tts",
  "public",
  "assets",
]);

/** Repo-relative, forward-slash, sorted paths of every unit test file. */
export function findUnitTests(root: string = REPO_ROOT): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory()) {
        return SKIPPED_DIRS.has(entry.name) ? [] : walk(join(dir, entry.name));
      }
      return entry.isFile() && entry.name.endsWith(".test.ts")
        ? [relative(root, join(dir, entry.name)).split(sep).join("/")]
        : [];
    });
  return walk(root).sort();
}
