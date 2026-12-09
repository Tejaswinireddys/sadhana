import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ASANAS, asanaBySlug } from "./content.ts";
import { POSE_IMAGE_ALT } from "./poseImageAlts.ts";
import {
  POSE_IMAGE_MISMATCHES,
  accurateImageAlt,
  missingIllustrationManifest,
  poseImageCaveat,
  poseImageIsAccurate,
  poseImageWithheld,
  withheldImageLabel,
} from "./poseImageAccuracy.ts";

/**
 * The reported defect: Supported Child's Pose showed an unsupported forward
 * fold while its instructions describe a torso resting on a bolster.
 */
describe("illustrations that disagree with their instructions", () => {
  it("reports zero mismatches after replacing salamba-balasana and chair-viparita-karani", () => {
    assert.deepEqual(Object.keys(POSE_IMAGE_MISMATCHES), []);
    assert.equal(poseImageWithheld("salamba-balasana"), false);
    assert.equal(poseImageWithheld("chair-viparita-karani"), false);
  });

  it("keeps stored alts accurate for all poses", () => {
    const salamba = POSE_IMAGE_ALT["salamba-balasana"]!;
    assert.match(salamba, /bolster/);
    assert.equal(accurateImageAlt("salamba-balasana", salamba), salamba);
    const savasana = POSE_IMAGE_ALT["savasana"]!;
    assert.equal(accurateImageAlt("savasana", savasana), savasana);
    assert.equal(poseImageCaveat("salamba-balasana"), null);
    assert.equal(poseImageCaveat("savasana"), null);
    assert.equal(withheldImageLabel("chair-viparita-karani", "Legs on a Chair"), "Legs on a Chair");
  });

  it("keeps the withheld-image gate wired everywhere a pose renders", () => {
    assert.equal(poseImageWithheld("savasana"), false);
    // Every raw pose <img> in the app is gated, and the shared components too.
    const files = [
      "components/PoseImage.tsx",
      "components/PoseHumanStage.tsx",
      "components/AppLayout.tsx",
      "components/Onboarding.tsx",
      "components/DailyProgram.tsx",
      "pages/StartQuiz.tsx",
      "pages/Pathways.tsx",
      "pages/Builder.tsx",
      "pages/PathwayDetail.tsx",
      "pages/GuidedSession.tsx",
    ];
    for (const f of files) {
      const src = readFileSync(resolve("client/src", f), "utf8");
      const imgs = (src.match(/poses\/\$\{[\w.]+\}\.png/g) ?? []).length;
      const gates = (src.match(/poseImageWithheld\(/g) ?? []).length;
      assert.ok(gates >= Math.min(1, imgs), `${f}: ${imgs} pose <img> but ${gates} withheld gates`);
      if (f.startsWith("pages/") || f.includes("AppLayout") || f.includes("Onboarding") || f.includes("DailyProgram")) {
        assert.ok(gates >= imgs, `${f}: every pose <img> is gated`);
      }
    }
    // Marketing pages go through poseImageMismatch → WithheldPoseImage, not
    // poseImageWithheld(), so pin that path separately.
    const marketing = readFileSync(resolve("client/src/components/MarketingPoseImage.tsx"), "utf8");
    assert.match(marketing, /poseImageMismatch\(/);
    assert.match(marketing, /WithheldPoseImage/);
  });

  it("treats every pose as reviewed and accurate", () => {
    const flagged = ASANAS.filter((a) => !poseImageIsAccurate(a.slug));
    assert.equal(flagged.length, 0);
    assert.equal(poseImageIsAccurate("salamba-matsyasana"), true);
    assert.equal(poseImageIsAccurate("salamba-balasana"), true);
    assert.equal(poseImageIsAccurate("chair-viparita-karani"), true);
  });

  it("reports zero unresolved assets in missingIllustrationManifest", () => {
    const manifest = missingIllustrationManifest();
    assert.equal(manifest.length, 0);
  });

  it("is surfaced before the practice and while teaching", () => {
    const preflight = readFileSync(
      resolve("client/src/components/SessionPreflightCard.tsx"),
      "utf8",
    );
    assert.match(preflight, /data-testid="preflight-image-caveats"/);
    const stage = readFileSync(resolve("client/src/components/PoseTrainerStage.tsx"), "utf8");
    assert.match(stage, /poseImageCaveat\(slug\)/);
    const image = readFileSync(resolve("client/src/components/PoseImage.tsx"), "utf8");
    assert.match(image, /accurateImageAlt\(/);
  });
});
