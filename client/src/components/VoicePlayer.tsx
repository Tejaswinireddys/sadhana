// VoicePlayer — a guided-audio player for pose/breath/kids narration.
//   - Listen / Pause button (lucide Volume2 / Pause)
//   - visual progress scrubber
//   - speed control (0.75x, 1x, 1.25x, 1.5x)
//   - "Calm female voice (ElevenLabs)" note
//   - HTML <audio> under the hood, React state for play/pause/seek/rate
// When the global "Voice on" preference is OFF, the player is disabled and
// shows a tooltip instead of playing.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import type { Preferences } from "@shared/schema";
import { Volume2, Pause } from "lucide-react";
import { claimPageMedia, onPageMediaClaim } from "@/lib/pageMedia";
import { cn } from "@/lib/utils";

const RATES = [0.75, 1, 1.25, 1.5] as const;

function fmt(t: number): string {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VoicePlayer({
  src,
  slug,
  label,
  compact = false,
  expectedSeconds = 0,
}: {
  src: string;
  slug: string;
  label?: string;
  /** Tighter padding for pages that already show the pose above the player. */
  compact?: boolean;
  /**
   * Known length, shown until the file reports its own. The page used to print
   * it in the heading as well, rounded up, one second off the player's clock.
   */
  expectedSeconds?: number;
}) {
  const { data: prefs } = useQuery<Preferences>({ queryKey: ["/api/preferences"] });
  // Treat undefined/loading prefs as voice-enabled (default true) so a click is
  // never ignored while the preferences query is still in flight.
  const voiceEnabled = prefs ? prefs.voiceEnabled !== 0 : true;
  const { toast } = useToast();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<number>(1);

  // No media yet (manifest says null / still resolving) — keep UI inert.
  const hasSrc = Boolean(src);

  // Reset when the src changes (navigating between poses)
  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  const mediaOwner = `voice-player:${slug}`;

  // Stop playback if voice gets disabled mid-play
  useEffect(() => {
    if (!voiceEnabled && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
    }
  }, [voiceEnabled]);

  // AI trainer / pose lesson claimed the page — stop this narration.
  useEffect(() => {
    return onPageMediaClaim((claim) => {
      if (claim.id === mediaOwner) return;
      audioRef.current?.pause();
      setPlaying(false);
    });
  }, [mediaOwner]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      claimPageMedia(mediaOwner);
      a.playbackRate = rate;
      const p = a.play();
      // play() returns a promise that can reject (autoplay policy, 404, decode).
      // Surface the failure so it doesn't fail silently.
      if (p && typeof p.then === "function") {
        p.then(() => setPlaying(true)).catch((err) => {
          setPlaying(false);
          toast({
            title: "Couldn't play audio",
            description:
              err?.message ||
              "The narration couldn't start. Please try again.",
            variant: "destructive",
          });
        });
      } else {
        setPlaying(true);
      }
    }
  };

  const cycleRate = () => {
    const idx = RATES.indexOf(rate as (typeof RATES)[number]);
    const next = RATES[(idx + 1) % RATES.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const onSeek = (v: number[]) => {
    const a = audioRef.current;
    if (!a || !isFinite(duration) || duration === 0) return;
    const t = (v[0] / 100) * duration;
    a.currentTime = t;
    setCurrent(t);
  };

  const progress = duration > 0 ? (current / duration) * 100 : 0;

  const playerBody = (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card shadow-soft",
        compact ? "gap-1.5 p-2.5" : "gap-3 p-4",
      )}
      data-testid={`audio-player-${slug}`}
    >
      {label && <p className={compact ? "text-xs font-medium" : "text-sm font-medium"}>{label}</p>}
      <div className="flex items-center gap-3">
        <Button
          size="icon"
          variant="default"
          onClick={toggle}
          disabled={!voiceEnabled || !hasSrc}
          aria-label={playing ? "Pause narration" : "Play narration"}
          data-testid={`button-voice-toggle-${slug}`}
          className="h-11 w-11 shrink-0 rounded-full"
        >
          {playing ? <Pause className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </Button>

        <div className="flex flex-1 items-center gap-2">
          <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
            {fmt(current)}
          </span>
          <Slider
            min={0}
            max={100}
            step={0.5}
            value={[progress]}
            onValueChange={onSeek}
            disabled={!voiceEnabled || !hasSrc}
            data-testid={`scrubber-voice-${slug}`}
            className="flex-1"
            aria-label="Seek narration"
          />
          <span className="w-9 text-xs tabular-nums text-muted-foreground">{fmt(duration || expectedSeconds)}</span>
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={cycleRate}
          disabled={!voiceEnabled || !hasSrc}
          data-testid={`button-voice-rate-${slug}`}
          className="shrink-0 tabular-nums"
        >
          {rate}x
        </Button>
      </div>

      {!compact || !hasSrc || !voiceEnabled ? (
        <div className="flex items-center justify-between">
          {compact ? null : (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              Calm guided voice
            </span>
          )}
          {!hasSrc ? (
            <span className="text-[11px] text-muted-foreground">Narration unavailable</span>
          ) : !voiceEnabled ? (
            <span className="text-[11px] text-muted-foreground">Voice disabled</span>
          ) : null}
        </div>
      ) : null}

      {hasSrc && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          className="sr-only"
          data-testid={`audio-el-${slug}`}
          data-media-owner={mediaOwner}
          onPlay={() => claimPageMedia(mediaOwner)}
          onLoadedMetadata={(e) => setDuration((e.target as HTMLAudioElement).duration)}
          onTimeUpdate={(e) => setCurrent((e.target as HTMLAudioElement).currentTime)}
          onEnded={() => {
            setPlaying(false);
            setCurrent(0);
          }}
          onError={() => {
            setPlaying(false);
            toast({
              title: "Audio unavailable",
              description: `Couldn't load narration (${src}).`,
              variant: "destructive",
            });
          }}
        />
      )}
    </div>
  );

  if (voiceEnabled) return playerBody;

  // When voice is disabled, wrap in a tooltip explaining how to enable it.
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="cursor-help">{playerBody}</div>
      </TooltipTrigger>
      <TooltipContent data-testid={`tooltip-voice-disabled-${slug}`}>
        Voice disabled — enable in settings
      </TooltipContent>
    </Tooltip>
  );
}
