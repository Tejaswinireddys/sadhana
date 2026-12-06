import type { Express } from "express";
import {
  geminiComposeSequenceRequestSchema,
  geminiPoseCheckRequestSchema,
  geminiPoseGuideRequestSchema,
  geminiPoseVideoRequestSchema,
  geminiSessionAudioRequestSchema,
  geminiSessionScriptRequestSchema,
} from "@shared/geminiSchemas";
import {
  composeGeminiSequence,
  ensureGeminiSessionAudio,
  geminiStatus,
  generateGeminiSessionScript,
  isGeminiConfigured,
  localComposeSequence,
  localGenerateSessionScript,
  localPoseGuideAsk,
  poseCheckAnalyze,
  poseGuideAsk,
} from "./gemini";
import {
  generateUnderstandablePoseVideo,
  getGeneratedPoseVideoStatus,
} from "./geminiVideo";
import { isSafeSlug } from "./poseMediaManifest";

export function registerGeminiRoutes(app: Express) {
  app.get("/api/gemini/status", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.json(geminiStatus());
  });

  app.post("/api/gemini/pose-guide", async (req, res) => {
    const parsed = geminiPoseGuideRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid pose guide request" });
    }
    if (!isSafeSlug(parsed.data.slug)) {
      return res.status(400).json({ error: "Invalid pose slug" });
    }
    try {
      const result = isGeminiConfigured()
        ? await poseGuideAsk(parsed.data)
        : localPoseGuideAsk(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Pose guide failed" });
    }
  });

  app.post("/api/gemini/pose-check", async (req, res) => {
    const parsed = geminiPoseCheckRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid pose check request" });
    }
    if (!isSafeSlug(parsed.data.slug)) {
      return res.status(400).json({ error: "Invalid pose slug" });
    }
    if (!isGeminiConfigured()) {
      return res.status(501).json({
        error: "Gemini API is not configured. Set GEMINI_API_KEY on the server.",
      });
    }
    try {
      const result = await poseCheckAnalyze(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Gemini pose check failed" });
    }
  });

  app.post("/api/gemini/compose-sequence", async (req, res) => {
    const parsed = geminiComposeSequenceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid sequence request" });
    }
    try {
      const result = isGeminiConfigured()
        ? await composeGeminiSequence(parsed.data)
        : localComposeSequence(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Sequence compose failed" });
    }
  });

  app.post("/api/gemini/session-script", async (req, res) => {
    const parsed = geminiSessionScriptRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid session script request" });
    }
    try {
      const result = isGeminiConfigured()
        ? await generateGeminiSessionScript(parsed.data)
        : localGenerateSessionScript(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Session script failed" });
    }
  });

  app.post("/api/gemini/session-audio", async (req, res) => {
    const parsed = geminiSessionAudioRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid session audio request" });
    }
    if (!isGeminiConfigured()) {
      return res.status(501).json({
        error: "Gemini API is not configured. Set GEMINI_API_KEY on the server.",
      });
    }
    try {
      const result = await ensureGeminiSessionAudio(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Gemini session audio failed" });
    }
  });

  app.get("/api/gemini/pose-video/:slug", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isSafeSlug(slug)) {
      return res.status(400).json({ error: "Invalid pose slug" });
    }
    res.setHeader("Cache-Control", "private, no-store");
    return res.json(getGeneratedPoseVideoStatus(slug));
  });

  app.post("/api/gemini/pose-video", async (req, res) => {
    const parsed = geminiPoseVideoRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid pose video request" });
    }
    if (!isSafeSlug(parsed.data.slug)) {
      return res.status(400).json({ error: "Invalid pose slug" });
    }
    try {
      const result = await generateUnderstandablePoseVideo(parsed.data);
      return res.json(result);
    } catch (e) {
      const err = e as Error & { status?: number };
      return res.status(err.status || 502).json({ error: err.message || "Pose video generation failed" });
    }
  });
}
