import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import type { Asana, Mood } from "@/data/content";
import type { InstructionMode } from "@/lib/guidedDuration";
import { loadCatalog, peekCatalog } from "@/lib/catalogRegistry";
import { routeReadsQueue } from "@/lib/shellRoutes";
import {
  loadPersistedPractice,
  savePersistedPractice,
  clearPersistedPractice,
  type PersistedPractice,
  type PersistedProgress,
} from "@/lib/practicePersist";
import { loadOfflinePractice } from "@/lib/offlinePack";
import {
  adaptPoseSlugsForRestrictions,
  loadCareRegions,
  saveCareRegions,
} from "@/lib/restrictionAdaptations";

// A queued pose is an Asana plus optional per-session details that don't live
// on the base Asana (e.g. whether the pose is held on each side). Guided mode
// reads `sides` to decide whether to re-narrate for the second side.
export type QueuedAsana = Asana & {
  sides?: "once" | "each";
};

// Metadata describing the current queued session — used for journaling tags,
// mood check-ins, and milestone attribution (v3.4).
export type SessionMeta = {
  /**
   * A name only — e.g. "I'm tense", "Front Splits — Week 2". Never bake a
   * duration in here: labels used to read "5 min · I'm tense" and ended up as
   * the journal title, so the journal claimed 5 minutes while the stats counted
   * the 1 minute actually practiced. Planned time goes in `plannedMinutes`.
   */
  label: string | null;
  pathwaySlug: string | null;
  breathSlug?: string | null; // optional suggested breath technique
  /** Minutes the session is designed to take. Displayed, never summed. */
  plannedMinutes?: number | null;
  /**
   * A mood already collected upstream (the Trainer asks about body and energy
   * before it composes; Home mood sessions map "I'm tired" onto this enum).
   * Set this and the guided player skips its own pre-mood modal.
   */
  preMood?: Mood | null;
  /** Pose slug for an illustrated intro clip on the guided start screen. */
  introPoseSlug?: string | null;
  /** Body regions asking for care — used to revalidate replacements mid-session. */
  careRegions?: string[] | null;
  /**
   * The level chosen on a pose page, when this practice is that one pose. The
   * player needs it so the props, cues and tips match the page the
   * practitioner just came from. Composed sessions leave it unset.
   */
  poseLevel?: "beginner" | "intermediate" | "advanced" | null;
  /**
   * A teaching mode chosen for THIS practice, overriding the voice preference.
   *
   * Set only when the practitioner explicitly picked it — for example, taking
   * a "practice this in 5 minutes with captions instead of voice" offer when
   * narration is what pushed the session over the length they asked for.
   */
  instructionMode?: InstructionMode | null;
};

type PracticeContextType = {
  todays: QueuedAsana[];
  meta: SessionMeta;
  add: (a: Asana) => void;
  remove: (slug: string) => void;
  clear: () => void;
  setMeta: (m: Partial<SessionMeta>) => void;
  /** Replace the whole queue at once, optionally with hold + sides overrides + meta. */
  loadSession: (
    poses: Array<{ asana: Asana; holdSeconds?: number; sides?: "once" | "each" }>,
    meta?: Partial<SessionMeta>,
  ) => void;
  /** Snapshot guided/practice progress so a refresh can resume. */
  saveProgress: (progress: PersistedProgress | null) => void;
  /** Latest in-progress snapshot (also hydrated from sessionStorage on boot). */
  progress: PersistedProgress | null;
  /** One-shot flag: true until Practice/Guided consumes a restored snapshot. */
  needsRestore: boolean;
  consumeRestoredProgress: () => void;
  /**
   * True while a saved queue is waiting on the pose catalog. Session routes
   * hold their first paint so a Plus pose cannot render before the lookup.
   */
  queuePending: boolean;
};

const DEFAULT_META: SessionMeta = {
  label: null,
  pathwaySlug: null,
  breathSlug: null,
  plannedMinutes: null,
  preMood: null,
  introPoseSlug: null,
  careRegions: null,
  instructionMode: null,
  poseLevel: null,
};

function queueFromSaved(
  saved: PersistedPractice,
  lookup: (slug: string) => Asana | undefined,
): {
  todays: QueuedAsana[];
  meta: SessionMeta;
  progress: PersistedProgress | null;
} {
  const todays: QueuedAsana[] = [];
  for (const p of saved.poses) {
    const asana = lookup(p.slug);
    if (!asana) continue;
    todays.push({
      ...asana,
      ...(p.holdSeconds != null ? { holdSeconds: p.holdSeconds } : {}),
      ...(p.sides ? { sides: p.sides } : {}),
    });
  }
  return {
    todays,
    meta: { ...DEFAULT_META, ...(saved.meta ?? {}) },
    progress: saved.progress ?? null,
  };
}

function hydrateFromStorage(): {
  todays: QueuedAsana[];
  meta: SessionMeta;
  progress: PersistedProgress | null;
  queuePending: boolean;
} {
  const saved = loadPersistedPractice();
  if (!saved || saved.poses.length === 0) {
    return { todays: [], meta: DEFAULT_META, progress: null, queuePending: false };
  }
  const lookup = peekCatalog()?.asanaBySlug;
  if (!lookup) {
    return { todays: [], meta: DEFAULT_META, progress: null, queuePending: true };
  }
  return { ...queueFromSaved(saved, lookup), queuePending: false };
}

const PracticeContext = createContext<PracticeContextType | null>(null);

export function PracticeProvider({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const initial = hydrateFromStorage();
  const [todays, setTodays] = useState<QueuedAsana[]>(initial.todays);
  const [meta, setMetaState] = useState<SessionMeta>(initial.meta);
  const [progress, setProgress] = useState<PersistedProgress | null>(initial.progress);
  const [needsRestore, setNeedsRestore] = useState(!!initial.progress?.started);
  const [queuePending, setQueuePending] = useState(initial.queuePending);

  // A practice saved for offline lives in localStorage. Use it only when this
  // tab has no queue and the browser says it is offline, so an old snapshot
  // does not replace today's practice on a normal visit.
  useEffect(() => {
    if (todays.length > 0 || queuePending) return;
    if (typeof navigator !== "undefined" && navigator.onLine) return;
    const snap = loadOfflinePractice();
    if (!snap) return;
    let live = true;
    void loadCatalog().then(({ asanaBySlug }) => {
      if (!live) return;
      const next = queueFromSaved(snap, asanaBySlug);
      if (next.todays.length === 0) return;
      setTodays(next.todays);
      setMetaState(next.meta);
    });
    return () => {
      live = false;
    };
  }, [todays.length, queuePending]);

  // The catalog is not part of the shell. Resolve a saved queue only on a
  // route that shows it, and don't wipe sessionStorage while that is in flight.
  useEffect(() => {
    if (!queuePending || !routeReadsQueue(location)) return;
    let live = true;
    void loadCatalog().then(({ asanaBySlug }) => {
      if (!live) return;
      const saved = loadPersistedPractice();
      if (!saved?.poses.length) {
        setQueuePending(false);
        return;
      }
      const next = queueFromSaved(saved, asanaBySlug);
      setTodays(next.todays);
      setMetaState(next.meta);
      setProgress(next.progress);
      setNeedsRestore(!!next.progress?.started);
      setQueuePending(false);
    });
    return () => {
      live = false;
    };
  }, [queuePending, location]);

  // Persist queue whenever it changes.
  useEffect(() => {
    if (queuePending) return;
    if (todays.length === 0) {
      clearPersistedPractice();
      return;
    }
    const saved = loadPersistedPractice();
    savePersistedPractice({
      poses: todays.map((a) => ({
        slug: a.slug,
        holdSeconds: a.holdSeconds,
        sides: a.sides,
      })),
      meta,
      progress: saved?.progress ?? null,
    });
  }, [todays, meta, queuePending]);

  const add = (a: Asana) => {
    // A pose held "each side" has to carry that into the queue, or the player
    // teaches one leg and moves on.
    const queued: QueuedAsana = /each side/i.test(a.hold ?? "") ? { ...a, sides: "each" } : a;
    setTodays((prev) => (prev.find((x) => x.slug === a.slug) ? prev : [...prev, queued]));
  };
  const remove = (slug: string) => setTodays((prev) => prev.filter((x) => x.slug !== slug));
  const clear = () => {
    setQueuePending(false);
    setTodays([]);
    setMetaState(DEFAULT_META);
    setProgress(null);
    setNeedsRestore(false);
    clearPersistedPractice();
  };
  const setMeta = (m: Partial<SessionMeta>) => setMetaState((prev) => ({ ...prev, ...m }));

  const loadSession: PracticeContextType["loadSession"] = (poses, m) => {
    const asanaBySlug = peekCatalog()?.asanaBySlug;
    if (!asanaBySlug) {
      void loadCatalog().then(() => loadSession(poses, m));
      return;
    }
    setQueuePending(false);
    const careRegions = m?.careRegions ?? loadCareRegions();
    if (careRegions.length > 0) saveCareRegions(careRegions);

    const adapted = adaptPoseSlugsForRestrictions(
      poses.map((p) => p.asana.slug),
      careRegions,
    );
    const bySlug = new Map(poses.map((p) => [p.asana.slug, p]));
    const nextPoses = adapted.map((slug) => {
      const original = bySlug.get(slug);
      if (original) return original;
      const asana = asanaBySlug(slug);
      if (!asana) return null;
      // Keep hold/sides from the pose we replaced when possible.
      const replaced = poses.find((p) =>
        adaptPoseSlugsForRestrictions([p.asana.slug], careRegions)[0] === slug,
      );
      return {
        asana,
        holdSeconds: replaced?.holdSeconds ?? asana.holdSeconds,
        sides: replaced?.sides,
      };
    }).filter((p): p is NonNullable<typeof p> => p != null);

    const queue = nextPoses.length > 0 ? nextPoses : poses;

    setTodays(
      queue.map(({ asana, holdSeconds, sides }) => ({
        ...asana,
        ...(holdSeconds != null ? { holdSeconds } : {}),
        ...(sides ? { sides } : {}),
      })),
    );
    setMetaState({ ...DEFAULT_META, ...(m ?? {}), careRegions: careRegions.length ? careRegions : null });
    setProgress(null);
    setNeedsRestore(false);
    // Clear stale progress when loading a new session.
    savePersistedPractice({
      poses: queue.map(({ asana, holdSeconds, sides }) => ({
        slug: asana.slug,
        holdSeconds,
        sides,
      })),
      meta: { ...DEFAULT_META, ...(m ?? {}), careRegions: careRegions.length ? careRegions : null },
      progress: null,
    });
  };

  const saveProgress = useCallback((next: PersistedProgress | null) => {
    setProgress(next);
    const saved = loadPersistedPractice();
    if (!saved || saved.poses.length === 0) return;
    savePersistedPractice({ ...saved, progress: next });
  }, []);

  const consumeRestoredProgress = useCallback(() => {
    setNeedsRestore(false);
  }, []);

  return (
    <PracticeContext.Provider
      value={{
        todays,
        meta,
        add,
        remove,
        clear,
        setMeta,
        loadSession,
        saveProgress,
        progress,
        needsRestore,
        consumeRestoredProgress,
        queuePending,
      }}
    >
      {children}
    </PracticeContext.Provider>
  );
}

export function usePractice() {
  const ctx = useContext(PracticeContext);
  if (!ctx) throw new Error("usePractice must be used within PracticeProvider");
  return ctx;
}
