/**
 * Subtle step-by-step sequencing for teaching without a movement demo or AI
 * preview. Uses this pose's own illustration + cues — never generated montage
 * clips, never another pose's body.
 */
import { useEffect, useMemo, useState } from "react";
import { PoseTeachingStill } from "@/components/PoseTeachingStill";
import { asanaBySlug } from "@/data/content";
import {
  accurateImageAlt,
  poseImageCaveat,
  poseImageShortCaveat,
  poseImageWithheld,
} from "@/data/poseImageAccuracy";
import { poseImageAlt } from "@/data/poseImageAlts";
import { STATIC_REFERENCE_LABEL } from "@/data/poseDemoAvailability";
import {
  LIVE_ACTION_STILL_HEIGHT,
  LIVE_ACTION_STILL_WIDTH,
  isLiveActionPoseMedia,
} from "@/data/liveActionPoseMedia";
import { WithheldPoseImage } from "@/components/WithheldPoseImage";
import {
  prefersTeachingMotionOff,
  resolveTeachingStepIndex,
  TEACHING_STEP_DWELL_MS,
  teachingStepFrames,
} from "@/lib/teachingStepSequence";
import { cn } from "@/lib/utils";
import { withPoseMediaVersion } from "@shared/poseMediaVersion";

const BASE = import.meta.env.BASE_URL;
const imgUrl = (slug: string) => withPoseMediaVersion(`${BASE}poses/${slug}.webp`);

export type TeachingStepSequenceProps = {
  slug: string;
  english: string;
  poseKey: string;
  /** Narration-driven index when the guided player owns the clock. */
  stepIndex?: number;
  playing?: boolean;
  /** When true, parent advances stepIndex — do not auto-dwell. */
  guideActive?: boolean;
  caption?: string | null;
  side?: 1 | 2;
  variant?: "detail" | "practice";
  className?: string;
  "data-testid"?: string;
};

export function TeachingStepSequence({
  slug,
  english,
  poseKey,
  stepIndex = 0,
  playing = false,
  guideActive = false,
  caption = null,
  side = 1,
  variant = "practice",
  className,
  "data-testid": testId,
}: TeachingStepSequenceProps) {
  const asana = asanaBySlug(slug);
  const frames = useMemo(
    () => teachingStepFrames(slug, poseKey, asana?.steps ?? []),
    [slug, poseKey, asana],
  );

  const [reduceMotion, setReduceMotion] = useState(() => prefersTeachingMotionOff());
  const [autoIndex, setAutoIndex] = useState(0);

  useEffect(() => {
    const sync = () => setReduceMotion(prefersTeachingMotionOff());
    sync();
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener?.("change", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      mq.removeEventListener?.("change", sync);
      obs.disconnect();
    };
  }, []);

  // Self-driven dwell only when the guided clock is not owning stepIndex.
  useEffect(() => {
    if (guideActive || reduceMotion || !playing || frames.length <= 1) {
      if (reduceMotion) setAutoIndex(frames.length - 1);
      return;
    }
    setAutoIndex(0);
    const id = window.setInterval(() => {
      setAutoIndex((i) => (i + 1) % frames.length);
    }, TEACHING_STEP_DWELL_MS);
    return () => window.clearInterval(id);
  }, [guideActive, reduceMotion, playing, frames.length, slug]);

  const drivenIndex = guideActive ? stepIndex : autoIndex;
  const activeIndex = resolveTeachingStepIndex({
    frameCount: frames.length,
    stepIndex: drivenIndex,
    reduceMotion,
  });
  const frame = frames[activeIndex] ?? frames[0]!;
  const note = poseImageShortCaveat(slug) ?? STATIC_REFERENCE_LABEL;
  const noteTitle = poseImageCaveat(slug);

  return (
    <div
      className={cn(
        "relative w-full max-w-full overflow-hidden bg-accent/20",
        variant === "detail" && "pose-stage-frame flex flex-col rounded-2xl",
        variant === "practice" && "flex h-full w-full flex-col rounded-2xl",
        className,
      )}
      data-testid={testId ?? `teaching-step-sequence-${slug}`}
      data-teaching-sequence="steps"
      data-step={activeIndex}
      data-step-count={frames.length}
      data-reduce-motion={reduceMotion ? "1" : "0"}
      data-media="illustrated"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-2 pt-1.5 text-center text-[11px] leading-snug text-muted-foreground">
        <span className="font-medium tabular-nums" data-testid="teaching-step-counter">
          Step {activeIndex + 1} of {frames.length}
        </span>
        <span
          data-testid={`pose-human-note-${slug}`}
          data-teaching-note="1"
          {...(noteTitle ? { title: noteTitle } : {})}
        >
          {note}
        </span>
      </div>

      {/* The words sit above and below the still, never on the body. */}
      <div className="relative min-h-0 w-full flex-1 p-2">
        {poseImageWithheld(slug) ? (
          <WithheldPoseImage slug={slug} className="rounded-2xl" />
        ) : (
          <PoseTeachingStill
            slug={frame.imageSlug}
            mirrored={side === 2}
            loading="lazy"
            width={isLiveActionPoseMedia(frame.imageSlug) ? LIVE_ACTION_STILL_WIDTH : 600}
            height={isLiveActionPoseMedia(frame.imageSlug) ? LIVE_ACTION_STILL_HEIGHT : 1200}
            src={imgUrl(frame.imageSlug)}
            alt={accurateImageAlt(frame.imageSlug, poseImageAlt(frame.imageSlug) || english)}
            draggable={false}
            className={reduceMotion ? undefined : "transition-opacity duration-500 ease-out"}
            data-testid="teaching-step-image"
          />
        )}
      </div>

      {/* The guided player prints the live cue in its own panel. Only a stage
          that has no such panel repeats the step here. */}
      {caption || (variant === "detail" && frame.text) ? (
        <div
          className="shrink-0 px-3 pb-2"
          data-testid="teaching-step-cue"
        >
          <p className="text-center text-xs font-medium leading-snug text-foreground sm:text-sm">
            {caption || frame.text}
          </p>
        </div>
      ) : null}
    </div>
  );
}
