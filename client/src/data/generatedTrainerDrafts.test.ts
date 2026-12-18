import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  GENERATED_TRAINER_DRAFTS,
  draftIsPublishable,
  releaseBlockers,
} from "./generatedTrainerDrafts";
import { INSTRUCTOR_CLIP_MANIFEST, isMovementDemonstration } from "./instructorMediaManifest";

describe("generated trainer drafts — kept out of the app", () => {
  it("no draft is publishable or counts as a movement demonstration", () => {
    for (const d of GENERATED_TRAINER_DRAFTS) {
      assert.equal(isMovementDemonstration(d.clip), false, d.clip.clipId);
      assert.equal(draftIsPublishable(d), false, d.clip.clipId);
      assert.ok(releaseBlockers(d).length > 0, `${d.clip.clipId} lists no blockers`);
    }
  });

  it("no draft reaches the player's manifest", () => {
    const ids = new Set(INSTRUCTOR_CLIP_MANIFEST.map((c) => c.clipId));
    for (const d of GENERATED_TRAINER_DRAFTS) assert.ok(!ids.has(d.clip.clipId), d.clip.clipId);
  });

  it("no draft carries a playable source", () => {
    for (const d of GENERATED_TRAINER_DRAFTS) {
      const { hls, mp4, webm } = d.clip.sources;
      assert.equal(hls ?? mp4 ?? webm ?? null, null, d.clip.clipId);
    }
  });

  it("the draft files are not in the repository's public media", () => {
    const pub = resolve(process.cwd(), "client", "public");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(resolve(dir, e.name)) : [e.name],
      );
    const names = new Set(walk(pub));
    for (const d of GENERATED_TRAINER_DRAFTS) {
      assert.ok(!names.has(d.intake.localFile), `${d.intake.localFile} was copied into client/public`);
    }
  });

  it("every draft records provenance, keeps the watermark, and is unreviewed", () => {
    for (const d of GENERATED_TRAINER_DRAFTS) {
      const ai = d.clip.provenance.aiGeneration;
      assert.ok(ai, d.clip.clipId);
      assert.equal(ai.visibleWatermarkRetained, true);
      assert.equal(ai.syntheticPerformer, true);
      assert.ok(ai.termsReferences.length > 0);
      assert.doesNotMatch(ai.accountHolder, /@/, "account holder must be a role, not an email");
      assert.equal(d.clip.review.stage, "draft");
      assert.equal(d.clip.review.reviewer, null);
      assert.equal(d.intake.rightsClearedBy, null);
    }
  });

  it("names the instructor review and rights clearance as blockers", () => {
    for (const d of GENERATED_TRAINER_DRAFTS) {
      const b = releaseBlockers(d).join("\n");
      assert.match(b, /qualified yoga teacher/);
      assert.match(b, /Rights for distribution not cleared/);
      assert.match(b, /Missing phase coverage/);
    }
  });
});
