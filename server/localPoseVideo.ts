/**
 * Zero-API-key local narrated pose video renderer.
 *
 * Uses `sharp` (SVG -> PNG slide composition) + `/opt/homebrew/bin/ffmpeg`
 * (or PATH `ffmpeg`) + Sadhana's existing catalog steps, pose illustrations,
 * neural MP3 narration (`client/public/voice/pose-{slug}.mp3`), and exact
 * timing JSON (`client/public/voice/timings/{slug}.timing.json`) to produce
 * clear, step-synchronized 1280x720 16:9 narrated MP4 walkthroughs with
 * WebVTT captions and JPEG posters — with zero external API keys.
 *
 * Honesty rules enforced:
 *   - Uses ONLY this pose's own illustration (never a foreign pose).
 *   - For poses in `POSE_IMAGE_MISMATCHES` (salamba-balasana,
 *     chair-viparita-karani), withholds the mismatched PNG and renders a clean
 *     written setup diagram/note instead.
 *
 * `sharp` is imported while the production bundle loads (boot → gemini routes
 * → this module). It has to be a production dependency: Render prunes
 * devDependencies before `node dist/index.cjs`.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { asanaBySlug, type Asana } from "../client/src/data/content";
import { POSE_IMAGE_MISMATCHES } from "../client/src/data/poseImageAccuracy";
import type { GeminiPoseVideoStatusResponse } from "@shared/geminiSchemas";

const execFileAsync = promisify(execFile);

export const LOCAL_VIDEO_MODEL_LABEL = "local-narrated-walkthrough";

type TimingStep = { start: number; end: number };
type TimingFile = { slug: string; duration: number; steps: TimingStep[] };

type SlideSpec = {
  durationSec: number;
  eyebrow: string;
  title: string;
  body: string;
  footer: string;
  stepIndex: number;
  totalSteps: number;
};

function nonEmpty(filePath: string): boolean {
  try {
    return existsSync(filePath) && statSync(filePath).size > 0;
  } catch {
    return false;
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxChars = 38, maxLines = 5): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ` ${w}`;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

async function mediaDurationSeconds(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    const seconds = Number(String(stdout).trim());
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
}

/** Concat image demuxers can leave a silent tail after the narration ends. */
async function trimVideoToSeconds(mp4Path: string, seconds: number): Promise<void> {
  const current = await mediaDurationSeconds(mp4Path);
  if (current == null || current <= seconds + 0.25) return;
  const trimmed = `${mp4Path}.trim.mp4`;
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    mp4Path,
    "-t",
    seconds.toFixed(3),
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-tune",
    "stillimage",
    "-crf",
    "24",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    trimmed,
  ]);
  renameSync(trimmed, mp4Path);
}

function readPoseTiming(slug: string): TimingFile | null {
  const path = resolve(process.cwd(), "client", "public", "voice", "timings", `${slug}.timing.json`);
  if (!nonEmpty(path)) return null;
  try {
    const data = JSON.parse(readFileSync(path, "utf-8")) as TimingFile;
    if (!Number.isFinite(data.duration) || !Array.isArray(data.steps)) return null;
    return data;
  } catch {
    return null;
  }
}

export function buildLocalSlidesForAsana(asana: Asana, timing: TimingFile | null): SlideSpec[] {
  const totalDuration = timing?.duration && timing.duration > 3 ? timing.duration : Math.max(20, asana.steps.length * 7 + 8);
  const steps = asana.steps;
  const timingSteps = timing?.steps ?? [];

  const slides: SlideSpec[] = [];
  const firstStart = timingSteps[0]?.start ?? Math.min(6, totalDuration * 0.18);

  if (firstStart > 0.4) {
    slides.push({
      durationSec: firstStart,
      eyebrow: `${asana.category} · ${asana.difficulty}`,
      title: asana.english,
      body: `${asana.sanskrit} — ${asana.summary}`,
      footer: `Hold: ${asana.hold} · Breathe steadily`,
      stepIndex: 0,
      totalSteps: steps.length,
    });
  }

  for (let i = 0; i < steps.length; i += 1) {
    const t = timingSteps[i];
    const start = t?.start ?? firstStart + i * ((totalDuration - firstStart) / Math.max(1, steps.length));
    const end = t?.end ?? (i === steps.length - 1 ? totalDuration : start + (totalDuration - firstStart) / Math.max(1, steps.length));
    const dur = Math.max(1.5, end - start);
    slides.push({
      durationSec: dur,
      eyebrow: `Step ${i + 1} of ${steps.length} · ${asana.english}`,
      title: asana.sanskrit,
      body: steps[i]!.text,
      footer: `Modify: ${asana.modifications}`,
      stepIndex: i + 1,
      totalSteps: steps.length,
    });
  }

  // If timing had trailing seconds after the last step, add a calm hold/closing slide
  const lastEnd = timingSteps[steps.length - 1]?.end ?? totalDuration;
  if (totalDuration - lastEnd > 0.8) {
    slides.push({
      durationSec: totalDuration - lastEnd,
      eyebrow: `Hold & Modify · ${asana.english}`,
      title: `Breathe (${asana.hold})`,
      body: `${asana.breathing} ${asana.modifications}`,
      footer: "Ease out smoothly if you feel any sharp joint pain.",
      stepIndex: steps.length,
      totalSteps: steps.length,
    });
  }

  return slides;
}

export function buildTimedVttForAsana(asana: Asana, slides: SlideSpec[]): string {
  const fmt = (sec: number) => {
    const clamped = Math.max(0, sec);
    const h = String(Math.floor(clamped / 3600)).padStart(2, "0");
    const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, "0");
    const s = (clamped % 60).toFixed(3).padStart(6, "0");
    return `${h}:${m}:${s}`;
  };

  const lines = ["WEBVTT", ""];
  let cursor = 0;
  for (const slide of slides) {
    const start = cursor;
    const end = cursor + slide.durationSec;
    lines.push(`${fmt(start)} --> ${fmt(end)}`);
    lines.push(slide.stepIndex > 0 ? `Step ${slide.stepIndex}: ${slide.body}` : slide.body);
    lines.push("");
    cursor = end;
  }
  return lines.join("\n");
}

type ImageFrameBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function buildLocalSlideSvg(
  asana: Asana,
  slide: SlideSpec,
  imageBox: ImageFrameBox = { x: 64, y: 48, width: 440, height: 520 },
): string {
  const width = 1280;
  const height = 720;
  const mismatch = POSE_IMAGE_MISMATCHES[asana.slug];

  const titleLines = wrapLines(slide.title, 28, 2);
  const bodyLines = wrapLines(slide.body, 42, 4);
  const breathLines = wrapLines(`Breath: ${asana.breathing}`, 64, 2);
  const footerLines = wrapLines(slide.footer, 64, 3);

  const progressPct =
    slide.totalSteps > 0 ? Math.round((slide.stepIndex / slide.totalSteps) * 100) : 0;
  const barWidth = Math.round((630 * progressPct) / 100);

  const withheldBox = mismatch
    ? `<rect x="64" y="64" width="440" height="460" rx="24" fill="#EFEAE1" stroke="#C8BFB0" stroke-width="2"/>
       <text x="284" y="144" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="bold" fill="#2F4F46">Written Setup Guide</text>
       ${wrapLines(mismatch.instructed, 32, 7)
         .map(
           (ln, idx) =>
             `<text x="284" y="${199 + idx * 34}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" fill="#3D3A34">${escapeXml(ln)}</text>`,
         )
         .join("")}`
    : `<rect x="${imageBox.x}" y="${imageBox.y}" width="${imageBox.width}" height="${imageBox.height}" rx="20" fill="#F3EFE6" stroke="#E2DACD" stroke-width="2"/>`;

  // Reserve the bottom ~155px of the 720px frame so native <video controls>
  // overlays and their gradient scrim never cover the progress bar or modification text.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="#FAF7F2"/>
    ${withheldBox}
    <text x="560" y="74" font-family="system-ui, sans-serif" font-size="20" font-weight="600" letter-spacing="1.5" fill="#1F6E5C">${escapeXml(slide.eyebrow.toUpperCase())}</text>
    ${titleLines
      .map(
        (ln, i) =>
          `<text x="560" y="${118 + i * 42}" font-family="Georgia, serif" font-size="36" font-weight="bold" fill="#1E2421">${escapeXml(ln)}</text>`,
      )
      .join("")}
    <line x1="560" y1="176" x2="1190" y2="176" stroke="#E0D8CA" stroke-width="2"/>
    ${bodyLines
      .map(
        (ln, i) =>
          `<text x="560" y="${226 + i * 38}" font-family="system-ui, sans-serif" font-size="28" fill="#272D2A">${escapeXml(ln)}</text>`,
      )
      .join("")}
    <text x="560" y="392" font-family="system-ui, sans-serif" font-size="18" fill="#5B615D">${mismatch ? "Picture withheld — written setup only" : "Picture: catalog illustration"}</text>
    ${breathLines
      .map(
        (ln, i) =>
          `<text x="560" y="${418 + i * 24}" font-family="system-ui, sans-serif" font-size="19" fill="#1F6E5C">${escapeXml(ln)}</text>`,
      )
      .join("")}
    <rect x="560" y="472" width="630" height="8" rx="4" fill="#E6DFD3"/>
    ${barWidth > 0 ? `<rect x="560" y="472" width="${barWidth}" height="8" rx="4" fill="#1F6E5C"/>` : ""}
    ${footerLines
      .map(
        (ln, i) =>
          `<text x="560" y="${514 + i * 24}" font-family="system-ui, sans-serif" font-size="19" fill="#5B615D">${escapeXml(ln)}</text>`,
      )
      .join("")}
  </svg>`;
}

async function renderSlidePng(
  asana: Asana,
  slide: SlideSpec,
  poseImagePath: string | null,
  outPath: string,
): Promise<void> {
  const mismatch = POSE_IMAGE_MISMATCHES[asana.slug];

  if (!mismatch && poseImagePath && nonEmpty(poseImagePath)) {
    const { data: poseBuf, info } = await sharp(poseImagePath)
      .resize(412, 504, { fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true });
    const left = Math.round(64 + (440 - info.width) / 2);
    const top = Math.round(48 + (520 - info.height) / 2);
    const imageBox: ImageFrameBox = {
      x: left - 12,
      y: top - 12,
      width: info.width + 24,
      height: info.height + 24,
    };
    const svg = buildLocalSlideSvg(asana, slide, imageBox);
    await sharp(Buffer.from(svg))
      .composite([{ input: poseBuf, left, top }])
      .png()
      .toFile(outPath);
  } else {
    const svg = buildLocalSlideSvg(asana, slide);
    await sharp(Buffer.from(svg)).png().toFile(outPath);
  }
}

export async function generateLocalNarratedPoseVideo(
  slug: string,
  opts?: { force?: boolean },
): Promise<GeminiPoseVideoStatusResponse> {
  const asana = asanaBySlug(slug);
  if (!asana) {
    throw Object.assign(new Error(`Unknown pose slug: ${slug}`), { status: 404 });
  }

  const outDir = resolve(process.cwd(), ".data", "gemini-videos");
  mkdirSync(outDir, { recursive: true });
  const mp4Path = join(outDir, `${slug}.mp4`);
  const vttPath = join(outDir, `${slug}.vtt`);
  const posterPath = join(outDir, `${slug}.jpg`);
  const wavMarker = join(outDir, `${slug}.narrated`);
  const metaPath = join(outDir, `${slug}.json`);

  if (!opts?.force && nonEmpty(mp4Path) && nonEmpty(vttPath)) {
    return {
      slug,
      ready: true,
      videoUrl: `/media/gemini-videos/${slug}.mp4`,
      captionsUrl: `/media/gemini-videos/${slug}.vtt`,
      posterUrl: nonEmpty(posterPath) ? `/media/gemini-videos/${slug}.jpg` : null,
      hasNarration: nonEmpty(wavMarker) || nonEmpty(join(outDir, `${slug}.wav`)),
      model: LOCAL_VIDEO_MODEL_LABEL,
    };
  }

  const timing = readPoseTiming(slug);
  const slides = buildLocalSlidesForAsana(asana, timing);
  const voiceMp3 = resolve(process.cwd(), "client", "public", "voice", `pose-${slug}.mp3`);
  const hasVoice = nonEmpty(voiceMp3);
  const posePng = resolve(process.cwd(), "client", "public", "poses", `${slug}.png`);

  const tmpDir = join(outDir, `.tmp-${slug}`);
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  try {
    const concatLines: string[] = [];
    for (let i = 0; i < slides.length; i += 1) {
      const slidePath = join(tmpDir, `slide-${i}.png`);
      await renderSlidePng(asana, slides[i]!, posePng, slidePath);
      concatLines.push(`file '${slidePath.replace(/'/g, "'\\''")}'`);
      concatLines.push(`duration ${slides[i]!.durationSec.toFixed(3)}`);
    }
    // Repeat last frame per ffmpeg concat demuxer spec. A short explicit
    // duration keeps some ffmpeg builds from holding that frame for seconds
    // after the narration has ended.
    const lastSlide = join(tmpDir, `slide-${slides.length - 1}.png`);
    concatLines.push(`file '${lastSlide.replace(/'/g, "'\\''")}'`);
    concatLines.push("duration 0.040");

    const concatFile = join(tmpDir, "slides.txt");
    writeFileSync(concatFile, concatLines.join("\n"), "utf-8");

    const ffmpegArgs = [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatFile,
      ...(hasVoice ? ["-i", voiceMp3] : []),
      "-vf",
      "fps=12,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "stillimage",
      "-crf",
      "24",
      ...(hasVoice ? ["-c:a", "aac", "-b:a", "128k", "-shortest"] : []),
      "-movflags",
      "+faststart",
      mp4Path,
    ];

    try {
      await execFileAsync("ffmpeg", ffmpegArgs);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "ENOENT") {
        throw Object.assign(
          new Error("ffmpeg is not installed on this server to render new pose videos."),
          { status: 503 },
        );
      }
      throw err;
    }

    if (hasVoice) {
      const voiceSeconds = (await mediaDurationSeconds(voiceMp3)) ?? timing?.duration ?? null;
      if (voiceSeconds) await trimVideoToSeconds(mp4Path, voiceSeconds);
    }

    // Grab poster from slide 1 (or slide 0 if only 1 slide)
    const posterSource = existsSync(join(tmpDir, "slide-1.png"))
      ? join(tmpDir, "slide-1.png")
      : join(tmpDir, "slide-0.png");
    await sharp(posterSource).jpeg({ quality: 86 }).toFile(posterPath);

    writeFileSync(vttPath, buildTimedVttForAsana(asana, slides), "utf-8");
    if (hasVoice) writeFileSync(wavMarker, "pose-mp3", "utf-8");
    writeFileSync(
      metaPath,
      JSON.stringify(
        {
          slug,
          model: LOCAL_VIDEO_MODEL_LABEL,
          durationSeconds: Math.round(((await mediaDurationSeconds(mp4Path)) ?? slides.reduce((s, x) => s + x.durationSec, 0)) * 10) / 10,
          hasNarration: hasVoice,
          slideCount: slides.length,
          generatedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  return {
    slug,
    ready: true,
    videoUrl: `/media/gemini-videos/${slug}.mp4`,
    captionsUrl: `/media/gemini-videos/${slug}.vtt`,
    posterUrl: nonEmpty(posterPath) ? `/media/gemini-videos/${slug}.jpg` : null,
    hasNarration: hasVoice,
    model: LOCAL_VIDEO_MODEL_LABEL,
  };
}
