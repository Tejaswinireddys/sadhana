import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FadeIn } from "@/components/motion";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PoseImage } from "@/components/PoseImage";
import { ASANAS, asanaBySlug } from "@/data/content";
import {
  PILOT_POSES,
  cameraStatusMessage,
  captureVideoFrameAsJpeg,
  classifyCameraError,
  manualConfidence,
  poseCoachCuesFor,
  readImageFileAsJpeg,
  requestCameraStream,
  type CameraRequestStatus,
  type CoachFeedback,
} from "@/lib/poseCoach";
import { apiRequest } from "@/lib/queryClient";
import { KEYS, readString, writeString } from "@/lib/localPrefs";
import { readUrlParam } from "@/lib/hashQuery";
import type { GeminiPoseCheckResponse, GeminiStatusResponse } from "@shared/geminiSchemas";
import { Camera, Search, Sparkles, Upload, AlertCircle, CheckCircle2 } from "lucide-react";
import { Link } from "wouter";

function initialSlugFromQuery(): string {
  const q = (readUrlParam("pose") || "").trim().toLowerCase();
  if (q && asanaBySlug(q)) return q;
  return "tadasana";
}

export default function PoseCoach() {
  useDocumentTitle("Pose coach · Sadhana");
  const [slug, setSlug] = useState<string>(initialSlugFromQuery);
  const [poseSearch, setPoseSearch] = useState("");
  const asana = useMemo(() => asanaBySlug(slug) ?? ASANAS[0]!, [slug]);
  const cues = useMemo(() => poseCoachCuesFor(asana.slug), [asana.slug]);

  const [consent, setConsent] = useState(() => readString(KEYS.poseCoachConsent) === "1");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraRequestStatus>("idle");
  const [checks, setChecks] = useState<boolean[]>(() => cues.map(() => false));
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [aiResult, setAiResult] = useState<GeminiPoseCheckResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: geminiStatus } = useQuery<GeminiStatusResponse>({
    queryKey: ["/api/gemini/status"],
  });

  const matchingPoses = useMemo(() => {
    const q = poseSearch.trim().toLowerCase();
    if (!q) return [];
    return ASANAS.filter(
      (a) =>
        a.english.toLowerCase().includes(q) ||
        a.sanskrit.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.slug.includes(q),
    ).slice(0, 12);
  }, [poseSearch]);

  useEffect(() => {
    setChecks(cues.map(() => false));
    setFeedback(null);
    setAiResult(null);
    setAiError(null);
  }, [asana.slug, cues]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
    setCameraStatus((s) => (s === "ready" || s === "pending" ? "idle" : s));
  };

  const startCamera = async () => {
    stopCamera();
    setCameraStatus("pending");
    try {
      const stream = await requestCameraStream();
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      setCameraStatus("ready");
    } catch (e) {
      const status = classifyCameraError(e);
      setCameraStatus(status);
      setCameraOn(false);
    }
  };

  const checkMutation = useMutation({
    mutationFn: async (payload: { base64: string; mimeType: "image/jpeg"; previewUrl: string }) => {
      setSnapshotPreview(payload.previewUrl);
      setAiError(null);
      const res = await apiRequest("POST", "/api/gemini/pose-check", {
        slug: asana.slug,
        imageBase64: payload.base64,
        mimeType: payload.mimeType,
        level: asana.difficulty.toLowerCase() as "beginner" | "intermediate" | "advanced",
        note: note.trim() || undefined,
      });
      return (await res.json()) as GeminiPoseCheckResponse;
    },
    onSuccess: (data) => {
      setAiResult(data);
    },
    onError: (err) => {
      setAiError(err instanceof Error ? err.message : "Could not analyze this pose photo.");
    },
  });

  const handleCaptureCamera = () => {
    if (!videoRef.current) return;
    try {
      const frame = captureVideoFrameAsJpeg(videoRef.current);
      checkMutation.mutate({
        base64: frame.base64,
        mimeType: frame.mimeType,
        previewUrl: frame.dataUrl,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Camera frame is not ready yet.");
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const frame = await readImageFileAsJpeg(file);
      checkMutation.mutate({
        base64: frame.base64,
        mimeType: frame.mimeType,
        previewUrl: frame.dataUrl,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not read that image file.");
    }
  };

  return (
    <FadeIn className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">All {ASANAS.length} poses · Self-check &amp; Gemini AI</Badge>
          {geminiStatus?.configured ? (
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" aria-hidden /> Gemini Vision ready
            </Badge>
          ) : null}
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Pose self-check</h1>
        <p className="text-muted-foreground">
          Check your alignment across all {ASANAS.length} poses using the cue checklist, a private
          camera mirror, or an optional single-shot Gemini AI posture observation. Frames are never
          uploaded unless you tap Check with Gemini.{" "}
          <Link href="/health-disclaimer" className="underline underline-offset-2">
            Health disclaimer
          </Link>
          .
        </p>
      </header>

      {!consent ? (
        <Card className="shadow-soft">
          <CardContent className="space-y-3 p-5">
            <p className="text-sm text-muted-foreground">
              The live camera mirror stays on your device. If you choose to upload or capture a
              single frame for Gemini alignment feedback, it is sent only on that tap for
              educational cues and never stored by Sadhana.
            </p>
            <Button
              className="min-h-11"
              onClick={() => {
                writeString(KEYS.poseCoachConsent, "1");
                setConsent(true);
              }}
              data-testid="pose-coach-consent"
            >
              I understand — continue
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={poseSearch}
                onChange={(e) => setPoseSearch(e.target.value)}
                placeholder={`Search all ${ASANAS.length} poses (e.g. Pigeon, Triangle, Camel)…`}
                className="min-h-11 pl-9"
                aria-label="Search any pose for Pose Coach"
                data-testid="input-pose-coach-search"
              />
            </div>

            {matchingPoses.length > 0 && (
              <div
                className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-3"
                data-testid="pose-coach-search-results"
              >
                {matchingPoses.map((a) => (
                  <Button
                    key={a.slug}
                    size="sm"
                    className="min-h-11"
                    variant={asana.slug === a.slug ? "default" : "outline"}
                    onClick={() => {
                      setSlug(a.slug);
                      setPoseSearch("");
                    }}
                  >
                    {a.english}
                  </Button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2" aria-label="Quick foundational poses">
              {PILOT_POSES.map((p) => (
                <Button
                  key={p.slug}
                  size="sm"
                  className="min-h-11"
                  variant={asana.slug === p.slug ? "default" : "outline"}
                  onClick={() => setSlug(p.slug)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>

          <Card className="shadow-soft">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="font-serif text-xl">{asana.english}</CardTitle>
                  <p className="text-xs italic text-muted-foreground">
                    {asana.sanskrit} · {asana.category} · {asana.difficulty}
                  </p>
                </div>
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                  <PoseImage slug={asana.slug} thumb aspect="aspect-[3/4]" breath={false} shadow={false} />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {!cameraOn ? (
                  <Button
                    className="min-h-11"
                    variant="outline"
                    onClick={() => void startCamera()}
                    disabled={cameraStatus === "pending"}
                    data-testid="button-camera-preview"
                    aria-busy={cameraStatus === "pending"}
                  >
                    <Camera className="mr-2 h-4 w-4" aria-hidden />
                    {cameraStatus === "pending"
                      ? "Waiting for camera…"
                      : "Show camera preview (optional)"}
                  </Button>
                ) : (
                  <Button className="min-h-11" variant="ghost" onClick={stopCamera}>
                    Stop camera preview
                  </Button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileUpload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  data-testid="input-pose-photo-upload"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={checkMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="button-upload-pose-photo"
                >
                  <Upload className="mr-2 h-4 w-4" aria-hidden />
                  Upload pose photo for Gemini check
                </Button>
              </div>

              {cameraStatus !== "idle" && cameraStatus !== "ready" && (
                <p
                  className={
                    cameraStatus === "pending"
                      ? "text-sm text-muted-foreground"
                      : "text-sm text-destructive"
                  }
                  role={cameraStatus === "pending" ? "status" : "alert"}
                  data-testid="camera-status"
                >
                  {cameraStatusMessage(cameraStatus)}
                </p>
              )}

              {cameraOn && (
                <div className="space-y-2">
                  <video
                    ref={videoRef}
                    className="aspect-video w-full rounded-md bg-muted object-cover"
                    muted
                    playsInline
                    aria-label="Private camera mirror"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Mirror stays on-device. Capture a frame only if you want Gemini AI feedback.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11 gap-1.5"
                      disabled={checkMutation.isPending}
                      onClick={handleCaptureCamera}
                      data-testid="button-gemini-capture-check"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden />
                      {checkMutation.isPending ? "Analyzing…" : "Check frame with Gemini"}
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-border/80 bg-accent/20 p-3.5" data-testid="gemini-pose-check-panel">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden />
                    Gemini Vision Pose Check
                  </p>
                  <Badge variant="outline">
                    {geminiStatus?.configured ? geminiStatus.model : "API key needed"}
                  </Badge>
                </div>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional question for Gemini (e.g. 'Is my front knee stacked over my ankle?')"
                  className="min-h-11 bg-background"
                  data-testid="input-pose-check-note"
                />
                {!geminiStatus?.configured && (
                  <p className="text-xs text-muted-foreground">
                    Set <code>GEMINI_API_KEY</code> on the server to analyze pose photos with{" "}
                    <code>gemini-4-hydrogen</code>. Manual cue self-checks still work offline below.
                  </p>
                )}

                {snapshotPreview && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={snapshotPreview}
                      alt={`Submitted frame for ${asana.english}`}
                      className="h-20 w-24 rounded-md border border-border object-cover"
                    />
                    {checkMutation.isPending && (
                      <p className="text-xs text-muted-foreground" role="status">
                        Reviewing alignment against {asana.english} steps…
                      </p>
                    )}
                  </div>
                )}

                {aiError && (
                  <p className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive" role="alert">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>{aiError}</span>
                  </p>
                )}

                {aiResult && (
                  <div className="space-y-2.5 rounded-lg border border-primary/25 bg-background p-3 text-sm" data-testid="gemini-pose-check-result">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
                        Alignment observation
                      </span>
                      <Badge variant={aiResult.confidence === "clear" ? "default" : "secondary"}>
                        Visibility: {aiResult.confidence}
                      </Badge>
                    </div>
                    <p className="text-foreground/90">{aiResult.observedAlignment}</p>
                    {aiResult.refinements.length > 0 && (
                      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                        {aiResult.refinements.map((ref, idx) => (
                          <li key={idx}>{ref}</li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs text-foreground/85">
                      <strong>Prop / variation:</strong> {aiResult.propSuggestion}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <strong>Safety:</strong> {aiResult.safetyReminder}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{aiResult.disclaimer}</p>
                  </div>
                )}
              </div>

              <ul className="space-y-2">
                {cues.map((cue, i) => (
                  <li key={cue}>
                    <label className="flex min-h-11 items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        className="h-6 w-6 min-h-6 min-w-6"
                        checked={checks[i] ?? false}
                        onChange={(e) => {
                          const next = [...checks];
                          next[i] = e.target.checked;
                          setChecks(next);
                          setFeedback(manualConfidence(next, next.length));
                        }}
                      />
                      {cue}
                    </label>
                  </li>
                ))}
              </ul>

              {feedback && (
                <p
                  className="rounded-md border border-border p-3 text-sm"
                  role="status"
                  data-testid="pose-coach-feedback"
                >
                  Self-check: {(feedback.confidence * 100).toFixed(0)}% of cues confirmed —{" "}
                  {feedback.message}
                </p>
              )}
              <Button variant="outline" className="min-h-11" asChild>
                <Link href={`/asanas/${asana.slug}`}>Open pose teaching page</Link>
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </FadeIn>
  );
}
