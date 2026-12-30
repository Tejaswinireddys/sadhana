/**
 * Gemini API integration powered by the official @google/genai Interactions API.
 *
 * All responses stay strictly grounded in Sadhana's reviewed 207-pose catalog:
 *   - Pose Q&A (`poseGuideAsk`) uses stateful Interactions with `previous_interaction_id`
 *   - Pose Vision Check (`poseCheckAnalyze`) evaluates a single submitted photo with
 *     explicit uncertainty handling and educational disclaimers
 *   - Sequence Composer (`composeGeminiSequence`) uses Structured Output and
 *     validates every returned slug + hold + contraindication against the catalog
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { ASANAS, asanaBySlug, type Asana } from "../client/src/data/content";
import { COACH_CATALOG, COACH_CATALOG_SLUGS } from "./coach-catalog";
import type {
  GeminiComposeSequenceRequest,
  GeminiComposeSequenceResponse,
  GeminiComposedPose,
  GeminiPoseCheckRequest,
  GeminiPoseCheckResponse,
  GeminiPoseGuideRequest,
  GeminiPoseGuideResponse,
  GeminiSessionAudioRequest,
  GeminiSessionAudioResponse,
  GeminiSessionScriptRequest,
  GeminiSessionScriptResponse,
  GeminiStatusResponse,
} from "@shared/geminiSchemas";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const DEFAULT_GEMINI_TTS_MODEL = "gemini-3.8-flash-tts";
export const POSE_CHECK_DISCLAIMER =
  "AI-generated alignment observation for educational self-check only — not medical advice or a substitute for a qualified teacher.";

export function geminiApiKey(env: Record<string, string | undefined> = process.env): string {
  return (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || "").trim();
}

export function isGeminiConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return geminiApiKey(env).length > 0;
}

export function geminiModelName(env: Record<string, string | undefined> = process.env): string {
  return (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
}

export function geminiStatus(env: Record<string, string | undefined> = process.env): GeminiStatusResponse {
  const configured = isGeminiConfigured(env);
  return {
    configured,
    localFallbackAvailable: true,
    model: geminiModelName(env),
    ttsModel: DEFAULT_GEMINI_TTS_MODEL,
    features: {
      poseGuide: true,
      poseCheck: configured,
      sequenceComposer: true,
      sessionStudio: true,
      neuralTts: configured,
    },
  };
}

export function createGeminiClient(options?: { apiVersion?: string; apiKey?: string }): GoogleGenAI {
  const apiKey = options?.apiKey ?? geminiApiKey();
  if (!apiKey) {
    throw Object.assign(
      new Error("Gemini API is not configured. Set GEMINI_API_KEY on the server."),
      { status: 501 },
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(options?.apiVersion ? { apiVersion: options.apiVersion } : {}),
  });
}

function formatPoseContext(asana: Asana, level: "beginner" | "intermediate" | "advanced"): string {
  const variation = asana.variations[level] ?? asana.variations.intermediate;
  const steps = (variation.steps && variation.steps.length > 0 ? variation.steps : asana.steps)
    .map((s, i) => `${i + 1}. ${s.text}`)
    .join("\n");
  const cautions = asana.avoidIf.length
    ? asana.avoidIf.map((a) => `- [${a.severity}] ${a.condition}`).join("\n")
    : "- General comfort only; stop if sharp pain occurs.";
  const props = variation.props.filter((p) => p !== "none");

  return [
    `Pose: ${asana.english} (${asana.sanskrit}) [slug: ${asana.slug}]`,
    `Category: ${asana.category} | Catalog difficulty: ${asana.difficulty} | Selected path: ${level}`,
    `Default hold: ${asana.hold} (~${asana.holdSeconds}s) | Focus: ${asana.bestFor.join(", ")}`,
    `Summary: ${asana.summary}`,
    `Variation description (${level}): ${variation.description}`,
    `Props (${level}): ${props.length ? props.join(", ") : "None"}`,
    `Steps:\n${steps}`,
    `Modifications: ${asana.modifications}`,
    `Care & cautions:\n${cautions}`,
  ].join("\n");
}

function extractOutputText(interaction: { output_text?: string | null; steps?: unknown[] }): string {
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    const parts: string[] = [];
    for (const step of interaction.steps as Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === "text" && typeof item.text === "string") {
            parts.push(item.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join("").trim();
  }
  return "";
}

function parseJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match?.[1]) {
      return JSON.parse(match[1].trim()) as T;
    }
    throw new Error("Gemini returned non-JSON structured output");
  }
}

export async function poseGuideAsk(
  req: GeminiPoseGuideRequest,
  clientOverride?: Pick<GoogleGenAI, "interactions">,
): Promise<GeminiPoseGuideResponse> {
  const asana = asanaBySlug(req.slug);
  if (!asana) {
    throw Object.assign(new Error(`Unknown pose slug: ${req.slug}`), { status: 404 });
  }

  const ai = clientOverride ?? createGeminiClient();
  const model = geminiModelName();
  const systemInstruction = [
    "You are Sadhana's calm, grounded yoga teaching assistant.",
    "Answer questions strictly using the provided pose reference, safe body mechanics, and gentle prop/variation ideas.",
    "Never diagnose medical conditions, prescribe treatments, or promise clinical cures.",
    "Always remind the practitioner to back off if they feel sharp pain, numbness, or joint pinching.",
    "Keep answers concise (3-6 sentences or brief bullet points) and easy to read mid-practice.",
    "",
    formatPoseContext(asana, req.level),
  ].join("\n");

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: req.question,
    ...(req.previousInteractionId
      ? { previous_interaction_id: req.previousInteractionId }
      : {}),
    generation_config: {
      max_output_tokens: 450,
    },
  });

  const answer = extractOutputText(interaction);
  if (!answer) {
    throw Object.assign(new Error("Gemini returned an empty guide response."), { status: 502 });
  }

  return {
    slug: asana.slug,
    answer,
    interactionId: interaction.id ?? null,
    model,
  };
}

const POSE_CHECK_SCHEMA = {
  type: "object",
  properties: {
    confidence: {
      type: "string",
      enum: ["clear", "partial", "uncertain"],
      description: "Whether the body and key joints for this pose are clearly visible in the image.",
    },
    observedAlignment: {
      type: "string",
      description: "1-2 plain sentences describing what is visible in the frame relative to the target pose.",
    },
    refinements: {
      type: "array",
      items: { type: "string" },
      description: "2-3 gentle, actionable alignment cues grounded in the pose steps.",
    },
    propSuggestion: {
      type: "string",
      description: "One helpful prop or easier variation suggestion for comfort.",
    },
    safetyReminder: {
      type: "string",
      description: "One concise joint-safety or breath reminder relevant to this pose.",
    },
  },
  required: ["confidence", "observedAlignment", "refinements", "propSuggestion", "safetyReminder"],
} as const;

export async function poseCheckAnalyze(
  req: GeminiPoseCheckRequest,
  clientOverride?: Pick<GoogleGenAI, "interactions">,
): Promise<GeminiPoseCheckResponse> {
  const asana = asanaBySlug(req.slug);
  if (!asana) {
    throw Object.assign(new Error(`Unknown pose slug: ${req.slug}`), { status: 404 });
  }

  // Strip optional data URI prefix if caller passed one
  const cleanBase64 = req.imageBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "");

  const ai = clientOverride ?? createGeminiClient();
  const model = geminiModelName();

  const prompt = [
    `Review this practitioner's photo for ${asana.english} (${asana.sanskrit}) at the ${req.level} path.`,
    req.note ? `Practitioner note: ${req.note}` : "",
    "If the image is dark, cropped, blurry, does not clearly show a person, or shows a completely different pose, set confidence to 'uncertain' and state honestly what could not be seen instead of guessing.",
    "Never judge or diagnose injuries; offer kind, practical alignment refinements grounded in the pose steps below.",
    "",
    formatPoseContext(asana, req.level),
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = await ai.interactions.create({
    model,
    system_instruction:
      "You are Sadhana's educational yoga alignment observer. Return accurate, encouraging, non-medical observations strictly matching the JSON schema.",
    input: [
      { type: "text", text: prompt },
      { type: "image", data: cleanBase64, mime_type: req.mimeType },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: POSE_CHECK_SCHEMA,
    },
    store: false,
    generation_config: {
      max_output_tokens: 600,
    },
  });

  const rawText = extractOutputText(interaction);
  const parsed = parseJsonObject<{
    confidence?: "clear" | "partial" | "uncertain";
    observedAlignment?: string;
    refinements?: string[];
    propSuggestion?: string;
    safetyReminder?: string;
  }>(rawText);

  const confidence =
    parsed.confidence === "clear" || parsed.confidence === "partial" || parsed.confidence === "uncertain"
      ? parsed.confidence
      : "uncertain";

  return {
    slug: asana.slug,
    confidence,
    observedAlignment:
      parsed.observedAlignment?.trim() ||
      "Unable to clearly confirm body alignment from this image.",
    refinements: Array.isArray(parsed.refinements)
      ? parsed.refinements.map((r) => String(r).trim()).filter(Boolean).slice(0, 4)
      : [],
    propSuggestion: parsed.propSuggestion?.trim() || asana.modifications,
    safetyReminder:
      parsed.safetyReminder?.trim() ||
      "Move slowly with steady breath, and ease out immediately if you feel any sharp joint pain.",
    disclaimer: POSE_CHECK_DISCLAIMER,
    model,
  };
}

const SEQUENCE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short, calm 3-6 word practice title." },
    reasoning: {
      type: "string",
      description: "2-3 sentences explaining why this arc suits the practitioner's request and body.",
    },
    poses: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slug: { type: "string", description: "Exact catalog slug from the allowed pose list." },
          holdSeconds: { type: "integer", minimum: 15, maximum: 90 },
          sides: { type: "string", enum: ["once", "each"] },
          why: { type: "string", description: "Short 1-sentence reason for this pose in the sequence." },
          arcSlot: {
            type: "integer",
            minimum: 0,
            maximum: 5,
            description: "0 centering, 1 warm-up, 2 build, 3 peak, 4 cool-down, 5 rest.",
          },
        },
        required: ["slug", "holdSeconds", "sides", "why", "arcSlot"],
      },
    },
    safetyNotes: {
      type: "array",
      items: { type: "string" },
      description: "Optional safety/modification notes when sore areas or cautions apply.",
    },
  },
  required: ["title", "reasoning", "poses", "safetyNotes"],
} as const;

const SORE_PART_KEYWORDS: Record<string, RegExp> = {
  Wrists: /\b(wrist|carpal|hand balance)\b/i,
  Knees: /\b(knee|meniscus|patella)\b/i,
  "Lower back": /\b(lower back|lumbar|sciatica|disc|spine)\b/i,
  Shoulders: /\b(shoulder|rotator)\b/i,
  Neck: /\b(neck|cervical)\b/i,
  Hips: /\b(hip|groin|si joint)\b/i,
  Ankles: /\b(ankle|achilles)\b/i,
};

function isPoseContraindicated(
  asana: Asana,
  soreParts: string[],
  audience: "All" | "Men" | "Women" | "Pregnancy",
  experience?: "beginner" | "some" | "regular",
): string | null {
  if (experience === "beginner" && asana.difficulty === "Advanced") {
    return `${asana.english} skipped (advanced shape for a beginner profile)`;
  }
  const avoidText = asana.avoidIf.map((a) => `${a.severity} ${a.condition}`).join(" | ");
  if (audience === "Pregnancy" && /pregnan|trimester|supine|belly|deep twist/i.test(avoidText)) {
    return `${asana.english} skipped for pregnancy safety`;
  }
  for (const part of soreParts) {
    const pattern = SORE_PART_KEYWORDS[part];
    if (pattern && pattern.test(avoidText)) {
      return `${asana.english} skipped to protect ${part.toLowerCase()}`;
    }
  }
  return null;
}

function compactCatalogPromptList(req: GeminiComposeSequenceRequest): string {
  return COACH_CATALOG.filter((p) => {
    const asana = asanaBySlug(p.slug);
    if (!asana) return false;
    return !isPoseContraindicated(asana, req.soreParts, req.audience, req.experience);
  })
    .map(
      (p) =>
        `${p.slug}|${p.english}|${p.category}|${p.level}|${p.holdSeconds}s|${p.stretchZones.slice(0, 2).join("/")}`,
    )
    .join("\n");
}

export function sanitizeGeminiSequenceOutput(
  raw: {
    title?: string;
    reasoning?: string;
    poses?: Array<{
      slug?: string;
      holdSeconds?: number;
      sides?: string;
      why?: string;
      arcSlot?: number;
    }>;
    safetyNotes?: string[];
  },
  req: GeminiComposeSequenceRequest,
  model: string,
): GeminiComposeSequenceResponse {
  const safetyNotes = new Set<string>(
    Array.isArray(raw.safetyNotes)
      ? raw.safetyNotes.map((s) => String(s).trim()).filter(Boolean)
      : [],
  );
  const seen = new Set<string>();
  const poses: GeminiComposedPose[] = [];

  for (const item of raw.poses ?? []) {
    const slug = String(item?.slug ?? "").trim().toLowerCase();
    if (!slug || seen.has(slug) || !COACH_CATALOG_SLUGS.has(slug)) continue;
    const asana = asanaBySlug(slug);
    if (!asana) continue;

    const blockedReason = isPoseContraindicated(
      asana,
      req.soreParts,
      req.audience,
      req.experience,
    );
    if (blockedReason) {
      safetyNotes.add(blockedReason);
      continue;
    }

    seen.add(slug);
    const isRest = asana.category === "Restorative" || slug === "savasana";
    const maxHold = isRest ? 90 : 60;
    const rawHold = Number.isFinite(item.holdSeconds) ? Number(item.holdSeconds) : asana.holdSeconds;
    const holdSeconds = Math.max(15, Math.min(maxHold, Math.round(rawHold / 5) * 5));
    const bilateralFromCatalog = /each side/i.test(asana.hold);
    const sides: "once" | "each" =
      bilateralFromCatalog || item.sides === "each" ? (bilateralFromCatalog ? "each" : "once") : "once";
    const slotNum = Number.isFinite(item.arcSlot) ? Math.round(Number(item.arcSlot)) : 2;
    const arcSlot = Math.max(0, Math.min(5, slotNum)) as 0 | 1 | 2 | 3 | 4 | 5;

    poses.push({
      slug,
      holdSeconds,
      sides,
      why: String(item.why ?? "").trim() || `Supports ${asana.bestFor[0] || asana.category.toLowerCase()}.`,
      arcSlot,
    });
  }

  // Ensure monotonic arc order and close with Restorative / Savasana if present
  poses.sort((a, b) => a.arcSlot - b.arcSlot);

  return {
    title: raw.title?.trim() || "Custom Gemini Practice",
    reasoning:
      raw.reasoning?.trim() ||
      `Composed around your request with ${poses.length} catalog-verified poses.`,
    requestedMinutes: req.timeMinutes,
    poses,
    safetyNotes: [...safetyNotes].slice(0, 6),
    model,
  };
}

export async function composeGeminiSequence(
  req: GeminiComposeSequenceRequest,
  clientOverride?: Pick<GoogleGenAI, "interactions">,
): Promise<GeminiComposeSequenceResponse> {
  const ai = clientOverride ?? createGeminiClient();
  const model = geminiModelName();

  const targetCount = Math.max(4, Math.min(10, Math.round(req.timeMinutes / 2.2)));
  const catalogList = compactCatalogPromptList(req);

  const userPrompt = [
    `Practitioner goal: "${req.prompt}"`,
    `Requested duration: ${req.timeMinutes} minutes (aim for ~${targetCount} poses, ordered from arcSlot 0 centering -> 1 warm-up -> 2 build -> 3 peak -> 4 cool-down -> 5 rest).`,
    req.body.length ? `Body state: ${req.body.join(", ")}` : "",
    req.soreParts.length ? `Sore/sensitive areas to protect: ${req.soreParts.join(", ")}` : "",
    req.energy ? `Energy level: ${req.energy}` : "",
    req.experience ? `Experience: ${req.experience}` : "",
    req.audience && req.audience !== "All" ? `Audience path: ${req.audience}` : "",
    "",
    "Choose ONLY exact slugs from the safe catalog list below (format: slug|english|category|level|hold|focus):",
    catalogList,
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = await ai.interactions.create({
    model,
    system_instruction:
      "You are Sadhana's yoga sequence designer. Select only exact slugs from the provided safe catalog list, order them gently (centering -> warm-up -> build -> peak -> cool-down -> rest), close with rest (such as savasana or balasana), and strictly follow the JSON schema.",
    input: userPrompt,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: SEQUENCE_RESPONSE_SCHEMA,
    },
    store: false,
    generation_config: {
      max_output_tokens: 1200,
    },
  });

  const raw = parseJsonObject<Parameters<typeof sanitizeGeminiSequenceOutput>[0]>(
    extractOutputText(interaction),
  );
  const sanitized = sanitizeGeminiSequenceOutput(raw, req, model);

  if (sanitized.poses.length === 0) {
    throw Object.assign(
      new Error("No safe catalog poses matched the sequence response."),
      { status: 502 },
    );
  }

  return sanitized;
}

/**
 * Synthesize calm yoga narration audio using Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`).
 * Returns a WAV buffer (`audio/wav` with standard RIFF header).
 */
export async function synthesizeGeminiTts(
  text: string,
  opts?: { voice?: string; style?: string; client?: Pick<GoogleGenAI, "interactions"> },
): Promise<Buffer> {
  const ai = opts?.client ?? createGeminiClient({ apiVersion: "v1beta" });
  const voice = opts?.voice || process.env.GEMINI_TTS_VOICE || "Kore";
  const style =
    opts?.style || "calm, unhurried, warm yoga instructor guiding breath and mindful alignment";

  const interaction = await ai.interactions.create({
    model: DEFAULT_GEMINI_TTS_MODEL,
    input: [
      {
        type: "user_input",
        content: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style,
              },
            ],
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [{ voice, language: "en-US" }],
    },
    store: false,
  });

  const base64 = interaction.output_audio?.data;
  if (!base64) {
    throw new Error("Gemini TTS returned no audio");
  }
  return Buffer.from(base64, "base64");
}

export function localPoseGuideAsk(req: GeminiPoseGuideRequest): GeminiPoseGuideResponse {
  const asana = asanaBySlug(req.slug);
  if (!asana) {
    throw Object.assign(new Error(`Unknown pose slug: ${req.slug}`), { status: 404 });
  }
  const q = req.question.toLowerCase();
  const variation = asana.variations[req.level] ?? asana.variations.beginner;
  const props = variation.props.filter((p) => p !== "none");
  const cautions = asana.avoidIf.slice(0, 3).map((a) => a.condition);

  const lines: string[] = [];
  if (/breath|inhale|exhale|pace|hold/.test(q)) {
    lines.push(`Breathing & pacing for ${asana.english}: ${asana.breathing}`);
    lines.push(`Suggested hold: ${asana.hold}.`);
  }
  if (/prop|block|strap|bolster|blanket|wall|chair|tight|hamstring|stiff|easier|beginner|modify|modif/.test(q)) {
    lines.push(`For this ${req.level} path: ${variation.description}`);
    if (
      asana.modifications.trim() &&
      asana.modifications.trim() !== variation.description.trim()
    ) {
      lines.push(`Another way to make it kinder: ${asana.modifications}`);
    }
    if (props.length) lines.push(`Optional prop: ${props.join(", ")}.`);
  }
  if (/knee|wrist|back|neck|shoulder|pain|safe|avoid|caution|injury|joint|swap|altern/.test(q)) {
    lines.push(
      cautions.length
        ? `Key cautions for ${asana.english}: ${cautions.join("; ")}.`
        : `Safety reminder for ${asana.english}: ease out immediately if you notice sharp joint pain or pinching.`,
    );
    lines.push(`Gentler option: ${asana.modifications}`);
  }
  if (lines.length === 0) {
    lines.push(`${asana.english} (${asana.sanskrit}) — ${asana.summary}`);
    lines.push(`Key setup: ${asana.steps.slice(0, 2).map((s) => s.text).join(" ")}`);
    lines.push(`Breath: ${asana.breathing}`);
    if (asana.modifications.trim()) {
      lines.push(`If you need an easier shape: ${asana.modifications}`);
    }
  }

  return {
    slug: asana.slug,
    answer: lines.join("\n\n"),
    interactionId: null,
    model: "local-catalog-guide",
  };
}

export function localComposeSequence(
  req: GeminiComposeSequenceRequest,
): GeminiComposeSequenceResponse {
  const q = req.prompt.toLowerCase();
  const safePool = ASANAS.filter(
    (a) => !isPoseContraindicated(a, req.soreParts, req.audience, req.experience),
  );

  const scorePose = (a: Asana): number => {
    const text = [
      a.english,
      a.sanskrit,
      a.category,
      a.summary,
      a.modifications,
      ...a.bestFor,
    ]
      .join(" ")
      .toLowerCase();
    let score = 0;
    const keywords = q.split(/\s+/).filter((w) => w.length >= 3);
    for (const kw of keywords) {
      if (text.includes(kw)) score += 3;
    }
    if (/sleep|bed|night|calm|stress|yin|rest/.test(q) && a.category === "Restorative") score += 4;
    if (/hip|hamstring|runner|split|flex/.test(q) && a.category === "Hip Openers") score += 4;
    if (/back|spine|desk|neck|shoulder|posture/.test(q) && /Backbends|Forward Bends|Seated|Restorative/.test(a.category)) score += 3;
    if (/core|strength|power|tone|vinyasa/.test(q) && /Core|Standing/.test(a.category)) score += 4;
    if (/chair/.test(q) && /chair/.test(a.slug + " " + a.english.toLowerCase())) score += 8;
    if (/prenatal|pregnan/.test(q) && /prenatal/.test(a.slug)) score += 8;
    if (/morning|energy|wake/.test(q) && /Standing|Backbends/.test(a.category)) score += 2;
    return score;
  };

  const targetCount = Math.max(4, Math.min(8, Math.round(req.timeMinutes / 2.5)));
  const ranked = [...safePool].sort((a, b) => scorePose(b) - scorePose(a));
  const picks: GeminiComposedPose[] = [];
  const used = new Set<string>();

  const addPick = (asana: Asana | undefined, arcSlot: 0 | 1 | 2 | 3 | 4 | 5, why: string) => {
    if (!asana || used.has(asana.slug)) return;
    used.add(asana.slug);
    picks.push({
      slug: asana.slug,
      holdSeconds: Math.max(20, Math.min(60, asana.holdSeconds)),
      sides: /each side/i.test(asana.hold) ? "each" : "once",
      why,
      arcSlot,
    });
  };

  // Opening grounding
  addPick(
    safePool.find((a) => a.slug === "sukhasana") ?? safePool.find((a) => a.slug === "constructive-rest"),
    0,
    "Settles breath and posture before moving.",
  );
  // Warm-up
  addPick(
    safePool.find((a) => a.slug === "marjaryasana-bitilasana") ?? safePool.find((a) => a.slug === "tadasana"),
    1,
    "Gently mobilizes the spine and joints.",
  );

  for (const candidate of ranked) {
    if (picks.length >= targetCount - 1) break;
    if (candidate.slug === "savasana" || candidate.slug === "parsva-savasana") continue;
    addPick(
      candidate,
      picks.length < Math.ceil(targetCount / 2) ? 2 : 3,
      `Matches your focus (${candidate.bestFor[0] || candidate.category.toLowerCase()}).`,
    );
  }

  // Closing rest
  const closing =
    req.audience === "Pregnancy"
      ? safePool.find((a) => a.slug === "prenatal-side-lying-rest")
      : safePool.find((a) => a.slug === "savasana") ?? safePool.find((a) => a.slug === "balasana");
  addPick(closing, 5, "Closes the practice in steady rest.");

  return {
    title: "Catalog-Matched Practice",
    reasoning: `Built directly from Sadhana's ${ASANAS.length}-pose catalog for "${req.prompt}" while respecting your safety limits.`,
    requestedMinutes: req.timeMinutes,
    poses: picks.sort((a, b) => a.arcSlot - b.arcSlot),
    safetyNotes: req.soreParts.length
      ? [`Filtered out shapes loading ${req.soreParts.join(", ").toLowerCase()}.`]
      : [],
    model: "local-catalog-composer",
  };
}

export function localGenerateSessionScript(
  req: GeminiSessionScriptRequest,
): GeminiSessionScriptResponse {
  const validPoses = req.poseSlugs
    .map((slug) => asanaBySlug(slug))
    .filter((a): a is Asana => Boolean(a));
  if (validPoses.length === 0) {
    throw Object.assign(new Error("No valid catalog poses provided for session script"), { status: 400 });
  }
  return {
    title: req.title,
    openingCue: `Welcome to ${req.title}. Settle onto your mat, soften your shoulders, and take three unhurried breaths before beginning.`,
    transitions: validPoses.map((a) => ({
      slug: a.slug,
      cue: `${a.english} (${a.sanskrit}): ${a.steps[0]?.text ?? a.summary}`,
    })),
    closingCue:
      "Rest quietly for a few steady breaths, noticing how your body feels before rising slowly.",
    model: "local-catalog-script",
  };
}

export function catalogPoseCount(): number {
  return ASANAS.length;
}

const SESSION_SCRIPT_SCHEMA = {
  type: "object",
  properties: {
    openingCue: {
      type: "string",
      description: "2-3 calm sentences to settle breath and posture before the first pose.",
    },
    transitions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slug: { type: "string" },
          cue: { type: "string", description: "1-2 gentle sentences guiding entry and breath into this pose." },
        },
        required: ["slug", "cue"],
      },
    },
    closingCue: {
      type: "string",
      description: "2 calm sentences closing the session in rest and gratitude.",
    },
  },
  required: ["openingCue", "transitions", "closingCue"],
} as const;

export async function generateGeminiSessionScript(
  req: GeminiSessionScriptRequest,
  clientOverride?: Pick<GoogleGenAI, "interactions">,
): Promise<GeminiSessionScriptResponse> {
  const validPoses = req.poseSlugs
    .map((slug) => asanaBySlug(slug))
    .filter((a): a is Asana => Boolean(a));
  if (validPoses.length === 0) {
    throw Object.assign(new Error("No valid catalog poses provided for session script"), { status: 400 });
  }

  const ai = clientOverride ?? createGeminiClient();
  const model = geminiModelName();
  const poseLines = validPoses
    .map((a, i) => `${i + 1}. ${a.slug} (${a.english} / ${a.sanskrit}) — ${a.steps[0]?.text ?? a.summary}`)
    .join("\n");

  const interaction = await ai.interactions.create({
    model,
    system_instruction:
      "You are Sadhana's calm yoga instructor. Write clear, breath-led, non-medical cues grounded strictly in the provided sequence order and pose names.",
    input: [
      `Session title: ${req.title}`,
      req.intent ? `Intent: ${req.intent}` : "",
      `Experience level: ${req.level}`,
      "Poses in exact order:",
      poseLines,
    ]
      .filter(Boolean)
      .join("\n"),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: SESSION_SCRIPT_SCHEMA,
    },
    store: false,
    generation_config: { max_output_tokens: 900 },
  });

  const parsed = parseJsonObject<{
    openingCue?: string;
    transitions?: Array<{ slug?: string; cue?: string }>;
    closingCue?: string;
  }>(extractOutputText(interaction));

  const cueBySlug = new Map<string, string>();
  for (const t of parsed.transitions ?? []) {
    const slug = String(t?.slug ?? "").trim().toLowerCase();
    const cue = String(t?.cue ?? "").trim();
    if (slug && cue) cueBySlug.set(slug, cue);
  }

  return {
    title: req.title,
    openingCue:
      parsed.openingCue?.trim() ||
      `Welcome to ${req.title}. Take a slow breath in through the nose, and exhale to settle onto your mat.`,
    transitions: validPoses.map((a) => ({
      slug: a.slug,
      cue: cueBySlug.get(a.slug) || `Ease gently into ${a.english} (${a.sanskrit}) with steady breath.`,
    })),
    closingCue:
      parsed.closingCue?.trim() ||
      "Rest quietly for a few unhurried breaths, noticing how your body feels before rising slowly.",
    model,
  };
}

export async function ensureGeminiSessionAudio(
  req: GeminiSessionAudioRequest,
  opts?: { client?: Pick<GoogleGenAI, "interactions"> },
): Promise<GeminiSessionAudioResponse> {
  const validPoses = req.poseSlugs
    .map((slug) => asanaBySlug(slug))
    .filter((a): a is Asana => Boolean(a));
  if (validPoses.length === 0) {
    throw Object.assign(new Error("No valid catalog poses provided"), { status: 400 });
  }

  const names = validPoses.slice(0, 5).map((a) => a.english).join(", ");
  const script = [
    `Welcome to ${req.title}.`,
    req.intent ? `${req.intent}` : "Settle onto your mat and soften your shoulders.",
    `Today's sequence moves gently through ${names}${validPoses.length > 5 ? ", and closing rest" : ""}.`,
    "Take one slow breath in through the nose, <short pause> and let a long exhale release any tension before we begin.",
  ].join(" ");

  const hash = createHash("sha256").update(script).digest("hex").slice(0, 12);
  const dir = resolve(process.cwd(), ".data", "tts-cache");
  mkdirSync(dir, { recursive: true });
  const fileName = `session-${req.sessionId}-${hash}.wav`;
  const filePath = join(dir, fileName);

  if (existsSync(filePath) && statSync(filePath).size > 0) {
    return {
      url: `/audio/tts/${fileName}`,
      cached: true,
      script,
      model: DEFAULT_GEMINI_TTS_MODEL,
    };
  }

  const wav = await synthesizeGeminiTts(script, { client: opts?.client });
  writeFileSync(filePath, wav);

  return {
    url: `/audio/tts/${fileName}`,
    cached: false,
    script,
    model: DEFAULT_GEMINI_TTS_MODEL,
  };
}
