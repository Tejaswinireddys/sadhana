import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { AlertCircle, Captions, Loader2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";

type ProductDemoVideoProps = {
  /** Base name without extension, under /videos and /images /captions */
  name?: string;
  title?: string;
  className?: string;
  /** Prefer muted autoplay when allowed and not reduced-data / reduced-motion */
  autoPlayMuted?: boolean;
  posterSrc?: string;
  webmSrc?: string;
  mp4Src?: string;
  captionsSrc?: string;
};

function prefersReducedData(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!conn?.saveData;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Reusable product walkthrough player.
 * Supports MP4 (+ optional WebM), poster, captions, lazy load, and reduced-data mode.
 * Never autoplays with sound.
 */
export function ProductDemoVideo({
  name = "product-overview",
  title = "Product overview",
  className,
  autoPlayMuted = true,
  posterSrc,
  webmSrc,
  mp4Src,
  captionsSrc,
}: ProductDemoVideoProps) {
  const base = import.meta.env.BASE_URL;
  // PNG is the shipped poster (WebP optional). Prefer real PNG over a missing .webp.
  const poster = posterSrc ?? `${base}images/${name}-poster.webp`;
  const webm = webmSrc ?? `${base}videos/${name}.webm`;
  const mp4 = mp4Src ?? `${base}videos/${name}.mp4`;
  const captions = captionsSrc ?? `${base}captions/${name}.vtt`;

  const videoRef = useRef<HTMLVideoElement>(null);
  const loadedOnce = useRef(false);
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [muted, setMuted] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [caption, setCaption] = useState("");
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  const reduceMotion = useMemo(() => prefersReducedMotion(), []);
  const saveData = useMemo(() => prefersReducedData(), []);
  const canAutoplay = autoPlayMuted && !reduceMotion && !saveData;

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = !!entry?.isIntersecting;
        setInView(visible);
        if (!visible && !el.paused) {
          el.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    setShowSources(true);
  }, [inView]);

  // After React attaches <source> children, browsers require an explicit load().
  // Load once: calling load() again after play() wipes the current frame and
  // leaves a dark box with the Pause control still showing.
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showSources || failed || loadedOnce.current) return;
    loadedOnce.current = true;
    el.load();
  }, [showSources, failed, mp4, webm]);

  // Don't spin forever if metadata never arrives (offline / blocked).
  useEffect(() => {
    if (!showSources || ready || failed) return;
    const t = window.setTimeout(() => {
      if (!videoRef.current || videoRef.current.readyState >= 2) return;
      setFailed(true);
    }, 12000);
    return () => window.clearTimeout(t);
  }, [showSources, ready, failed]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showSources || !canAutoplay || !inView || failed) return;
    el.muted = true;
    const p = el.play();
    if (p) {
      p.then(() => setPlaying(true)).catch(() => {
        /* autoplay blocked — user can press play */
      });
    }
  }, [showSources, canAutoplay, inView, failed, ready]);

  const syncCaption = () => {
    const el = videoRef.current;
    const track = el?.textTracks?.[0];
    if (!track) return;
    track.mode = "hidden";
    const cue = track.activeCues?.[0] as VTTCue | undefined;
    setCaption(captionsOn && cue ? cue.text : "");
  };

  const toggle = async () => {
    const el = videoRef.current;
    if (!el || failed) return;
    if (el.paused) {
      el.muted = true;
      try {
        await el.play();
        setPlaying(true);
      } catch {
        /* Keep poster + play control; do not treat gesture-blocked play as a media failure */
      }
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <figure
      className={cn("surface relative overflow-hidden", className)}
      data-testid="product-demo-video"
    >
      <div className="relative aspect-[20/9] overflow-hidden bg-card">
        <img
          src={poster}
          alt=""
          width={1280}
          height={720}
          className={cn(
            "absolute inset-0 h-full w-full object-contain",
            ready && playing && !failed ? "opacity-0" : "opacity-100",
          )}
          data-testid="product-demo-poster"
        />
        {!ready && !failed && showSources && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden />
            <span className="sr-only">Loading video</span>
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-card/80 p-6 text-center">
            <AlertCircle className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="max-w-sm text-sm text-muted-foreground">
              Demo video couldn’t load. Check your connection, then try Play again.
            </p>
          </div>
        )}
        <video
          ref={videoRef}
          className={cn(
            // The recording burns its caption bar over the bottom controls.
            // Clip that band off; the live captions render under the frame.
            "relative z-[1] h-[125%] w-full object-cover object-top",
            (failed || !ready) && "opacity-0",
          )}
          poster={poster}
          playsInline
          muted={muted}
          loop
          autoPlay={canAutoplay}
          preload={saveData || !inView ? "none" : "auto"}
          aria-label={title}
          onLoadedMetadata={() => {
            const el = videoRef.current;
            if (el && Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
            const track = el?.textTracks?.[0];
            if (track) track.mode = "hidden";
          }}
          onLoadedData={() => {
            setReady(true);
            setFailed(false);
            const el = videoRef.current;
            if (el && Number.isFinite(el.duration)) setDuration(el.duration);
            const track = el?.textTracks?.[0];
            if (track) track.mode = "hidden";
          }}
          onTimeUpdate={() => {
            const el = videoRef.current;
            if (!el) return;
            setCurrent(el.currentTime || 0);
            syncCaption();
          }}
          onPlaying={() => {
            setReady(true);
            setPlaying(true);
          }}
          onError={() => {
            // Ignore transient errors before sources are attached.
            if (!showSources) return;
            setFailed(true);
            setPlaying(false);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          {showSources && (
            <>
              {/* MP4 first — Safari / iOS; WebM as progressive enhancement */}
              <source src={mp4} type="video/mp4" />
              <source src={webm} type="video/webm" />
              {/* Not default: the montage burns its scene labels into the frame, so an
                  always-on track would render the same words twice. */}
              <track kind="captions" src={captions} srcLang="en" label="English" />
            </>
          )}
        </video>
      </div>
      {!failed && (
        <div
          className="flex flex-wrap items-center gap-2 border-t border-border/60 px-3 py-2"
          data-testid="product-demo-controls"
        >
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="min-h-11 cursor-pointer gap-1.5"
            onClick={toggle}
            aria-pressed={playing}
            data-testid="product-demo-toggle"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "Pause" : "Play"}
          </Button>
          <span className="tabular-nums text-xs text-muted-foreground" data-testid="product-demo-time">
            {formatClock(current)} / {formatClock(duration)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(current, duration || 0)}
            aria-label="Seek"
            className="h-11 min-w-[8rem] flex-1 cursor-pointer accent-primary"
            data-testid="product-demo-scrub"
            onChange={(e) => {
              const el = videoRef.current;
              const next = Number(e.target.value);
              if (!el || !Number.isFinite(next)) return;
              el.currentTime = next;
              setCurrent(next);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant={muted ? "outline" : "secondary"}
            className="min-h-11 cursor-pointer gap-1.5"
            aria-pressed={!muted}
            data-testid="product-demo-mute"
            onClick={() => {
              const el = videoRef.current;
              const next = !muted;
              if (el) el.muted = next;
              setMuted(next);
            }}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {muted ? "Unmute" : "Mute"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={captionsOn ? "default" : "outline"}
            className="min-h-11 cursor-pointer gap-1.5"
            aria-pressed={captionsOn}
            data-testid="product-demo-captions"
            onClick={() => setCaptionsOn((on) => !on)}
          >
            <Captions className="h-4 w-4" />
            Captions
          </Button>
        </div>
      )}
      {captionsOn && (
        <p
          className="min-h-11 border-t border-border/60 px-4 py-2 text-sm text-foreground"
          data-testid="product-demo-caption"
          aria-live="polite"
        >
          {caption || " "}
        </p>
      )}
      <figcaption className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">
        {title}
        {saveData && (
          <span className="ml-2 text-xs">(autoplay off — reduced data)</span>
        )}
      </figcaption>
    </figure>
  );
}
