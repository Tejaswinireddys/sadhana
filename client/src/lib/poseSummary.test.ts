import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { asanaBySlug } from "../data/content.ts";
import { poseSummaryForLevel } from "./poseSummary.ts";

describe("pose summary for the selected level", () => {
  it("does not tell Beginner Seated Forward Bend to fold over straight legs", () => {
    const asana = asanaBySlug("paschimottanasana")!;
    const beginner = poseSummaryForLevel(asana.slug, "beginner", asana.summary);
    assert.match(beginner, /bent knees/i);
    assert.doesNotMatch(beginner, /straight legs/i);
    assert.equal(poseSummaryForLevel(asana.slug, "advanced", asana.summary), asana.summary);
  });

  it("leaves other poses on the catalog summary", () => {
    const asana = asanaBySlug("tadasana")!;
    assert.equal(poseSummaryForLevel(asana.slug, "beginner", asana.summary), asana.summary);
  });
});
