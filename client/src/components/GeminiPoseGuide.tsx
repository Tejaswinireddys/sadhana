import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/queryClient";
import type {
  GeminiPoseGuideResponse,
  GeminiPoseLevel,
  GeminiStatusResponse,
} from "@shared/geminiSchemas";
import { Camera, Send, Sparkles } from "lucide-react";

type Turn = { role: "user" | "assistant"; text: string };

const QUICK_PROMPTS = [
  "Easier beginner setup?",
  "Tight muscles or stiff joints?",
  "How should I breathe here?",
  "What props help most?",
];

export function GeminiPoseGuide({
  slug,
  english,
  level,
}: {
  slug: string;
  english: string;
  level: GeminiPoseLevel;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: status } = useQuery<GeminiStatusResponse>({
    queryKey: ["/api/gemini/status"],
  });

  useEffect(() => {
    setTurns([]);
    setInteractionId(null);
    setError(null);
    setQuestion("");
  }, [slug, level]);

  const askMutation = useMutation({
    mutationFn: async (promptText: string) => {
      setError(null);
      const res = await apiRequest("POST", "/api/gemini/pose-guide", {
        slug,
        question: promptText,
        level,
        ...(interactionId ? { previousInteractionId: interactionId } : {}),
      });
      return (await res.json()) as GeminiPoseGuideResponse;
    },
    onSuccess: (data, promptText) => {
      setTurns((prev) => [
        ...prev,
        { role: "user", text: promptText },
        { role: "assistant", text: data.answer },
      ]);
      setInteractionId(data.interactionId);
      setQuestion("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not reach Gemini Pose Guide.");
    },
  });

  const submitQuestion = (text: string) => {
    const clean = text.trim();
    if (clean.length < 2 || askMutation.isPending) return;
    askMutation.mutate(clean);
  };

  return (
    <Card className="border-primary/20 shadow-soft" data-testid={`card-gemini-pose-guide-${slug}`}>
      <CardContent className="space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="font-serif text-base">Ask Gemini Pose Guide</h2>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[11px]">
              {status?.configured ? "Personalized answers" : "From this pose's notes"}
            </Badge>
            <Button variant="ghost" size="sm" className="min-h-9 px-2 text-xs" asChild>
              <Link href={`/pose-coach?pose=${encodeURIComponent(slug)}`} data-testid="link-open-pose-coach">
                <Camera className="mr-1 h-3.5 w-3.5" aria-hidden />
                Pose Coach
              </Link>
            </Button>
          </div>
        </div>

        <p className="text-xs leading-snug text-muted-foreground">
          Get personalized prop ideas, gentle modifications, or breath cues for {english} ({level}{" "}
          path), grounded in Sadhana&apos;s pose steps and cautions.
        </p>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick questions">
          {QUICK_PROMPTS.map((q) => (
            <Button
              key={q}
              type="button"
              size="sm"
              variant="outline"
              className="min-h-9 rounded-full text-xs"
              disabled={askMutation.isPending}
              onClick={() => submitQuestion(q)}
            >
              {q}
            </Button>
          ))}
        </div>

        {turns.length > 0 && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-accent/20 p-3 text-xs leading-relaxed">
            {turns.map((t, idx) => (
              <div
                key={idx}
                className={
                  t.role === "user"
                    ? "font-medium text-foreground"
                    : "whitespace-pre-line text-foreground/90"
                }
              >
                <span className="mr-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                  {t.role === "user" ? "You:" : "Gemini:"}
                </span>
                {t.text}
              </div>
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive" role="alert">
            {error}
          </p>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${english} alignment, props, or substitutions…`}
            className="min-h-11 text-sm"
            disabled={askMutation.isPending}
            data-testid="input-gemini-pose-question"
          />
          <Button
            type="submit"
            className="min-h-11 shrink-0 gap-1.5"
            disabled={askMutation.isPending || question.trim().length < 2}
            data-testid="button-ask-gemini-pose"
          >
            <Send className="h-4 w-4" aria-hidden />
            {askMutation.isPending ? "Thinking…" : "Ask"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
