import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VideoPlayer } from "@/components/VideoPlayer";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type {
  GeminiPoseVideoStatusResponse,
  GeminiStatusResponse,
} from "@shared/geminiSchemas";
import { Clapperboard, Sparkles } from "lucide-react";

export function GeminiPoseVideoCard({
  slug,
  english,
}: {
  slug: string;
  english: string;
}) {
  const [error, setError] = useState<string | null>(null);

  const { data: geminiStatus } = useQuery<GeminiStatusResponse>({
    queryKey: ["/api/gemini/status"],
  });

  const { data: videoStatus } = useQuery<GeminiPoseVideoStatusResponse>({
    queryKey: [`/api/gemini/pose-video/${slug}`],
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      setError(null);
      const res = await apiRequest("POST", "/api/gemini/pose-video", {
        slug,
        extendTo25s: true,
        withNarration: true,
      });
      return (await res.json()) as GeminiPoseVideoStatusResponse;
    },
    onSuccess: (data) => {
      queryClient.setQueryData([`/api/gemini/pose-video/${slug}`], data);
    },
    onError: (err) => {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate narrated video with Google AI.",
      );
    },
  });

  return (
    <Card
      className="border-primary/20 shadow-soft"
      data-testid={`card-gemini-pose-video-${slug}`}
    >
      <CardContent className="space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clapperboard className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="font-serif text-base">
              Narrated AI Video Walkthrough
            </h2>
          </div>
          <Badge variant="outline" className="text-[11px]">
            {videoStatus?.ready
              ? videoStatus.model === "local-narrated-walkthrough"
                ? "Ready · Local narrated MP4"
                : "Ready · Omni 1.2 + TTS"
              : geminiStatus?.configured
                ? "Google AI ready"
                : "Local MP4 ready (no key)"}
          </Badge>
        </div>

        {videoStatus?.ready && videoStatus.videoUrl ? (
          <div className="space-y-2">
            <VideoPlayer
              title={`${english} · Narrated Gemini AI walkthrough`}
              videoUrl={videoStatus.videoUrl}
              poster={videoStatus.posterUrl ?? `/poses/${slug}.webp`}
              captions={
                videoStatus.captionsUrl
                  ? [
                      {
                        src: videoStatus.captionsUrl,
                        srcLang: "en",
                        label: "English step captions",
                        default: true,
                      },
                    ]
                  : []
              }
              fallback={
                <p className="text-xs text-muted-foreground">
                  Video preview could not load in this browser.
                </p>
              }
            />
            <p className="text-xs text-muted-foreground">
              {videoStatus.model === "local-narrated-walkthrough"
                ? "Step-synchronized 16:9 narrated video walkthrough with spoken guidance and English step captions."
                : "AI-generated 16:9 entry-to-hold demonstration with spoken step-by-step voiceover and captions."}{" "}
              Educational preview — follow any caution notes below.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs leading-snug text-muted-foreground">
              Generate a clear 16:9 step-by-step narrated video walkthrough for{" "}
              <strong>{english}</strong> with spoken setup guidance and
              synchronized on-screen step captions.
            </p>

            {error && (
              <p
                className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
                role="alert"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {geminiStatus?.configured
                  ? "Uses Google AI Omni 1.2 + TTS; cached locally afterwards."
                  : "Builds locally in seconds from Sadhana's narration audio & steps — no API key needed."}
              </span>
              <Button
                type="button"
                size="sm"
                className="min-h-11 gap-1.5"
                disabled={generateMutation.isPending}
                onClick={() => generateMutation.mutate()}
                data-testid={`button-generate-gemini-video-${slug}`}
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                {generateMutation.isPending
                  ? "Generating video + voice…"
                  : "Generate narrated video"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
