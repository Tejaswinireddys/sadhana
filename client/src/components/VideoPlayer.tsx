import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { attachHls } from "@/lib/hlsAttach";
import { resolveVideoSource, type VideoSourceInput } from "@/lib/videoSource";
import { claimPageMedia, onPageMediaClaim } from "@/lib/pageMedia";
import { cn } from "@/lib/utils";

export type VideoCaption = { src: string; srcLang: string; label: string; default?: boolean };
export type VideoPlayerProps = VideoSourceInput & {
  title: string;
  poster?: string;
  captions?: VideoCaption[];
  fallback: ReactNode;
  /** Optional loading placeholder shown before metadata arrives (defaults to `fallback`). */
  loadingFallback?: ReactNode;
  /** Wrapper around the video (and loading fallback). */
  className?: string;
  /**
   * Classes on the <video> element. Defaults to landscape 16:9. Callers that
   * ship portrait lessons pass a 9:16 box with object-contain — never cover —
   * so the body is not cropped on phones.
   */
  videoClassName?: string;
};

const DEFAULT_VIDEO_CLASS = "aspect-video w-full rounded-xl bg-card object-contain";

/** User-controlled playback; missing, unsupported and failed streams retain the existing image. */
export function VideoPlayer(props: VideoPlayerProps) {
  const source = resolveVideoSource(props);
  if (!source) return <>{props.fallback}</>;
  return <PlayableVideo key={props.playbackPolicy === "signed" ? props.playbackId || props.title : source.url} {...props} source={source} />;
}

function PlayableVideo({
  source,
  title,
  poster,
  captions = [],
  fallback,
  loadingFallback,
  className,
  videoClassName = DEFAULT_VIDEO_CLASS,
}: VideoPlayerProps & {
  source: NonNullable<ReturnType<typeof resolveVideoSource>>;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const loaded = useRef(false);
  const disposed = useRef(false);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(captions.some((track) => track.default !== false));
  const reactId = useId();
  const mediaOwner = `video-player:${reactId}`;

  useEffect(() => {
    setFailed(false);
    setReady(false);
    loaded.current = false;
  }, [source.url, source.hls]);

  useEffect(() => {
    const video = ref.current;
    if (!video || failed) return;
    disposed.current = false;
    const fail = () => {
      if (!disposed.current) setFailed(true);
    };
    const timeout = window.setTimeout(() => { if (!loaded.current) fail(); }, 15000);
    const handle = source.hls ? attachHls(video, source.url, { onError: fail }) : null;
    if (!source.hls) { video.src = source.url; video.load(); }
    return () => {
      disposed.current = true;
      window.clearTimeout(timeout);
      // Refreshing a signed URL must not restart a class or resume a paused video.
      resume.current = { time: video.currentTime, playing: !video.paused };
      video.pause();
      handle?.destroy();
      // Do not call video.load() after removing src — clearing src + load()
      // triggers an asynchronous MEDIA_ERR_SRC_NOT_SUPPORTED error event.
      video.removeAttribute("src");
    };
  }, [source.url, source.hls, failed]);
  // Another surface claimed the page — pause so AI trainer / lesson / Mux do not stack.
  useEffect(() => onPageMediaClaim((claim) => {
    if (claim.id === mediaOwner) return;
    ref.current?.pause();
  }), [mediaOwner]);
  if (failed) return <>{fallback}</>;
  return (
    <div className={cn("relative", className)} data-testid="video-player" data-media-kind={ready ? "video" : "image"}>
      {!ready && <div data-testid="video-poster-fallback">{loadingFallback ?? fallback}</div>}
      <video
        ref={ref}
        controls
        playsInline
        crossOrigin="anonymous"
        preload="metadata"
        poster={poster}
        aria-label={title}
        data-testid="video-player-element"
        data-media-owner={mediaOwner}
        className={cn(videoClassName, !ready && "pointer-events-none absolute inset-0 opacity-0")}
        onPlay={() => claimPageMedia(mediaOwner)}
        onLoadedMetadata={() => {
          const video = ref.current;
          if (video && resume.current) {
            video.currentTime = resume.current.time;
            if (resume.current.playing) void video.play().catch(() => {});
            resume.current = null;
          }
          loaded.current = true;
          setReady(true);
        }}
        onError={() => {
          const video = ref.current;
          if (disposed.current || !video?.error) return;
          setFailed(true);
        }}
      >
        {captions.map((track) => (
          <track
            key={`${track.srcLang}:${track.src}`}
            kind="captions"
            src={track.src}
            srcLang={track.srcLang}
            label={track.label}
            default={captionsOn && track.default !== false}
          />
        ))}
      </video>
      {ready && captions.length > 0 ? (
        <button
          type="button"
          className="absolute right-2 top-2 z-10 rounded-full bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground shadow-sm"
          onClick={() => {
            setCaptionsOn((on) => {
              const next = !on;
              const video = ref.current;
              if (video) {
                for (const track of Array.from(video.textTracks)) {
                  track.mode = next ? "showing" : "hidden";
                }
              }
              return next;
            });
          }}
          aria-pressed={captionsOn}
          aria-label={captionsOn ? "Hide captions" : "Show captions"}
          data-testid="video-captions-toggle"
        >
          CC
        </button>
      ) : null}
    </div>
  );
}
