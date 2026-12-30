/**
 * PoseCardVideo — library thumbnails.
 *
 * Demo clips are step journeys that start on a shared standing entry (~0.2s).
 * Autoplaying (or pausing there) makes every card look identical. Always show
 * the pose illustration via PoseImage (never a blank cream box while a poster
 * decodes), and only swap to video on hover.
 *
 * Card frame: fixed 3:4 aspect + object-cover + cream wash so tall 1:2
 * illustrations fill the card without grey side bands. Teaching surfaces keep
 * object-contain via PoseImage's default.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { PoseImage } from "@/components/PoseImage";
import { attachHls, type HlsAttachHandle } from "@/lib/hlsAttach";
import { manifestToVideoSources, usePoseMedia } from "@/lib/poseMediaApi";
import { asanaBySlug } from "@/data/content";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import { hasAiTrainerLesson } from "@/data/aiTrainerLessons";
import {
  LIVE_ACTION_PREVIEW_LABEL,
  isLiveActionPoseMedia,
  liveActionClipShouldLoop,
} from "@/data/liveActionPoseMedia";
import { cn } from "@/lib/utils";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Shared library-card frame: cream wash + fixed portrait crop. */
export const POSE_CARD_ASPECT = "aspect-[3/4]";
export const POSE_CARD_FRAME_CLASS = "bg-background";

export function PoseCardVideo({
  slug,
  alt,
  className,
  testId,
  priority = false,
  large = false,
}: {
  slug: string;
  alt: string;
  className?: string;
  testId?: string;
  /** Eager-load the still. The first row of /asanas is on screen immediately. */
  priority?: boolean;
  /**
   * Library-sized card. A studio photo's square thumb is mostly margin, so the
   * person came out about 60px wide (and Corpse Pose was cut to a landscape
   * strip). Large cards use the whole photo; small rows keep the thumb.
   */
  large?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<HlsAttachHandle | null>(null);
  const [hover, setHover] = useState(false);
  const [failed, setFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const reduceMotion = useMemo(() => prefersReducedMotion(), []);
  const { data: manifest } = usePoseMedia(slug);
  const media = useMemo(() => manifestToVideoSources(slug, manifest), [slug, manifest]);
  // The studio tutorial opens on the pose page. Never preview a different clip here.
  const showVideo = !!media && hover && !failed && !reduceMotion && !studioPoseDemos.has(slug);
  const resolvedAlt = asanaBySlug(slug)?.imageAlt || alt;

  useEffect(() => {
    setFailed(false);
    setVideoReady(false);
  }, [slug, hover]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !showVideo || !media) return;

    hlsRef.current?.destroy();
    hlsRef.current = null;

    if (media.hls) {
      hlsRef.current = attachHls(v, media.hls, {
        onError: () => setFailed(true),
      });
    } else {
      v.load();
    }

    v.muted = true;
    const play = v.play();
    if (play && typeof play.catch === "function") {
      play.catch(() => {
        /* gesture-blocked play is fine — illustration stays visible underneath */
      });
    }

    return () => {
      v.pause();
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [showVideo, slug, media]);

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden",
        POSE_CARD_ASPECT,
        POSE_CARD_FRAME_CLASS,
        className,
      )}
      style={{ aspectRatio: "3 / 4" }}
      data-testid={testId ?? `pose-card-video-${slug}`}
      data-media={showVideo ? "video" : "illustration"}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {/*
        PoseImage is the always-visible base. A separate poster <img> that
        stayed invisible until onLoad painted every card as a blank cream box
        whenever decode lagged or the poster 404'd.
      */}
      <PoseImage
        slug={slug}
        alt={resolvedAlt}
        rounded="rounded-none"
        aspect={POSE_CARD_ASPECT}
        fit="contain"
        shadow={false}
        breath={false}
        // thumb → resolvePoseImageSources prefers /poses/thumbs/<slug>.webp
        // when the generator listed the slug; otherwise full-size WebP/PNG.
        // Off-screen cards stay loading="lazy" (PoseImage default).
        thumb={!(large && isLiveActionPoseMedia(slug))}
        priority={priority}
        className={cn("h-full w-full p-3", POSE_CARD_FRAME_CLASS)}
      />
      {showVideo && (
        <video
          ref={videoRef}
          // Stay invisible until a frame has decoded. The AI-trainer poster is
          // a tall beige slide; painting it (or an empty video box) over the
          // illustration turned Downward-Facing Dog into a blank gray card.
          // object-cover keeps that 16:9 trainer band filling the card.
          // Generated clips stay object-contain so heads and hands are not cropped.
          className={cn(
            "absolute inset-0 z-[1] h-full w-full object-center transition-opacity duration-300 motion-reduce:transition-none",
            hasAiTrainerLesson(slug) ? "object-cover" : "object-contain",
            "bg-transparent",
            videoReady ? "visible opacity-100" : "invisible opacity-0",
          )}
          playsInline
          muted
          loop={liveActionClipShouldLoop(slug)}
          preload="auto"
          aria-hidden
          onLoadedData={() => setVideoReady(true)}
          onError={() => setFailed(true)}
          data-testid={`pose-card-video-el-${slug}`}
        >
          {!media?.hls && media?.webm ? <source src={media.webm} type="video/webm" /> : null}
          {!media?.hls && media?.mp4 ? <source src={media.mp4} type="video/mp4" /> : null}
        </video>
      )}
      {showVideo && videoReady && isLiveActionPoseMedia(slug) ? (
        <span
          className="pointer-events-none absolute left-2 top-2 z-[2] rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-sm"
          data-testid={`pose-card-ai-preview-${slug}`}
        >
          {LIVE_ACTION_PREVIEW_LABEL}
        </span>
      ) : null}
    </div>
  );
}
