import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AI_YOGA_SESSIONS,
  SESSION_CATEGORIES,
  aiYogaSessionMinutes,
  type SessionCollectionCategory,
  type YogaSessionDef,
} from "@/data/aiYogaSessions";
import { asanaBySlug } from "@/data/content";
import { usePractice } from "@/context/PracticeContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { countOf } from "@/lib/plural";
import { finalizeGeminiSequence, type TrainerSession } from "@/lib/yogaTrainer";
import { KEYS, readString } from "@/lib/localPrefs";
import type {
  GeminiComposeSequenceResponse,
  GeminiSessionAudioResponse,
  GeminiSessionScriptResponse,
  GeminiStatusResponse,
} from "@shared/geminiSchemas";
import { BookmarkPlus, Play, Search, Sparkles, Volume2 } from "lucide-react";

const QUICK_SESSION_IDEAS = [
  "20 min Vinyasa flow for hips and hamstrings",
  "15 min wrist-free core and posture strength",
  "10 min neck, shoulder, and upper back desk reset",
  "25 min slow yin stretch for deep sleep",
];

const DURATION_CHOICES = [10, 15, 20, 30] as const;

export function GeminiSessionStudio({
  heading = "All yoga sessions · Gemini Studio",
  subtitle = "Start any full-spectrum yoga session right away, save it to My Flows, or ask Gemini AI to build a new session for your exact body and time.",
  defaultOpen = false,
}: {
  heading?: string;
  subtitle?: string;
  defaultOpen?: boolean;
}) {
  const [, navigate] = useLocation();
  const { loadSession } = usePractice();
  const { toast } = useToast();

  const [category, setCategory] = useState<SessionCollectionCategory | "All">("All");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(defaultOpen);
  const [customPrompt, setCustomPrompt] = useState("");
  const [minutes, setMinutes] = useState<number>(15);
  const [generated, setGenerated] = useState<TrainerSession | null>(null);
  const [generatedTitle, setGeneratedTitle] = useState<string>("Custom Gemini Session");
  const [generatedScript, setGeneratedScript] = useState<GeminiSessionScriptResponse | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { data: geminiStatus } = useQuery<GeminiStatusResponse>({
    queryKey: ["/api/gemini/status"],
  });

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AI_YOGA_SESSIONS.filter((s) => {
      if (category !== "All" && s.category !== category) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.style.toLowerCase().includes(q) ||
        s.intent.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const visibleSessions = showAll ? filteredSessions : filteredSessions.slice(0, 6);

  const startCuratedSession = (s: YogaSessionDef) => {
    const poses = s.poses
      .map((p) => {
        const asana = asanaBySlug(p.slug);
        return asana
          ? {
              asana,
              holdSeconds: p.holdSeconds,
              ...(p.sides ? { sides: p.sides } : {}),
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (poses.length === 0) return;

    loadSession(poses, {
      label: s.title,
      plannedMinutes: aiYogaSessionMinutes(s),
      breathSlug: s.breathSlug ?? null,
      introPoseSlug: s.poses[0]?.slug ?? null,
      preMood: s.mood,
    });
    navigate("/guided");
  };

  const saveFlowMutation = useMutation({
    mutationFn: async (payload: {
      name: string;
      description: string;
      poses: Array<{ slug: string; holdSeconds: number; sides: "once" | "each" }>;
    }) => {
      const res = await apiRequest("POST", "/api/custom-flows", {
        name: payload.name,
        description: payload.description,
        poseSequence: JSON.stringify(payload.poses),
      });
      return res.json();
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-flows"] });
      toast({
        title: "Saved to My Flows",
        description: `${vars.name} is ready in Sequence Builder.`,
      });
    },
    onError: (err) => {
      toast({
        title: "Could not save flow",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    },
  });

  const composeMutation = useMutation({
    mutationFn: async (promptText: string) => {
      setGeneratedScript(null);
      const expRaw = readString(KEYS.experienceLevel);
      const experience =
        expRaw === "beginner" || expRaw === "some" || expRaw === "regular"
          ? expRaw
          : undefined;
      const res = await apiRequest("POST", "/api/gemini/compose-sequence", {
        prompt: promptText,
        timeMinutes: minutes,
        experience,
      });
      return (await res.json()) as GeminiComposeSequenceResponse;
    },
    onSuccess: (data) => {
      setGeneratedTitle(data.title);
      const session = finalizeGeminiSequence(data, { requestedNeed: "movement" });
      setGenerated(session);
    },
    onError: (err) => {
      toast({
        title: "Gemini session composer unavailable",
        description: err instanceof Error ? err.message : "Set GEMINI_API_KEY to compose dynamically.",
        variant: "destructive",
      });
    },
  });

  const scriptMutation = useMutation({
    mutationFn: async (session: TrainerSession) => {
      const res = await apiRequest("POST", "/api/gemini/session-script", {
        title: generatedTitle,
        intent: customPrompt.trim() || session.reasoning,
        poseSlugs: session.poses.map((p) => p.slug),
      });
      return (await res.json()) as GeminiSessionScriptResponse;
    },
    onSuccess: (data) => setGeneratedScript(data),
    onError: (err) => {
      toast({
        title: "Could not write teacher cues",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    },
  });

  const audioMutation = useMutation({
    mutationFn: async (s: { id: string; title: string; intent: string; poseSlugs: string[] }) => {
      setPlayingAudioId(s.id);
      const res = await apiRequest("POST", "/api/gemini/session-audio", {
        sessionId: s.id,
        title: s.title,
        intent: s.intent,
        poseSlugs: s.poseSlugs,
      });
      return (await res.json()) as GeminiSessionAudioResponse;
    },
    onSuccess: (data) => {
      audioRef.current?.pause();
      const audio = new Audio(data.url);
      audioRef.current = audio;
      audio.onended = () => setPlayingAudioId(null);
      audio.onerror = () => setPlayingAudioId(null);
      void audio.play().catch(() => {
        setPlayingAudioId(null);
      });
    },
    onError: (err) => {
      setPlayingAudioId(null);
      toast({
        title: "Gemini TTS intro unavailable",
        description: err instanceof Error ? err.message : "Set GEMINI_API_KEY for Gemini 3.8 TTS.",
        variant: "destructive",
      });
    },
  });

  const startGeneratedSession = () => {
    if (!generated) return;
    const poses = generated.poses.flatMap((p) => {
      const asana = asanaBySlug(p.slug);
      return asana ? [{ asana, holdSeconds: p.holdSeconds, sides: p.sides }] : [];
    });
    if (!poses.length) return;
    loadSession(poses, {
      label: generatedTitle,
      plannedMinutes: generated.totalMinutes,
    });
    navigate("/guided");
  };

  return (
    <section className="space-y-4" data-testid="gemini-session-studio">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="font-serif text-2xl">{heading}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <Badge variant="outline">
          {AI_YOGA_SESSIONS.length} complete sessions ·{" "}
          {geminiStatus?.configured ? geminiStatus.model : "Catalog builder (no key)"}
        </Badge>
      </div>

      {/* On-demand Gemini session generator */}
      <Card className="border-primary/25 bg-accent/15 shadow-soft" data-testid="card-gemini-session-generator">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden />
              Build any yoga session with Google Gemini
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Target length">
              {DURATION_CHOICES.map((d) => (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={minutes === d ? "default" : "outline"}
                  className="min-h-9 px-2.5 text-xs tabular-nums"
                  onClick={() => setMinutes(d)}
                >
                  {d} min
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick session prompts">
            {QUICK_SESSION_IDEAS.map((idea) => (
              <Button
                key={idea}
                type="button"
                size="sm"
                variant="outline"
                className="min-h-9 rounded-full bg-background/80 text-xs"
                onClick={() => {
                  setCustomPrompt(idea);
                  composeMutation.mutate(idea);
                }}
                disabled={composeMutation.isPending}
              >
                {idea}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={2}
              placeholder="Ask for any session style, level, or body area (e.g. '20 min gentle power flow for runners, no knees on floor')…"
              className="flex-1 bg-background text-sm"
              data-testid="input-studio-gemini-prompt"
            />
            <Button
              type="button"
              className="min-h-11 shrink-0 gap-1.5 sm:self-end"
              disabled={composeMutation.isPending || customPrompt.trim().length < 3}
              onClick={() => composeMutation.mutate(customPrompt.trim())}
              data-testid="button-studio-gemini-generate"
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              {composeMutation.isPending ? "Generating…" : "Generate session"}
            </Button>
          </div>

          {generated && (
            <div className="space-y-3 rounded-xl border border-primary/25 bg-background p-3.5" data-testid="studio-generated-session">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg">{generatedTitle}</h3>
                  <p className="text-xs text-muted-foreground">{generated.reasoning}</p>
                </div>
                <Badge variant="secondary" className="tabular-nums">
                  ~{generated.totalMinutes} min · {countOf(generated.poses.length, "pose")}
                </Badge>
              </div>
              <ol className="flex flex-wrap gap-1.5">
                {generated.poses.map((p, idx) => (
                  <li key={`${p.slug}-${idx}`}>
                    <Badge variant="outline" className="text-xs font-normal">
                      {idx + 1}. {asanaBySlug(p.slug)?.english ?? p.slug} ({p.holdSeconds}s)
                    </Badge>
                  </li>
                ))}
              </ol>
              {generatedScript && (
                <div className="space-y-1.5 rounded-lg bg-accent/20 p-2.5 text-xs">
                  <p>
                    <strong>Opening:</strong> {generatedScript.openingCue}
                  </p>
                  <p>
                    <strong>Closing:</strong> {generatedScript.closingCue}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" className="min-h-10 gap-1.5" onClick={startGeneratedSession}>
                  <Play className="h-3.5 w-3.5" aria-hidden /> Start guided session
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10 gap-1.5"
                  disabled={saveFlowMutation.isPending}
                  onClick={() =>
                    saveFlowMutation.mutate({
                      name: generatedTitle,
                      description: generated.reasoning,
                      poses: generated.poses.map((p) => ({
                        slug: p.slug,
                        holdSeconds: p.holdSeconds,
                        sides: p.sides,
                      })),
                    })
                  }
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden /> Save to My Flows
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-10 gap-1.5"
                  disabled={scriptMutation.isPending}
                  onClick={() => scriptMutation.mutate(generated)}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  {scriptMutation.isPending ? "Writing cues…" : "Write Gemini teacher cues"}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search & Category filter over all 16 full sessions */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search yoga sessions (Vinyasa, Yin, Core, Chair, Prenatal, Sleep…)"
            className="min-h-11 pl-9"
            data-testid="input-studio-session-search"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Session categories">
          <Button
            type="button"
            size="sm"
            variant={category === "All" ? "default" : "outline"}
            className="min-h-10 rounded-full"
            onClick={() => setCategory("All")}
          >
            All ({AI_YOGA_SESSIONS.length})
          </Button>
          {SESSION_CATEGORIES.map((cat) => (
            <Button
              key={cat}
              type="button"
              size="sm"
              variant={category === cat ? "default" : "outline"}
              className="min-h-10 rounded-full"
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" data-testid="grid-ai-yoga-sessions">
        {visibleSessions.map((s) => {
          const mins = aiYogaSessionMinutes(s);
          const isSpeaking = playingAudioId === s.id && audioMutation.isPending;
          return (
            <Card key={s.id} className="flex flex-col shadow-soft" data-testid={`card-yoga-session-${s.id}`}>
              <CardContent className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-primary">
                      {s.style} · {s.level}
                    </p>
                    <h3 className="font-serif text-lg leading-snug">{s.title}</h3>
                  </div>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    ~{mins} min
                  </Badge>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">{s.intent}</p>

                <p className="text-xs text-foreground/80">
                  {countOf(s.poses.length, "pose")}:{" "}
                  {s.poses
                    .slice(0, 4)
                    .map((p) => asanaBySlug(p.slug)?.english ?? p.slug)
                    .join(" → ")}
                  {s.poses.length > 4 ? ` + ${s.poses.length - 4} more` : ""}
                </p>

                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-10 flex-1 gap-1.5"
                    onClick={() => startCuratedSession(s)}
                    data-testid={`button-start-session-${s.id}`}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden /> Start
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-10 gap-1.5"
                    disabled={saveFlowMutation.isPending}
                    onClick={() =>
                      saveFlowMutation.mutate({
                        name: s.title,
                        description: s.intent,
                        poses: s.poses.map((p) => ({
                          slug: p.slug,
                          holdSeconds: p.holdSeconds,
                          sides: p.sides ?? "once",
                        })),
                      })
                    }
                    title="Save to My Flows"
                    data-testid={`button-save-session-${s.id}`}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden /> Save
                  </Button>
                  {geminiStatus?.configured && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-10 gap-1"
                      disabled={isSpeaking}
                      onClick={() =>
                        audioMutation.mutate({
                          id: s.id,
                          title: s.title,
                          intent: s.intent,
                          poseSlugs: s.poses.map((p) => p.slug),
                        })
                      }
                      title="Play Gemini 3.8 Flash TTS opening cue"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden />
                      {isSpeaking ? "…" : "Intro"}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {filteredSessions.length > 6 && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setShowAll((v) => !v)}
            data-testid="button-toggle-all-sessions"
          >
            {showAll
              ? "Show fewer sessions"
              : `Show all ${filteredSessions.length} yoga sessions`}
          </Button>
        </div>
      )}
    </section>
  );
}
