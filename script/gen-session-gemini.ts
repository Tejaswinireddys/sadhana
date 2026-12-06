/**
 * Google AI Yoga Session Asset Generator (`npm run gen:sessions-gemini`)
 *
 * Uses @google/genai to produce teacher scripts, cover images, preview videos,
 * and calm opening narration for every yoga session in Sadhana:
 *   - 16 curated sessions in `AI_YOGA_SESSIONS`
 *   - 6 mood sessions in `QUICK_SESSIONS`
 *   - 28 flows & programs in `PATHWAYS`
 *   - 6 video classes in `PLACEHOLDER_CLASSES`
 *
 * Usage examples:
 *   npm run gen:sessions-gemini -- --all --dry-run
 *   GEMINI_API_KEY=... npm run gen:sessions-gemini -- --id morning-mobility-wake --kind script,tts
 *   GEMINI_API_KEY=... npm run gen:sessions-gemini -- --group classes --kind image,video
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { AI_YOGA_SESSIONS } from "../client/src/data/aiYogaSessions";
import { QUICK_SESSIONS } from "../client/src/data/quickSessions";
import { PATHWAYS, asanaBySlug } from "../client/src/data/content";
import { PLACEHOLDER_CLASSES } from "../server/classSeed";
import {
  ensureGeminiSessionAudio,
  generateGeminiSessionScript,
} from "../server/gemini";

type SessionTarget = {
  id: string;
  group: "studio" | "quick" | "pathway" | "class";
  title: string;
  intent: string;
  poseSlugs: string[];
};

function collectAllTargets(): SessionTarget[] {
  const out: SessionTarget[] = [];

  for (const s of AI_YOGA_SESSIONS) {
    out.push({
      id: s.id,
      group: "studio",
      title: s.title,
      intent: s.intent,
      poseSlugs: s.poses.map((p) => p.slug),
    });
  }

  for (const q of QUICK_SESSIONS) {
    out.push({
      id: `quick-${q.id}`,
      group: "quick",
      title: q.label,
      intent: q.intent,
      poseSlugs: q.poses.map((p) => p.slug),
    });
  }

  for (const p of PATHWAYS) {
    const poses =
      p.flowPoses?.map((x) => x.asanaSlug) ??
      p.dailyPlan?.[0]?.poses.map((x) => x.asanaSlug) ??
      p.weekPlan[0]?.poses.map((x) => x.asanaSlug) ??
      [p.targetImgSlug];
    out.push({
      id: `pathway-${p.slug}`,
      group: "pathway",
      title: p.name,
      intent: p.tagline || p.summary,
      poseSlugs: poses.filter((s) => Boolean(asanaBySlug(s))),
    });
  }

  for (const c of PLACEHOLDER_CLASSES) {
    const thumbSlug = c.thumbnailUrl?.match(/\/poses\/([^/.]+)\./)?.[1] ?? "tadasana";
    out.push({
      id: `class-${c.slug}`,
      group: "class",
      title: c.title,
      intent: c.description,
      poseSlugs: [thumbSlug],
    });
  }

  return out;
}

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let id = "";
  let group = "all";
  let kind = "script,tts";
  let all = false;
  let dryRun = false;
  let limit = 5;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--id" && args[i + 1]) id = args[++i]!;
    else if (a === "--group" && args[i + 1]) group = args[++i]!;
    else if (a === "--kind" && args[i + 1]) kind = args[++i]!;
    else if (a === "--all") all = true;
    else if (a === "--dry-run") dryRun = true;
    else if (a === "--limit" && args[i + 1]) limit = Math.max(1, Number(args[++i]) || 5);
  }
  return {
    id,
    group,
    kinds: new Set(kind.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean)),
    all,
    dryRun,
    limit,
  };
}

async function main() {
  const opts = parseArgs(process.argv);
  const catalog = collectAllTargets();

  let selected = catalog;
  if (opts.id) {
    selected = catalog.filter((t) => t.id === opts.id);
  } else if (opts.group !== "all") {
    selected = catalog.filter((t) => t.group === opts.group);
  } else if (!opts.all) {
    console.error("Pass --all, --group <studio|quick|pathway|class>, or --id <sessionId>");
    process.exit(2);
  }

  if (!opts.dryRun && !opts.id) {
    selected = selected.slice(0, opts.limit);
  }

  if (opts.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          totalSessionsInApp: catalog.length,
          selectedCount: selected.length,
          kinds: [...opts.kinds],
          byGroup: {
            studio: catalog.filter((x) => x.group === "studio").length,
            quick: catalog.filter((x) => x.group === "quick").length,
            pathway: catalog.filter((x) => x.group === "pathway").length,
            class: catalog.filter((x) => x.group === "class").length,
          },
          sampleIds: selected.slice(0, 12).map((x) => x.id),
        },
        null,
        2,
      ),
    );
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    console.error("GEMINI_API_KEY is required.");
    process.exit(3);
  }
  const ai = new GoogleGenAI({ apiKey });

  const scriptDir = resolve(process.cwd(), ".data", "gemini-sessions", "scripts");
  const imgDir = resolve(process.cwd(), ".data", "gemini-sessions", "images");
  const vidDir = resolve(process.cwd(), ".data", "gemini-sessions", "videos");
  mkdirSync(scriptDir, { recursive: true });
  mkdirSync(imgDir, { recursive: true });
  mkdirSync(vidDir, { recursive: true });

  for (const t of selected) {
    if (opts.kinds.has("script")) {
      const script = await generateGeminiSessionScript(
        {
          title: t.title,
          intent: t.intent,
          poseSlugs: t.poseSlugs,
          level: "beginner",
        },
        ai,
      );
      const outPath = resolve(scriptDir, `${t.id}.json`);
      writeFileSync(outPath, JSON.stringify(script, null, 2), "utf-8");
      console.log(`[gemini-session-script] wrote ${outPath}`);
    }

    if (opts.kinds.has("tts")) {
      const audio = await ensureGeminiSessionAudio(
        {
          sessionId: t.id,
          title: t.title,
          intent: t.intent,
          poseSlugs: t.poseSlugs,
        },
        { client: ai },
      );
      console.log(`[gemini-session-tts] ready ${audio.url} (cached=${audio.cached})`);
    }

    if (opts.kinds.has("image")) {
      const res = await ai.interactions.create({
        model: "gemini-nano-banana-2.1",
        input: `Warm, calm yoga studio editorial artwork for "${t.title}". ${t.intent}. Soft sage and warm cream palette, natural daylight, serene mat space, no text or watermarks.`,
        response_format: {
          type: "image",
          aspect_ratio: "16:9",
          image_size: "1K",
          mime_type: "image/jpeg",
        },
        store: false,
      });
      if (res.output_image?.data) {
        const outPath = resolve(imgDir, `${t.id}.jpg`);
        writeFileSync(outPath, Buffer.from(res.output_image.data, "base64"));
        console.log(`[gemini-session-image] wrote ${outPath}`);
      }
    }

    if (opts.kinds.has("video")) {
      const firstPose = asanaBySlug(t.poseSlugs[0] ?? "tadasana")?.english ?? "Mountain Pose";
      const res = await ai.interactions.create({
        model: "gemini-omni-1.2-flash",
        input: `Calm 16:9 yoga studio instruction clip introducing "${t.title}", beginning in ${firstPose}. Smooth continuous movement, natural lighting, no text or cuts.`,
        response_format: {
          type: "video",
          aspect_ratio: "16:9",
          resolution: "720p",
          duration: "10s",
        },
        store: false,
      });
      if (res.output_video?.data) {
        const outPath = resolve(vidDir, `${t.id}.mp4`);
        writeFileSync(outPath, Buffer.from(res.output_video.data, "base64"));
        console.log(`[gemini-session-video] wrote ${outPath}`);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
