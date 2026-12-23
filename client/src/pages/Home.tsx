import { BILLING_ENABLED } from "@/lib/publicConfig";
/**
 * Today — one decision, then the things that support it.
 *
 * What this page used to be: a directory. Mood sessions, curated sequences, the
 * Trainer, the Adaptive Plan, a profile card, a splits banner, affirmations,
 * breath of the day and a twenty-link shortcut grid, all weighted the same, all
 * under a header that said "One clear next step below" while showing nine.
 *
 * The order here is deliberate and it is the whole design:
 *
 *   1. Today's practice     — one card, one Start, truthful about what it is
 *   2. Quick adjustments    — time, gentler, focus (on that card)
 *   3. Also try             — Breathing, Kids, Pathways, Challenges (one tap)
 *   4. Continue             — an unfinished session or the program you joined
 *   5. This week            — four numbers, compact
 *   6. Three alternatives   — genuinely different, not a shelf
 *   7. One thing to learn   — a single pose or breath, not a reading list
 *   8. Where your data is   — quiet, one card, no duplicate nags
 *
 * Broader catalogue browsing still lives on Practice (`ExploreDirectory`).
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ds";
import { Button } from "@/components/ds";
import { Skeleton } from "@/components/ui/skeleton";
import { Heatmap } from "@/components/Heatmap";
import { usePractice } from "@/context/PracticeContext";
import {
  asanaBySlug,
  breathBySlug,
  breathOfTheDay,
  PATHWAYS,
  pathwayBySlug,
} from "@/data/content";
import { SAMPLE_PRACTICE } from "@/data/samplePractice";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import type { Pathway } from "@/data/content";
import { profileById } from "@/data/profiles";
import { formatDate, todayISO, type Stats } from "@/lib/sadhana";
import { homeProgressTiles, weeklyProgress } from "@shared/practiceStats";
import { KEYS, readJson, readString, type ReminderPrefs } from "@/lib/localPrefs";
import {
  readPracticePreferences,
  writePracticePreferences,
} from "@/lib/practicePreferences";
import { readQuizPlan } from "@/data/quizPlan";
import { inAppReminder, isHabitDay, readHabitPlan, restFriendlyStreak, weeklySummary } from "@/lib/habitPlan";
import { BODY_FILTERS, readBodyLimits, toggleBodyFilter, type BodyLimits } from "@/lib/bodyFilters";
import type { UserProfile, Enrollment, Journal, Session, CustomFlow } from "@shared/schema";
import { useAuth } from "@/lib/auth";
import { catalogSessionMinutes, flowPoses, pathwaySessionRangeLabel, queueCatalogPoses } from "@/lib/pathwayTiming";
import { isPlusClass } from "@/lib/classCatalog";
import { ScrollRow } from "@/components/ScrollRow";
import { PlusLock } from "@/components/PlusLock";
import { countOf } from "@/lib/plural";
import {
  adjustedPractice,
  adjustRegenerates,
  alternativePractices,
  recommendPractice,
  withoutProps,
  type HomeAdjust,
  type HomeContext,
  type PracticeRecommendation,
} from "@/lib/homeRecommendation";
import { buildSessionPreflight } from "@/lib/sessionPreflight";
import { HomeWelcomeHeader } from "@/components/home/HomeWelcomeHeader";
import { MoodCheckIn } from "@/components/MoodCheckIn";
import {
  TodayPracticeCard,
  TodayPracticeCardSkeleton,
} from "@/components/home/TodayPracticeCard";
import { PoseImage } from "@/components/PoseImage";
import { SavePracticeBanner } from "@/components/SavePracticePrompt";
import { CancelAccessBanner, useEntitlementView } from "@/components/CancelAccessBanner";
import { subscriptionNotice } from "@/lib/subscriptionNotice";
import { continueRowState } from "@/lib/homeContinue";
import { dismissBanner, savePromptLevel, shouldShowSaveBanner } from "@/lib/savePracticePrompt";
import { Reveal } from "@/components/motion";
import { AdSlot } from "@/components/ads/AdSlot";
import { EmailVerifyBanner } from "@/components/EmailVerifyBanner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { formatTimestamp, useContinueWatching } from "@/lib/classesApi";
import {
  ArrowRight,
  Clapperboard,
  BookOpen,
  Bookmark,
  CalendarDays,
  History,
  CloudDownload,
  NotebookPen,
  Play,
  Route as RouteIcon,
  Smile,
  Sparkles,
  Trophy,
  UserRound,
  Wind,
} from "lucide-react";

const MS_PER_DAY = 86400000;

/**
 * Tap 1 of cancel — always one hop from Home to the confirmation screen.
 * Only for an active plan with no cancel scheduled; once one is, the single
 * `CancelAccessBanner` notice takes over.
 */
function HomeCancelSubscriptionCta() {
  const { data } = useEntitlementView();
  if (!BILLING_ENABLED || subscriptionNotice(data)?.kind !== "cancel-cta") return null;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3"
      data-testid="home-cancel-cta"
    >
      <p className="text-sm text-muted-foreground">
        Need to leave? Cancel in one more tap. No chat, phone, or retention screen.
      </p>
      <Button asChild variant="outline" className="min-h-11 shrink-0" data-testid="button-home-cancel">
        <Link href="/cancel/confirm">Cancel subscription</Link>
      </Button>
    </div>
  );
}

/**
 * Pigeon's only drawing is 900×450, so its card was a wide photo beside
 * portrait figures. Low lunge is this challenge's own first pose and uses
 * the same portrait frame as the rest of the row.
 */
function programCardSlug(slug: string): string {
  if (slug === "eka-pada-rajakapotasana") return "anjaneyasana";
  return slug;
}

export default function Home() {
  useDocumentTitle("Today · Sadhana");
  const [, navigate] = useLocation();
  const { todays, loadSession, progress, meta, setMeta } = usePractice();
  const [moodOpen, setMoodOpen] = useState(false);
  const { user, isSignedIn, isLoading: authLoading } = useAuth();

  const {
    data: stats,
    isPending: statsPending,
    isError: statsError,
    refetch: refetchStats,
  } = useQuery<Stats>({ queryKey: ["/api/sessions/stats", todayISO()] });
  const { data: activeProfileRow, isPending: profilePending } = useQuery<UserProfile | null>({
    queryKey: ["/api/profile/active"],
  });
  const { data: enrollments, isPending: enrollmentsPending } = useQuery<Enrollment[]>({
    queryKey: ["/api/enrollments"],
  });
  const { data: journalEntries = [] } = useQuery<Journal[]>({ queryKey: ["/api/journal"] });
  // "This week" needs the sessions themselves: the stats endpoint returns
  // lifetime totals and an 84-day heatmap, neither of which is a week.
  const {
    data: sessionRows,
    isPending: sessionsPending,
    isError: sessionsError,
    refetch: refetchSessions,
  } = useQuery<Session[]>({ queryKey: ["/api/sessions"] });

  /**
   * Cold load only — not a background refetch after a guided session.
   * `isLoading` was true again whenever React Query GC'd unused keys during a
   * long practice, which flashed "Reading your saved practice…" on the way
   * back to Home even though the practitioner already had data this session.
   */
  const bootstrapping =
    (stats === undefined && statsPending) ||
    (activeProfileRow === undefined && profilePending) ||
    (enrollments === undefined && enrollmentsPending) ||
    (sessionRows === undefined && sessionsPending);
  const enrollmentsList = enrollments ?? [];
  const sessionRowsList = sessionRows ?? [];

  const [savePromptDismissed, setSavePromptDismissed] = useState(false);
  /**
   * Overrides from the card's time / focus / energy / equipment controls,
   * for this visit only.
   *
   * Starts empty. Saved preferences stay defaults for a generated practice
   * (`preferredMinutes` / `preferredNeed` below). Copying them in here made
   * `adjustRegenerates` true on every load, so Today kept the onboarding
   * practice and ignored the path chosen on /profiles.
   */
  const [adjust, setAdjust] = useState<HomeAdjust>({
    minutes: null,
    need: null,
    energy: null,
    noProps: false,
  });
  const { data: savedFlows = [], isPending: savedFlowsPending } = useQuery<CustomFlow[]>({ queryKey: ["/api/custom-flows"] });
  /** The most recently watched, unfinished video class. */
  const continueWatching = useContinueWatching();
  const classInProgress = continueWatching.data?.items[0] ?? null;

  const profile = profileById(activeProfileRow?.profileId) ?? null;
  const practitionerName = readString(KEYS.practitionerName)?.trim() || null;
  const quizPlan = readQuizPlan();
  const habitPlan = readHabitPlan();
  const reminderPrefs = readJson<ReminderPrefs>(KEYS.reminder, {
    enabled: true,
    hour: 18,
    notifications: false,
  });
  // Goal, ability, time and focus come from one store, so a length chosen in
  // the Trainer is the length Today opens with, and vice versa.
  const prefs = readPracticePreferences();
  const { intent, experience } = prefs;
  const breath = breathOfTheDay();

  const hasPracticed = !!stats && stats.totalSessions > 0;
  const showResume =
    todays.length > 0 &&
    !!progress?.started &&
    (progress.mode === "guided" || progress.mode === "practice");

  const activeEnrollments = useMemo(
    () =>
      enrollmentsList
        .filter((e) => e.active)
        .map((e) => ({ enrollment: e, pathway: pathwayBySlug(e.pathwaySlug) }))
        .filter((x): x is { enrollment: Enrollment; pathway: Pathway } => !!x.pathway),
    [enrollmentsList],
  );

  /** Today's day of the first active day-by-day program, when there is one. */
  const programDay = useMemo(() => {
    for (const { enrollment, pathway } of activeEnrollments) {
      if (!pathway.dailyPlan?.length) continue;
      const started = new Date(enrollment.startDate.slice(0, 10) + "T00:00:00").getTime();
      const dayNumber = Math.min(
        pathway.dailyPlan.length,
        Math.floor((Date.now() - started) / MS_PER_DAY) + 1,
      );
      const day = pathway.dailyPlan.find((d) => d.day === dayNumber);
      if (!day) continue;
      const poses = day.poses
        .map((p) => {
          const asana = asanaBySlug(p.asanaSlug);
          return asana
            ? {
                slug: asana.slug,
                holdSeconds: p.holdSeconds,
                sides: (p.sides === "each" ? "each" : "once") as "each" | "once",
              }
            : null;
        })
        .filter((x): x is { slug: string; holdSeconds: number; sides: "each" | "once" } => !!x);
      if (!poses.length) continue;
      return {
        pathwaySlug: pathway.slug,
        pathwayName: pathway.name,
        day: dayNumber,
        theme: day.theme,
        poses,
        minutes: catalogSessionMinutes(day.poses),
      };
    }
    return null;
  }, [activeEnrollments]);

  const firstPracticePoses = useMemo(
    () =>
      SAMPLE_PRACTICE.poses
        .filter((p) => !!asanaBySlug(p.slug))
        .map((p) => ({ slug: p.slug, holdSeconds: p.holdSeconds })),
    [],
  );

  const [limits, setLimits] = useState<BodyLimits>(() => readBodyLimits());
  const context: HomeContext = {
    programDay,
    quizPlan,
    profile,
    intent,
    experience,
    hour: new Date().getHours(),
    preferredMinutes: adjust.minutes ?? prefs.minutes,
    preferredNeed: adjust.need ?? prefs.need,
    hasPracticed,
    warmup: { title: SAMPLE_PRACTICE.title, poses: firstPracticePoses },
    bodyFilters: limits.filters,
    hiddenSlugs: limits.hidden,
    likedSlugs: limits.liked,
  };

  const recommendation: PracticeRecommendation | null = useMemo(() => {
    if (bootstrapping) return null;
    // An explicit adjustment replaces the recommendation with exactly what was
    // asked for. Treating it as a hint meant tapping "30 min" on a first visit
    // changed nothing at all — the warm-up branch won either way.
    const base = adjustRegenerates(adjust)
      ? adjustedPractice(context, adjust)
      : recommendPractice(context);
    // "No props" applies to whatever is on offer, program days included.
    return base && adjust.noProps ? withoutProps(base) : base;
    // `context` is rebuilt every render (it carries the clock), so the inputs
    // that can actually change the answer are listed instead of the object.
  }, [bootstrapping, adjust.need, adjust.minutes, adjust.energy, adjust.noProps, programDay, quizPlan?.title, profile?.id, intent, experience, hasPracticed, limits]);

  const alternatives = useMemo(
    () => (bootstrapping ? [] : alternativePractices(context, recommendation)),
    // Same reason as above: composing three sequences on every render would be
    // wasteful, and only these inputs change what they are.
    [bootstrapping, recommendation?.id, adjust.minutes, adjust.need, intent, limits],
  );

  const shortSessions = useMemo(
    () =>
      PATHWAYS.filter((p) => p.kind === "flow")
        .map((p) => ({ p, minutes: catalogSessionMinutes(flowPoses(p)) }))
        .sort((a, b) => a.minutes - b.minutes)
        .slice(0, 8),
    [],
  );

  const programShelf = useMemo(() => {
    const programs = PATHWAYS.filter((p) => p.kind !== "flow");
    // Plus programs lead the row so the lock is on the first card. 7-day
    // challenges follow; they stay unmarked.
    const ordered = [
      ...programs.filter((p) => isPlusClass(p)),
      ...programs.filter((p) => p.section === "seven-day"),
    ];
    return ordered.slice(0, 8);
  }, []);

  const startRecommendation = (
    rec: PracticeRecommendation,
    instructionMode?: "guided" | "brief" | "timer",
  ) => {
    const poses = rec.poses
      .map((p) => {
        const asana = asanaBySlug(p.slug);
        return asana
          ? { asana, holdSeconds: p.holdSeconds, ...(p.sides ? { sides: p.sides } : {}) }
          : null;
      })
      .filter(
        (x): x is {
          asana: NonNullable<ReturnType<typeof asanaBySlug>>;
          holdSeconds: number;
          sides?: "once" | "each";
        } => x != null,
      );
    if (!poses.length) return;
    const preflightPoses = poses.map((p) => ({
      ...p.asana,
      holdSeconds: p.holdSeconds,
      sides: p.sides,
    }));
    loadSession(poses, {
      label: rec.meta.label,
      pathwaySlug: rec.meta.pathwaySlug ?? null,
      breathSlug: rec.meta.breathSlug ?? null,
      introPoseSlug: rec.meta.introPoseSlug ?? null,
      preMood: rec.meta.preMood ?? null,
      // The length the player will run, not the length that was asked for.
      plannedMinutes: buildSessionPreflight({
        poses: preflightPoses,
        mode: instructionMode ?? "guided",
      }).minutes,
      ...(instructionMode ? { instructionMode } : {}),
    });
    navigate("/guided");
  };

  const startCatalogFlow = (flow: (typeof PATHWAYS)[number]) => {
    const poses = queueCatalogPoses(flowPoses(flow));
    if (!poses.length) {
      navigate("/pathways");
      return;
    }
    loadSession(poses, {
      label: flow.name,
      pathwaySlug: flow.slug,
      plannedMinutes: catalogSessionMinutes(flowPoses(flow)),
    });
    navigate("/guided");
  };

  const todayEntry = stats?.heatmap?.find((h) => h.date === todayISO());
  const todayMinutes = todayEntry?.minutes ?? 0;
  const practicedToday = todayMinutes > 0;
  const reminderLine = inAppReminder({
    plan: habitPlan,
    now: new Date(),
    practicedToday,
    remindersEnabled: reminderPrefs.enabled,
  });
  const friendlyStreak = restFriendlyStreak(
    new Set(sessionRowsList.map((row) => row.date.slice(0, 10))),
    habitPlan.days,
    todayISO(),
  );

  const savePrompt = savePromptDismissed
    ? "none"
    : savePromptLevel({ isSignedIn, totalSessions: stats?.totalSessions ?? 0 });
  const showSaveBanner = shouldShowSaveBanner({
    level: savePrompt,
    totalSessions: stats?.totalSessions ?? 0,
    daysPracticed: stats?.daysPracticed ?? 0,
  });

  const progressTiles = stats
    ? homeProgressTiles(stats, { compassionateRecovery: habitPlan.compassionateRecovery })
    : null;

  /**
   * The current week, in this browser's timezone. `todayISO()` is already the
   * local calendar date, and session rows carry local dates, so the comparison
   * never crosses a UTC boundary.
   */
  const thisWeek = useMemo(
    () =>
      weeklyProgress(
        sessionRowsList.map((row) => ({
          date: row.date,
          durationMinutes: row.durationMinutes,
          kind: (row.kind as "asana" | "breathing" | "meditation" | undefined) ?? "asana",
        })),
        todayISO(),
      ),
    [sessionRowsList],
  );

  const recentJournal = journalEntries.slice(0, 1);
  const learnPose = useMemo(() => {
    const slug = recommendation?.poses[Math.floor(recommendation.poses.length / 2)]?.slug;
    return slug ? asanaBySlug(slug) : null;
  }, [recommendation]);

  const recentSessions = useMemo(
    () =>
      sessionRowsList
        .filter((r) => (r.kind ?? "asana") === "asana")
        .slice()
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
        .slice(0, 2),
    [sessionRowsList],
  );

  const startSavedFlow = (flow: CustomFlow) => {
    let seq: Array<{ slug: string; holdSeconds: number; sides?: "once" | "each" }> = [];
    try {
      const parsed = JSON.parse(flow.poseSequence) as unknown;
      if (Array.isArray(parsed)) seq = parsed as typeof seq;
    } catch {
      seq = [];
    }
    const poses = seq
      .map((p) => {
        const asana = asanaBySlug(p.slug);
        return asana ? { asana, holdSeconds: p.holdSeconds, sides: p.sides ?? "once" } : null;
      })
      .filter(
        (x): x is { asana: NonNullable<ReturnType<typeof asanaBySlug>>; holdSeconds: number; sides: "once" | "each" } =>
          x != null,
      );
    if (!poses.length) {
      navigate("/builder");
      return;
    }
    loadSession(poses, {
      label: flow.name,
      plannedMinutes: buildSessionPreflight({
        poses: poses.map((p) => ({ ...p.asana, holdSeconds: p.holdSeconds, sides: p.sides })),
      }).minutes,
    });
    navigate("/guided");
  };

  // The program card depends on the recommendation, so it waits for the same
  // queries (`bootstrapping`) plus saved sequences; class progress waits for auth.
  const continueState = continueRowState({
    classProgressPending: continueWatching.isPending,
    programsPending: bootstrapping || savedFlowsPending,
    hasItems: showResume || (!!programDay && recommendation?.source !== "program") || savedFlows.length > 0 || !!classInProgress,
  });

  return (
    <div className="space-y-8">
      <HomeWelcomeHeader
        dateLabel={formatDate(todayISO())}
        hasCompletedSessions={hasPracticed}
        displayName={practitionerName}
        practicedToday={practicedToday}
        reminderHour={reminderPrefs.hour ?? 18}
        loading={bootstrapping || authLoading}
        signedIn={isSignedIn}
      />

      <CancelAccessBanner />
      <HomeCancelSubscriptionCta />
      <EmailVerifyBanner />

      {/* ── 1. Today's practice — the main action, first on every screen size ── */}
      <Reveal className="space-y-3" aria-labelledby="primary-practice-heading">
        <div className="flex items-center gap-2">
          <Play className="h-5 w-5 text-primary" aria-hidden />
          <h2 id="primary-practice-heading" className="font-serif text-xl">
            {practicedToday ? "Practice again" : "Today's practice"}
          </h2>
        </div>

        {/*
          Done for today: one line that says so kindly and offers a reflection
          — not a card that pushes the next practice below the fold.
        */}
        {!bootstrapping && practicedToday && (
          <p
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm"
            data-testid="banner-practiced-today"
          >
            <span>
              <span className="font-medium">You practiced today</span>
              <span className="text-muted-foreground">
                {` · ${todayMinutes} ${todayMinutes === 1 ? "minute" : "minutes"}. Rest counts too.`}
              </span>
            </span>
            <Link
              href="/journal"
              className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline"
              data-testid="button-practiced-reflect"
            >
              <NotebookPen className="h-4 w-4" aria-hidden /> Reflect
            </Link>
          </p>
        )}

        {showResume && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-card px-4 py-2.5"
            data-testid="banner-resume"
          >
            <p className="text-sm">
              <span className="font-medium">Unfinished session</span>
              <span className="text-muted-foreground">
                {" · "}
                {todays.length} {todays.length === 1 ? "pose" : "poses"} queued
              </span>
            </p>
            <Button
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() => navigate(progress?.mode === "practice" ? "/practice" : "/guided")}
              data-testid="button-resume-session"
            >
              <Play className="mr-1.5 h-4 w-4" /> Resume
            </Button>
          </div>
        )}

        <fieldset
          className="space-y-2 rounded-2xl border border-card-border bg-card px-4 py-3"
          data-testid="body-limits"
        >
          <legend className="px-1 text-sm font-medium">Leave out</legend>
          <div className="flex flex-wrap gap-2">
            {BODY_FILTERS.map((filter) => {
              const on = limits.filters.includes(filter.id);
              return (
                <label
                  key={filter.id}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm ${on ? "border-primary bg-primary/10" : "border-card-border"}`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={on}
                    onChange={() => setLimits(toggleBodyFilter(filter.id))}
                    data-testid={`body-limit-${filter.id}`}
                  />
                  {filter.label}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Limits you set for yourself. A chosen path stays; poses that conflict with it are left out. This is not medical advice.
          </p>
        </fieldset>

        {bootstrapping ? (
          <TodayPracticeCardSkeleton />
        ) : recommendation ? (
          <TodayPracticeCard
            recommendation={recommendation}
            onStart={startRecommendation}
            onChangeMinutes={(minutes) => {
              writePracticePreferences({ minutes });
              setAdjust((a) => ({ ...a, minutes }));
            }}
            onChangeFocus={(need) => {
              writePracticePreferences({ need });
              setAdjust((a) => ({ ...a, need }));
            }}
            onChangeEnergy={(energy) => setAdjust((a) => ({ ...a, energy }))}
            onToggleNoProps={(noProps) => setAdjust((a) => ({ ...a, noProps }))}
            currentMinutes={adjust.minutes}
            currentNeed={adjust.need}
            currentEnergy={adjust.energy ?? null}
            noProps={!!adjust.noProps}
          />
        ) : (
          <Card className="surface-banner border-primary/30" data-testid="today-practice-empty">
            <CardContent className="space-y-3 p-5">
              <p className="font-serif text-xl">Let's find you a practice</p>
              <p className="text-sm text-muted-foreground">
                A two-minute quiz builds a plan around your goal, your time and your body.
              </p>
              <Button asChild className="min-h-11" data-testid="button-new-here-quiz">
                <Link href="/start">
                  <Sparkles className="mr-1.5 h-4 w-4" /> Find my practice
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 cursor-pointer"
            onClick={() => setMoodOpen(true)}
            data-testid="home-mood-checkin"
          >
            {meta.preMood ? `Feeling ${meta.preMood}` : "Mood check-in"}
          </Button>
        </div>
        <MoodCheckIn
          open={moodOpen}
          title="How are you feeling?"
          description="Optional. Saved with today's practice, and the guided player won't ask again."
          confirmLabel="Not now"
          testIdPrefix="home-mood"
          onPick={(mood) => {
            setMeta({ preMood: mood });
            setMoodOpen(false);
          }}
          onSkip={() => setMoodOpen(false)}
        />

        {!bootstrapping && !quizPlan && !profile && !programDay && (
          <p className="text-sm text-muted-foreground">
            Want this tailored?{" "}
            <Link href="/start" className="text-primary hover:underline" data-testid="link-take-quiz">
              Take the two-minute quiz
            </Link>{" "}
            or{" "}
            <Link href="/pathways" className="text-primary hover:underline" data-testid="link-pick-path">
              follow a program
            </Link>
            .
          </p>
        )}
      </Reveal>

      {/* Free tier only; renders nothing when ads are off or for Plus. */}
      <AdSlot placement="today" />

      {/* ── Continue practice ───────────────────────────────────────────── */}
      <section className="space-y-3" aria-labelledby="continue-heading" data-testid="home-row-continue">
        <h2 id="continue-heading" className="font-serif text-xl">
          Continue practice
        </h2>
        {continueState === "loading" ? (
          <div className="flex gap-3 overflow-hidden" role="status" aria-label="Loading what's in progress" data-testid="home-continue-loading">
            {[0, 1].map((i) => (
              <div key={i} className="h-16 w-64 shrink-0 rounded-2xl border border-border/60 bg-muted/60" aria-hidden />
            ))}
          </div>
        ) : continueState === "items" ? (
          <ScrollRow label="Continue practice" testId="home-continue-scroll">
            {classInProgress && (
              <Link
                href={`/classes/${classInProgress.slug}`}
                className="flex w-72 shrink-0 snap-start items-center gap-3 rounded-2xl border border-primary/30 bg-card px-4 py-3 transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="home-continue-class"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Clapperboard className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Continue your class</span>
                  <span className="block text-xs leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                    {classInProgress.title} · from {formatTimestamp(classInProgress.progress?.secondsWatched ?? 0)}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}
            {showResume && (
              <button
                type="button"
                onClick={() => navigate(progress?.mode === "practice" ? "/practice" : "/guided")}
                className="flex w-64 shrink-0 snap-start items-center gap-3 rounded-2xl border border-primary/30 bg-card px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="home-continue-resume"
              >
                <Play className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0">
                  <span className="block font-medium">Unfinished session</span>
                  <span className="block text-xs text-muted-foreground">
                    {countOf(todays.length, "pose")} queued
                  </span>
                </span>
              </button>
            )}
            {programDay && recommendation?.source !== "program" && (
              <Link
                href={`/pathways/${programDay.pathwaySlug}`}
                className="flex w-72 shrink-0 snap-start items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid={`home-program-${programDay.pathwaySlug}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <CalendarDays className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug [overflow-wrap:anywhere]">Continue Day {programDay.day}</span>
                  <span className="block text-xs text-muted-foreground">
                    {programDay.pathwayName} · {programDay.minutes} min, including guidance
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}
            {savedFlows.slice(0, 4).map((flow) => (
              <button
                key={`flow-${flow.id}`}
                type="button"
                onClick={() => startSavedFlow(flow)}
                className="flex w-64 shrink-0 snap-start items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 text-left transition-colors hover:border-primary/30 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid={`home-saved-${flow.id}`}
              >
                <Bookmark className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug [overflow-wrap:anywhere]">{flow.name}</span>
                  <span className="block text-xs text-muted-foreground">Saved sequence · Start</span>
                </span>
                <Play className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            ))}
          </ScrollRow>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="home-continue-empty">
            Nothing in progress. A short session below is a good place to start.
          </p>
        )}
      </section>

      {/* ── Recommended ─────────────────────────────────────────────────── */}
      {alternatives.length > 0 && (
        <section className="space-y-3" aria-labelledby="recommended-heading" data-testid="home-row-recommended">
          <div className="flex items-center justify-between gap-2">
            <h2 id="recommended-heading" className="font-serif text-xl">
              Recommended
            </h2>
            <Link
              href="/guided"
              className="text-sm text-primary hover:underline"
              data-testid="link-browse-practice"
            >
              Browse all
            </Link>
          </div>
          <ScrollRow label="Recommended" testId="home-recommended-scroll">
            {alternatives.map((alt) => (
              <div key={alt.id} className="flex w-72 shrink-0 snap-start self-stretch">
                <AlternativeCard alt={alt} onStart={startRecommendation} />
              </div>
            ))}
          </ScrollRow>
        </section>
      )}

      {/* ── Short sessions ───────────────────────────────────────────────── */}
      <section className="space-y-3" aria-labelledby="short-heading" data-testid="home-row-short">
        <div className="flex items-center justify-between gap-2">
          <h2 id="short-heading" className="font-serif text-xl">
            Short sessions
          </h2>
          <Link href="/pathways" className="text-sm text-primary hover:underline" data-testid="home-short-see-all">
            See all
          </Link>
        </div>
        <ScrollRow label="Short sessions" testId="home-short-scroll">
          {shortSessions.map(({ p, minutes }, i) => (
            <Card key={p.slug} className="flex w-56 shrink-0 snap-start flex-col overflow-hidden" data-testid={`home-short-${p.slug}`}>
              <PoseImage
                slug={p.targetImgSlug}
                priority={i === 0}
                rounded="rounded-none"
                aspect="aspect-[4/3]"
                shadow={false}
                className="w-full"
              />
              <CardContent className="flex flex-1 flex-col gap-2 p-3">
                <p className="font-serif text-base leading-tight">{p.name}</p>
                <p className="text-xs text-muted-foreground">{minutes} min, including guidance</p>
                <Button
                  size="sm"
                  className="mt-auto w-full"
                  onClick={() => startCatalogFlow(p)}
                  data-testid={`home-short-start-${p.slug}`}
                >
                  <Play className="h-4 w-4" /> Start
                </Button>
              </CardContent>
            </Card>
          ))}
        </ScrollRow>
      </section>

      {/* ── Programs ─────────────────────────────────────────────────────── */}
      <section className="space-y-3" aria-labelledby="programs-heading" data-testid="home-row-programs">
        <div className="flex items-center justify-between gap-2">
          <h2 id="programs-heading" className="font-serif text-xl">
            Programs
          </h2>
          <Link href="/pathways" className="text-sm text-primary hover:underline" data-testid="home-programs-see-all">
            See all
          </Link>
        </div>
        <ScrollRow label="Programs" testId="home-programs-scroll">
          {programShelf.map((p, i) => (
            <Link
              key={p.slug}
              href={`/pathways/${p.slug}`}
              className="block w-56 shrink-0 snap-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-testid={`home-program-card-${p.slug}`}
            >
              <Card className="flex h-full flex-col overflow-hidden">
                <PoseImage
                  slug={programCardSlug(p.targetImgSlug)}
                  priority={i === 0}
                  rounded="rounded-none"
                  aspect="aspect-[3/4]"
                  fit="contain"
                  shadow={false}
                  className="w-full bg-background"
                />
                <CardContent className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-serif text-base leading-tight">{p.name}</p>
                    {isPlusClass(p) && <PlusLock slug={p.slug} />}
                  </div>
                  <p className="text-xs text-muted-foreground">{pathwaySessionRangeLabel(p)}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </ScrollRow>
      </section>

      {/* ── 3. Saved and recent ─────────────────────────────────────────── */}
      {recentSessions.length > 0 && (
        <section className="space-y-3" aria-labelledby="recent-heading" data-testid="home-recent-saved">
          <h2 id="recent-heading" className="font-serif text-xl">
            Saved and recent
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {recentSessions.map((row) => {
              let names: string[] = [];
              try {
                const parsed = JSON.parse(row.asanas) as unknown;
                if (Array.isArray(parsed)) {
                  names = parsed
                    .map((x) => (typeof x === "string" ? asanaBySlug(x)?.english ?? x : null))
                    .filter((x): x is string => !!x);
                }
              } catch {
                names = [];
              }
              return (
                <li key={`session-${row.id}`}>
                  <Link
                    href="/journal"
                    className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
                    data-testid={`home-recent-${row.id}`}
                  >
                    <History className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(row.date.slice(0, 10))} · {row.durationMinutes} min
                      </span>
                      <span className="block truncate text-sm">
                        {names.length ? names.slice(0, 3).join(", ") : "Practice"}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {reminderLine && (
        <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm" data-testid="habit-reminder" role="status">
          {reminderLine}
        </p>
      )}

      {/* ── 4. This week, compactly — no streak pressure ──────────────────────────────────────── */}
      <section className="space-y-3" aria-labelledby="progress-heading" data-testid="section-progress">
        <div className="flex items-center justify-between gap-2">
          <h2 id="progress-heading" className="font-serif text-xl">
            This week
          </h2>
          <Link
            href="/journal"
            className="text-sm text-primary hover:underline"
            data-testid="link-all-progress"
          >
            See all progress
          </Link>
        </div>
        {statsError || sessionsError ? (
          <Card className="border-destructive/40 bg-destructive/5 shadow-soft" data-testid="banner-stats-error">
            <CardContent className="flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Couldn't load your practice summary. Your practice itself is safe — this is only the
                count.
              </p>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => {
                  void refetchStats();
                  void refetchSessions();
                }}
                data-testid="button-retry-stats"
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : bootstrapping || !progressTiles ? (
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : !hasPracticed ? (
          <Card className="shadow-soft" data-testid="progress-empty">
            <CardContent className="p-5 text-sm text-muted-foreground">
              Nothing here yet. Finish a practice and it will show up here.
            </CardContent>
          </Card>
        ) : (
          <>
            {/*
              Three numbers about THIS week, from sessions dated inside it.
              These tiles used to show lifetime totals under this heading: 8
              days practiced and 17 sessions, in a week that has seven days.
            */}
            <div className="grid grid-cols-3 gap-3" data-testid="week-tiles">
              {[
                {
                  testId: "stat-week-days",
                  value: thisWeek.daysPracticed,
                  label: thisWeek.daysPracticed === 1 ? "day this week" : "days this week",
                },
                {
                  testId: "stat-week-sessions",
                  value: thisWeek.sessions,
                  label: thisWeek.sessions === 1 ? "session" : "sessions",
                },
                {
                  testId: "stat-week-minutes",
                  value: thisWeek.minutes,
                  label: thisWeek.minutes === 1 ? "minute" : "minutes",
                },
              ].map((tile) => (
                <Card key={tile.testId} className="shadow-soft">
                  <CardContent className="p-4">
                    <p className="font-serif text-2xl leading-none" data-testid={tile.testId}>
                      {tile.value}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{tile.label}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {(thisWeek.breathMinutes > 0 || thisWeek.meditationMinutes > 0) && (
              <p className="text-sm text-muted-foreground" data-testid="week-quiet-minutes">
                This week's {thisWeek.minutes} minutes include {thisWeek.breathMinutes} from breath and{" "}
                {thisWeek.meditationMinutes} from meditation.
              </p>
            )}
            <p className="text-sm text-muted-foreground" data-testid="week-summary">
              {weeklySummary({
                days: thisWeek.daysPracticed,
                sessions: thisWeek.sessions,
                minutes: thisWeek.minutes,
                restDayToday: !isHabitDay(habitPlan),
              })}{" "}
              Practiced days in a row, not counting planned rest days: {friendlyStreak}. A rest day does not reset it.
            </p>
            {thisWeek.sessions === 0 && (
              <p className="text-sm text-muted-foreground" data-testid="week-empty">
                Nothing yet this week — the week started {formatDate(thisWeek.weekStart)}.
              </p>
            )}

            {/*
              Lifetime figures and the 84-day map are worth keeping, but they
              are a different question and now say so.
            */}
            <details className="group pt-1" data-testid="all-time-progress">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span>All time</span>
                <span className="text-xs text-primary group-open:hidden">Show</span>
                <span className="hidden text-xs text-primary group-open:inline">Hide</span>
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    progressTiles.daysPracticed,
                    progressTiles.longestStretch,
                    progressTiles.totalSessions,
                    progressTiles.minutesPracticed,
                  ].map((tile) => (
                    <Card key={tile.testId} className="shadow-soft">
                      <CardContent className="p-4">
                        <p className="font-serif text-2xl leading-none" data-testid={tile.testId}>
                          {tile.value}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{tile.label}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                <Card className="shadow-soft">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Practice consistency — last 12 weeks
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Heatmap data={stats?.heatmap ?? []} />
                  </CardContent>
                </Card>
              </div>
            </details>
          </>
        )}
        {recentJournal.length > 0 && (
          <Link
            href="/journal"
            className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
            data-testid={`home-journal-${recentJournal[0]!.id}`}
          >
            <NotebookPen className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">
                {formatDate(recentJournal[0]!.date.slice(0, 10))}
                {recentJournal[0]!.mood ? ` · ${recentJournal[0]!.mood}` : ""}
              </span>
              <span className="block truncate text-sm">
                {recentJournal[0]!.title || recentJournal[0]!.body || "Untitled entry"}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        )}
      </section>



      {/* ── 6. The three ways in, plus breathing ─────────────────────────── */}
      <section className="space-y-3" aria-labelledby="home-discover-heading" data-testid="home-discover">
        <h2 id="home-discover-heading" className="font-serif text-xl">
          Explore
        </h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            {
              href: "/guided",
              label: "Practice now",
              blurb: "Mood sessions, quick flows and your own sequences",
              testId: "home-discover-practice",
              Icon: Play,
            },
            {
              href: "/pathways",
              label: "Follow a program",
              blurb: "7-day and multi-week programs",
              testId: "home-discover-pathways",
              Icon: RouteIcon,
            },
            {
              href: "/asanas",
              label: "Learn a pose",
              blurb: "Steps, modifications and what to avoid",
              testId: "home-discover-learn",
              Icon: BookOpen,
            },
            {
              href: "/breathing",
              label: "Breathing",
              blurb: "Box, 4-7-8, Ujjayi, and more",
              testId: "home-discover-breathing",
              Icon: Wind,
            },
          ].map(({ href, label, blurb, testId, Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
              data-testid={testId}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block truncate text-xs text-muted-foreground">{blurb}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Also:{" "}
          <Link href="/meditation" className="text-primary hover:underline" data-testid="home-discover-meditation">
            Meditation
          </Link>{" "}
          ·{" "}
          <Link href="/kids" className="text-primary hover:underline" data-testid="home-discover-kids">
            Kids
          </Link>{" "}
          ·{" "}
          <Link href="/challenges" className="text-primary hover:underline" data-testid="home-discover-challenges">
            Challenges
          </Link>{" "}
          {studioPoseDemos.size > 0 && (
            <>
              ·{" "}
              <Link href="/asanas?studio=1" className="text-primary hover:underline" data-testid="home-discover-previews">
                Pose video previews
              </Link>{" "}
            </>
          )}
          ·{" "}
          <Link href="/builder" className="text-primary hover:underline" data-testid="home-discover-builder">
            Build a sequence
          </Link>
        </p>
      </section>

      {/* ── 7. One thing to learn ────────────────────────────────────────── */}
      {learnPose ? (
        <section className="space-y-3" aria-labelledby="learn-heading">
          <h2 id="learn-heading" className="font-serif text-xl">
            One thing to learn
          </h2>
          <Link
            href={`/asanas/${learnPose.slug}`}
            className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
            data-testid="home-learn-item"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{learnPose.english}</span>
              <span className="block truncate text-xs text-muted-foreground">
                In today's practice · {learnPose.difficulty} · {learnPose.category}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </section>
      ) : (
        <section className="space-y-3" aria-labelledby="learn-heading">
          <h2 id="learn-heading" className="font-serif text-xl">
            One thing to learn
          </h2>
          <Link
            href={`/breathing?slug=${encodeURIComponent(breath.slug)}`}
            className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
            data-testid="home-learn-item"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/20 text-secondary">
              <Wind className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{breath.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {breath.pattern} · {breath.tagline}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </section>
      )}


      {/* ── 8. Where your practice is stored — one line, not a sign-up pitch ── */}
      <p
        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"
        data-testid="home-account"
      >
        {isSignedIn ? (
          <UserRound className="h-4 w-4 shrink-0" aria-hidden />
        ) : (
          <CloudDownload className="h-4 w-4 shrink-0" aria-hidden />
        )}
        <span data-testid="home-sync-status">
          {isSignedIn
            ? `Synced to your account${user?.email ? ` (${user.email})` : ""}.`
            : "Saved on this device only."}
        </span>
        <Link href="/account" className="inline-flex min-h-11 items-center text-primary hover:underline" data-testid="home-account-cta">
          {isSignedIn ? "Manage" : "Back up with a free account"}
        </Link>
      </p>
    </div>
  );
}

/** One of the three alternatives: enough to choose by, nothing more. */
function AlternativeCard({
  alt,
  onStart,
}: {
  alt: PracticeRecommendation;
  onStart: (rec: PracticeRecommendation) => void;
}) {
  const poses = alt.poses
    .map((p) => {
      const a = asanaBySlug(p.slug);
      return a ? { ...a, holdSeconds: p.holdSeconds, sides: p.sides } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x != null);
  const preflight = buildSessionPreflight({ poses });
  return (
    <Card className="flex h-full w-full flex-col border-border shadow-soft" data-testid={`home-alt-${alt.id}`}>
      <CardContent className="flex flex-1 flex-col gap-2 p-4">
        <p className="font-serif text-lg leading-tight">{alt.title}</p>
        <p className="text-xs text-muted-foreground">
          {preflight.timeLabel} · {preflight.difficulty.level} · {preflight.intensity.level}
        </p>
        {poses.length > 0 && (
          <div
            className="flex items-center gap-1.5"
            data-testid={`alt-thumbs-${alt.id}`}
            data-thumbs={`home-alt-thumbs-${alt.id}`}
            aria-hidden
          >
            {poses.slice(0, 4).map((p, i) => (
              <PoseImage
                key={`${p.slug}-${i}`}
                slug={p.slug}
                thumb
                priority={i < 2}
                breath={false}
                shadow={false}
                rounded="rounded-md"
                aspect="aspect-square"
                fit="contain"
                className="h-10 w-10 shrink-0 bg-background"
                sizes="40px"
              />
            ))}
            {poses.length > 4 && (
              <span className="text-xs tabular-nums text-muted-foreground">+{poses.length - 4}</span>
            )}
          </div>
        )}
        <p className="text-sm text-muted-foreground">{alt.reason}</p>
        {preflight.equipmentSentence && (
          <p className="text-xs text-muted-foreground">Needs {preflight.equipmentSentence}.</p>
        )}
        <Button
          size="sm"
          variant="outline"
          className="mt-auto min-h-11 w-full cursor-pointer"
          onClick={() => onStart(alt)}
          data-testid={`button-start-alt-${alt.id}`}
        >
          <Play className="mr-1.5 h-4 w-4" /> Start {preflight.timeLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
