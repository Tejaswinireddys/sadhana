/**
 * Google AI Pose Media Generator (`npm run gen:pose-gemini`)
 *
 * Uses the official @google/genai Interactions API to fill in missing pose
 * illustrations, video previews, and calm voice narration across Sadhana's
 * 207-pose library:
 *   - Image: `gemini-nano-banana-2.1` (e.g. for withheld/mismatched poses like
 *     salamba-balasana and chair-viparita-karani)
 *   - Video: `gemini-omni-1.2-flash` (16:9 pose entry -> hold -> exit preview)
 *   - TTS:   `gemini-3.8-flash-tts` (warm yoga instructor WAV narration)
 *
 * Usage examples:
 *   GEMINI_API_KEY=... npm run gen:pose-gemini -- --slug salamba-balasana --kind image
 *   GEMINI_API_KEY=... npm run gen:pose-gemini -- --slug vrksasana --kind video
 *   GEMINI_API_KEY=... npm run gen:pose-gemini -- --missing-withheld --kind image --dry-run
 */
import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { ASANAS, asanaBySlug, type Asana } from "../client/src/data/content";
import { POSE_IMAGE_MISMATCHES } from "../client/src/data/poseImageAccuracy";
import { hasAiTrainerLesson } from "../client/src/data/aiTrainerLessons";
import { synthesizeGeminiTts } from "../server/gemini";

type Kind = "image" | "video" | "tts" | "all";

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let slug = "";
  let kind: Kind = "all";
  let missingWithheld = false;
  let missingVideos = false;
  let dryRun = false;
  let limit = 3;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--slug" && args[i + 1]) slug = args[++i]!;
    else if (a === "--kind" && args[i + 1]) kind = args[++i]! as Kind;
    else if (a === "--missing-withheld") missingWithheld = true;
    else if (a === "--missing-videos") missingVideos = true;
    else if (a === "--dry-run") dryRun = true;
    else if (a === "--limit" && args[i + 1]) limit = Math.max(1, Number(args[++i]) || 3);
  }
  return { slug, kind, missingWithheld, missingVideos, dryRun, limit };
}

function buildImagePrompt(asana: Asana): string {
  const mismatch = POSE_IMAGE_MISMATCHES[asana.slug];
  const shapeDetail = mismatch
    ? `CRITICAL ACCURACY REQUIREMENT: ${mismatch.instructed}. Do NOT depict ${mismatch.depicts}.`
    : asana.steps.map((s) => s.text).join(" ");
  return [
    `Minimalist editorial watercolor and clean ink yoga pose illustration on a warm cream (#FAF7F2) background.`,
    `Full-body view of one calm yoga practitioner demonstrating ${asana.english} (${asana.sanskrit}).`,
    `Exact posture & props: ${shapeDetail}`,
    `Leave generous breathing room above head and below mat; no text, labels, watermarks, or extra figures.`,
  ].join(" ");
}

function buildVideoPrompt(asana: Asana): string {
  const steps = asana.steps.map((s, i) => `${i + 1}. ${s.text}`).join(" ");
  return [
    `Calm, bright studio yoga instruction video in 16:9 widescreen on a clean warm cream mat and soft plaster backdrop.`,
    `One full-body yoga instructor enters ${asana.english} (${asana.sanskrit}), holds with steady alignment and soft breath, then releases smoothly.`,
    `Follow these exact cues in order: ${steps}`,
    `No text overlays, no watermarks, no camera cuts, full head-to-toe body visible throughout.`,
  ].join(" ");
}

function buildCaptionsVtt(asana: Asana): string {
  const lines = ["WEBVTT", ""];
  let cursor = 0;
  const formatTime = (sec: number) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(Math.floor(sec % 60)).padStart(2, "0");
    return `${h}:${m}:${s}.000`;
  };
  const cues = [
    `${asana.english} (${asana.sanskrit}). ${asana.summary}`,
    ...asana.steps.map((st) => st.text),
  ];
  for (const cue of cues) {
    const dur = Math.max(3, Math.min(8, Math.ceil(cue.split(/\s+/).length * 0.45)));
    lines.push(`${formatTime(cursor)} --> ${formatTime(cursor + dur)}`);
    lines.push(cue);
    lines.push("");
    cursor += dur;
  }
  return lines.join("\n");
}

async function generateImage(ai: GoogleGenAI, asana: Asana, outDir: string) {
  mkdirSync(outDir, { recursive: true });
  const interaction = await ai.interactions.create({
    model: "gemini-nano-banana-2.1",
    input: buildImagePrompt(asana),
    response_format: {
      type: "image",
      aspect_ratio: "2:3",
      image_size: "1K",
      mime_type: "image/jpeg",
    },
    store: false,
  });
  const base64 = interaction.output_image?.data;
  if (!base64) throw new Error(`No image returned for ${asana.slug}`);
  const outPath = resolve(outDir, `${asana.slug}.jpg`);
  writeFileSync(outPath, Buffer.from(base64, "base64"));
  console.log(`[gemini-image] wrote ${outPath}`);
}

async function generateVideo(ai: GoogleGenAI, asana: Asana, videoDir: string, captionDir: string) {
  mkdirSync(videoDir, { recursive: true });
  mkdirSync(captionDir, { recursive: true });
  const prompt = buildVideoPrompt(asana);
  const existingPoster = resolve(process.cwd(), "client", "public", "poses", `${asana.slug}.png`);
  const input = existsSync(existingPoster)
    ? [
        {
          type: "image" as const,
          data: readFileSync(existingPoster).toString("base64"),
          mime_type: "image/png",
        },
        { type: "text" as const, text: prompt },
      ]
    : prompt;

  const interaction = await ai.interactions.create({
    model: "gemini-omni-1.2-flash",
    input,
    response_format: {
      type: "video",
      aspect_ratio: "16:9",
      resolution: "720p",
      duration: "10s",
    },
    store: false,
  });
  const base64 = interaction.output_video?.data;
  if (!base64) throw new Error(`No video returned for ${asana.slug}`);
  const mp4Path = resolve(videoDir, `${asana.slug}-gemini.mp4`);
  const vttPath = resolve(captionDir, `${asana.slug}-gemini.vtt`);
  writeFileSync(mp4Path, Buffer.from(base64, "base64"));
  writeFileSync(vttPath, buildCaptionsVtt(asana), "utf-8");
  console.log(`[gemini-video] wrote ${mp4Path} + ${vttPath}`);
}

async function generateTts(asana: Asana, outDir: string) {
  mkdirSync(outDir, { recursive: true });
  const script = [
    `${asana.english}, ${asana.sanskrit}.`,
    ...asana.steps.map((s) => s.text),
    `Hold gently for ${asana.hold}, breathing steadily.`,
  ].join(" ");
  const wav = await synthesizeGeminiTts(script);
  const outPath = resolve(outDir, `pose-${asana.slug}.wav`);
  writeFileSync(outPath, wav);
  console.log(`[gemini-tts] wrote ${outPath}`);
}

async function main() {
  const opts = parseArgs(process.argv);
  const targets: Asana[] = [];

  if (opts.slug) {
    const a = asanaBySlug(opts.slug);
    if (!a) {
      console.error(`Unknown slug: ${opts.slug}`);
      process.exit(1);
    }
    targets.push(a);
  } else if (opts.missingWithheld) {
    for (const s of Object.keys(POSE_IMAGE_MISMATCHES)) {
      const a = asanaBySlug(s);
      if (a) targets.push(a);
    }
  } else if (opts.missingVideos) {
    for (const a of ASANAS) {
      if (!hasAiTrainerLesson(a.slug)) {
        targets.push(a);
        if (targets.length >= opts.limit) break;
      }
    }
  } else {
    console.error("Pass --slug <slug>, --missing-withheld, or --missing-videos");
    process.exit(2);
  }

  if (opts.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          kind: opts.kind,
          count: targets.length,
          slugs: targets.map((t) => t.slug),
        },
        null,
        2,
      ),
    );
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    console.error("GEMINI_API_KEY is required to generate assets.");
    process.exit(3);
  }
  const ai = new GoogleGenAI({ apiKey });

  const imageOut = resolve(process.cwd(), ".data", "gemini-poses", "images");
  const videoOut = resolve(process.cwd(), ".data", "gemini-poses", "videos");
  const captionOut = resolve(process.cwd(), ".data", "gemini-poses", "captions");
  const ttsOut = resolve(process.cwd(), ".data", "tts-cache");

  for (const asana of targets) {
    if (opts.kind === "image" || opts.kind === "all") {
      await generateImage(ai, asana, imageOut);
    }
    if (opts.kind === "video" || opts.kind === "all") {
      await generateVideo(ai, asana, videoOut, captionOut);
    }
    if (opts.kind === "tts" || opts.kind === "all") {
      await generateTts(asana, ttsOut);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
