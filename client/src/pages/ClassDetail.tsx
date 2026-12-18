import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useRoute } from "wouter";
import type { MuxPlayerRefAttributes } from "@mux/mux-player-react";
import { ArrowLeft, Captions, CheckCircle2, Clock, Lock } from "lucide-react";
import { currentChapterIndex, muxChapters, resumeFrom, type ClassPlayback, type ClassSummary } from "@shared/classLibrary";
import { Button } from "@/components/ui/button";
import { FadeIn } from "@/components/motion";
import { ClassCard } from "@/components/ClassCard";
import { AdSlot } from "@/components/ads/AdSlot";
import { ClassEndScreen } from "@/components/ClassEndScreen";
import { asanaBySlug } from "@/data/content";
import { aiTrainerLessonFor } from "@/data/aiTrainerLessons";
import { chapterSeekSeconds, poseSlugAt, seekUpdate } from "@/lib/classPoseCues";
import {
  CLASS_SEEK_SECONDS,
  CLASS_SPEEDS,
  classKeyAction,
  parseClassSpeed,
  readClassSpeed,
  watchedAfter,
  writeClassSpeed,
  type ClassSpeed,
} from "@/lib/classPlayer";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { billingCopy, billingState } from "@/lib/billingCopy";
import { BILLING_ENABLED, STRIPE_MODE } from "@/lib/publicConfig";
import { ClassProgressSaver } from "@/lib/classProgressSaver";
import { restorePoint, tokenRefreshDelayMs, tokenRefreshDue, tokenRetryDelayMs } from "@/lib/classTokenRefresh";
import {
  fetchClassPlayback,
  formatClassMinutes,
  formatTimestamp,
  levelLabel,
  refreshClassProgress,
  saveAndNoteClassProgress,
  useClassDetail,
} from "@/lib/classesApi";

/**
 * The class player. Progress is saved by `ClassProgressSaver` (every 15s,
 * on pause/end, on exit with keepalive, and complete at 90%) and the video
 * resumes from the saved position.
 *
 * Mux Player's own controls are buttons with labels and keyboard shortcuts;
 * captions on the asset are shown by default (`defaultHiddenCaptions` false).
 * Viewer analytics are off (`disableTracking`) — nothing about who watches
 * what goes to Mux Data, and CSP does not allow its beacon host anyway.
 *
 * Signed (Plus) classes arrive with 1h tokens. `useSignedPlayback` fetches
 * fresh ones before they lapse; swapping the token reloads the stream, so the
 * position and play state are restored and progress saves are paused until
 * the reload has landed (otherwise its "pause at 0:00" would rewind progress).
 */
function useSignedPlayback(slug: string, initial: ClassPlayback, onSwap: () => void) {
  const [playback, setPlayback] = useState(initial);
  const onSwapRef = useRef(onSwap);
  onSwapRef.current = onSwap;
  useEffect(() => {
    if (playback.policy !== "signed") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      const fresh = await fetchClassPlayback(slug).catch(() => null);
      inFlight = false;
      if (cancelled) return;
      if (fresh?.policy === "signed" && fresh.playbackId === playback.playbackId) {
        onSwapRef.current();
        setPlayback(fresh);
      } else {
        // Offline, or membership ended (then the next load shows the lock).
        timer = setTimeout(refresh, tokenRetryDelayMs(playback.expiresAt, Date.now()));
      }
    };
    timer = setTimeout(refresh, tokenRefreshDelayMs(playback.expiresAt, Date.now()));
    // Timers stall in a sleeping tab; catch up when it is visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible" && tokenRefreshDue(playback.expiresAt, Date.now())) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [slug, playback]);
  return playback;
}

/**
 * Tokens go on as the `playback-token` / `thumbnail-token` / `storyboard-token`
 * attributes, not the `tokens` prop: Mux Player's `tokens` setter only stores
 * the object, so a refreshed token set that way never reached the stream.
 * Attribute changes re-render the player with the new token.
 */
function signedTokenAttributes(playback: ClassPlayback): Record<string, string> {
  if (playback.policy !== "signed") return {};
  return {
    playbackToken: playback.tokens.playback,
    thumbnailToken: playback.tokens.thumbnail,
    storyboardToken: playback.tokens.storyboard,
  };
}

/** Show the pose cue again on any pointer or key activity; hide it after this long idle in fullscreen. */
const CUE_IDLE_MS = 3000;

/**
 * Mux Player (with Media Chrome, casting and its own hls.js) is ~1.1 MB of
 * script. It is fetched only when a class is actually playable for this
 * viewer — a locked Plus class, an unknown slug or a class with no video never
 * downloads it — instead of riding along with the page itself.
 */
const MuxPlayer = lazy(() => import("@/components/ClassMuxPlayer"));

function ClassVideo({ item, next, onCompleted, onPlayingChange }: {
  item: ClassSummary; next: ClassSummary | null; onCompleted: () => void; onPlayingChange: (playing: boolean) => void;
}) {
  const playerRef = useRef<MuxPlayerRefAttributes | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageId = `class-stage-${item.slug}`;
  // `?? []`: a response from a server older than chapters (mid-deploy) has none.
  const chapters = item.chapters ?? [];
  const [chapterIndex, setChapterIndex] = useState(-1);
  const [cueSlug, setCueSlug] = useState<string | null>(null);
  const [speed, setSpeed] = useState<ClassSpeed>(readClassSpeed);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const watched = useRef<{ watched: number; last: number | null }>({ watched: 0, last: null });
  const setPlayingBoth = (value: boolean) => { setPlaying(value); onPlayingChange(value); };
  const [initialStart] = useState(() => resumeFrom(item.progress));
  const [startTime, setStartTime] = useState(initialStart);
  const restoring = useRef<{ at: number; play: boolean } | null>(null);
  /**
   * Chapter clicks used to set the pose chip from the marker, then a timeupdate
   * from the old playhead put it back — Easy Seat flashing over a Cow frame
   * that had not moved. Hold the requested time until the playhead arrives.
   */
  const pendingSeek = useRef<{ at: number; from: number; tries: number } | null>(null);
  const playback = useSignedPlayback(item.slug, item.playback!, () => {
    const point = restorePoint(playerRef.current);
    restoring.current = point;
    setStartTime(point.at);
  });
  const saverRef = useRef<ClassProgressSaver | null>(null);
  if (!saverRef.current) {
    saverRef.current = new ClassProgressSaver(
      (body, options) => saveAndNoteClassProgress(item, body, options),
      Date.now,
      !!item.progress?.completed,
    );
  }
  const saver = saverRef.current;
  const reportedComplete = useRef(!!item.progress?.completed);

  const position = () => {
    const el = playerRef.current;
    return { current: el?.currentTime ?? 0, duration: el && Number.isFinite(el.duration) ? el.duration : undefined };
  };
  const afterSave = () => {
    if (saver.isCompleted && !reportedComplete.current) {
      reportedComplete.current = true;
      onCompleted();
    }
  };

  /** Apply speed and chapters to the media; re-run after any (re)load. */
  const applyToMedia = () => {
    const el = playerRef.current;
    if (!el) return;
    el.playbackRate = speed;
    if (chapters.length && typeof (el as unknown as { addChapters?: unknown }).addChapters === "function") {
      try {
        (el as unknown as { addChapters: (c: unknown[]) => void }).addChapters(
          muxChapters(chapters, Number.isFinite(el.duration) ? el.duration : undefined));
      } catch { /* chapters on the timeline are a nicety; the list below still works */ }
    }
  };

  const chooseSpeed = (value: ClassSpeed) => {
    setSpeed(value);
    writeClassSpeed(value);
    if (playerRef.current) playerRef.current.playbackRate = value;
  };

  const applySeek = (el: MuxPlayerRefAttributes, seconds: number) => {
    const target = Math.max(0, seconds);
    el.currentTime = target;
    // Mux Player's currentTime setter no-ops when `.media` is missing, and
    // the underlying element is what hls.js actually seeks. The video node
    // also lives in the shadow root once the player has upgraded.
    const host = el as unknown as {
      media?: { currentTime?: number; nativeEl?: { currentTime?: number } };
      shadowRoot?: ShadowRoot | null;
    };
    const media = host.media;
    if (media && typeof media.currentTime === "number") media.currentTime = target;
    if (media?.nativeEl && typeof media.nativeEl.currentTime === "number") {
      media.nativeEl.currentTime = target;
    }
    const video = host.shadowRoot?.querySelector("video");
    if (video) video.currentTime = target;
  };

  const seekTo = (seconds: number) => {
    const el = playerRef.current;
    if (!el) return;
    const target = Math.max(0, seconds);
    const from = Number.isFinite(el.currentTime) ? el.currentTime : 0;
    pendingSeek.current = { at: target, from, tries: 0 };
    applySeek(el, target);
    setChapterIndex(currentChapterIndex(chapters, target));
    // Paint the chapter's pose immediately. A timeupdate still inside the
    // previous dissolve must not flash Easy Seat while the Cow frame stays.
    setCueSlug(poseSlugAt(item.slug, chapters, target));
    // One frame later, in case the first assignment landed before media existed.
    requestAnimationFrame(() => {
      if (pendingSeek.current?.at === target && playerRef.current) applySeek(playerRef.current, target);
    });
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void stageRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  /**
   * Captions state for the page's own toggle. `null` until the video's tracks
   * are known, so the page never claims "no captions" about a video it has
   * not loaded yet.
   */
  const [captions, setCaptions] = useState<{ available: boolean; showing: boolean } | null>(null);
  const trackList = (): TextTrackList | undefined => {
    const el = playerRef.current as unknown as { textTracks?: TextTrackList; media?: { textTracks?: TextTrackList } } | null;
    return el?.textTracks ?? el?.media?.textTracks;
  };
  const captionTracks = () => Array.from(trackList() ?? []).filter((t) => t.kind === "subtitles" || t.kind === "captions");
  const syncCaptions = () => {
    const tracks = captionTracks();
    setCaptions({ available: tracks.length > 0, showing: tracks.some((t) => t.mode === "showing") });
  };
  const unbindTracks = useRef<(() => void) | null>(null);
  /** Follow the track list: HLS subtitle tracks arrive after the manifest, and the player's own menu changes them too. */
  const bindTracks = () => {
    unbindTracks.current?.();
    unbindTracks.current = null;
    const tracks = trackList();
    if (!tracks?.addEventListener) return;
    const events = ["addtrack", "removetrack", "change"] as const;
    events.forEach((type) => tracks.addEventListener(type, syncCaptions));
    unbindTracks.current = () => events.forEach((type) => tracks.removeEventListener(type, syncCaptions));
  };
  useEffect(() => () => unbindTracks.current?.(), []);

  const toggleCaptions = () => {
    const tracks = captionTracks();
    if (!tracks.length) return;
    const showing = tracks.some((t) => t.mode === "showing");
    // Off hides every caption track; on shows the first (the class's own language).
    tracks.forEach((track, index) => { track.mode = !showing && index === 0 ? "showing" : "hidden"; });
    syncCaptions();
  };

  // Page-level shortcuts (the player handles the same keys itself when focused).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (ended) return;
      const action = classKeyAction({ ...event, key: event.key, target: event.target as HTMLElement | null });
      const el = playerRef.current;
      if (!action || !el) return;
      event.preventDefault();
      setIdle(false);
      if (action === "toggle") { if (el.paused) void el.play()?.catch(() => undefined); else el.pause(); }
      else if (action === "back") seekTo((el.currentTime ?? 0) - CLASS_SEEK_SECONDS);
      else if (action === "forward") seekTo((el.currentTime ?? 0) + CLASS_SEEK_SECONDS);
      else if (action === "fullscreen") toggleFullscreen();
      else if (action === "captions") toggleCaptions();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Fullscreen applies to the stage (player + pose cue), so the cue goes with it.
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // In fullscreen, the cue hides after a few idle seconds and returns on activity.
  useEffect(() => {
    if (!fullscreen || !playing) { setIdle(false); return; }
    let timer = setTimeout(() => setIdle(true), CUE_IDLE_MS);
    const wake = () => { setIdle(false); clearTimeout(timer); timer = setTimeout(() => setIdle(true), CUE_IDLE_MS); };
    const stage = stageRef.current;
    stage?.addEventListener("pointermove", wake);
    stage?.addEventListener("touchstart", wake);
    return () => { clearTimeout(timer); stage?.removeEventListener("pointermove", wake); stage?.removeEventListener("touchstart", wake); };
  }, [fullscreen, playing]);

  const cuePose = cueSlug ? asanaBySlug(cueSlug) : undefined;
  const aiLesson = cuePose ? aiTrainerLessonFor(cuePose.slug) : undefined;
  const showCue = playing && !!cuePose && !(fullscreen && idle);

  // Exit: route change (unmount), tab hidden, or page unload.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") saver.flush(); };
    const onPageHide = () => saver.flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      saver.flush();
      refreshClassProgress();
    };
  }, [saver]);

  if (ended) {
    return (
      <ClassEndScreen
        item={item}
        next={next}
        watchedSeconds={watched.current.watched}
        onWatchAgain={() => {
          watched.current = { watched: 0, last: null };
          setStartTime(0);
          setEnded(false);
          setChapterIndex(-1);
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div ref={stageRef} id={stageId} className="relative overflow-hidden rounded-xl bg-black" data-testid="class-player">
        {showCue && aiLesson && (
          <video
            key={`${aiLesson.slug}-${cueSlug}`}
            src={aiLesson.mp4}
            poster={aiLesson.poster}
            className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[calc(100%-3.25rem)] w-full bg-card object-cover object-center"
            muted
            playsInline
            autoPlay
            loop
            data-testid="class-ai-trainer"
            aria-label={`${aiLesson.english} AI trainer preview`}
          />
        )}
        {/* Same 16:9 box as the player, so nothing shifts when it arrives. */}
        <Suspense fallback={<div className="aspect-video w-full" aria-busy="true" data-testid="class-player-loading" />}>
        <MuxPlayer
          ref={(el) => { playerRef.current = el; }}
          // Chromecast and AirPlay are Mux Player's own: its buttons show only
          // once a device is found (Media Chrome hides them while unavailable).
          // Nothing extra carries the token to the TV: Mux sets `cast-src` to
          // the stream URL built from the same `playbackToken` attribute below,
          // so a refreshed token reaches the next cast too. CSP allows the
          // Cast SDK's gstatic.com paths (CAST_SDK_SCRIPT_SOURCES).
          playbackId={playback.playbackId}
          {...signedTokenAttributes(playback)}
          streamType="on-demand"
          startTime={startTime}
          title={item.title}
          metadata={{ video_title: item.title }}
          disableTracking
          defaultHiddenCaptions={false}
          fullscreenElement={stageId}
          forwardSeekOffset={CLASS_SEEK_SECONDS}
          backwardSeekOffset={CLASS_SEEK_SECONDS}
          playbackRates={[...CLASS_SPEEDS]}
          {...(typeof item.thumbnailTimeSec === "number" ? { thumbnailTime: item.thumbnailTimeSec } : {})}
          accentColor="hsl(var(--primary))"
          style={{ aspectRatio: "16 / 9", width: "100%", display: "block" }}
          onLoadedMetadata={() => {
            applyToMedia();
            bindTracks();
            syncCaptions();
            const point = restoring.current;
            const el = playerRef.current;
            if (!point || !el) return;
            restoring.current = null;
            if (Math.abs((el.currentTime ?? 0) - point.at) > 1) el.currentTime = point.at;
            if (point.play) void el.play()?.catch(() => undefined);
          }}
          onPlay={() => setPlayingBoth(true)}
          onRateChange={() => {
            // The player's own speed menu: keep the buttons and the saved choice in step.
            const rate = playerRef.current?.playbackRate;
            const parsed = parseClassSpeed(String(rate));
            if (rate === parsed && parsed !== speed) { setSpeed(parsed); writeClassSpeed(parsed); }
          }}
          onSeeked={() => {
            const pending = pendingSeek.current;
            const p = position();
            if (!pending || seekUpdate(pending, p.current) !== "landed") return;
            pendingSeek.current = null;
            setChapterIndex(currentChapterIndex(chapters, p.current));
            setCueSlug(poseSlugAt(item.slug, chapters, p.current));
          }}
          onTimeUpdate={() => {
            if (restoring.current) return;
            const p = position();
            const pending = pendingSeek.current;
            const update = seekUpdate(pending, p.current);
            if (update === "hold" && pending && pending.tries < 8) {
              pending.tries += 1;
              const el = playerRef.current;
              if (el) applySeek(el, pending.at);
              return;
            }
            if (update === "hold" && pending) {
              // Gave up retrying. Keep the chapter pose set in seekTo so the
              // chip does not snap back to wherever the playhead was.
              pendingSeek.current = null;
              return;
            }
            if (pending) pendingSeek.current = null;
            watched.current = watchedAfter(watched.current, p.current);
            const index = currentChapterIndex(chapters, p.current);
            if (index !== chapterIndex) setChapterIndex(index);
            const slug = poseSlugAt(item.slug, chapters, p.current);
            if (slug !== cueSlug) setCueSlug(slug);
            saver.tick(p.current, p.duration);
            afterSave();
          }}
          onPause={() => { setPlayingBoth(false); if (restoring.current) return; const p = position(); saver.pause(p.current, p.duration); afterSave(); }}
          onEnded={() => {
            setPlayingBoth(false);
            if (restoring.current) return;
            saver.end(position().duration);
            afterSave();
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
            setEnded(true);
          }}
          data-testid="class-mux-player"
        />
        </Suspense>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        {showCue && cuePose && (
          <a
            href={`/asanas/${cuePose.slug}`}
            target="_blank"
            rel="noopener"
            className="inline-flex max-w-full items-center truncate rounded-full bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Current pose: ${cuePose.english} (opens the pose page in a new tab)`}
            data-testid="class-pose-cue"
          >
            {cuePose.english}
          </a>
        )}
        <p data-testid="class-player-resume" data-start={initialStart} data-policy={playback.policy}>
          {initialStart > 0 ? `Resuming from ${formatTimestamp(initialStart)}.` : "Starting from the beginning."}
          {initialStart > 0 && (
            <button
              type="button"
              className="ml-2 min-h-11 cursor-pointer font-medium text-foreground underline underline-offset-2"
              onClick={() => { if (playerRef.current) playerRef.current.currentTime = 0; }}
              data-testid="class-player-restart"
            >
              Start over
            </button>
          )}
        </p>
        <p id="class-player-keys">Keyboard: Space plays or pauses, ← and → skip 10 seconds, C toggles captions, F goes full screen.</p>
      </div>

      {/* A captions control of the page's own: Mux Player only shows its
          captions button once a track exists, and says nothing when there is
          none — so a viewer who needs captions could not tell "off" from
          "this video has none". Always visible, reachable with Tab, and the
          "C" shortcut does the same thing. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          type="button"
          size="sm"
          variant={captions?.showing ? "default" : "outline"}
          aria-pressed={captions?.showing ?? false}
          disabled={!captions?.available}
          className="min-h-11 gap-1.5"
          onClick={toggleCaptions}
          data-testid="class-captions-toggle"
        >
          <Captions className="h-4 w-4" aria-hidden />
          Captions
        </Button>
        {captions && !captions.available && (
          <p className="text-sm text-muted-foreground" data-testid="class-captions-none">This video has no captions.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Playback speed" data-testid="class-speed">
        <span className="text-sm font-medium">Speed</span>
        {CLASS_SPEEDS.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={speed === value ? "default" : "outline"}
            aria-pressed={speed === value}
            className="min-h-11 min-w-14"
            onClick={() => chooseSpeed(value)}
            data-testid={`class-speed-${value}`}
          >
            {value}×
          </Button>
        ))}
      </div>

      {chapters.length > 0 && (
        <nav aria-label="Chapters" data-testid="class-chapters">
          <h2 className="mb-2 font-serif text-lg font-semibold">Chapters</h2>
          <ol className="divide-y divide-border rounded-xl border border-card-border bg-card">
            {chapters.map((c, i) => {
              const pose = c.poseSlug ? asanaBySlug(c.poseSlug) : undefined;
              const current = i === chapterIndex;
              return (
                <li key={`${c.startSec}-${i}`}>
                  <button
                    type="button"
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${current ? "bg-primary/10 font-medium" : ""}`}
                    aria-current={current ? "true" : undefined}
                    aria-label={`${c.title}, at ${formatTimestamp(c.startSec)}${pose ? `, ${pose.english}` : ""}${current ? " (playing now)" : ""}`}
                    onClick={() => {
                      seekTo(chapterSeekSeconds(item.slug, chapters, i));
                      if (playerRef.current?.paused) void playerRef.current.play()?.catch(() => undefined);
                    }}
                    data-testid={`class-chapter-${i}`}
                    data-current={current ? "true" : "false"}
                  >
                    <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{formatTimestamp(c.startSec)}</span>
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    {pose && <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{pose.english}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </div>
  );
}

function LockedClass({ item }: { item: ClassSummary }) {
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const billing = billingCopy(billingState(BILLING_ENABLED, STRIPE_MODE));
  return (
    <div className="space-y-4 rounded-xl border border-card-border bg-card p-6 text-center shadow-soft" data-testid="class-player-locked">
      {item.thumbnailUrl && !thumbnailFailed && (
        <div className="relative mx-auto aspect-video w-full max-w-md overflow-hidden rounded-lg bg-muted">
          <img src={item.thumbnailUrl} alt="" width={640} height={360} loading="lazy" onError={() => setThumbnailFailed(true)} className="absolute inset-0 h-full w-full object-contain" />
        </div>
      )}
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Lock className="h-6 w-6" aria-hidden />
      </div>
      <h2 className="font-serif text-xl font-semibold">This is a Sadhana Plus class</h2>
      <p className="text-muted-foreground">
        {billing.subscribeEnabled
          ? "Plus members can watch every class. Free classes stay free."
          : "Purchasing Plus is unavailable right now, so this class stays locked. Free classes stay free."}
      </p>
      <Button asChild className="min-h-11">
        <Link href="/plus" data-testid="class-player-unlock">{billing.gateCta}</Link>
      </Button>
    </div>
  );
}

/** Keyed by slug so moving to "Next class" starts with fresh player state. */
export default function ClassDetailRoute() {
  const [, params] = useRoute("/classes/:slug");
  const slug = params?.slug ?? "";
  return <ClassDetail key={slug} slug={slug} />;
}

function ClassVideoSection({ item, next, onCompleted, onPlayingChange }: {
  item: ClassSummary; next: ClassSummary | null; onCompleted: () => void; onPlayingChange: (playing: boolean) => void;
}) {
  if (item.locked) return <LockedClass item={item} />;
  if (item.noApprovedVideo) {
    return (
      <div className="rounded-xl border border-card-border bg-card p-6" role="status" data-testid="class-player-no-approved-video">
        <p className="font-medium text-foreground">No approved class video is available yet.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          The length and level above describe the planned class.
        </p>
      </div>
    );
  }
  if (!item.playback) {
    return (
      <p className="rounded-xl border border-card-border bg-card p-6 text-muted-foreground" data-testid="class-player-unavailable">
        This class&apos;s video isn&apos;t available yet. Please check back soon.
      </p>
    );
  }
  return <ClassVideo item={item} next={next} onCompleted={onCompleted} onPlayingChange={onPlayingChange} />;
}

function ClassDetail({ slug }: { slug: string }) {
  const detail = useClassDetail(slug);
  const item = detail.data?.class;
  const next = detail.data?.next ?? null;
  const [completed, setCompleted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const startedLogged = useRef(false);
  const completedLogged = useRef(false);
  useDocumentTitle(item ? `${item.title} · Sadhana` : "Class · Sadhana");

  const notFound = detail.isError && /^404:/.test(detail.error instanceof Error ? detail.error.message : "");
  const isDone = completed || !!item?.progress?.completed;

  const notePlaying = (value: boolean) => {
    setPlaying(value);
    if (value && item && !startedLogged.current) {
      startedLogged.current = true;
      void import("@/lib/productAnalytics")
        .then(({ captureProduct }) =>
          captureProduct("class_started", {
            slug: item.slug,
            tier: item.tier,
            minutes: item.durationMinutes,
          }),
        )
        .catch(() => undefined);
    }
  };

  const noteCompleted = () => {
    setCompleted(true);
    if (item && !completedLogged.current) {
      completedLogged.current = true;
      void import("@/lib/productAnalytics")
        .then(({ captureProduct }) =>
          captureProduct("class_completed", {
            slug: item.slug,
            tier: item.tier,
            minutes: item.durationMinutes,
          }),
        )
        .catch(() => undefined);
    }
  };

  return (
    <FadeIn className="mx-auto max-w-4xl space-y-6 py-2">
      <Link href="/classes" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-2 hover:underline" data-testid="class-player-back">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All classes
      </Link>

      {detail.isLoading && <p className="text-muted-foreground" role="status">Loading class…</p>}

      {notFound && (
        <div className="space-y-2" data-testid="class-player-not-found">
          <h1 className="font-serif text-2xl font-semibold">Class not found</h1>
          <p className="text-muted-foreground">It may have been moved or unpublished.</p>
        </div>
      )}

      {detail.isError && !notFound && (
        <div className="space-y-2" role="alert">
          <p>This class couldn&apos;t load. Check your connection and try again.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void detail.refetch()}>Try again</Button>
        </div>
      )}

      {item && (
        <>
          <header className="space-y-2">
            <h1 className="font-serif text-3xl font-semibold tracking-tight">{item.title}</h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" aria-hidden />{formatClassMinutes(item.durationMinutes)}</span>
              <span aria-hidden>·</span>
              <span>{levelLabel(item.level)}</span>
              <span aria-hidden>·</span>
              <span>{item.instructorName}</span>
              {item.tier === "plus" && (<><span aria-hidden>·</span><span>Sadhana Plus</span></>)}
            </p>
          </header>

          <section aria-label={`${item.title} video`} aria-describedby={item.locked ? undefined : "class-player-keys"}>
            <ClassVideoSection item={item} next={next} onCompleted={noteCompleted} onPlayingChange={notePlaying} />
          </section>

          {isDone && (
            <p className="inline-flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium" role="status" data-testid="class-player-complete">
              <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> Class complete
            </p>
          )}

          <section className="space-y-3" aria-labelledby="class-about">
            <h2 id="class-about" className="font-serif text-xl font-semibold">About this class</h2>
            <p className="text-muted-foreground" data-testid="class-player-description">{item.description}</p>
            {item.focusTags.length > 0 && (
              <div>
                <h3 className="sr-only">Focus</h3>
                <ul className="flex flex-wrap gap-2" aria-label="Focus" data-testid="class-player-focus">
                  {item.focusTags.map((tag) => (
                    <li key={tag} className="rounded-full border border-border px-3 py-1 text-sm capitalize">{tag}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Below the player and description, free classes only, and never while
              the video plays: it unmounts on play and returns on pause or end. */}
          {item.tier === "free" && !playing && <AdSlot placement="classDetail" />}

          {next && (
            <section className="space-y-3" aria-labelledby="class-next" data-testid="class-player-next">
              <h2 id="class-next" className="font-serif text-xl font-semibold">Next class</h2>
              <div className="max-w-sm"><ClassCard item={next} testIdPrefix="class-next" /></div>
            </section>
          )}
        </>
      )}
    </FadeIn>
  );
}
