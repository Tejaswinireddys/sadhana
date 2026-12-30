/**
 * PoseTrainerStage — presentation surface and teaching figure.
 *
 * Idle / watch (library, detail, search): the looping step-journey clip, which
 * is a montage of stills and is presented as decoration, not instruction.
 *
 * Teaching (`teaching`, or any practice-variant stage): the generated clips are
 * **not allowed**. `script/gen-pose-videos.ts` crossfades 2–3 stills and, for
 * 205 of the catalog's poses, opens on a *different* pose chosen by category —
 * Restorative opens on sukhasana, which is why the first instruction of
 * Supported Child's Pose showed someone sitting cross-legged. Teaching falls
 * back to this pose's own illustration, labelled as a static reference, until
 * a reviewed movement demo exists (`poseDemoAvailability`). The eight
 * live-action full-sequence clips may play as labelled AI-generated previews,
 * locked to their matching voiceover.
 *
 * The same rule applies to the per-step illustration: a step whose pose key
 * maps to another catalog slug is ignored while teaching, so Warrior I's cues
 * cannot swap in Anjaneyasana's body.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { PoseDemoStage } from "@/components/PoseDemoStage";
import { PoseHumanStage } from "@/components/PoseHumanStage";
import { TeachingStepSequence } from "@/components/TeachingStepSequence";
import { asanaBySlug } from "@/data/content";
import { humanStepSlug, poseHasShapeJourney } from "@/data/poseKeyImages";
import { poseDemoAvailability, STATIC_REFERENCE_LABEL } from "@/data/poseDemoAvailability";
import { isFullSequencePose } from "@/data/liveActionPoseMedia";
import {
  AI_TRAINER_WINDOW,
  aiTrainerLessonFor,
  aiTrainerWindowStyle,
  teachingVisual,
  type AiTrainerLesson,
} from "@/data/aiTrainerLessons";
import { poseImageCaveat, poseImageShortCaveat } from "@/data/poseImageAccuracy";
import { manifestToVideoSources, usePoseMedia } from "@/lib/poseMediaApi";
import type { FocusZone } from "@/lib/poseMoments";

export type PoseTrainerStageProps = {
  slug: string;
  english: string;
  sanskrit: string;
  poseKey: string;
  stepPoseKey?: string | null;
  momentum?: string;
  stepIndex?: number;
  stepProgress?: number;
  playing?: boolean;
  restartToken?: number;
  /**
   * When true (guided instruction / pose training), keep the how-to video
   * visible and scrub it to the spoken cue instead of switching to illustration.
   */
  syncVideoToVoice?: boolean;
  /**
   * This stage is teaching the pose right now. Only a reviewed movement
   * demonstration may be shown; generated clips and foreign step
   * illustrations are refused. `variant="practice"` implies it.
   */
  teaching?: boolean;
  narrationTime?: number;
  narrationDuration?: number;
  guideActive?: boolean;
  focusZone?: FocusZone | null;
  caption?: string | null;
  side?: 1 | 2;
  variant?: "detail" | "practice";
  className?: string;
  "data-testid"?: string;
  onModeChange?: (mode: "video" | "illustrated" | "3d") => void;
};

export function PoseTrainerStage({
  slug,
  english,
  sanskrit,
  poseKey,
  stepPoseKey,
  momentum,
  stepIndex = 0,
  stepProgress = 1,
  playing = false,
  restartToken = 0,
  syncVideoToVoice = true,
  teaching = false,
  narrationTime = 0,
  narrationDuration = 0,
  guideActive = false,
  focusZone = null,
  caption = null,
  side = 1,
  variant = "detail",
  className,
  "data-testid": testId,
  onModeChange,
}: PoseTrainerStageProps) {
  const asana = asanaBySlug(slug);
  const [videoBlocked, setVideoBlocked] = useState(false);

  const shapeJourney = useMemo(
    () =>
      !!asana &&
      poseHasShapeJourney(
        slug,
        poseKey,
        asana.steps.map((s) => s.pose),
      ),
    [asana, slug, poseKey],
  );

  const { data: manifest } = usePoseMedia(slug);
  const media = useMemo(() => manifestToVideoSources(slug, manifest), [slug, manifest]);

  /** Is this stage claiming to show how the pose is performed? */
  const isTeaching = teaching || variant === "practice";
  /** Only a reviewed clip may be presented as instruction. */
  const demoIsReviewedMovement = poseDemoAvailability(slug).kind === "movement";
  /**
   * Full-sequence clips are still AI-generated previews, not reviewed
   * demonstrations. They may play in the guided player because the 60s
   * video, voiceover, and captions were authored together.
   */
  const fullSequence = isFullSequencePose(slug);
  const clipAllowed =
    Boolean(media) && (!isTeaching || demoIsReviewedMovement || fullSequence);

  /**
   * Full-sequence clips must not free-play during "Get ready": that
   * advanced the picture a few seconds, then jumped back when narration
   * started. Hold the first frame until the spoken clock begins.
   */
  const fullSequencePracticeHold = fullSequence && isTeaching;
  /** Looping presentation video whenever we are not mid-cue teaching. */
  const wantPresentation =
    clipAllowed && !guideActive && !videoBlocked && !fullSequencePracticeHold;
  /** How-to clip scrubbed to the spoken cue during instruction / training. */
  const wantSyncedHowTo =
    clipAllowed &&
    !videoBlocked &&
    syncVideoToVoice &&
    (guideActive || fullSequencePracticeHold);

  useEffect(() => {
    setVideoBlocked(false);
  }, [slug]);

  useEffect(() => {
    if (wantSyncedHowTo || wantPresentation) onModeChange?.("video");
    else onModeChange?.("illustrated");
  }, [wantPresentation, wantSyncedHowTo, onModeChange]);

  // A step illustration that resolves to another catalog pose is a different
  // body, not a stage of this one. While teaching, stay on this pose.
  const stepPoseIsForeign =
    !!stepPoseKey && humanStepSlug(slug, poseKey, stepPoseKey) !== slug;
  const safeStepPoseKey = isTeaching && stepPoseIsForeign ? poseKey : stepPoseKey;
  const effectiveStepPose = guideActive ? safeStepPoseKey : poseKey;
  const effectiveMomentum =
    shapeJourney && guideActive && !isTeaching ? momentum ?? "" : "";

  const visual = teachingVisual(slug, demoIsReviewedMovement);
  if (isTeaching && visual === "ai-preview") {
    const lesson = aiTrainerLessonFor(slug);
    if (lesson) {
      return (
        <AiTrainerPracticeClip
          lesson={lesson}
          playing={playing}
          className={className}
          testId={testId}
        />
      );
    }
  }

  if ((wantSyncedHowTo || wantPresentation) && media) {
    return (
      <PoseDemoStage
        key={`video-${slug}`}
        slug={slug}
        english={english}
        sanskrit={sanskrit}
        poseKey={poseKey}
        media={media}
        prefer3D={false}
        preferVideo
        playing={wantSyncedHowTo ? playing : true}
        restartToken={restartToken}
        syncToVoice={wantSyncedHowTo}
        lockToNarrationClock={fullSequence}
        narrationTime={narrationTime}
        narrationDuration={narrationDuration}
        stepIndex={stepIndex}
        stepProgress={stepProgress}
        stepCount={asana?.steps.length ?? 1}
        stepPoseKey={effectiveStepPose ?? undefined}
        focusZone={wantSyncedHowTo ? focusZone : null}
        caption={wantSyncedHowTo ? caption : null}
        hideNativeCaptions={variant === "practice"}
        side={side}
        variant={variant}
        className={className}
        onMediaModeChange={(mode) =>
          onModeChange?.(mode === "video" ? "video" : "illustrated")
        }
        onVideoUnavailable={() => setVideoBlocked(true)}
        data-testid={testId}
      />
    );
  }

  // Teaching without a reviewed clip or AI preview: sequence this pose's own
  // steps/cues. Idle surfaces still use PoseHumanStage (presentation still).
  if (isTeaching && visual === "still") {
    return (
      <TeachingStepSequence
        slug={slug}
        english={english}
        poseKey={poseKey}
        stepIndex={stepIndex}
        playing={playing}
        guideActive={guideActive}
        caption={guideActive ? caption : null}
        side={side}
        variant={variant}
        className={className}
        data-testid={testId}
      />
    );
  }

  return (
    <PoseHumanStage
      slug={slug}
      english={english}
      poseKey={poseKey}
      stepPoseKey={effectiveStepPose}
      momentum={effectiveMomentum}
      stepIndex={stepIndex}
      playing={playing}
      side={side}
      focusZone={guideActive ? focusZone : null}
      caption={guideActive ? caption : null}
      // A reviewed mismatch is more specific and more useful than the generic
      // "no movement demo" line, so it wins the one slot available.
      referenceNote={
        isTeaching
          ? (poseImageShortCaveat(slug) ??
            (demoIsReviewedMovement ? null : STATIC_REFERENCE_LABEL))
          : null
      }
      referenceNoteTitle={isTeaching ? poseImageCaveat(slug) : null}
      variant={variant}
      className={className}
      data-testid={testId}
    />
  );
}

/**
 * Pilot clip for teaching. Labeled as AI-generated. It is not a reviewed
 * movement demonstration and must not be treated as one.
 */
function AiTrainerPracticeClip({
  lesson,
  playing,
  className,
  testId,
}: {
  lesson: AiTrainerLesson;
  playing: boolean;
  className?: string;
  testId?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [playing, lesson.slug]);
  return (
    <figure
      className={`flex h-full max-h-full w-full min-w-0 flex-col items-center justify-center overflow-hidden ${className ?? ""}`}
      data-testid={testId ?? "ai-trainer-practice"}
      data-fit="trainer-window"
      data-aspect={`${AI_TRAINER_WINDOW.width}/${AI_TRAINER_WINDOW.height}`}
    >
      <figcaption
        className="mb-1 max-w-full shrink-0 truncate px-2 text-center text-[11px] font-medium text-foreground"
        data-testid="ai-trainer-practice-label"
        title="Photorealistic AI-generated trainer, not a filmed demonstration."
      >
        {lesson.label}
      </figcaption>
      {/* The label stays outside the crop. The window is the trainer only, so
          the burned-in pill and the SADHANA watermark cannot meet. */}
      {/* Size the window to the largest 400:260 box that fits. A forced
          height breaks the ratio, and a video with object-fit:contain then
          letterboxes the caption bar back into the frame. */}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div
          className="relative overflow-hidden rounded-xl"
          style={{
            aspectRatio: `${AI_TRAINER_WINDOW.width} / ${AI_TRAINER_WINDOW.height}`,
            width: `min(100cqw, calc(100cqh * ${AI_TRAINER_WINDOW.width} / ${AI_TRAINER_WINDOW.height}))`,
          }}
          data-testid="ai-trainer-practice-frame"
        >
          <img
            src={lesson.poster}
            alt=""
            width={lesson.width}
            height={lesson.height}
            style={aiTrainerWindowStyle()}
            className={playing ? "invisible" : ""}
            data-testid="ai-trainer-practice-poster"
          />
          <video
            ref={ref}
            src={lesson.mp4}
            poster={lesson.poster}
            playsInline
            muted
            crossOrigin="anonymous"
            preload="metadata"
            style={aiTrainerWindowStyle()}
            className={playing ? "" : "invisible"}
            data-testid="ai-trainer-practice-video"
          >
            <track kind="captions" src={lesson.captionsVtt} srcLang="en" label="English" default />
          </video>
        </div>
      </div>
    </figure>
  );
}
