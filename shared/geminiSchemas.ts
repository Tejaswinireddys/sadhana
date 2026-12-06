import { z } from "zod";

export const GEMINI_LEVEL_SCHEMA = z.enum(["beginner", "intermediate", "advanced"]);
export type GeminiPoseLevel = z.infer<typeof GEMINI_LEVEL_SCHEMA>;

export const geminiPoseGuideRequestSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  question: z.string().trim().min(2).max(600),
  level: GEMINI_LEVEL_SCHEMA.optional().default("beginner"),
  previousInteractionId: z.string().trim().min(1).max(200).optional(),
});
export type GeminiPoseGuideRequest = z.infer<typeof geminiPoseGuideRequestSchema>;

export type GeminiPoseGuideResponse = {
  slug: string;
  answer: string;
  interactionId: string | null;
  model: string;
};

export const geminiPoseCheckRequestSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  imageBase64: z.string().trim().min(32).max(2_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  level: GEMINI_LEVEL_SCHEMA.optional().default("beginner"),
  note: z.string().trim().max(300).optional(),
});
export type GeminiPoseCheckRequest = z.infer<typeof geminiPoseCheckRequestSchema>;

export type GeminiPoseCheckResponse = {
  slug: string;
  confidence: "clear" | "partial" | "uncertain";
  observedAlignment: string;
  refinements: string[];
  propSuggestion: string;
  safetyReminder: string;
  disclaimer: string;
  model: string;
};

export const geminiComposeSequenceRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(600),
  timeMinutes: z.number().int().min(5).max(45).default(15),
  body: z.array(z.string().trim().max(40)).max(8).optional().default([]),
  soreParts: z.array(z.string().trim().max(40)).max(10).optional().default([]),
  energy: z.string().trim().max(40).optional(),
  experience: z.enum(["beginner", "some", "regular"]).optional(),
  audience: z.enum(["All", "Men", "Women", "Pregnancy"]).optional().default("All"),
});
export type GeminiComposeSequenceRequest = z.infer<typeof geminiComposeSequenceRequestSchema>;

export type GeminiComposedPose = {
  slug: string;
  holdSeconds: number;
  sides: "once" | "each";
  why: string;
  arcSlot: 0 | 1 | 2 | 3 | 4 | 5;
};

export type GeminiComposeSequenceResponse = {
  title: string;
  reasoning: string;
  requestedMinutes: number;
  poses: GeminiComposedPose[];
  safetyNotes: string[];
  model: string;
};

export type GeminiStatusResponse = {
  configured: boolean;
  localFallbackAvailable: boolean;
  model: string;
  ttsModel: string;
  features: {
    poseGuide: boolean;
    poseCheck: boolean;
    sequenceComposer: boolean;
    sessionStudio: boolean;
    neuralTts: boolean;
  };
};

export const geminiSessionScriptRequestSchema = z.object({
  title: z.string().trim().min(2).max(120),
  intent: z.string().trim().max(400).optional(),
  poseSlugs: z.array(z.string().trim().min(1).max(80)).min(1).max(20),
  level: GEMINI_LEVEL_SCHEMA.optional().default("beginner"),
});
export type GeminiSessionScriptRequest = z.infer<typeof geminiSessionScriptRequestSchema>;

export type GeminiSessionScriptResponse = {
  title: string;
  openingCue: string;
  transitions: Array<{ slug: string; cue: string }>;
  closingCue: string;
  model: string;
};

export const geminiSessionAudioRequestSchema = z.object({
  sessionId: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i, "Invalid sessionId"),
  title: z.string().trim().min(2).max(120),
  poseSlugs: z.array(z.string().trim().min(1).max(80)).min(1).max(20),
  intent: z.string().trim().max(400).optional(),
});
export type GeminiSessionAudioRequest = z.infer<typeof geminiSessionAudioRequestSchema>;

export type GeminiSessionAudioResponse = {
  url: string;
  cached: boolean;
  script: string;
  model: string;
};

export const geminiPoseVideoRequestSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  extendTo25s: z.boolean().optional().default(true),
  withNarration: z.boolean().optional().default(true),
});
export type GeminiPoseVideoRequest = z.infer<typeof geminiPoseVideoRequestSchema>;

export type GeminiPoseVideoStatusResponse = {
  slug: string;
  ready: boolean;
  videoUrl: string | null;
  captionsUrl: string | null;
  posterUrl: string | null;
  hasNarration: boolean;
  model: string;
};
