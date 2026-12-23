import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY_SPECS,
  inspectAsset,
  readPoseList,
  renderContactSheet,
  type PoseRecord,
  type ScanReport,
} from "./qaPoseMedia.ts";

const png = FAMILY_SPECS.find((spec) => spec.family === "catalog-png")!;
const walkthrough = FAMILY_SPECS.find((spec) => spec.family === "walkthrough-mp4")!;

describe("pose media QA flags", () => {
  it("flags a missing file, a 0-byte file, and a corrupt probe", () => {
    assert.deepEqual(inspectAsset({ spec: png, exists: false, bytes: 0, probe: null }), ["missing"]);
    assert.deepEqual(inspectAsset({ spec: png, exists: true, bytes: 0, probe: null }), ["0-byte"]);
    assert.match(
      inspectAsset({
        spec: png,
        exists: true,
        bytes: 1200,
        probe: { width: null, height: null, durationSeconds: null, error: "ffprobe could not read the file" },
      })[0] ?? "",
      /corrupt/,
    );
  });

  it("flags a short clip, an oversized file, and a mismatched still", () => {
    const short = inspectAsset({
      spec: walkthrough,
      exists: true,
      bytes: 2000,
      probe: { width: 1280, height: 720, durationSeconds: 1.4, error: null },
    });
    assert.ok(short.some((issue) => issue.includes("too short")));

    const large = inspectAsset({
      spec: walkthrough,
      exists: true,
      bytes: walkthrough.maxBytes + 1,
      probe: { width: 1280, height: 720, durationSeconds: 12, error: null },
    });
    assert.ok(large.some((issue) => issue.includes("too large")));

    const mismatched = inspectAsset({
      spec: png,
      exists: true,
      bytes: 4000,
      probe: { width: 900, height: 450, durationSeconds: null, error: null },
    });
    assert.ok(mismatched.some((issue) => issue.includes("resolution")));
    assert.ok(mismatched.some((issue) => issue.includes("aspect ratio")));
  });

  it("passes a catalog still and a walkthrough that match the player sizes", () => {
    assert.deepEqual(
      inspectAsset({
        spec: png,
        exists: true,
        bytes: 4000,
        probe: { width: 600, height: 1200, durationSeconds: null, error: null },
      }),
      [],
    );
    assert.deepEqual(
      inspectAsset({
        spec: walkthrough,
        exists: true,
        bytes: 1_700_000,
        probe: { width: 1280, height: 720, durationSeconds: 62.4, error: null },
      }),
      [],
    );
  });
});

describe("pose media QA contact sheet", () => {
  it("reads the pose list fields the sheet needs", () => {
    const poses = readPoseList(JSON.stringify([
      { id: "tadasana", slug: "tadasana", english: "Mountain Pose", sanskrit: "Tadasana", steps: ["Stand tall."] },
    ]));
    assert.equal(poses[0]?.english, "Mountain Pose");
  });

  it("renders every pose with names, a looping muted clip, steps, and an audit box", () => {
    const pose: PoseRecord = {
      id: "tadasana",
      slug: "tadasana",
      english: "Mountain Pose",
      sanskrit: "Tadasana",
      steps: ["Stand tall.", "Soften the face."],
    };
    const report: ScanReport = {
      generatedAt: "2026-12-23T00:00:00.000Z",
      poseCount: 1,
      failCount: 0,
      ffprobe: true,
      extras: [],
      poses: [{
        ...pose,
        technical: "PASS",
        issues: [],
        assets: [{
          family: "walkthrough-mp4",
          label: "Walkthrough MP4",
          kind: "video",
          relPath: "assets/gemini-videos/tadasana.mp4",
          exists: true,
          bytes: 1_700_000,
          width: 1280,
          height: 720,
          durationSeconds: 62.4,
          issues: [],
        }, {
          family: "catalog-png",
          label: "Catalog PNG",
          kind: "still",
          relPath: "client/public/poses/tadasana.png",
          exists: true,
          bytes: 4000,
          width: 600,
          height: 1200,
          durationSeconds: null,
          issues: [],
        }],
      }],
    };
    const html = renderContactSheet(report);
    assert.match(html, /Mountain Pose/);
    assert.match(html, /Tadasana/);
    assert.match(html, /tadasana/);
    assert.match(html, /Stand tall/);
    assert.match(html, /<video muted loop playsinline/);
    assert.match(html, /assets\/gemini-videos\/tadasana\.mp4/);
    assert.match(html, /value="PASS"/);
    assert.match(html, /value="FAIL"/);
    assert.match(html, /value="REGENERATE"/);
    assert.doesNotMatch(html, /<script>alert/);
  });

  it("escapes pose text before writing it into the sheet", () => {
    const html = renderContactSheet({
      generatedAt: "2026-12-23T00:00:00.000Z",
      poseCount: 1,
      failCount: 1,
      ffprobe: true,
      extras: [],
      poses: [{
        id: "x",
        slug: "x",
        english: "<b>Pose</b>",
        sanskrit: "X",
        steps: ["Keep <script> out"],
        technical: "FAIL",
        issues: ["Catalog PNG: missing"],
        assets: [],
      }],
    });
    assert.match(html, /&lt;b&gt;Pose&lt;\/b&gt;/);
    assert.match(html, /Keep &lt;script&gt; out/);
    assert.doesNotMatch(html, /<b>Pose<\/b>/);
  });
});
