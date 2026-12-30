import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  hasPoseMediaVersionQuery,
  isPoseMediaPath,
  poseMediaCacheControl,
  poseMediaPathname,
  poseMediaVersionFor,
  withPoseMediaVersion,
  POSE_MEDIA_LONG_CACHE,
  POSE_MEDIA_REVALIDATE,
} from "./poseMediaVersion.ts";
import { POSE_MEDIA_VERSIONS } from "./poseMediaVersions.generated.ts";
import { LIVE_ACTION_POSE_SLUGS } from "../client/src/data/liveActionPoseMedia.ts";

const ROOT = path.resolve(process.cwd());

function fileForUrl(urlPath: string): string | null {
  if (urlPath.startsWith("/poses/")) return path.join(ROOT, "client/public", urlPath);
  if (urlPath.startsWith("/videos/poses/")) return path.join(ROOT, "client/public", urlPath);
  if (urlPath.startsWith("/captions/poses/")) return path.join(ROOT, "client/public", urlPath);
  if (urlPath.startsWith("/audio/")) return path.join(ROOT, "client/public/voice", urlPath.slice("/audio/".length));
  if (urlPath.startsWith("/voice/")) return path.join(ROOT, "client/public/voice", urlPath.slice("/voice/".length));
  return null;
}

describe("pose media cache versions", () => {
  it("recognises catalog pose media paths and ignores other assets", () => {
    assert.equal(isPoseMediaPath("/poses/tadasana.webp"), true);
    assert.equal(isPoseMediaPath("/poses/thumbs/tadasana.png"), true);
    assert.equal(isPoseMediaPath("/videos/poses/tadasana.mp4"), true);
    assert.equal(isPoseMediaPath("/captions/poses/tadasana.vtt"), true);
    assert.equal(isPoseMediaPath("/audio/pose-tadasana.mp3"), true);
    assert.equal(isPoseMediaPath("/voice/pose-tadasana.mp3"), true);
    assert.equal(isPoseMediaPath("/videos/kids/swan.mp4"), false);
    assert.equal(isPoseMediaPath("/kids/kids_swan.webp"), false);
  });

  it("versions a local pose URL with the file's content hash", () => {
    const versioned = withPoseMediaVersion("/poses/tadasana.webp");
    const hash = poseMediaVersionFor("/poses/tadasana.webp");
    assert.ok(hash);
    assert.equal(versioned, `/poses/tadasana.webp?v=${hash}`);
    assert.equal(withPoseMediaVersion(versioned), versioned);
    assert.equal(poseMediaPathname(versioned), "/poses/tadasana.webp");
    assert.equal(withPoseMediaVersion("https://cdn.example.com/stream.m3u8"), "https://cdn.example.com/stream.m3u8");
  });

  it("keeps a week-long cache only on versioned pose media URLs", () => {
    assert.equal(poseMediaCacheControl("/poses/tadasana.webp"), POSE_MEDIA_REVALIDATE);
    assert.equal(poseMediaCacheControl("/poses/tadasana.webp", "?v=abc"), POSE_MEDIA_LONG_CACHE);
    assert.equal(poseMediaCacheControl("/videos/poses/tadasana.mp4", "v=abc"), POSE_MEDIA_LONG_CACHE);
    assert.equal(poseMediaCacheControl("/audio/pose-tadasana.mp3"), POSE_MEDIA_REVALIDATE);
    assert.equal(hasPoseMediaVersionQuery("?v="), false);
    assert.equal(poseMediaCacheControl("/favicon.svg"), undefined);
  });

  it("matches the generated hash to the bytes on disk for live-action media", () => {
    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      for (const urlPath of [
        `/poses/${slug}.webp`,
        `/poses/${slug}.png`,
        `/poses/thumbs/${slug}.webp`,
        `/poses/thumbs/${slug}.png`,
        `/videos/poses/${slug}.mp4`,
        `/videos/poses/${slug}.webm`,
        `/captions/poses/${slug}.vtt`,
        `/audio/pose-${slug}.mp3`,
      ]) {
        const file = fileForUrl(urlPath);
        assert.ok(file, urlPath);
        const hash = createHash("sha256").update(readFileSync(file!)).digest("hex").slice(0, 12);
        assert.equal(POSE_MEDIA_VERSIONS[urlPath], hash, urlPath);
      }
    }
  });
});
