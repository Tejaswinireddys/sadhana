import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { MEDIA_PROVENANCE_LEDGER } from "./mediaProvenanceLedger";

const ROOT = process.cwd();

describe("media provenance ledger", () => {
  it("clears nothing for public release and claims no filmed person", () => {
    // If you are here to flip one of these, a named person must have reviewed
    // the rights for that family first — record who and when in the doc.
    for (const f of MEDIA_PROVENANCE_LEDGER) {
      assert.equal(f.clearedForPublicRelease, false, f.id);
      assert.equal(f.depictsFilmedPerson, false, f.id);
      assert.ok(f.openIssues.length > 0, `${f.id} has no open issues listed`);
    }
  });

  it("points at directories that exist", () => {
    for (const f of MEDIA_PROVENANCE_LEDGER) {
      for (const p of f.paths) {
        if (p.startsWith("(")) continue;
        const dir = p.split(/[{*]/)[0]!.replace(/\/[^/]*$/, "/");
        assert.ok(existsSync(resolve(ROOT, dir)), `${f.id}: ${dir} does not exist`);
      }
    }
  });

  it("covers every top-level video folder that ships", () => {
    const shipped = readdirSync(resolve(ROOT, "client/public/videos"), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => `client/public/videos/${e.name}/`);
    const listed = MEDIA_PROVENANCE_LEDGER.flatMap((f) => f.paths).join("\n");
    for (const dir of shipped) assert.ok(listed.includes(dir), `${dir} has no ledger row`);
  });

  it("records the removed in-frame AI disclosure on the v3 trainer clips", () => {
    const v3 = MEDIA_PROVENANCE_LEDGER.find((f) => f.id === "ai-trainer-v3");
    assert.ok(v3?.openIssues.some((i) => /disclosure is gone/.test(i)));
  });
});
