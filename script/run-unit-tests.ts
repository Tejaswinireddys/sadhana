/**
 * `npm test`: runs every unit test found by `findUnitTests` through tsx's
 * node:test runner, or only the files given (`npm test -- shared/x.test.ts`).
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { findUnitTests, REPO_ROOT } from "./unitTestFiles.ts";

const requested = process.argv.slice(2);
const files = requested.length > 0 ? requested : findUnitTests();

if (files.length === 0) {
  console.error("run-unit-tests: no *.test.ts files found");
  process.exit(1);
}

const tsxCli = createRequire(import.meta.url).resolve("tsx/cli");
const result = spawnSync(process.execPath, [tsxCli, "--test", ...files], {
  cwd: REPO_ROOT,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
