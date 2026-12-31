/**
 * The picture shown during a pose lesson.
 *
 * Rules this component exists to enforce:
 *  - It never plays the generated crossfade clips. Those dissolve a *different*
 *    pose's illustration into this one (Mountain into Warrior II, Easy Seat
 *    into Cat–Cow), so scrubbing a cue into them shows the wrong body.
 *  - The eight live-action 60s clips may play here as labelled AI-generated
 *    previews, locked to the lesson clock, including on a beginner variation.
 *  - Pausing does not change the image. The old stage swapped to the pose
 *    poster on pause, so pausing mid-lesson jumped to the final shape.
 *  - When there is no reviewed movement demonstration and no live-action
 *    preview it shows this pose's own still, labelled "Still image only. This
 *    is not a movement demonstration."
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ImageOff, Loader2, UserCheck } from "lucide-react";
import type { PoseDemoAvailability } from "@/data/poseDemoAvailability";
import { STATIC_REFERENCE_LABEL, isDynamicPractice } from "@/data/poseDemoAvailability";
import { hasAiTrainerLesson } from "@/data/aiTrainerLessons";
import {
  LIVE_ACTION_PREVIEW_LABEL,
  LIVE_ACTION_STILL_HEIGHT,
  LIVE_ACTION_STILL_WIDTH,
  isFullSequencePose,
  isLiveActionPoseMedia,
} from "@/data/liveActionPoseMedia";
import { resolveTrainerStageState } from "@/data/poseKeyframes";
import { HumanPoseTrainerMovie } from "@/components/HumanPoseTrainerMovie";
import { PoseTeachingStill } from "@/components/PoseTeachingStill";
import { asanaBySlug } from "@/data/content";
import { manifestToVideoSources, usePoseMedia } from "@/lib/poseMediaApi";
import { shouldSeekVideo, videoTimeForNarration } from "@/lib/videoNarrationSync";
import type { LessonPhase, VariationLevel } from "@/lib/poseLesson";
import type { FocusZone } from "@/lib/poseMoments";
import { cn } from "@/lib/utils";

export type LessonStageMediaState = "idle" | "loading" | "ready" | "buffering" | "error";

type Props = {
  demo: PoseDemoAvailability;
  english: string;
  /** Selected variation level (`beginner`, `intermediate`, `advanced`). */
  level?: VariationLevel;
  /** Drives the movement clip when one exists. Ignored for a static reference. */
  playing: boolean;
  /** Seconds into the current lesson segment's clip window. */
  clipTimeSec?: number;
  /** Bumped to restart the current segment's demonstration. */
  restartToken?: number;
  /**
   * Authored highlight for the current step, or null. Never inferred — a
   * guessed coordinate put "arms extended" on the figure's head.
   */
  focus?: FocusZone | null;
  caption?: string | null;
  /** Live lesson timeline state for the pose guide. */
  phase?: LessonPhase;
  stepNumber?: number | null;
  stepCount?: number;
  stepProgress?: number;
  side?: "left" | "right" | "both";
  firstSide?: "left" | "right";
  breathMovement?: "inhale" | "exhale" | "neutral" | null;
  breathCue?: string | null;
  cueText?: string | null;
  /** The one spoken line for this moment, already in the words this side needs. */
  spokenCaption?: string | null;
  /** The second side: flip the picture to match the mirrored words. */
  mirrored?: boolean;
  training?: boolean;
  onMediaStateChange?: (state: LessonStageMediaState) => void;
  className?: string;
  "data-testid"?: string;
};

export function PoseLessonStage({
  demo,
  english,
  level,
  playing,
  clipTimeSec = 0,
  restartToken = 0,
  focus = null,
  caption = null,
  phase,
  stepNumber = null,
  stepCount = 4,
  stepProgress = 1,
  side = "both",
  firstSide = "right",
  breathMovement = null,
  breathCue = null,
  cueText = null,
  spokenCaption = null,
  mirrored = false,
  training = false,
  onMediaStateChange,
  className,
  "data-testid": testId = "pose-lesson-stage",
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<LessonStageMediaState>("idle");
  const [videoFailed, setVideoFailed] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const liveActionPreview = isFullSequencePose(demo.slug);
  const { data: manifest } = usePoseMedia(liveActionPreview ? demo.slug : undefined);
  const liveMedia = useMemo(
    () => (liveActionPreview ? manifestToVideoSources(demo.slug, manifest) : null),
    [demo.slug, liveActionPreview, manifest],
  );
  const hasLiveActionVideo = Boolean(
    liveActionPreview && !videoFailed && liveMedia && (liveMedia.mp4 || liveMedia.webm || liveMedia.hls),
  );
  const hasMovement = demo.kind === "movement" || hasLiveActionVideo;
  const effectiveLevel: VariationLevel = level ?? "intermediate";

  const trainerState = useMemo(
    () =>
      resolveTrainerStageState({
        slug: demo.slug,
        level: effectiveLevel,
        phase: training ? phase : undefined,
        stepNumber: training ? stepNumber : null,
        stepProgress: training ? stepProgress : 1,
        side: training ? side : "both",
        firstSide,
        breathMovement: training ? breathMovement : null,
        breathCue: training ? breathCue : null,
        training,
      }),
    [
      demo.slug,
      effectiveLevel,
      training,
      phase,
      stepNumber,
      stepProgress,
      side,
      firstSide,
      breathMovement,
      breathCue,
    ],
  );

  useEffect(() => {
    setVideoFailed(false);
  }, [demo.slug]);

  useEffect(() => {
    const next: LessonStageMediaState = hasMovement ? "loading" : "idle";
    setState(next);
    onMediaStateChange?.(next);
  }, [hasMovement, demo.slug, restartToken, onMediaStateChange]);

  // Reviewed clips play with the lesson. Live-action 60s previews stay muted
  // and follow the lesson clock so the picture cannot run ahead of the voiceover.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !hasMovement) return;
    const duration = v.duration;
    const target =
      hasLiveActionVideo && isFinite(duration) && duration > 0
        ? videoTimeForNarration({
            videoDuration: duration,
            narrationTime: clipTimeSec,
            lockToNarrationClock: true,
          })
        : clipTimeSec;
    if (shouldSeekVideo(v.currentTime, target) || Math.abs(v.currentTime - target) > 0.15) {
      try {
        v.currentTime = target;
      } catch {
        /* seek aborted */
      }
    }
    v.muted = true;
    if (playing && !hasLiveActionVideo) void v.play().catch(() => undefined);
    else v.pause();
  }, [hasMovement, hasLiveActionVideo, playing, clipTimeSec, restartToken]);

  const report = (next: LessonStageMediaState) => {
    setState(next);
    onMediaStateChange?.(next);
  };

  const busy = hasMovement && (state === "loading" || state === "buffering");
  const showStaticNotice = !hasMovement && !hasAiTrainerLesson(demo.slug);
  const showPreviewNotice = hasLiveActionVideo;
  const portraitPreview = hasLiveActionVideo;
  // The badge names the movement of a flowing round. Beside a held pose it only
  // repeated the phase line, in wording nobody would say out loud.
  const lessonPose = asanaBySlug(demo.slug);
  const showBreathBadge = training && !!lessonPose && isDynamicPractice(lessonPose);

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl bg-muted/40 ring-1 ring-border",
        className,
      )}
      data-testid={testId}
      data-demo-kind={demo.kind}
      data-media-state={state}
      data-portrait={portraitPreview ? "true" : "false"}
    >
      {/*
        Honest media label — placed in its own header row above the image so it
        never overlaps the pose figure or lets a sliver of image peek above it.
        The phase name sits here too, so it cannot cover spoken captions. A still
        has no captions to turn off, and its phase line is right underneath.
      */}
      {hasLiveActionVideo && (caption || training) ? (
        <div className="mx-2 mt-2 flex shrink-0 items-center gap-2">
          {caption ? (
            <p
              className="flex min-w-0 flex-1 items-center justify-center rounded-full bg-foreground/90 px-2.5 py-1 text-center text-[11px] font-medium leading-tight text-background"
              data-testid="pose-lesson-caption"
              aria-live="polite"
            >
              {caption}
            </p>
          ) : (
            <span className="flex-1" />
          )}
          {training && (spokenCaption || liveMedia?.captions) ? (
            <button
              type="button"
              className="shrink-0 rounded-full bg-background px-2 py-1 text-[10px] font-medium text-foreground shadow-sm ring-1 ring-border"
              onClick={() => setCaptionsOn((on) => !on)}
              aria-pressed={captionsOn}
              aria-label={captionsOn ? "Hide captions" : "Show captions"}
              data-testid="pose-lesson-captions-toggle"
            >
              CC
            </button>
          ) : null}
        </div>
      ) : null}
      {showStaticNotice ? (
        <p
          className="mx-2 mt-2 flex shrink-0 items-center justify-center gap-1 rounded-full bg-background/90 px-2.5 py-1 text-center text-[11px] font-medium leading-tight text-muted-foreground shadow-sm"
          data-testid="pose-lesson-media-label"
        >
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
          <span>{STATIC_REFERENCE_LABEL}</span>
        </p>
      ) : null}

      {hasMovement ? (
        <div
          className={cn(
            "flex min-h-0 w-full justify-center",
            portraitPreview && training && "mt-1 h-[42vh] shrink-0 [@media(max-height:700px)]:h-[40vh] sm:h-[min(58vh,32rem)]",
            !(portraitPreview && training) && "flex-1",
          )}
        >
          {/* The frame is exactly the picture, so the badge cannot drift into the margin. */}
          <div className={cn("relative", portraitPreview ? "aspect-[9/16] h-full max-w-full" : "h-full w-full")}>
        <video
          ref={videoRef}
          className={cn(
            "h-full w-full object-contain",
            portraitPreview && "rounded-lg",
          )}
          style={{ transform: mirrored ? "scaleX(-1)" : undefined }}
          playsInline
          muted
          preload="auto"
          poster={demo.poster ?? liveMedia?.poster ?? undefined}
          aria-label={
            hasLiveActionVideo
              ? `AI-generated preview of ${english}`
              : `Demonstration of ${english}`
          }
          onCanPlay={() => report("ready")}
          onWaiting={() => report("buffering")}
          onError={() => {
            if (hasLiveActionVideo) setVideoFailed(true);
            report("error");
          }}
          data-testid={hasLiveActionVideo ? `pose-lesson-video-${demo.slug}` : undefined}
        >
          {hasLiveActionVideo && liveMedia?.webm ? (
            <source src={liveMedia.webm} type="video/webm" />
          ) : null}
          {hasLiveActionVideo && liveMedia?.mp4 ? (
            <source src={liveMedia.mp4} type="video/mp4" />
          ) : null}
          {hasLiveActionVideo && liveMedia?.captions ? (
            <track
              kind="captions"
              src={liveMedia.captions}
              srcLang="en"
              label="English"
              default
            />
          ) : null}
        </video>
        {showPreviewNotice ? (
          <span
            className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-medium leading-tight text-foreground shadow-sm"
            data-testid="pose-lesson-media-label"
          >
            {LIVE_ACTION_PREVIEW_LABEL}
          </span>
        ) : null}
        </div>
        </div>
      ) : demo.poster ? (
        <div
          className={cn(
            "relative min-h-0 w-full flex-1 px-2",
            showBreathBadge ? "pb-10" : "pb-2",
            showStaticNotice ? "pt-1.5" : "pt-2",
          )}
        >
          <PoseTeachingStill
            slug={demo.slug}
            src={demo.poster}
            alt={`${english} — still reference`}
            mirrored={mirrored}
            width={isLiveActionPoseMedia(demo.slug) ? LIVE_ACTION_STILL_WIDTH : 600}
            height={isLiveActionPoseMedia(demo.slug) ? LIVE_ACTION_STILL_HEIGHT : 1200}
            data-testid="pose-lesson-static-reference"
          />
          {trainerState ? (
            <div
              className="pointer-events-none absolute inset-0"
              data-testid="pose-lesson-human-trainer"
              data-trainer-phase={phase ?? "preview"}
              data-trainer-step={trainerState.stepIndex}
              data-trainer-breath={trainerState.breathMode}
              data-trainer-level={effectiveLevel}
            >
              <HumanPoseTrainerMovie
                captionMode="sr-only"
                hideImage
                slug={demo.slug}
                english={english}
                posterSrc={demo.poster}
                playing={playing || !training}
                training={training}
                level={effectiveLevel}
                phase={phase}
                stepIndex={trainerState.stepIndex}
                stepCount={stepCount}
                stepProgress={trainerState.stepProgress}
                side={trainerState.side}
                breathMode={trainerState.breathMode}
                breathCue={breathCue}
                cueText={cueText}
                data-testid={`pose-lesson-gl-${demo.slug}`}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <div
          className="flex min-h-[10rem] w-full flex-1 flex-col items-center justify-center gap-2 p-4 text-center"
          data-testid="pose-lesson-no-media"
        >
          <ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">Movement demonstration not available</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            No reviewed video is available for this pose yet. Follow the written cue below.
          </p>
        </div>
      )}

      {/*
        Authored highlights only, and only over a picture we are actually
        showing. A halo over an unrelated body is worse than no halo.
      */}
      {focus && demo.poster ? (
        <div
          className="pointer-events-none absolute rounded-full ring-2 ring-primary/70"
          style={{
            left: `${(focus.cx - focus.r) * 100}%`,
            top: `${(focus.cy - focus.r) * 100}%`,
            width: `${focus.r * 200}%`,
            height: `${focus.r * 200}%`,
          }}
          aria-hidden
          data-testid="pose-lesson-focus"
        />
      ) : null}

      {busy ? (
        <div
          className="absolute inset-0 flex items-center justify-center bg-background/55"
          role="status"
          aria-live="polite"
          data-testid="pose-lesson-loading"
        >
          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />
          <span className="ml-2 text-xs font-medium">
            {state === "buffering" ? "Buffering — holding the lesson" : "Loading"}
          </span>
        </div>
      ) : null}

      {hasLiveActionVideo && training ? (
        <div
          className="mx-2 mb-2 mt-1 min-h-[3.25rem] shrink-0 rounded-md bg-foreground/90 px-3 py-2 text-center text-xs leading-snug text-background"
          data-testid="pose-lesson-spoken-caption"
          aria-live="polite"
        >
          {captionsOn ? spokenCaption : "Captions are off."}
        </div>
      ) : null}

      {!hasMovement && trainerState && showBreathBadge ? (
        <div
          className={cn(
            "pointer-events-none absolute bottom-2 left-2 z-10 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm",
          )}
          data-testid="pose-trainer-coach-badge"
        >
          <UserCheck className="h-3 w-3 text-primary" aria-hidden />
          <span>{trainerState.coachBadge}</span>
        </div>
      ) : null}
    </div>
  );
}
