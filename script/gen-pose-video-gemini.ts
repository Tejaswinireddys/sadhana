/**
 * Generate user-understandable, narrated instructional yoga pose videos
 * using Google AI tools (`gemini-omni-1.2-flash` + `gemini-3.8-flash-tts`)
 * and `ffmpeg` audio/caption packaging into `.data/gemini-videos/`.
 *
 * Usage:
 *   npm run gen:pose-video-gemini -- --missing --dry-run
 *   GEMINI_API_KEY=... npm run gen:pose-video-gemini -- --slug vrksasana
 *   GEMINI_API_KEY=... npm run gen:pose-video-gemini -- --missing --limit 5
 */
import "dotenv/config";
import { ASANAS, asanaBySlug } from "../client/src/data/content";
import { AI_TRAINER_LESSON_SLUGS } from "../client/src/data/aiTrainerLessons";
import {
  buildNarrationScriptForDryRun,
  dryRunList,
} from "./poseVideoDryRunHelper";
import {
  generateUnderstandablePoseVideo,
  getGeneratedPoseVideoStatus,
} from "../server/geminiVideo";

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let slug = "";
  let missing = false;
  let all = false;
  let dryRun = false;
  let limit = 3;
  let concurrency = 4;
  let short15s = false;
  let silent = false;
  let force = false;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--slug" && args[i + 1]) slug = args[++i]!;
    else if (a === "--missing") missing = true;
    else if (a === "--all") all = true;
    else if (a === "--dry-run") dryRun = true;
    else if (a === "--15s") short15s = true;
    else if (a === "--silent") silent = true;
    else if (a === "--force") force = true;
    else if (a === "--limit" && args[i + 1]) limit = Math.max(1, Number(args[++i]) || 3);
    else if (a === "--concurrency" && args[i + 1]) concurrency = Math.max(1, Math.min(8, Number(args[++i]) || 4));
  }
  return { slug, missing, all, dryRun, limit, concurrency, short15s, silent, force };
}

async function main() {
  const opts = parseArgs(process.argv);
  let slugs: string[] = [];

  if (opts.slug) {
    const a = asanaBySlug(opts.slug);
    if (!a) {
      console.error(`Unknown pose slug: ${opts.slug}`);
      process.exit(1);
    }
    slugs = [a.slug];
  } else if (opts.missing) {
    slugs = ASANAS.map((a) => a.slug).filter(
      (s) => !AI_TRAINER_LESSON_SLUGS.includes(s) && !getGeneratedPoseVideoStatus(s).ready,
    );
  } else if (opts.all) {
    slugs = ASANAS.map((a) => a.slug).filter((s) => !getGeneratedPoseVideoStatus(s).ready);
  } else {
    console.error("Pass --slug <slug>, --missing, or --all");
    process.exit(2);
  }

  const batch = opts.dryRun ? slugs : slugs.slice(0, opts.limit);

  if (opts.dryRun) {
    console.log(
      JSON.stringify(
        dryRunList(batch, opts.short15s ? 15 : 25, !opts.silent),
        null,
        2,
      ),
    );
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    console.log(
      "[gen:pose-video-gemini] GEMINI_API_KEY unset — rendering local step-synced narrated videos via sharp + ffmpeg + pose MP3s.",
    );
  }

  let cursor = 0;
  let done = 0;
  const workerCount = apiKey ? 1 : Math.min(opts.concurrency, batch.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < batch.length) {
        const s = batch[cursor++]!;
        const status = await generateUnderstandablePoseVideo(
          {
            slug: s,
            extendTo25s: !opts.short15s,
            withNarration: !opts.silent,
          },
          { force: opts.force },
        );
        done += 1;
        console.log(`[gen:pose-video-gemini] (${done}/${batch.length}) ready: ${status.slug}`);
      }
    }),
  );
}

void buildNarrationScriptForDryRun;

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
