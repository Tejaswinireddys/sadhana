/**
 * Pose-page preview for the eight live-action clips.
 *
 * Those MP4s have no audio track — the voiceover is a separate MP3 authored
 * against the same clock. Native video controls therefore grey out the speaker.
 * This player keeps picture and voice together and exposes mute, captions, and
 * a working volume control.
 *
 * The AI badge and play/mute controls are page chrome, not a media event.
 * Gating them on `loadedmetadata` hid the preview in CI when the HQ files
 * had not reported metadata yet, and a missed event left the badge unmounted.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { claimPageMedia, onPageMediaClaim } from "@/lib/pageMedia";
import { cueAtHoldingGaps, fetchVttCues, type VttCue } from "@/lib/vttCaptions";
import { LIVE_ACTION_PREVIEW_LABEL } from "@/data/liveActionPoseMedia";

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
  const [failed, setFailed] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [cues, setCues] = useState<VttCue[]>([]);

  const readDuration = (video: HTMLVideoElement) => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }
  };

  useEffect(() => {
    setFailed(false);
    setStalled(false);
    setPlaying(false);
    setTime(0);
    setDuration(0);
    // A cached file can reach HAVE_METADATA before the media listener runs.
    const video = videoRef.current;
    if (video && video.readyState >= 1) readDuration(video);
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

  const spoken = cueAtHoldingGaps(cues, time);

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
      className="mx-auto w-full max-w-sm space-y-2"
      data-testid={`pose-preview-player-${slug}`}
    >
      {/* The frame is exactly the picture, so the badge stays inside it. */}
      <div className="relative mx-auto aspect-[9/16] h-[min(54vh,34rem)] max-w-full sm:h-[min(60vh,36rem)]">
      <video
        ref={videoRef}
        className="h-full w-full rounded-xl bg-card object-contain"
        playsInline
        muted
        preload="metadata"
        poster={poster}
        src={videoUrl}
        aria-label={title}
        data-testid="video-player-element"
        data-media-owner={mediaOwner}
        onLoadedMetadata={(e) => readDuration(e.currentTarget)}
        onDurationChange={(e) => readDuration(e.currentTarget)}
        onTimeUpdate={(e) => {
          const next = e.currentTarget.currentTime;
          setTime(next);
          syncAudio(next, !e.currentTarget.paused);
        }}
        onPlay={() => {
          claimPageMedia(mediaOwner);
          setPlaying(true);
          setStalled(false);
          syncAudio(videoRef.current?.currentTime ?? 0, true);
        }}
        onPlaying={() => setStalled(false)}
        onCanPlay={() => setStalled(false)}
        onWaiting={() => setStalled(true)}
        onStalled={() => setStalled(true)}
        onPause={() => {
          setPlaying(false);
          audioRef.current?.pause();
        }}
        onEnded={() => {
          setPlaying(false);
          setStalled(false);
          audioRef.current?.pause();
        }}
        onError={() => setFailed(true)}
      >
        {captionsSrc ? (
          <track kind="captions" src={captionsSrc} srcLang="en" label="English" default />
        ) : null}
      </video>

      <span
        className="pointer-events-none absolute left-2 top-2 z-10 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-sm"
        data-testid={`pose-page-ai-preview-${slug}`}
      >
        {LIVE_ACTION_PREVIEW_LABEL}
      </span>
      {stalled ? (
        <p
          className="pointer-events-none absolute inset-x-3 top-10 z-10 rounded-md bg-background/85 px-2 py-1 text-center text-[11px] text-muted-foreground"
          data-testid={`pose-preview-stalled-${slug}`}
          aria-live="polite"
        >
          Loading preview…
        </p>
      ) : null}
      </div>
      {/* Under the picture, never over the body. The box keeps its height so
          the page does not jump between lines; it is absent before play. */}
      {captionsOn && cues.length > 0 && (playing || time > 0) ? (
        <p
          className="flex min-h-[3.25rem] items-center justify-center rounded-md bg-foreground/90 px-3 py-1.5 text-center text-xs leading-snug text-background"
          data-testid={`pose-preview-caption-${slug}`}
        >
          {spoken}
        </p>
      ) : null}
      <div className="flex items-center gap-1.5 rounded-full border border-border bg-background px-2 py-1 shadow-sm">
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
          disabled={duration <= 0}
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
        {cues.length > 0 ? (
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

      {audioSrc ? (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          className="sr-only"
          data-testid={`pose-preview-audio-${slug}`}
        />
      ) : null}
    </div>
  );
}
