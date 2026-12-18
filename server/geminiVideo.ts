/**
 * User-understandable pose video generation using Google AI tools:
 *   - Visual demo: `gemini-omni-1.2-flash` (15s entry/alignment + optional 10s
 *     extension via `previous_interaction_id` for steady hold and calm release)
 *   - Spoken instruction: `gemini-3.8-flash-tts` calm yoga voiceover
 *   - Post-processing: `ffmpeg` muxing voice + video, JPEG poster extraction,
 *     and timed WebVTT captions derived directly from catalog pose steps.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { GoogleGenAI } from "@google/genai";
import { asanaBySlug, type Asana } from "../client/src/data/content";
import { POSE_IMAGE_MISMATCHES } from "../client/src/data/poseImageAccuracy";
import type {
  GeminiPoseVideoRequest,
  GeminiPoseVideoStatusResponse,
} from "@shared/geminiSchemas";
import { createGeminiClient, isGeminiConfigured, synthesizeGeminiTts } from "./gemini";
import { generateLocalNarratedPoseVideo } from "./localPoseVideo";

const execFileAsync = promisify(execFile);
export const DEFAULT_GEMINI_VIDEO_MODEL = "gemini-omni-1.2-flash";

export function geminiVideoDir(): string {
  const dir = resolve(process.cwd(), ".data", "gemini-videos");
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function bundledGeminiVideoDir(): string | null {
  const dir = resolve(process.cwd(), "assets", "gemini-videos");
  return existsSync(dir) ? dir : null;
}

function nonEmpty(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).size > 0;
  } catch {
    return false;
  }
}

export function geminiVideoPaths(slug: string, baseDir: string = geminiVideoDir()) {
  const dir = baseDir;
  return {
    mp4: join(dir, `${slug}.mp4`),
    rawMp4: join(dir, `${slug}.raw.mp4`),
    extendedMp4: join(dir, `${slug}.ext.mp4`),
    wav: join(dir, `${slug}.wav`),
    narratedMarker: join(dir, `${slug}.narrated`),
    vtt: join(dir, `${slug}.vtt`),
    poster: join(dir, `${slug}.jpg`),
    meta: join(dir, `${slug}.json`),
  };
}

export function getGeneratedPoseVideoStatus(slug: string): GeminiPoseVideoStatusResponse {
  const runtimePaths = geminiVideoPaths(slug);
  const bundledDir = bundledGeminiVideoDir();
  const p =
    nonEmpty(runtimePaths.mp4) || !bundledDir
      ? runtimePaths
      : geminiVideoPaths(slug, bundledDir);
  const ready = nonEmpty(p.mp4);
  let model = DEFAULT_GEMINI_VIDEO_MODEL;
  let metaHasNarration = false;
  if (ready && nonEmpty(p.meta)) {
    try {
      const meta = JSON.parse(readFileSync(p.meta, "utf-8")) as {
        model?: string;
        hasNarration?: boolean;
      };
      if (meta.model) model = meta.model;
      if (meta.hasNarration) metaHasNarration = true;
    } catch {
      /* ignore */
    }
  }
  return {
    slug,
    ready,
    videoUrl: ready ? `/media/gemini-videos/${slug}.mp4` : null,
    captionsUrl: ready && nonEmpty(p.vtt) ? `/media/gemini-videos/${slug}.vtt` : null,
    posterUrl: ready && nonEmpty(p.poster) ? `/media/gemini-videos/${slug}.jpg` : null,
    hasNarration:
      ready && (metaHasNarration || nonEmpty(p.wav) || nonEmpty(p.narratedMarker)),
    model,
  };
}

/**
 * Build a clear, single-scene, beginner-friendly prompt grounded in the pose's
 * catalog steps (and explicit prop corrections for withheld poses).
 */
export function buildUnderstandableVideoPrompt(asana: Asana): string {
  const mismatch = POSE_IMAGE_MISMATCHES[asana.slug];
  const stepText = asana.steps.map((s, i) => `Step ${i + 1}: ${s.text}`).join(" ");
  return [
    "Single continuous eye-level studio shot in 16:9 widescreen, warm cream plaster wall, soft natural daylight, neutral cork yoga mat.",
    `One calm, clearly visible yoga teacher in simple fitted activewear demonstrates ${asana.english} (${asana.sanskrit}) at a slow, easy-to-follow pace.`,
    "Full body from head to toe stays completely inside the frame at all times.",
    mismatch
      ? `IMPORTANT PROP & SHAPE REQUIREMENT: ${mismatch.instructed}.`
      : "",
    `Show the starting setup first, then slowly transition through each alignment step in order: ${stepText}`,
    "No camera cuts, no dissolves between different poses, no overlaid text or watermarks, no background clutter.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildUnderstandableExtensionPrompt(asana: Asana): string {
  return [
    `Continue smoothly from the held posture of ${asana.english} (${asana.sanskrit}) in the same studio shot.`,
    `Show calm, steady breathing during the hold (${asana.breathing}), subtle alignment lengthening, and then a slow, mindful release back to a resting neutral position.`,
    "Keep full body in frame with zero cuts or text overlays.",
  ].join(" ");
}

export function buildVideoNarrationScript(asana: Asana): string {
  const mismatch = POSE_IMAGE_MISMATCHES[asana.slug];
  const steps = asana.steps.map((s, i) => `Step ${i + 1}: ${s.text}`).join(" <short pause> ");
  return [
    `${asana.english}, ${asana.sanskrit}.`,
    mismatch ? `Setup note: ${mismatch.instructed}.` : "",
    steps,
    `Breathe steadily: ${asana.breathing}.`,
    `Modify anytime: ${asana.modifications}`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildUnderstandableVtt(asana: Asana, totalSeconds = 25): string {
  const cues = [
    `${asana.english} (${asana.sanskrit}) — ${asana.summary}`,
    ...asana.steps.map((s, i) => `Step ${i + 1}: ${s.text}`),
    `Breath & modify: ${asana.modifications}`,
  ];
  const stepDur = totalSeconds / Math.max(1, cues.length);
  const fmt = (sec: number) => {
    const clamped = Math.max(0, sec);
    const h = String(Math.floor(clamped / 3600)).padStart(2, "0");
    const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, "0");
    const s = (clamped % 60).toFixed(3).padStart(6, "0");
    return `${h}:${m}:${s}`;
  };

  const lines = ["WEBVTT", ""];
  cues.forEach((text, idx) => {
    const start = idx * stepDur;
    const end = (idx + 1) * stepDur;
    lines.push(`${fmt(start)} --> ${fmt(end)}`);
    lines.push(text);
    lines.push("");
  });
  return lines.join("\n");
}

async function hasFfmpeg(): Promise<boolean> {
  try {
    await execFileAsync("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}

export async function generateUnderstandablePoseVideo(
  req: GeminiPoseVideoRequest,
  opts?: {
    client?: Pick<GoogleGenAI, "interactions">;
    skipFfmpeg?: boolean;
    force?: boolean;
    /** Never call the paid video model; build the local slide walkthrough. */
    localOnly?: boolean;
  },
): Promise<GeminiPoseVideoStatusResponse> {
  const asana = asanaBySlug(req.slug);
  if (!asana) {
    throw Object.assign(new Error(`Unknown pose slug: ${req.slug}`), { status: 404 });
  }

  if (!opts?.force && !opts?.client) {
    const existing = getGeneratedPoseVideoStatus(asana.slug);
    if (existing.ready) return existing;
  }

  if (!opts?.client && (opts?.localOnly || !isGeminiConfigured())) {
    return generateLocalNarratedPoseVideo(asana.slug, { force: opts?.force });
  }

  const ai = opts?.client ?? createGeminiClient();
  const paths = geminiVideoPaths(asana.slug);

  const posterPng = resolve(process.cwd(), "client", "public", "poses", `${asana.slug}.png`);
  const useSeedImage = !POSE_IMAGE_MISMATCHES[asana.slug] && nonEmpty(posterPng);
  const basePrompt = buildUnderstandableVideoPrompt(asana);

  const baseInteraction = await ai.interactions.create({
    model: DEFAULT_GEMINI_VIDEO_MODEL,
    input: useSeedImage
      ? [
          {
            type: "image",
            data: readFileSync(posterPng).toString("base64"),
            mime_type: "image/png",
          },
          { type: "text", text: basePrompt },
        ]
      : basePrompt,
    response_format: {
      type: "video",
      aspect_ratio: "16:9",
      resolution: "720p",
      duration: "15s",
    },
  });

  const baseVideoB64 = baseInteraction.output_video?.data;
  if (!baseVideoB64) {
    throw Object.assign(new Error("Gemini Omni returned no video output"), { status: 502 });
  }
  writeFileSync(paths.rawMp4, Buffer.from(baseVideoB64, "base64"));

  let chosenVideoPath = paths.rawMp4;
  let totalSec = 15;

  if (req.extendTo25s && baseInteraction.id) {
    try {
      const extInteraction = await ai.interactions.create({
        model: DEFAULT_GEMINI_VIDEO_MODEL,
        previous_interaction_id: baseInteraction.id,
        input: buildUnderstandableExtensionPrompt(asana),
        response_format: {
          type: "video",
          aspect_ratio: "16:9",
          resolution: "720p",
          duration: "10s",
        },
      });
      if (extInteraction.output_video?.data) {
        writeFileSync(paths.extendedMp4, Buffer.from(extInteraction.output_video.data, "base64"));
        chosenVideoPath = paths.extendedMp4;
        totalSec = 25;
      }
    } catch {
      /* keep the 15s base video if extension fails or is unsupported */
    }
  }

  let hasNarration = false;
  if (req.withNarration) {
    try {
      const wav = await synthesizeGeminiTts(buildVideoNarrationScript(asana), {
        client: opts?.client,
      });
      writeFileSync(paths.wav, wav);
      hasNarration = true;
    } catch {
      /* continue with captions if TTS fails */
    }
  }

  const ffmpegReady = !opts?.skipFfmpeg && (await hasFfmpeg());
  if (ffmpegReady) {
    if (hasNarration && nonEmpty(paths.wav)) {
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        chosenVideoPath,
        "-i",
        paths.wav,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-shortest",
        paths.mp4,
      ]);
    } else {
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        chosenVideoPath,
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        paths.mp4,
      ]);
    }
    try {
      await execFileAsync("ffmpeg", [
        "-y",
        "-ss",
        "2",
        "-i",
        paths.mp4,
        "-frames:v",
        "1",
        "-q:v",
        "3",
        paths.poster,
      ]);
    } catch {
      /* poster optional */
    }
  } else {
    writeFileSync(paths.mp4, readFileSync(chosenVideoPath));
  }

  writeFileSync(paths.vtt, buildUnderstandableVtt(asana, totalSec), "utf-8");
  writeFileSync(
    paths.meta,
    JSON.stringify(
      {
        slug: asana.slug,
        model: DEFAULT_GEMINI_VIDEO_MODEL,
        durationSeconds: totalSec,
        hasNarration,
        generatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  return getGeneratedPoseVideoStatus(asana.slug);
}
