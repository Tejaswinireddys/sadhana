/**
 * PoseExplanation — pose lesson on the detail page.
 *
 * One timeline (`buildPoseLesson`) is the single source for the demonstration,
 * narration, caption, step number, highlight, side, phase and remaining time.
 * Before this, the step index came from narration timing, the figure came from
 * a video scrub, the highlight came from a regex over the cue, and the "Hold"
 * label came from a catalog field none of them consulted — so they disagreed.
 *
 * Honors voiceEnabled: with voice off the lesson clock still drives the guide.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { asanaBySlug } from "@/data/content";
import { catalogDifficultyToLevel } from "@/lib/localPrefs";
import { buildPoseExplanation } from "@/lib/poseExplanation";
import { PoseLessonStage, type LessonStageMediaState } from "@/components/PoseLessonStage";
import {
  buildPoseLesson,
  formatLessonClock,
  nextStepStart,
  phaseLabelFor,
  previousStepStart,
  segmentAt,
  segmentStartAt,
  liveActionMediaTime,
  liveActionCaptionAt,
  lessonVoiceTime,
  holdRemainingAt,
} from "@/lib/poseLesson";
import { manifestAudioUrl, usePoseMedia } from "@/lib/poseMediaApi";
import { unlockAudio } from "@/lib/audioUnlock";
import { claimPageMedia, onPageMediaClaim } from "@/lib/pageMedia";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import { hasAiTrainerLesson } from "@/data/aiTrainerLessons";
import { isFullSequencePose, isLiveActionPoseMedia } from "@/data/liveActionPoseMedia";
import { cn } from "@/lib/utils";
import { TeachTopicTabs } from "@/components/TeachTopicTabs";
import type { Preferences } from "@shared/schema";
import {
  AlertTriangle,
  AlignCenter,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Wind,
  X,
} from "lucide-react";

type TeachTab = "form" | "breath" | "align" | "watch" | "feel";
type LessonLevel = "beginner" | "intermediate" | "advanced";

const TABS: { id: TeachTab; label: string; icon: typeof Target }[] = [
  { id: "form", label: "Form", icon: Target },
  { id: "breath", label: "Breath", icon: Wind },
  { id: "align", label: "Align", icon: AlignCenter },
  { id: "watch", label: "Watch outs", icon: AlertTriangle },
  { id: "feel", label: "Feel it", icon: Heart },
];

/**
 * Teaching topics for one pose. Owns its own tab so the detail page can place
 * it in the Cues panel without the lesson stage. Watch-outs are omitted when
 * the page shows them under Cautions, and Align when the page already lists
 * "Alignment and breath" in its how-to.
 */
export function PoseTeachRail({
  slug,
  level,
  includeWatch = true,
  includeAlign = true,
}: {
  slug: string;
  level?: LessonLevel;
  includeWatch?: boolean;
  includeAlign?: boolean;
}) {
  const asana = asanaBySlug(slug);
  const [tab, setTab] = useState<TeachTab>("form");
  const resolvedLevel = level ?? (asana ? catalogDifficultyToLevel(asana.difficulty) : "beginner");
  const difficulty =
    resolvedLevel === "beginner" ? "Beginner" : resolvedLevel === "advanced" ? "Advanced" : "Intermediate";
  const expl = useMemo(
    () => (asana ? buildPoseExplanation(asana, difficulty) : null),
    [asana, difficulty],
  );
  const tabs = TABS.filter(
    (item) => (includeWatch || item.id !== "watch") && (includeAlign || item.id !== "align"),
  );

  useEffect(() => {
    setTab("form");
  }, [slug, resolvedLevel]);

  if (!asana || !expl) return null;

  const lines = (() => {
    switch (tab) {
      case "form":
        return expl.formCues;
      case "breath":
        return [expl.breathCue];
      case "align":
        return expl.alignmentTips;
      case "watch":
        return expl.watchOuts;
      case "feel":
        return expl.feelIt;
    }
  })();

  return (
    <div
      className="flex flex-col rounded-2xl border border-border/70 bg-accent/20 p-2.5"
      data-testid={`pose-teach-rail-${asana.slug}`}
    >
      <TeachTopicTabs
        tabs={tabs}
        tab={tab}
        onTab={(id) => setTab(id as TeachTab)}
        idPrefix={`pose-teach-${asana.slug}`}
        tabTestIdPrefix="pose-teach-tab-"
        panelTestIdPrefix="pose-teach-panel-"
        panelClassName="space-y-2 pt-1"
      >
        <ul className="space-y-2">
          {lines.map((line, i) => (
            <li key={`${tab}-${i}`} className="flex gap-2 text-xs leading-snug text-foreground/90">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </TeachTopicTabs>
    </div>
  );
}

export function PoseExplanation({
  slug,
  level,
  onTrainingChange,
  hero = false,
  showRail = true,
  hideSteps = false,
  idleMedia,
}: {
  slug: string;
  /** Difficulty path from AsanaDetail — updates steps, timing, props and copy. */
  level?: LessonLevel;
  /** Lets the page hide competing actions (sticky "Practice now") while teaching. */
  onTrainingChange?: (active: boolean) => void;
  /** Shorter idle stage for the detail-page media slot. Training size stays put. */
  hero?: boolean;
  /** The detail page renders the rail inside its Cues tab instead. */
  showRail?: boolean;
  /** The detail page owns the single numbered step list. */
  hideSteps?: boolean;
  /** Uploaded previews are separate from the reviewed lesson demonstration. */
  idleMedia?: (fallback: ReactNode) => ReactNode;
}) {
  const asana = asanaBySlug(slug);
  const resolvedLevel = level ?? (asana ? catalogDifficultyToLevel(asana.difficulty) : "beginner");
  const { data: prefs } = useQuery<Preferences>({ queryKey: ["/api/preferences"] });
  const { data: poseMedia } = usePoseMedia(slug);
  const voiceEnabled = prefs ? prefs.voiceEnabled !== 0 : true;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  /** The focused teaching block: demonstration, live cue and controls. */
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [timeSec, setTimeSec] = useState(0);
  const [restartToken, setRestartToken] = useState(0);
  const [mediaState, setMediaState] = useState<LessonStageMediaState>("idle");
  /** Bumped whenever the teaching block must be brought back into view. */
  const [keepInView, setKeepInView] = useState(0);

  /**
   * Keep the demonstration on screen.
   *
   * "Start" sits below a long page, and tapping a control focuses it — both of
   * which scroll the demonstration off the top, leaving only the cue and the
   * buttons visible. The browser's focus-scroll happens during the click, so
   * this runs before paint and then again on the next two frames to land
   * after it rather than racing it.
   */
  useLayoutEffect(() => {
    if (keepInView === 0) return;
    let frame = 0;
    const settle = () => stageRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    settle();
    frame = requestAnimationFrame(() => {
      settle();
      frame = requestAnimationFrame(settle);
    });
    return () => cancelAnimationFrame(frame);
  }, [keepInView]);

  const lesson = useMemo(() => buildPoseLesson({ slug, level: resolvedLevel }), [slug, resolvedLevel]);

  const difficulty =
    resolvedLevel === "beginner" ? "Beginner" : resolvedLevel === "advanced" ? "Advanced" : "Intermediate";
  const expl = useMemo(
    () => (asana ? buildPoseExplanation(asana, difficulty) : null),
    [asana, difficulty],
  );

  const current = lesson ? segmentAt(lesson, timeSec) : null;

  // Buffering must not let narration, captions or the clock run ahead of the
  // picture. A still never buffers, so this only ever gates real clips.
  const stalled = mediaState === "loading" || mediaState === "buffering";

  useEffect(() => {
    onTrainingChange?.(started && !completed);
  }, [started, completed, onTrainingChange]);

  /** Stop this lesson's media. Runs on pose change, level change and unmount. */
  const stopMedia = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.currentTime = 0;
    }
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    lastTickRef.current = null;
  }, []);

  // Changing pose or variation ends the previous lesson outright — otherwise
  // the old narration keeps playing over the new pose.
  useEffect(() => {
    stopMedia();
    setStarted(false);
    setPlaying(false);
    setCompleted(false);
    setTimeSec(0);
    setMediaState("idle");
  }, [slug, resolvedLevel, stopMedia]);

  // Leaving the page must not leave audio running.
  useEffect(() => stopMedia, [stopMedia]);

  const mediaOwner = `pose-lesson:${slug}`;

  // AI trainer / Mux / VoicePlayer claimed the page — pause this lesson's clock + audio.
  useEffect(() => {
    return onPageMediaClaim((claim) => {
      if (claim.id === mediaOwner) return;
      const a = audioRef.current;
      if (a) a.pause();
      setPlaying(false);
    });
  }, [mediaOwner]);

  // The lesson clock. Narration follows it rather than driving it, so a
  // missing or slow MP3 cannot desynchronise the steps from the timer.
  useEffect(() => {
    if (!started || !playing || completed || stalled || !lesson) {
      lastTickRef.current = null;
      return;
    }
    const loop = (now: number) => {
      if (lastTickRef.current == null) lastTickRef.current = now;
      const delta = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setTimeSec((t) => {
        const next = t + delta;
        if (next >= lesson.totalSec) {
          setPlaying(false);
          setCompleted(true);
          return lesson.totalSec;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [started, playing, completed, stalled, lesson]);

  // Where the recording should be right now, or null when it should be quiet.
  const voiceTime = lesson && started ? lessonVoiceTime(lesson, timeSec) : null;
  const speaking = voiceTime != null;

  // Every step has its own sentence, so the voice jumps with Next and Back and
  // moves on when a long hold ends.
  useEffect(() => {
    const a = audioRef.current;
    if (!a || voiceTime == null) return;
    if (!Number.isFinite(a.duration) || a.duration <= 0) return;
    if (Math.abs(a.currentTime - voiceTime) > 0.4) {
      try {
        a.currentTime = Math.min(a.duration, voiceTime);
      } catch {
        /* seek abort */
      }
    }
  }, [voiceTime]);

  // Narration is slaved to the lesson clock: paused when paused, silent while
  // the demonstration is buffering and once its line for this step is over.
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !voiceEnabled) return;
    if (!playing || completed || stalled || !speaking) {
      a.pause();
      return;
    }
    void a.play().catch(() => undefined);
  }, [playing, completed, stalled, voiceEnabled, speaking, current?.id]);

  if (!asana || !expl || !lesson) return null;

  const src = manifestAudioUrl(asana.slug, poseMedia);
  const progress = lesson.totalSec > 0 ? Math.min(100, (timeSec / lesson.totalSec) * 100) : 0;
  const remaining = Math.max(0, lesson.totalSec - timeSec);

  const seek = (to: number) => {
    const clamped = Math.max(0, Math.min(lesson.totalSec, to));
    setTimeSec(clamped);
    setCompleted(false);
    setRestartToken((n) => n + 1);
    setKeepInView((n) => n + 1);
  };

  const start = () => {
    void unlockAudio();
    claimPageMedia(mediaOwner);
    setStarted(true);
    setCompleted(false);
    setTimeSec(0);
    setRestartToken((n) => n + 1);
    setPlaying(true);
    setKeepInView((n) => n + 1);
  };

  const exitTraining = () => {
    stopMedia();
    setStarted(false);
    setPlaying(false);
    setCompleted(false);
    setTimeSec(0);
  };

  const training = started && !completed;
  const portraitLesson = isFullSequencePose(asana.slug);
  const hasStudioDemo = studioPoseDemos.has(asana.slug);
  const activeStepNumber = current?.stepNumber ?? null;
  const firstSide = useMemo(
    () => (lesson.segments[0]?.side === "left" ? "left" : "right"),
    [lesson],
  );
  const mirrored = training && !!current && current.side !== "both" && current.side !== firstSide;
  const holdLeft = holdRemainingAt(lesson, timeSec);
  const segmentProgress =
    training && current
      ? Math.max(
          0,
          Math.min(
            1,
            (timeSec - current.startSec) / Math.max(0.01, current.durationSec),
          ),
        )
      : 1;

  const controls = (
    <div
      className="flex flex-wrap items-center gap-2 max-sm:gap-1 max-sm:[&>button]:min-w-11 max-sm:[&>button]:px-2"
      data-testid="lesson-controls"
    >
      <Button
        variant="outline"
        className="min-h-12 min-w-12"
        onClick={() => seek(previousStepStart(lesson, timeSec))}
        aria-label="Previous step"
        data-testid="lesson-prev"
      >
        <ChevronLeft className="h-5 w-5" />
      </Button>
      <Button
        variant="outline"
        className="min-h-12"
        onClick={() => seek(segmentStartAt(lesson, timeSec))}
        aria-label="Replay this step"
        data-testid="lesson-replay"
      >
        <RotateCcw className="h-4 w-4" /> <span className="max-sm:sr-only">Replay</span>
      </Button>
      <Button
        className="min-h-12 flex-1"
        onClick={() => {
          setPlaying((p) => {
            const next = !p;
            if (next) claimPageMedia(mediaOwner);
            return next;
          });
        }}
        aria-label={playing ? "Pause lesson" : "Resume lesson"}
        data-testid={`button-pause-demo-${asana.slug}`}
      >
        {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
        <span className="max-[360px]:sr-only">{playing ? "Pause" : "Resume"}</span>
      </Button>
      <Button
        variant="outline"
        className="min-h-12 min-w-12"
        onClick={() => seek(nextStepStart(lesson, timeSec))}
        aria-label="Next step"
        data-testid="lesson-next"
      >
        <ChevronRight className="h-5 w-5" />
      </Button>
      <Button
        variant="ghost"
        className="min-h-12"
        onClick={exitTraining}
        aria-label="Exit training"
        data-testid="lesson-exit"
      >
        <X className="h-4 w-4" /> <span className="max-sm:sr-only">Exit</span>
      </Button>
    </div>
  );

  const stage = (
    <PoseLessonStage
      demo={lesson.demo}
      english={asana.english}
      level={resolvedLevel}
      playing={training && playing}
      clipTimeSec={training ? liveActionMediaTime(lesson, timeSec) : 0}
      spokenCaption={training ? liveActionCaptionAt(lesson, timeSec) : null}
      mirrored={mirrored}
      restartToken={restartToken}
      focus={training ? current?.focus ?? null : null}
      caption={
        training && current
          ? `${phaseLabelFor(current.phase)}${
              current.side !== "both" ? ` · ${current.side} side` : ""
            }`
          : null
      }
      phase={training && current ? current.phase : undefined}
      stepNumber={activeStepNumber}
      stepCount={lesson.steps.length}
      stepProgress={segmentProgress}
      side={training && current ? current.side : "both"}
      firstSide={firstSide}
      breathMovement={training && current ? current.cycle?.movement ?? null : null}
      breathCue={training && current ? current.breathCue : null}
      cueText={training && current ? current.cue : null}
      training={training}
      onMediaStateChange={setMediaState}
      className={cn(
        "w-full",
        portraitLesson
          ? training
            ? "mx-auto h-auto w-full max-w-sm"
            : hero
              ? "mx-auto aspect-[9/16] h-[min(62vh,32rem)] w-full max-w-sm"
              : "mx-auto aspect-[9/16] h-[min(70vh,36rem)] w-full max-w-sm"
          : training
            ? "aspect-[3/4] max-h-[min(34vh,18rem)] w-full [@media(min-height:700px)]:max-h-[40vh] landscape:max-h-[min(28vh,11rem)] sm:aspect-video sm:[@media(min-height:700px)]:max-h-[min(48vh,28rem)]"
            : hero
              ? "h-[min(38vh,19rem)] w-full sm:h-[min(52vh,28rem)]"
              : "aspect-[3/4] max-h-[min(46vh,26rem)] sm:aspect-video",
      )}
      data-testid={`demo-hero-${asana.slug}`}
    />
  );

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft"
      data-testid={`demo-mode-${asana.slug}`}
      aria-label={`Pose lesson for ${asana.english}`}
      data-training={training ? "active" : "idle"}
    >
      <div className="h-1.5 w-full bg-accent/40" aria-hidden>
        <div
          className="h-full bg-primary transition-[width] duration-200 ease-linear"
          style={{ width: started ? `${progress}%` : "0%" }}
          data-testid={`demo-progress-${asana.slug}`}
        />
      </div>

      <div className={cn("space-y-4 p-4 sm:p-6", hero && "space-y-1.5 p-2 sm:p-4", training && portraitLesson && "space-y-2 p-2 sm:p-4")}>
        <div className={cn("flex flex-col gap-1.5", training && portraitLesson && "max-sm:hidden")}>
          {hero ? (
            <span className="sr-only">
              Pose lesson{!voiceEnabled ? ", voice off" : ""}
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                Pose lesson
                {!voiceEnabled ? " · Voice off" : null}
              </span>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">
                Learn {asana.english}
              </h2>
            </>
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {hero ? null : <span>{asana.sanskrit}</span>}
            <Badge variant="outline" className="capitalize" data-testid="lesson-variation">
              {resolvedLevel}
            </Badge>
            <Badge variant="outline" data-testid="lesson-duration-label">
              {lesson.durationLabel}
            </Badge>
            <Badge variant="outline" data-testid="lesson-guided-length">
              Guided lesson {formatLessonClock(lesson.totalSec)}
            </Badge>
            {lesson.props.length ? (
              <Badge variant="secondary" data-testid="lesson-props">
                {lesson.props.join(", ")}
              </Badge>
            ) : null}
          </div>
        </div>

        {/*
          Focused teaching view: demonstration, the one current instruction and
          the controls stay together. Reference material sits below, and never
          replaces the live cue.
        */}
        <div
          className={cn(
            "grid min-w-0 grid-cols-1 gap-4",
            !training && showRail && "lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)] lg:items-start",
            training && portraitLesson && "lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:items-start",
            hero && !training && "gap-1.5",
          )}
        >
          {/*
            scroll-mt clears the sticky app header (3.5rem). Without it the
            scroll-into-view above parks the top of the demonstration — and the
            media-availability label sitting on it — behind the header.
          */}
          <div
            className={cn(
              "flex min-w-0 scroll-mt-16 flex-col gap-3",
              hero && !training && "gap-1.5",
              training && "[@media(max-height:650px)]:gap-1.5",
            )}
            ref={stageRef}
          >
            {!training && idleMedia ? idleMedia(stage) : stage}

            {training && current && !portraitLesson ? (
              <div className="space-y-2 [@media(max-height:650px)]:space-y-1 [@media(max-height:650px)]:order-1" data-testid="lesson-live-cue">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span data-testid="lesson-phase">
                    {phaseLabelFor(current.phase)}
                    {activeStepNumber ? ` · Step ${activeStepNumber} of ${lesson.steps.length}` : ""}
                    {current.cycle
                      ? ` · Round ${current.cycle.round} of ${current.cycle.totalRounds}`
                      : ""}
                    {current.side !== "both" ? ` · ${current.side} side` : ""}
                    {holdLeft != null ? (
                      <span data-testid="lesson-hold-remaining">{` · Hold ${formatLessonClock(holdLeft)}`}</span>
                    ) : null}
                  </span>
                  <span className="tabular-nums" data-testid="lesson-remaining">
                    {formatLessonClock(remaining)} left
                  </span>
                </div>
                <p className="text-base font-medium leading-relaxed [@media(max-height:650px)]:text-sm" data-testid="lesson-cue">
                  {current.cue}
                </p>
                {current.breathCue ? (
                  <p className="text-sm text-muted-foreground" data-testid="lesson-breath">
                    {current.breathCue}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/*
              Controls live inside the teaching column so the demonstration,
              the live cue and the buttons scroll as one block and cannot end
              up on opposite sides of the fold.
            */}
            {training && !portraitLesson ? controls : null}

            {lesson.demo.kind !== "movement" && !hasAiTrainerLesson(asana.slug) ? (
              <p
                className={cn(
                  "order-2 rounded-lg bg-muted/50 text-xs text-muted-foreground",
                  hero ? "p-1.5 leading-tight" : "p-2.5",
                  training && portraitLesson && "hidden",
                )}
                data-testid="lesson-media-disclosure"
              >
                {hasStudioDemo
                  ? "The timed lesson uses an illustration and step-by-step cues. The video preview plays separately."
                  : isFullSequencePose(asana.slug)
                    ? `This lesson plays an AI-generated preview of ${asana.english} with a synthetic voice and captions. The picture rests while you hold. Use it as a practice aid. No teacher filmed or reviewed it.`
                    : isLiveActionPoseMedia(asana.slug)
                      ? `This lesson uses an AI-generated picture and step-by-step cues. There is no movement video of ${asana.english} yet, so follow the words for how to move in and out.`
                      : `This lesson uses a picture and step-by-step cues. There is no movement video of ${asana.english} yet, so follow the words for how to move in and out.`}
              </p>
            ) : null}

            {lesson.variationVisualMismatch ? (
              <p
                className={cn(
                  "order-2 rounded-lg bg-muted/50 text-xs text-muted-foreground",
                  hero ? "p-1.5 leading-tight" : "p-2.5",
                  training && portraitLesson && "hidden",
                )}
                data-testid="lesson-variation-mismatch"
              >
                {lesson.variationVisualMismatch}
              </p>
            ) : null}
          </div>

          {!training && showRail ? (
            <PoseTeachRail slug={asana.slug} level={resolvedLevel} />
          ) : null}

          {training && portraitLesson && current ? (
            <div className="flex min-w-0 flex-col gap-2 lg:gap-3 lg:pt-2">
              <div className="order-2 space-y-2 sm:order-1" data-testid="lesson-live-cue">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span data-testid="lesson-phase">
                    {phaseLabelFor(current.phase)}
                    {activeStepNumber ? ` · Step ${activeStepNumber} of ${lesson.steps.length}` : ""}
                    {current.side !== "both" ? ` · ${current.side} side` : ""}
                    {holdLeft != null ? (
                      <span data-testid="lesson-hold-remaining">{` · Hold ${formatLessonClock(holdLeft)}`}</span>
                    ) : null}
                  </span>
                  <span className="tabular-nums" data-testid="lesson-remaining">
                    {formatLessonClock(remaining)} left
                  </span>
                </div>
                <p className="text-base font-medium leading-relaxed" data-testid="lesson-cue">
                  {current.cue}
                </p>
                {current.breathCue ? (
                  <p className="hidden text-sm text-muted-foreground sm:block" data-testid="lesson-breath">
                    {current.breathCue}
                  </p>
                ) : null}
              </div>
              <div className="order-1 sm:order-2">{controls}</div>
              {lesson.demo.kind !== "movement" && !hasAiTrainerLesson(asana.slug) ? (
                <p className="order-3 hidden rounded-lg bg-muted/50 p-2.5 text-xs text-muted-foreground sm:block" data-testid="lesson-media-disclosure-after">
                  This lesson plays an AI-generated preview of {asana.english} with a synthetic voice and captions. The picture rests while you hold. Use it as a practice aid. No teacher filmed or reviewed it.
                </p>
              ) : null}
              {lesson.variationVisualMismatch ? (
                <p className="order-3 rounded-lg bg-muted/50 p-2.5 text-xs text-muted-foreground" data-testid="lesson-variation-note">
                  {lesson.variationVisualMismatch}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {!started ? (
          <Button
            size="lg"
            onClick={start}
            data-testid={`button-watch-demo-${asana.slug}`}
            aria-label={`Start the ${asana.english} lesson`}
            className={cn(
              "w-full gap-2 rounded-full text-base font-medium",
              hero ? "min-h-11 py-2.5" : "min-h-12 py-6",
            )}
          >
            <Play className="h-5 w-5 fill-current" />
            {hasStudioDemo ? "Start timed lesson" : "Start pose lesson"}
          </Button>
        ) : completed ? (
          <div
            className="flex flex-col items-center gap-3 rounded-xl bg-accent/40 p-6 text-center"
            data-testid={`demo-complete-${asana.slug}`}
          >
            <p className="font-serif text-lg">You know the cues — try it in your body</p>
            <Button
              onClick={exitTraining}
              className="gap-2 rounded-full"
              data-testid={`button-demo-got-it-${asana.slug}`}
            >
              <Check className="h-4 w-4" /> Got it
            </Button>
          </div>
        ) : null}

        {hideSteps ? null : (
        <ol className="space-y-2" data-testid={`demo-steps-${asana.slug}`}>
          {lesson.steps.map((step) => {
            const isActive = training && step.number === activeStepNumber;
            const isPast =
              started && (completed || (activeStepNumber != null && step.number < activeStepNumber));
            return (
              <li
                key={step.number}
                className={cn(
                  "rounded-lg px-4 py-3 transition-all duration-500",
                  isActive
                    ? "border-l-4 border-primary bg-accent/50 text-base font-medium text-foreground"
                    : isPast
                      ? "border-l-4 border-transparent text-sm text-muted-foreground opacity-60"
                      : "border-l-4 border-transparent text-sm text-muted-foreground opacity-70",
                )}
                data-testid={`demo-step-${asana.slug}-${step.number - 1}`}
                aria-current={isActive ? "step" : undefined}
              >
                <span className="mr-2 font-serif text-primary">{step.number}.</span>
                {step.text}
              </li>
            );
          })}
        </ol>
        )}

        {started ? (
          <audio
            ref={audioRef}
            src={voiceEnabled ? src : undefined}
            preload={voiceEnabled ? "auto" : "none"}
            data-testid={`demo-audio-${asana.slug}`}
          />
        ) : null}
      </div>
    </section>
  );
}

/** Back-compat alias used by older imports / tests. */
export { PoseExplanation as DemoMode };
