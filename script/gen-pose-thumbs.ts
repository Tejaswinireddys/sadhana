/**
 * gen-pose-thumbs — pre-scaled row thumbnails for the pose catalog.
 *
 * Why: every list in the app (Home, Search, Trainer results, Warm-up) renders a
 * 600x1200 source into a ~64px box. That ships ~200KB–1MB per row to draw a few
 * thousand pixels, and a pale full-body watercolour shrunk that far is close to
 * invisible. This produces a tight crop around the figure at 2x display size.
 *
 * Outputs both PNG (fallback) and WebP (preferred via <picture>) under
 * client/public/poses/thumbs/. The app treats these as OPTIONAL and **opt-in**:
 * `PoseImage thumb` only requests /poses/thumbs/<slug>.{webp,png} for slugs
 * listed in client/src/data/poseThumbsReady.generated.ts, which this script
 * writes. You can ship without running it; you just don't get the win.
 *
 * Usage:
 *   npx tsx script/gen-pose-thumbs.ts
 *   # or: npm run gen:pose-thumbs
 */
import { readdir, mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { supineThumb, THUMB_INSET_PX } from "../client/src/lib/poseThumbFrame.ts";
import { isLiveActionPoseMedia } from "../client/src/data/liveActionPoseMedia.ts";

const SRC_DIR = path.resolve("client/public/poses");
const OUT_DIR = path.join(SRC_DIR, "thumbs");
/** The app gates thumb requests on this list — see PoseImage. */
const READY_FILE = path.resolve("client/src/data/poseThumbsReady.generated.ts");
/** 2x the largest thumbnail box in the UI (80px), for crisp HiDPI rendering. */
const SIZE = 160;
/** Trim threshold — how far from the corner pixel colour still counts as background. */
const TRIM_THRESHOLD = 12;
const INSET = THUMB_INSET_PX;

async function needsRegen(src: string, out: string): Promise<boolean> {
  if (process.env.SADHANA_THUMB_FORCE === "1") return true;
  try {
    const [s, o] = await Promise.all([stat(src), stat(out)]);
    return o.mtimeMs < s.mtimeMs;
  } catch {
    return true;
  }
}

/**
 * The paper behind each figure is a warm cream, not pure white, so a tight
 * trim left a light rectangle inside circular and dark-mode thumbs.
 * Flood-fill that paper from the edges and leave the figure opaque.
 */
async function knockOutPaper(pipeline: import("sharp").Sharp): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const at = (x: number, y: number) => (y * width + x) * 4;
  const corner = (x: number, y: number) => {
    const i = at(x, y);
    return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
  };
  const samples = [corner(1, 1), corner(width - 2, 1), corner(1, height - 2), corner(width - 2, height - 2)];
  const bg = [0, 1, 2].map((c) => Math.round(samples.reduce((sum, px) => sum + (px[c] ?? 0), 0) / samples.length));
  const paper = (i: number) => {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const d = Math.max(Math.abs(r - (bg[0] ?? 0)), Math.abs(g - (bg[1] ?? 0)), Math.abs(b - (bg[2] ?? 0)));
    // The paper is a warm cream (chroma ~45), not a near-gray. Skin and
    // clothing sit well above this; a tighter cap left the whole sheet opaque.
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    return d <= 40 && chroma < 58;
  };
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (seen[p]) return;
    const i = p * 4;
    if ((data[i + 3] ?? 0) < 8 || !paper(i)) return;
    seen[p] = 1;
    data[i + 3] = 0;
    queue.push(p);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (queue.length) {
    const p = queue.pop() as number;
    const x = p % width;
    const y = (p / width) | 0;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function main() {
  let sharp: typeof import("sharp");
  try {
    sharp = (await import("sharp")).default as unknown as typeof import("sharp");
  } catch {
    console.error("sharp is not installed. Run: npm install");
    process.exit(1);
  }

  await mkdir(OUT_DIR, { recursive: true });
  const files = (await readdir(SRC_DIR)).filter(
    (f) => f.endsWith(".png") && !f.startsWith("_"),
  );

  let written = 0;
  let skipped = 0;
  for (const file of files) {
    const slug = file.replace(/\.png$/, "");
    const src = path.join(SRC_DIR, file);
    const outPng = path.join(OUT_DIR, `${slug}.png`);
    const outWebp = path.join(OUT_DIR, `${slug}.webp`);

    // Idempotent: skip when both thumbs are newer than the source.
    const regenPng = await needsRegen(src, outPng);
    const regenWebp = await needsRegen(src, outWebp);
    if (!regenPng && !regenWebp) {
      skipped++;
      continue;
    }

    // One decode + trim + resize, then encode both formats so PNG and WebP
    // stay pixel-aligned (same crop). WebP is what <picture> prefers.
    //
    // Inset after the trim: a figure that touches the square gets its crown,
    // feet, or fingertips clipped by the card's rounded overflow. Savasana is
    // drawn head-up, which at this size is indistinguishable from standing,
    // so that one is turned to lie across the frame first.
    const inner = SIZE - INSET * 2;
    let opened = sharp(src);
    // Photographic stills already fill a studio frame. Paper knockout and the
    // savasana rotate are for cream-paper drawings; applying them here eats
    // the room or stands Corpse Pose back up.
    const photographic = isLiveActionPoseMedia(slug);
    if (!photographic && supineThumb(slug)) opened = opened.rotate(-90);
    if (photographic && slug === "savasana") {
      // The studio still is 9:16 with the body in the lower half. Containing
      // the full frame in a square makes Corpse Pose read as a standing strip.
      const meta = await sharp(src).metadata();
      const width = meta.width ?? 720;
      const height = meta.height ?? 1280;
      const side = Math.min(width, height);
      opened = sharp(src).extract({
        left: 0,
        top: Math.max(0, height - side),
        width: side,
        height: side,
      });
    }
    const knocked = photographic ? await opened.png().toBuffer() : await knockOutPaper(opened);
    let pipeline = sharp(knocked);
    if (!photographic) {
      // Crop the empty margin so the figure fills the box instead of floating
      // in whitespace. This is what makes a 64px thumbnail readable.
      pipeline = pipeline.trim({ threshold: TRIM_THRESHOLD });
    }
    pipeline = pipeline
      .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({
        top: INSET,
        bottom: INSET,
        left: INSET,
        right: INSET,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });

    if (regenPng) {
      await pipeline
        .clone()
        .png(photographic ? { compressionLevel: 9 } : { compressionLevel: 9, palette: true })
        .toFile(outPng);
    }
    if (regenWebp) {
      await pipeline
        .clone()
        .webp({ quality: 72, alphaQuality: 80, effort: 4 })
        .toFile(outWebp);
    }
    written++;
  }

  // The app only requests a thumb that appears in this list, so regenerating
  // it is what actually switches the optimisation on. Require both formats so
  // <picture> never 404s the preferred WebP source for a "ready" slug.
  const onDisk = new Set(await readdir(OUT_DIR));
  const ready = [...onDisk]
    .filter((f) => f.endsWith(".png") && !f.startsWith("_"))
    .map((f) => f.replace(/\.png$/, ""))
    .filter((slug) => onDisk.has(`${slug}.webp`))
    .sort();
  await writeFile(
    READY_FILE,
    `/**\n * AUTO-GENERATED by script/gen-pose-thumbs.ts — do not edit by hand.\n * Re-run: npx tsx script/gen-pose-thumbs.ts\n */\nexport const POSE_THUMBS_READY_LIST: string[] = [\n${ready
      .map((s) => `  ${JSON.stringify(s)},`)
      .join("\n")}\n];\n`,
    "utf8",
  );

  console.log(
    `pose thumbs: ${written} written, ${skipped} up to date, ${ready.length} listed ready, into ${OUT_DIR}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
