import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FINISHED_POSE_SLUGS, inspectPose, scanPoseCatalog } from "./poseCatalogQa.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("pose catalog QA", () => {
  it("passes every check on the eleven finished poses", () => {
    const issues = FINISHED_POSE_SLUGS.flatMap((slug) => inspectPose(ROOT, slug));
    assert.deepEqual(
      issues,
      [],
      issues.map((issue) => `${issue.slug} [${issue.check}]: ${issue.detail}`).join("\n"),
    );
  });

  it("reports, and does not fail, the same checks on the wider catalog", () => {
    const report = scanPoseCatalog(ROOT);
    assert.equal(report.finished.length, 0);
    assert.ok(Array.isArray(report.rest));
  });
});
