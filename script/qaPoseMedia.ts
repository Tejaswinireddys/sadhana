/**
 * Scan catalog pose media with ffprobe and write a visual QA contact sheet.
 *
 * Compared with data/poses.json, each pose is expected to ship:
 *   client/public/poses/{slug}.png and .webp
 *   client/public/videos/poses/{slug}.mp4 and .webm
 *   assets/gemini-videos/{slug}.mp4 and .jpg
 *
 * A pose fails when a required file is missing, empty, or unreadable; when a
 * clip is shorter than 2 seconds; when a file is over its mobile size budget;
 * or when width, height, or aspect ratio differs from the rest of that family.
 * The contact sheet is for a person to mark PASS / FAIL / REGENERATE. Technical
 * flags do not replace that visual check.
 */
import { execFile } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const MIN_CLIP_SECONDS = 2;

export type MediaKind = "still" | "video";

export type MediaFamily =
  | "catalog-png"
  | "catalog-webp"
  | "decorative-mp4"
  | "decorative-webm"
  | "walkthrough-mp4"
  | "walkthrough-jpg";

export interface PoseRecord {
  id: string;
  slug: string;
  english: string;
  sanskrit: string;
  steps: string[];
}

export interface FamilySpec {
  family: MediaFamily;
  kind: MediaKind;
  label: string;
  relPath: (slug: string) => string;
  maxBytes: number;
}

export interface ProbeResult {
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  error: string | null;
}

export interface AssetReport {
  family: MediaFamily;
  label: string;
  kind: MediaKind;
  relPath: string;
  exists: boolean;
  bytes: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  issues: string[];
}

export interface PoseReport {
  id: string;
  slug: string;
  english: string;
  sanskrit: string;
  steps: string[];
  assets: AssetReport[];
  issues: string[];
  technical: "PASS" | "FAIL";
}

export interface ScanReport {
  generatedAt: string;
  poseCount: number;
  failCount: number;
  ffprobe: boolean;
  poses: PoseReport[];
  extras: string[];
}

/** Documented player sizes. A file that disagrees will crop or letterbox. */
export const FAMILY_SPECS: readonly FamilySpec[] = [
  {
    family: "catalog-png",
    kind: "still",
    label: "Catalog PNG",
    relPath: (slug) => `client/public/poses/${slug}.png`,
    maxBytes: 1_500_000,
  },
  {
    family: "catalog-webp",
    kind: "still",
    label: "Catalog WebP",
    relPath: (slug) => `client/public/poses/${slug}.webp`,
    maxBytes: 200_000,
  },
  {
    family: "decorative-mp4",
    kind: "video",
    label: "Decorative MP4",
    relPath: (slug) => `client/public/videos/poses/${slug}.mp4`,
    maxBytes: 1_500_000,
  },
  {
    family: "decorative-webm",
    kind: "video",
    label: "Decorative WebM",
    relPath: (slug) => `client/public/videos/poses/${slug}.webm`,
    maxBytes: 1_000_000,
  },
  {
    family: "walkthrough-mp4",
    kind: "video",
    label: "Walkthrough MP4",
    relPath: (slug) => `assets/gemini-videos/${slug}.mp4`,
    maxBytes: 4_000_000,
  },
  {
    family: "walkthrough-jpg",
    kind: "still",
    label: "Walkthrough poster",
    relPath: (slug) => `assets/gemini-videos/${slug}.jpg`,
    maxBytes: 200_000,
  },
];

const EXPECTED_SIZE: Record<MediaFamily, { width: number; height: number }> = {
  "catalog-png": { width: 600, height: 1200 },
  "catalog-webp": { width: 600, height: 1200 },
  "decorative-mp4": { width: 1080, height: 1920 },
  "decorative-webm": { width: 1080, height: 1920 },
  "walkthrough-mp4": { width: 1280, height: 720 },
  "walkthrough-jpg": { width: 1280, height: 720 },
};

export function aspectRatio(width: number, height: number): number {
  return width / height;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Live-action replacements are 720×1280; the rest of each family stays put. */
const LIVE_ACTION_POSE_SLUGS = new Set([
  "tadasana",
  "uttanasana",
  "savasana",
  "urdhva-hastasana",
  "vrksasana",
  "virabhadrasana-ii",
  "balasana",
  "salamba-balasana",
  "paschimottanasana",
  "janu-sirsasana",
  "prasarita-padottanasana",
]);

function expectedSizeFor(
  family: MediaFamily,
  slug?: string,
): { width: number; height: number } {
  if (
    slug &&
    LIVE_ACTION_POSE_SLUGS.has(slug) &&
    (family === "catalog-png" ||
      family === "catalog-webp" ||
      family === "decorative-mp4" ||
      family === "decorative-webm")
  ) {
    return { width: 720, height: 1280 };
  }
  return EXPECTED_SIZE[family];
}

export function inspectAsset(input: {
  spec: FamilySpec;
  exists: boolean;
  bytes: number;
  probe: ProbeResult | null;
  slug?: string;
}): string[] {
  const issues: string[] = [];
  const { spec, exists, bytes, probe } = input;
  if (!exists) {
    issues.push("missing");
    return issues;
  }
  if (bytes <= 0) {
    issues.push("0-byte");
    return issues;
  }
  const starterSequence =
    Boolean(input.slug) &&
    LIVE_ACTION_POSE_SLUGS.has(input.slug!) &&
    (spec.family === "decorative-mp4" || spec.family === "decorative-webm");
  const maxBytes = starterSequence
    ? spec.family === "decorative-mp4"
      ? 4_000_000
      : 2_000_000
    : spec.maxBytes;
  if (bytes > maxBytes) {
    issues.push(`too large for mobile (${formatBytes(bytes)} > ${formatBytes(maxBytes)})`);
  }
  if (!probe) {
    issues.push("not probed");
    return issues;
  }
  if (probe.error) {
    issues.push(`corrupt or unreadable (${probe.error})`);
    return issues;
  }
  if (probe.width == null || probe.height == null || probe.width <= 0 || probe.height <= 0) {
    issues.push("corrupt or unreadable (no video frame size)");
    return issues;
  }
  const expected = expectedSizeFor(spec.family, input.slug);
  if (probe.width !== expected.width || probe.height !== expected.height) {
    issues.push(
      `resolution ${probe.width}×${probe.height} differs from ${expected.width}×${expected.height}`,
    );
  }
  const expectedAspect = aspectRatio(expected.width, expected.height);
  const actualAspect = aspectRatio(probe.width, probe.height);
  if (Math.abs(actualAspect - expectedAspect) > 0.01) {
    issues.push(
      `aspect ratio ${actualAspect.toFixed(3)} differs from ${expectedAspect.toFixed(3)}`,
    );
  }
  if (spec.kind === "video") {
    if (probe.durationSeconds == null || !Number.isFinite(probe.durationSeconds)) {
      issues.push("corrupt or unreadable (no duration)");
    } else if (probe.durationSeconds < MIN_CLIP_SECONDS) {
      issues.push(`too short (${probe.durationSeconds.toFixed(2)}s < ${MIN_CLIP_SECONDS}s)`);
    }
  }
  return issues;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function mediaSrc(relPath: string): string {
  return relPath.split(path.sep).join("/");
}

export function renderContactSheet(report: ScanReport): string {
  const cards = report.poses.map((pose) => {
    const walkthrough = pose.assets.find((asset) => asset.family === "walkthrough-mp4");
    const still = pose.assets.find((asset) => asset.family === "catalog-png");
    const steps = pose.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("");
    const issues = pose.issues.length
      ? `<ul class="issues">${pose.issues.map((issue) => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>`
      : `<p class="ok">No technical visibility flags.</p>`;
    const assetRows = pose.assets.map((asset) => {
      const size = asset.exists ? formatBytes(asset.bytes) : "—";
      const frame = asset.width && asset.height ? `${asset.width}×${asset.height}` : "—";
      const duration = asset.kind === "video" && asset.durationSeconds != null
        ? `${asset.durationSeconds.toFixed(2)}s`
        : "—";
      const flag = asset.issues.length ? asset.issues.join("; ") : "ok";
      return `<tr><td>${escapeHtml(asset.label)}</td><td>${escapeHtml(size)}</td><td>${escapeHtml(frame)}</td><td>${escapeHtml(duration)}</td><td>${escapeHtml(flag)}</td></tr>`;
    }).join("");
    const video = walkthrough?.exists
      ? `<video muted loop playsinline preload="none" poster="${escapeHtml(mediaSrc(still?.relPath ?? ""))}" data-qa-video>
          <source src="${escapeHtml(mediaSrc(walkthrough.relPath))}" type="video/mp4">
        </video>`
      : `<p class="missing">Walkthrough video missing.</p>`;
    const stillWidth = still?.width ?? 600;
    const stillHeight = still?.height ?? 1200;
    const image = still?.exists
      ? `<img src="${escapeHtml(mediaSrc(still.relPath))}" alt="${escapeHtml(pose.english)} catalog illustration" width="${stillWidth}" height="${stillHeight}" loading="lazy">`
      : `<p class="missing">Catalog still missing.</p>`;
    return `<article class="card" data-slug="${escapeHtml(pose.slug)}" data-technical="${pose.technical}">
      <header>
        <p class="id">${escapeHtml(pose.id)}</p>
        <h2>${escapeHtml(pose.english)}</h2>
        <p class="sanskrit">${escapeHtml(pose.sanskrit)}</p>
        <p class="badge ${pose.technical === "PASS" ? "pass" : "fail"}">Technical ${pose.technical}</p>
      </header>
      <div class="media">
        <figure>
          ${video}
          <figcaption>Narrated walkthrough slides, muted and looping</figcaption>
        </figure>
        <figure>
          ${image}
          <figcaption>Catalog illustration</figcaption>
        </figure>
      </div>
      <div class="copy">
        <h3>Steps</h3>
        <ol>${steps}</ol>
        <h3>Technical scan</h3>
        ${issues}
        <table>
          <thead><tr><th>File</th><th>Size</th><th>Frame</th><th>Duration</th><th>Flag</th></tr></thead>
          <tbody>${assetRows}</tbody>
        </table>
        <fieldset class="note">
          <legend>Visual audit</legend>
          <div class="choices">
            <label><input type="radio" name="audit-${escapeHtml(pose.slug)}" value="PASS"> PASS</label>
            <label><input type="radio" name="audit-${escapeHtml(pose.slug)}" value="FAIL"> FAIL</label>
            <label><input type="radio" name="audit-${escapeHtml(pose.slug)}" value="REGENERATE"> REGENERATE</label>
          </div>
          <textarea rows="2" placeholder="What is wrong, or what to regenerate"></textarea>
        </fieldset>
      </div>
    </article>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pose media QA contact sheet</title>
  <style>
    :root { color-scheme: light; font-family: Georgia, serif; background: #f6f1e8; color: #1d1a16; }
    body { margin: 0; }
    header.page { position: sticky; top: 0; z-index: 2; background: #f6f1e8; border-bottom: 1px solid #d9cfc0; padding: 16px 20px; }
    h1 { margin: 0 0 8px; font-size: 1.4rem; }
    .summary, .filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    .filters button, .note button, #download { font: inherit; padding: 6px 10px; }
    main { display: grid; gap: 18px; padding: 18px; }
    .card { display: grid; grid-template-columns: minmax(520px, 1.15fr) minmax(300px, 0.85fr); gap: 16px; background: #fff; border: 1px solid #e0d6c8; padding: 14px; scroll-margin-top: 180px; }
    .card header { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 10px; align-items: baseline; }
    .card h2, .card h3, .id, .sanskrit { margin: 0; }
    .id, .sanskrit { color: #5c564c; }
    .badge { margin: 0 0 0 auto; font-family: sans-serif; font-size: 0.85rem; padding: 2px 8px; border-radius: 999px; }
    .pass { background: #e5f4ea; }
    .fail { background: #fde8e6; }
    .media { display: grid; gap: 10px; }
    figure { margin: 0; }
    video, img { width: 100%; height: auto; background: #111; display: block; }
    video { aspect-ratio: 16 / 9; object-fit: contain; }
    img { background: #f3efe8; max-height: 280px; object-fit: contain; }
    figcaption, .ok, .missing, li, td, th, label, textarea { font-family: sans-serif; font-size: 0.92rem; }
    ol { margin: 6px 0 12px; padding-left: 1.2rem; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; }
    th, td { border-bottom: 1px solid #eee4d8; text-align: left; padding: 4px; vertical-align: top; }
    .issues { color: #8a2b22; }
    .note { border: 1px solid #e0d6c8; padding: 8px; }
    .choices { display: flex; gap: 12px; margin-bottom: 6px; }
    textarea { width: 100%; box-sizing: border-box; }
    .card[hidden] { display: none; }
    @media (max-width: 980px) { .card { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header class="page">
    <h1>Pose media QA contact sheet</h1>
    <p class="summary">
      <span>${report.poseCount} poses</span>
      <span>${report.failCount} technical fail</span>
      <span>${report.poseCount - report.failCount} technical pass</span>
      <span>Generated ${escapeHtml(report.generatedAt)}</span>
    </p>
    <div class="filters">
      <button type="button" data-filter="all">All</button>
      <button type="button" data-filter="FAIL">Technical fail</button>
      <button type="button" data-filter="unreviewed">Unreviewed</button>
      <button type="button" id="download">Download audit notes</button>
    </div>
    <p>Open this file from the repository root so the video and image paths resolve. Mark each pose after watching the looping clip and reading the steps. Notes stay in this browser.</p>
  </header>
  <main>
    ${cards}
  </main>
  <script>
    const KEY = "sadhana-pose-qa-notes-v1";
    const cards = [...document.querySelectorAll(".card")];
    function load() {
      try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
    }
    function save(notes) { localStorage.setItem(KEY, JSON.stringify(notes)); }
    function applyNotes() {
      const notes = load();
      for (const card of cards) {
        const slug = card.dataset.slug;
        const note = notes[slug] || {};
        const radio = card.querySelector('input[value="' + note.status + '"]');
        if (radio) radio.checked = true;
        const area = card.querySelector("textarea");
        if (area && note.comment) area.value = note.comment;
      }
    }
    function currentFilter() {
      return document.body.dataset.filter || "all";
    }
    function refresh() {
      const notes = load();
      const filter = currentFilter();
      for (const card of cards) {
        const status = (notes[card.dataset.slug] || {}).status;
        const show = filter === "all"
          || (filter === "FAIL" && card.dataset.technical === "FAIL")
          || (filter === "unreviewed" && !status);
        card.hidden = !show;
      }
    }
    document.querySelector(".filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-filter]");
      if (!button) return;
      document.body.dataset.filter = button.dataset.filter;
      refresh();
    });
    document.querySelector("main").addEventListener("change", (event) => {
      const card = event.target.closest(".card");
      if (!card) return;
      const notes = load();
      const slug = card.dataset.slug;
      const checked = card.querySelector("input[type=radio]:checked");
      notes[slug] = {
        status: checked ? checked.value : "",
        comment: card.querySelector("textarea").value,
      };
      save(notes);
    });
    document.querySelector("main").addEventListener("input", (event) => {
      if (event.target.tagName !== "TEXTAREA") return;
      const card = event.target.closest(".card");
      const notes = load();
      const slug = card.dataset.slug;
      const checked = card.querySelector("input[type=radio]:checked");
      notes[slug] = { status: checked ? checked.value : "", comment: event.target.value };
      save(notes);
    });
    document.getElementById("download").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(load(), null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "pose-qa-notes.json";
      link.click();
      URL.revokeObjectURL(link.href);
    });
    const videos = [...document.querySelectorAll("video[data-qa-video]")];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      }
    }, { rootMargin: "200px" });
    for (const video of videos) observer.observe(video);
    applyNotes();
    refresh();
  </script>
</body>
</html>
`;
}

export async function probeMedia(file: string): Promise<ProbeResult> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=width,height,duration",
        "-show_entries", "format=duration",
        "-of", "json",
        file,
      ],
      { timeout: 20_000, maxBuffer: 1024 * 1024 },
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ width?: number; height?: number; duration?: string }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    if (!stream) return { width: null, height: null, durationSeconds: null, error: "no video stream" };
    const durationRaw = stream.duration ?? parsed.format?.duration;
    const durationSeconds = durationRaw == null ? null : Number(durationRaw);
    return {
      width: stream.width ?? null,
      height: stream.height ?? null,
      durationSeconds: durationSeconds != null && Number.isFinite(durationSeconds) ? durationSeconds : null,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("ENOENT") || message.includes("not found")) {
      return { width: null, height: null, durationSeconds: null, error: "ffprobe is not installed" };
    }
    return { width: null, height: null, durationSeconds: null, error: "ffprobe could not read the file" };
  }
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function run(): Promise<void> {
    while (next < items.length) {
      const index = next++;
      out[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return out;
}

export async function scanPoseMedia(root: string, poses: PoseRecord[]): Promise<ScanReport> {
  const jobs = poses.flatMap((pose) => FAMILY_SPECS.map((spec) => ({ pose, spec })));
  const assets = await mapPool(jobs, 8, async ({ pose, spec }) => {
    const relPath = spec.relPath(pose.slug);
    const abs = path.join(root, relPath);
    const exists = existsSync(abs);
    const bytes = exists ? statSync(abs).size : 0;
    const probe = exists && bytes > 0 ? await probeMedia(abs) : null;
    const issues = inspectAsset({ spec, exists, bytes, probe, slug: pose.slug });
    const report: AssetReport = {
      family: spec.family,
      label: spec.label,
      kind: spec.kind,
      relPath,
      exists,
      bytes,
      width: probe?.width ?? null,
      height: probe?.height ?? null,
      durationSeconds: probe?.durationSeconds ?? null,
      issues,
    };
    return { slug: pose.slug, report };
  });

  const bySlug = new Map<string, AssetReport[]>();
  for (const item of assets) {
    const list = bySlug.get(item.slug) ?? [];
    list.push(item.report);
    bySlug.set(item.slug, list);
  }

  const poseReports: PoseReport[] = poses.map((pose) => {
    const poseAssets = bySlug.get(pose.slug) ?? [];
    const issues = poseAssets.flatMap((asset) => asset.issues.map((issue) => `${asset.label}: ${issue}`));
    return {
      id: pose.id,
      slug: pose.slug,
      english: pose.english,
      sanskrit: pose.sanskrit,
      steps: pose.steps,
      assets: poseAssets,
      issues,
      technical: issues.length ? "FAIL" : "PASS",
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    poseCount: poseReports.length,
    failCount: poseReports.filter((pose) => pose.technical === "FAIL").length,
    ffprobe: true,
    poses: poseReports,
    extras: [],
  };
}

export function readPoseList(raw: string): PoseRecord[] {
  const parsed = JSON.parse(raw) as Array<Partial<PoseRecord>>;
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("data/poses.json must be a non-empty pose list");
  }
  return parsed.map((pose, index) => {
    if (!pose.id || !pose.slug || !pose.english || !pose.sanskrit || !Array.isArray(pose.steps)) {
      throw new Error(`Pose at index ${index} is missing id, slug, english, sanskrit, or steps`);
    }
    return {
      id: pose.id,
      slug: pose.slug,
      english: pose.english,
      sanskrit: pose.sanskrit,
      steps: pose.steps,
    };
  });
}

async function ffprobeAvailable(): Promise<boolean> {
  try {
    await execFileAsync("ffprobe", ["-version"], { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const outArg = process.argv.indexOf("--out");
  const outFile = outArg >= 0 ? path.resolve(process.argv[outArg + 1] ?? "") : path.join(root, "qa-poses.html");
  if (!(await ffprobeAvailable())) {
    console.error("ffprobe is required to scan pose media. Install ffmpeg and retry.");
    process.exit(2);
  }
  const poses = readPoseList(await readFile(path.join(root, "data/poses.json"), "utf8"));
  const report = await scanPoseMedia(root, poses);
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, renderContactSheet(report));
  const reportFile = outFile.replace(/\.html$/i, "") + ".json";
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Scanned ${report.poseCount} poses. Technical fail: ${report.failCount}.`);
  for (const pose of report.poses.filter((item) => item.technical === "FAIL")) {
    console.log(`FAIL ${pose.slug}: ${pose.issues.join(" | ")}`);
  }
  console.log(`Wrote ${outFile}`);
  if (report.failCount > 0) process.exitCode = 1;
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
