import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VideoPlayer } from "@/components/VideoPlayer";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { GeminiPoseVideoStatusResponse } from "@shared/geminiSchemas";
import { isLiveActionPoseMedia } from "@/data/liveActionPoseMedia";
import { withPoseMediaVersion } from "@shared/poseMediaVersion";
import { Clapperboard, Sparkles } from "lucide-react";

export function GeminiPoseVideoCard({
  slug,
  english,
}: {
  slug: string;
  english: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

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
          : "Could not build the narrated walkthrough.",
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
              Narrated slide walkthrough
            </h2>
          </div>
          <Badge variant="outline" className="text-[11px]">
            {videoStatus?.ready
              ? "Ready · Slides + synthetic voice"
              : "Builds on this device's server"}
          </Badge>
        </div>

        {videoStatus?.ready && videoStatus.videoUrl ? (
          <div className="space-y-2">
            <VideoPlayer
              key={`${slug}-${retryCount}`}
              title={`${english} · Narrated slide walkthrough`}
              videoUrl={videoStatus.videoUrl}
              poster={videoStatus.posterUrl ?? withPoseMediaVersion(`/poses/${slug}.webp`)}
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
              loadingFallback={
                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-muted/40">
                  <img
                    src={videoStatus.posterUrl ?? withPoseMediaVersion(`/poses/${slug}.webp`)}
                    alt={`${english} narrated walkthrough preview`}
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute bottom-2 right-2 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">
                    Loading video…
                  </span>
                </div>
              }
              fallback={
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">
                    Video preview is still loading or couldn&apos;t load right now.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-9"
                    onClick={() => setRetryCount((n) => n + 1)}
                    data-testid={`button-retry-gemini-video-${slug}`}
                  >
                    Retry video
                  </Button>
                </div>
              }
            />
            <p className="text-xs text-muted-foreground">
              Still step slides with a synthetic voice reading each step.
              The picture is this pose&apos;s catalog {isLiveActionPoseMedia(slug) ? "still" : "illustration"}, so entry and
              transition steps still show that same still. This is not a
              video of a person demonstrating the pose. Turn captions on in the
              player if you want them; the slide already shows each step.
              Educational preview — read the caution notes above before you try the pose.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs leading-snug text-muted-foreground">
              Build a narrated slide walkthrough for{" "}
              <strong>{english}</strong>: the pose {isLiveActionPoseMedia(slug) ? "still" : "illustration"} and its steps,
              read aloud by a synthetic voice, with on-screen captions. It does
              not show a person moving.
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
                Builds in seconds from Sadhana&apos;s narration audio and steps.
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
                  ? "Building walkthrough…"
                  : "Build walkthrough"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
