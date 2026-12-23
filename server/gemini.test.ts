import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { describe, it } from "node:test";
import express from "express";
import { bootServer } from "./boot";
import { mountStaticMedia } from "./mountStaticMedia";
import {
  DEFAULT_GEMINI_MODEL,
  POSE_CHECK_DISCLAIMER,
  composeGeminiSequence,
  geminiStatus,
  generateGeminiSessionScript,
  poseCheckAnalyze,
  poseGuideAsk,
  sanitizeGeminiSequenceOutput,
} from "./gemini";
import {
  buildUnderstandableVideoPrompt,
  buildUnderstandableVtt,
  buildVideoNarrationScript,
  geminiVideoPaths,
  generateUnderstandablePoseVideo,
  getGeneratedPoseVideoStatus,
} from "./geminiVideo";
import { resolveTtsProvider, ttsConfigured } from "./tts";
import { ASANAS, asanaBySlug, breathBySlug } from "../client/src/data/content";
import { AI_YOGA_SESSIONS, aiYogaSessionMinutes } from "../client/src/data/aiYogaSessions";
import { poseCoachCuesFor } from "../client/src/lib/poseCoach";
import { finalizeGeminiSequence } from "../client/src/lib/yogaTrainer";

delete process.env.DATABASE_URL;

/** Movie duration from the MP4 `mvhd` box. CI runners often lack ffprobe. */
function mp4DurationSeconds(buf: Buffer): number | null {
  const walk = (start: number, end: number): number | null => {
    let offset = start;
    while (offset + 8 <= end) {
      let size = buf.readUInt32BE(offset);
      const type = buf.toString("ascii", offset + 4, offset + 8);
      let header = 8;
      if (size === 1) {
        if (offset + 16 > end) return null;
        size = Number(buf.readBigUInt64BE(offset + 8));
        header = 16;
      } else if (size === 0) {
        size = end - offset;
      }
      if (size < header || offset + size > end) return null;
      if (type === "mvhd") {
        const version = buf[offset + header];
        if (version === 1) {
          const timescale = buf.readUInt32BE(offset + header + 20);
          const duration = Number(buf.readBigUInt64BE(offset + header + 24));
          return timescale > 0 ? duration / timescale : null;
        }
        const timescale = buf.readUInt32BE(offset + header + 12);
        const duration = buf.readUInt32BE(offset + header + 16);
        return timescale > 0 ? duration / timescale : null;
      }
      if (type === "moov" || type === "trak" || type === "mdia") {
        const found = walk(offset + header, offset + size);
        if (found != null) return found;
      }
      offset += size;
    }
    return null;
  };
  return walk(0, buf.length);
}

function lastVttCueEndSeconds(vtt: string): number | null {
  const matches = [...vtt.matchAll(/-->\s*(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  const last = matches.at(-1);
  if (!last) return null;
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}

describe("Gemini status & TTS config", () => {
  it("reports local zero-key fallbacks enabled and Vision/TTS disabled when GEMINI_API_KEY is absent", () => {
    const status = geminiStatus({});
    assert.equal(status.configured, false);
    assert.equal(status.localFallbackAvailable, true);
    assert.equal(status.model, DEFAULT_GEMINI_MODEL);
    assert.equal(status.features.poseGuide, true);
    assert.equal(status.features.poseCheck, false);
    assert.equal(status.features.sequenceComposer, true);
    assert.equal(status.features.sessionStudio, true);
    assert.equal(status.features.neuralTts, false);
  });

  it("reports configured when GEMINI_API_KEY is present", () => {
    const status = geminiStatus({ GEMINI_API_KEY: "test-key" });
    assert.equal(status.configured, true);
    assert.equal(status.localFallbackAvailable, true);
    assert.equal(status.features.poseGuide, true);
    assert.equal(status.features.poseCheck, true);
    assert.equal(status.features.sequenceComposer, true);
    assert.equal(status.features.sessionStudio, true);
    assert.equal(status.features.neuralTts, true);
  });

  it("uses Gemini TTS as fallback when GEMINI_API_KEY is set", () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevProvider = process.env.TTS_PROVIDER;
    try {
      delete process.env.TTS_PROVIDER;
      process.env.GEMINI_API_KEY = "test-key";
      assert.equal(resolveTtsProvider(), "gemini");
      assert.equal(ttsConfigured(), true);
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevProvider === undefined) delete process.env.TTS_PROVIDER;
      else process.env.TTS_PROVIDER = prevProvider;
    }
  });
});

describe("Gemini pose guide & vision check", () => {
  it("answers pose guide questions with stateful interaction id", async () => {
    let capturedParams: Record<string, unknown> | null = null;
    const mockClient = {
      interactions: {
        create: async (params: Record<string, unknown>) => {
          capturedParams = params;
          return {
            id: "inter_123",
            output_text: "Keep a generous bend in your knees so your spine stays long.",
          };
        },
      },
    } as unknown as Parameters<typeof poseGuideAsk>[1];

    const res = await poseGuideAsk(
      {
        slug: "adho-mukha-svanasana",
        question: "My hamstrings are very tight. Any tips?",
        level: "beginner",
        previousInteractionId: "inter_100",
      },
      mockClient,
    );

    assert.equal(res.slug, "adho-mukha-svanasana");
    assert.equal(res.interactionId, "inter_123");
    assert.match(res.answer, /bend in your knees/i);
    assert.equal(capturedParams?.model, DEFAULT_GEMINI_MODEL);
    assert.equal(capturedParams?.previous_interaction_id, "inter_100");
    assert.match(String(capturedParams?.system_instruction), /Downward-Facing Dog/);
  });

  it("rejects unknown pose slugs", async () => {
    await assert.rejects(
      () =>
        poseGuideAsk({
          slug: "not-a-real-asana",
          question: "How do I do this?",
          level: "beginner",
        }),
      /Unknown pose slug/,
    );
  });

  it("parses structured vision pose check output and includes disclaimer", async () => {
    let sentImage = false;
    const mockClient = {
      interactions: {
        create: async (params: { input?: unknown[] }) => {
          sentImage = Array.isArray(params.input) && params.input.some((p: any) => p?.type === "image");
          return {
            id: "inter_vis_1",
            output_text: JSON.stringify({
              confidence: "partial",
              observedAlignment: "Your front knee appears slightly past the ankle.",
              refinements: [
                "Widen your stance by a couple of inches.",
                "Stack your front knee directly over the ankle.",
              ],
              propSuggestion: "Place a folded blanket under the back knee if needed.",
              safetyReminder: "Ease back if you feel pinching in the front knee.",
            }),
          };
        },
      },
    } as unknown as Parameters<typeof poseCheckAnalyze>[1];

    const res = await poseCheckAnalyze(
      {
        slug: "virabhadrasana-ii",
        imageBase64: "A".repeat(64),
        mimeType: "image/jpeg",
        level: "beginner",
      },
      mockClient,
    );

    assert.equal(sentImage, true);
    assert.equal(res.confidence, "partial");
    assert.equal(res.refinements.length, 2);
    assert.equal(res.disclaimer, POSE_CHECK_DISCLAIMER);
  });
});

describe("Gemini sequence composer grounding & safety", () => {
  it("strips hallucinated slugs and contraindicated poses", () => {
    const out = sanitizeGeminiSequenceOutput(
      {
        title: "Wrist-Friendly Evening Flow",
        reasoning: "Gentle sequence avoiding wrist weight.",
        poses: [
          { slug: "invented-fake-pose", holdSeconds: 30, sides: "once", why: "Fake", arcSlot: 1 },
          { slug: "kumbhakasana", holdSeconds: 30, sides: "once", why: "Plank", arcSlot: 2 },
          { slug: "sukhasana", holdSeconds: 45, sides: "once", why: "Centering", arcSlot: 0 },
          { slug: "savasana", holdSeconds: 60, sides: "once", why: "Rest", arcSlot: 5 },
        ],
        safetyNotes: [],
      },
      {
        prompt: "Gentle evening flow without wrist strain",
        timeMinutes: 10,
        body: ["Sore"],
        soreParts: ["Wrists"],
        audience: "All",
      },
      DEFAULT_GEMINI_MODEL,
    );

    const slugs = out.poses.map((p) => p.slug);
    assert.ok(!slugs.includes("invented-fake-pose"));
    assert.ok(!slugs.includes("kumbhakasana"), "Plank should be filtered out for sore wrists");
    assert.deepEqual(slugs, ["sukhasana", "savasana"]);
    assert.ok(out.safetyNotes.some((n) => /wrists/i.test(n)));
  });

  it("composes sequence via mock client and converts cleanly into a TrainerSession", async () => {
    const mockClient = {
      interactions: {
        create: async () => ({
          id: "inter_seq_1",
          output_text: JSON.stringify({
            title: "Steady Grounding Flow",
            reasoning: "Opens tight hips and finishes quietly.",
            poses: [
              { slug: "sukhasana", holdSeconds: 30, sides: "once", why: "Settle breath", arcSlot: 0 },
              { slug: "marjaryasana-bitilasana", holdSeconds: 30, sides: "once", why: "Warm spine", arcSlot: 1 },
              { slug: "virabhadrasana-ii", holdSeconds: 30, sides: "each", why: "Build steadiness", arcSlot: 2 },
              { slug: "balasana", holdSeconds: 30, sides: "once", why: "Cool down", arcSlot: 4 },
              { slug: "savasana", holdSeconds: 45, sides: "once", why: "Rest", arcSlot: 5 },
            ],
            safetyNotes: [],
          }),
        }),
      },
    } as unknown as Parameters<typeof composeGeminiSequence>[1];

    const composed = await composeGeminiSequence(
      {
        prompt: "10 minute grounding hip flow",
        timeMinutes: 10,
        body: ["Great"],
        soreParts: [],
        audience: "All",
      },
      mockClient,
    );
    assert.equal(composed.poses.length, 5);

    const session = finalizeGeminiSequence(composed, {
      requestedNeed: "calm",
      experience: "new",
    });
    assert.ok(session.poses.length >= 3);
    assert.ok(session.totalMinutes > 0);
    assert.match(session.reasoning, /Steady Grounding Flow/);
  });
});

describe("All 207 poses work in Pose Coach", () => {
  it("generates cues for every single pose in ASANAS", () => {
    assert.equal(ASANAS.length, 207);
    for (const a of ASANAS) {
      const cues = poseCoachCuesFor(a.slug);
      assert.ok(cues.length >= 3, `${a.slug} should have at least 3 cues`);
    }
  });
});

describe("Gemini HTTP routes", () => {
  it("serves /api/gemini/status and returns 400/501 appropriately", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevGoogleKey = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;

    const server = await bootServer({
      port: 0,
      host: "127.0.0.1",
      schedulers: false,
      mountFrontend: () => undefined,
    });

    try {
      await server.ready;
      const base = `http://127.0.0.1:${server.port}`;

      const statusRes = await fetch(`${base}/api/gemini/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as { configured: boolean };
      assert.equal(statusJson.configured, false);

      const badGuide = await fetch(`${base}/api/gemini/pose-guide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "../etc", question: "hi" }),
      });
      assert.equal(badGuide.status, 400);

      const guideFallback = await fetch(`${base}/api/gemini/pose-guide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "tadasana", question: "How do I align my feet?" }),
      });
      assert.equal(guideFallback.status, 200);
      const guideFallbackJson = (await guideFallback.json()) as { model: string; answer: string };
      assert.equal(guideFallbackJson.model, "local-catalog-guide");
      assert.ok(guideFallbackJson.answer.length > 20);

      const unconfiguredCheck = await fetch(`${base}/api/gemini/pose-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "tadasana",
          imageBase64: "A".repeat(64),
          mimeType: "image/jpeg",
        }),
      });
      assert.equal(unconfiguredCheck.status, 501);

      const composeFallback = await fetch(`${base}/api/gemini/compose-sequence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "15 minute hip opener",
          timeMinutes: 15,
        }),
      });
      assert.equal(composeFallback.status, 200);
      const composeJson = (await composeFallback.json()) as { model: string; poses: unknown[] };
      assert.equal(composeJson.model, "local-catalog-composer");
      assert.ok(composeJson.poses.length >= 4);

      const scriptFallback = await fetch(`${base}/api/gemini/session-script`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Morning Mobility",
          poseSlugs: ["tadasana", "balasana"],
        }),
      });
      assert.equal(scriptFallback.status, 200);
      const scriptJson = (await scriptFallback.json()) as { model: string; transitions: unknown[] };
      assert.equal(scriptJson.model, "local-catalog-script");
      assert.equal(scriptJson.transitions.length, 2);

      const badAudio = await fetch(`${base}/api/gemini/session-audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "../bad",
          title: "Morning Mobility",
          poseSlugs: ["tadasana"],
        }),
      });
      assert.equal(badAudio.status, 400);

      const unconfiguredAudio = await fetch(`${base}/api/gemini/session-audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "morning-mobility-wake",
          title: "Morning Mobility",
          poseSlugs: ["tadasana", "balasana"],
        }),
      });
      assert.equal(unconfiguredAudio.status, 501);

      const videoStatus = await fetch(`${base}/api/gemini/pose-video/vrksasana`);
      assert.equal(videoStatus.status, 200);
      const videoStatusJson = (await videoStatus.json()) as { ready: boolean; slug: string };
      assert.equal(videoStatusJson.slug, "vrksasana");

      const localVideo = await fetch(`${base}/api/gemini/pose-video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "vrksasana" }),
      });
      assert.equal(localVideo.status, 200);
      const localVideoJson = (await localVideo.json()) as { ready: boolean; videoUrl: string };
      assert.equal(localVideoJson.ready, true);
      assert.equal(localVideoJson.videoUrl, "/media/gemini-videos/vrksasana.mp4");
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      if (prevGoogleKey !== undefined) process.env.GOOGLE_API_KEY = prevGoogleKey;
      await server.close();
    }
  });

  it("mounts /media/gemini-videos with JSON 404 for missing videos", async () => {
    const app = express();
    mountStaticMedia(app);
    const srv = app.listen(0, "127.0.0.1");
    await new Promise<void>((r) => srv.once("listening", r));
    try {
      const addr = srv.address() as { port: number };
      const missingVideoFile = await fetch(
        `http://127.0.0.1:${addr.port}/media/gemini-videos/does-not-exist-xyz.mp4`,
      );
      assert.equal(missingVideoFile.status, 404);
      assert.match(missingVideoFile.headers.get("content-type") || "", /json/i);
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });
});

describe("AI yoga sessions library & Gemini session script", () => {
  it("contains 16 valid sessions grounded in catalog asanas and breath exercises", () => {
    assert.equal(AI_YOGA_SESSIONS.length, 16);
    const ids = new Set<string>();
    for (const s of AI_YOGA_SESSIONS) {
      assert.ok(!ids.has(s.id), `duplicate session id ${s.id}`);
      ids.add(s.id);
      assert.ok(s.poses.length >= 5, `${s.id} too short`);
      for (const p of s.poses) {
        assert.ok(asanaBySlug(p.slug), `${s.id} has unknown pose ${p.slug}`);
        assert.ok(p.holdSeconds >= 15);
      }
      if (s.breathSlug) {
        assert.ok(breathBySlug(s.breathSlug), `${s.id} has unknown breath ${s.breathSlug}`);
      }
      assert.ok(aiYogaSessionMinutes(s) >= 5, `${s.id} invalid derived duration`);
    }
  });

  it("generates grounded teacher cues for a session via mock client", async () => {
    const mockClient = {
      interactions: {
        create: async () => ({
          id: "inter_sess_1",
          output_text: JSON.stringify({
            openingCue: "Settle tall in Easy Seat and soften your shoulders.",
            transitions: [
              { slug: "sukhasana", cue: "Feel both sit bones root down." },
              { slug: "savasana", cue: "Lengthen out onto your back and release effort." },
            ],
            closingCue: "Take three quiet breaths before sitting up.",
          }),
        }),
      },
    } as unknown as Parameters<typeof generateGeminiSessionScript>[1];

    const script = await generateGeminiSessionScript(
      {
        title: "Calm Arrival",
        poseSlugs: ["sukhasana", "savasana"],
        level: "beginner",
      },
      mockClient,
    );
    assert.equal(script.transitions.length, 2);
    assert.match(script.openingCue, /Easy Seat/);
  });
});

describe("Understandable Gemini pose video generation", () => {
  it("builds step-by-step prompts, prop accuracy notes, and valid WebVTT captions", () => {
    const salamba = asanaBySlug("salamba-balasana")!;
    const prompt = buildUnderstandableVideoPrompt(salamba);
    assert.match(prompt, /bolster/i);
    assert.match(prompt, /Step 1:/);

    const script = buildVideoNarrationScript(salamba);
    assert.match(script, /Supported Child's Pose/);
    assert.match(script, /Modify anytime:/);

    const vtt = buildUnderstandableVtt(salamba, 25);
    assert.match(vtt, /^WEBVTT/m);
    assert.doesNotMatch(vtt, /\d{2}:\d{2}:\d{2},\d{3}/);
    assert.match(vtt, /Step 1:/);
  });

  it("generates and caches 25s extended video + TTS narration + captions via mock client", async () => {
    const testSlug = "parighasana";
    const paths = geminiVideoPaths(testSlug);
    for (const p of Object.values(paths)) {
      rmSync(p, { force: true });
    }

    let calls = 0;
    const mockClient = {
      interactions: {
        create: async (params: { model?: string; previous_interaction_id?: string }) => {
          calls += 1;
          if (params.model === "gemini-3.8-flash-tts") {
            return {
              id: "inter_tts",
              output_audio: { data: Buffer.from("RIFFfakewav").toString("base64"), mime_type: "audio/wav" },
            };
          }
          return {
            id: params.previous_interaction_id ? "inter_ext" : "inter_base",
            output_video: { data: Buffer.from("fake-mp4-bytes").toString("base64"), mime_type: "video/mp4" },
          };
        },
      },
    } as unknown as Parameters<typeof generateUnderstandablePoseVideo>[1] extends infer O
      ? O extends { client?: infer C }
        ? C
        : never
      : never;

    try {
      const status = await generateUnderstandablePoseVideo(
        { slug: testSlug, extendTo25s: true, withNarration: true },
        { client: mockClient, skipFfmpeg: true },
      );
      assert.equal(calls, 3, "expected base video + extension + TTS calls");
      assert.equal(status.ready, true);
      assert.equal(status.videoUrl, `/media/gemini-videos/${testSlug}.mp4`);
      assert.equal(status.captionsUrl, `/media/gemini-videos/${testSlug}.vtt`);
      assert.equal(status.hasNarration, true);
      assert.equal(getGeneratedPoseVideoStatus(testSlug).ready, true);
    } finally {
      for (const p of Object.values(paths)) {
        rmSync(p, { force: true });
      }
    }
  });
});

describe("sharp production dependency", () => {
  it("stays in dependencies so npm prune --omit=dev cannot drop it before start", () => {
    // esbuild externalizes sharp (script/build.ts) and localPoseVideo.ts
    // imports it while dist/index.cjs is evaluated. Render then prunes
    // devDependencies. A devDependency here is the MODULE_NOT_FOUND crash.
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    assert.equal(typeof pkg.dependencies?.sharp, "string");
    assert.equal(pkg.devDependencies?.sharp, undefined);
  });
});

describe("pose video generation is operator-only", () => {
  it("hides model-generated clips from visitors and keeps local walkthroughs", async () => {
    const { publicPoseVideoStatus } = await import("./geminiRoutes");
    const base = {
      slug: "tadasana",
      ready: true,
      videoUrl: "/media/gemini-videos/tadasana.mp4",
      captionsUrl: "/media/gemini-videos/tadasana.vtt",
      posterUrl: "/media/gemini-videos/tadasana.jpg",
      hasNarration: true,
    };
    const local = publicPoseVideoStatus({ ...base, model: "local-narrated-walkthrough" });
    assert.equal(local.ready, true);
    const ai = publicPoseVideoStatus({ ...base, model: "gemini-omni-1.2-flash" });
    assert.equal(ai.ready, false);
    assert.equal(ai.videoUrl, null);
  });

  it("requires a matching GEMINI_VIDEO_ADMIN_KEY for paid generation", async () => {
    const { hasVideoOperatorKey } = await import("./geminiRoutes");
    const prev = process.env.GEMINI_VIDEO_ADMIN_KEY;
    try {
      delete process.env.GEMINI_VIDEO_ADMIN_KEY;
      assert.equal(hasVideoOperatorKey("anything"), false);
      // In-process placeholder for this assertion only; not a real credential.
      process.env.GEMINI_VIDEO_ADMIN_KEY = "placeholder-not-a-credential";
      assert.equal(hasVideoOperatorKey(undefined), false);
      assert.equal(hasVideoOperatorKey("wrong"), false);
      assert.equal(hasVideoOperatorKey("placeholder-not-a-credential"), true);
    } finally {
      if (prev === undefined) delete process.env.GEMINI_VIDEO_ADMIN_KEY;
      else process.env.GEMINI_VIDEO_ADMIN_KEY = prev;
    }
  });
});

describe("local narrated walkthrough slide layout", () => {
  it("keeps modification text above the bottom video controls safe zone without truncation", async () => {
    const { buildLocalSlidesForAsana, buildLocalSlideSvg } = await import("./localPoseVideo");
    for (const slug of ["ardha-matsyendrasana", "ardha-baddha-padmottanasana"]) {
      const asana = asanaBySlug(slug);
      assert.ok(asana);
      const slides = buildLocalSlidesForAsana(asana, null);
      const stepSlide = slides.find((s) => s.stepIndex > 0);
      assert.ok(stepSlide);
      const svg = buildLocalSlideSvg(asana, stepSlide);
      const ys = [...svg.matchAll(/<text\b[^>]*\by="(\d+)"/g)].map((m) => Number(m[1]));
      assert.ok(ys.length > 0);
      assert.ok(Math.max(...ys) <= 565, `${slug} text y=${Math.max(...ys)} exceeds safe zone`);
      const lastWord = asana.modifications.trim().split(/\s+/).pop()!;
      assert.ok(svg.includes(lastWord), `${slug} truncated modification word "${lastWord}"`);
      assert.ok(svg.includes("Picture: catalog illustration"), `${slug} missing catalog-illustration label`);
    }
  });

  it("keeps a generated walkthrough within a second of its narration", async (t) => {
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const execFileAsync = promisify(execFile);
    try {
      await execFileAsync("ffmpeg", ["-version"]);
      await execFileAsync("ffprobe", ["-version"]);
    } catch {
      // CI runners often lack ffmpeg/ffprobe. The bundled-asset check below
      // still pins every shipped walkthrough to its caption track.
      t.skip("ffmpeg/ffprobe unavailable");
      return;
    }
    const { generateLocalNarratedPoseVideo } = await import("./localPoseVideo");
    await generateLocalNarratedPoseVideo("tadasana", { force: true });
    const probe = async (filePath: string) => {
      const { stdout } = await execFileAsync("ffprobe", [
        "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nk=1", filePath,
      ]);
      return Number(String(stdout).trim());
    };
    const video = await probe(".data/gemini-videos/tadasana.mp4");
    const voice = await probe("client/public/voice/pose-tadasana.mp3");
    assert.ok(Math.abs(video - voice) <= 1, `walkthrough ${video}s vs narration ${voice}s`);
  });

  it("ships bundled walkthroughs that end with their narration", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const slugs = readdirSync("assets/gemini-videos")
      .filter((name) => name.endsWith(".mp4"))
      .map((name) => name.replace(/\.mp4$/, ""));
    assert.equal(slugs.length, 207);
    const mismatches: string[] = [];
    for (const slug of slugs) {
      const video = mp4DurationSeconds(readFileSync(`assets/gemini-videos/${slug}.mp4`));
      const captions = lastVttCueEndSeconds(readFileSync(`assets/gemini-videos/${slug}.vtt`, "utf8"));
      if (video == null || captions == null || Math.abs(video - captions) > 1) {
        mismatches.push(`${slug} video ${video}s captions ${captions}s`);
      }
    }
    assert.deepEqual(mismatches, []);
  });

  it("supports tight image frame boxes for landscape and portrait illustrations", async () => {
    const { buildLocalSlidesForAsana, buildLocalSlideSvg } = await import("./localPoseVideo");
    const balasana = asanaBySlug("balasana");
    assert.ok(balasana);
    const slides = buildLocalSlidesForAsana(balasana, null);
    const svg = buildLocalSlideSvg(balasana, slides[0]!, { x: 66, y: 158, width: 436, height: 300 });
    assert.ok(svg.includes('x="66" y="158" width="436" height="300"'));
  });
});
