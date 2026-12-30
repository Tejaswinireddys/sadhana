/**
 * Pose-page preview for the eight live-action clips.
 *
 * Those MP4s have no audio track — the voiceover is a separate MP3 authored
 * against the same clock. Native video controls therefore grey out the speaker.
 * This player keeps picture and voice together and exposes mute, captions, and
 * a working volume control.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { claimPageMedia, onPageMediaClaim } from "@/lib/pageMedia";
import { cueAt, fetchVttCues, type VttCue } from "@/lib/vttCaptions";
import { LIVE_ACTION_PREVIEW_LABEL } from "@/data/liveActionPoseMedia";
import { cn } from "@/lib/utils";

export function PosePreviewPlayer({
  slug,
  title,
  videoUrl,
  poster,
  captionsSrc,
  audioSrc,
  fallback,
}: {
  slug: string;
  title: string;
  videoUrl: string;

  poster?: string;
  captionsSrc?: string | null;
  audioSrc?: string | null;
  fallback: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const mediaOwner = `pose-preview:${slug}`;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [cues, setCues] = useState<VttCue[]>([]);

  useEffect(() => {
    setReady(false);
    setFailed(false);
    setPlaying(false);
    setTime(0);
  }, [videoUrl, slug]);

  useEffect(() => {
    if (!captionsSrc) {
      setCues([]);
      return;
    }
    let cancelled = false;
    void fetchVttCues(captionsSrc).then((next) => {
      if (!cancelled) setCues(next);
    });
    return () => {
      cancelled = true;
    };
  }, [captionsSrc]);

  useEffect(() => {
    return onPageMediaClaim((claim) => {
      if (claim.id === mediaOwner) return;
      videoRef.current?.pause();
      audioRef.current?.pause();
      setPlaying(false);
    });
  }, [mediaOwner]);

  const spoken = captionsOn ? cueAt(cues, time) : null;

  const syncAudio = (nextTime: number, shouldPlay: boolean) => {
    const audio = audioRef.current;
    if (!audio || !audioSrc) return;
    if (Math.abs(audio.currentTime - nextTime) > 0.2) {
      try {
        audio.currentTime = nextTime;
      } catch {
        /* seek abort */
      }
    }
    audio.muted = muted;
    if (shouldPlay && !muted) void audio.play().catch(() => undefined);
    else audio.pause();
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      claimPageMedia(mediaOwner);
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  };

  if (failed) return <>{fallback}</>;

  return (
    <div
      className="relative mx-auto w-full max-w-sm"
      data-testid={`pose-preview-player-${slug}`}
    >
      {!ready ? <div data-testid="video-poster-fallback">{fallback}</div> : null}
      <video
        ref={videoRef}
        className={cn(
          "mx-auto aspect-[9/16] max-h-[70vh] w-full rounded-xl bg-card object-contain",
          !ready && "pointer-events-none absolute inset-0 opacity-0",
        )}
        playsInline
        muted
        preload="metadata"
        poster={poster}
        src={videoUrl}
        aria-label={title}
        data-testid="video-player-element"
        data-media-owner={mediaOwner}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
          setReady(true);
        }}
        onTimeUpdate={(e) => {
          const next = e.currentTarget.currentTime;
          setTime(next);
          syncAudio(next, !e.currentTarget.paused);
        }}
        onPlay={() => {
          claimPageMedia(mediaOwner);
          setPlaying(true);
          syncAudio(videoRef.current?.currentTime ?? 0, true);
        }}
        onPause={() => {
          setPlaying(false);
          audioRef.current?.pause();
        }}
        onEnded={() => {
          setPlaying(false);
          audioRef.current?.pause();
        }}
        onError={() => setFailed(true)}
      >
      </video>

      {ready ? (
        <>
          <span
            className="pointer-events-none absolute left-2 top-2 z-10 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-sm"
            data-testid={`pose-page-ai-preview-${slug}`}
          >
            {LIVE_ACTION_PREVIEW_LABEL}
          </span>
          {spoken ? (
            <p
              className="absolute inset-x-3 bottom-16 z-10 rounded-md bg-foreground/85 px-2 py-1.5 text-center text-xs leading-snug text-background"
              data-testid={`pose-preview-caption-${slug}`}
            >
              {spoken}
            </p>
          ) : null}
          <div className="absolute inset-x-2 bottom-2 z-10 flex items-center gap-1.5 rounded-full bg-background/90 px-2 py-1 shadow-sm backdrop-blur-sm">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-9 w-9"
              onClick={togglePlay}
              aria-label={playing ? "Pause preview" : "Play preview"}
              data-testid={`pose-preview-play-${slug}`}
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </Button>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(time, duration || 0)}
              aria-label="Seek preview"
              className="h-2 flex-1 accent-primary"
              onChange={(e) => {
                const next = Number(e.target.value);
                const video = videoRef.current;
                if (video) video.currentTime = next;
                setTime(next);
                syncAudio(next, playing);
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-9 w-9"
              onClick={() => {
                setMuted((prev) => {
                  const next = !prev;
                  if (audioRef.current) audioRef.current.muted = next;
                  if (next) audioRef.current?.pause();
                  else if (playing) void audioRef.current?.play().catch(() => undefined);
                  return next;
                });
              }}
              aria-label={muted ? "Unmute preview voiceover" : "Mute preview voiceover"}
              aria-pressed={muted}
              data-testid={`pose-preview-mute-${slug}`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </Button>
            {captionsSrc ? (
              <Button
                type="button"
                size="sm"
                variant={captionsOn ? "secondary" : "ghost"}
                className="h-9 px-2 text-xs"
                onClick={() => setCaptionsOn((on) => !on)}
                aria-pressed={captionsOn}
                aria-label={captionsOn ? "Hide captions" : "Show captions"}
                data-testid={`pose-preview-captions-${slug}`}
              >
                CC
              </Button>
            ) : null}
          </div>
        </>
      ) : null}

      {audioSrc ? (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="auto"
          className="sr-only"
          data-testid={`pose-preview-audio-${slug}`}
        />
      ) : null}
    </div>
  );
}
