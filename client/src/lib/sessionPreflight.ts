/**
 * Everything a practitioner should be able to read before pressing Begin.
 *
 * The complaint this answers: "I'm tired" opened straight into a queue whose
 * first pose asks for a bolster and whose third asks for a chair — both
 * discovered mid-practice, lying on the floor. A preflight is not a marketing
 * screen; it is the list of things that are true about the queue you are about
 * to run, derived from that queue and nothing else.
 *
 * Every field here is computed from the catalog entries in the session. None of
 * it is authored per session, so it cannot drift from what the player does.
 */
import type { Asana } from "@/data/content";
import {
  guidedSessionSeconds,
  guidedTimeLabel,
  instructionModeDescription,
  INSTRUCTION_MODE_LABEL,
  type GuidedTimedPose,
  type InstructionMode,
} from "@/lib/guidedDuration";
import { evaluateSessionFit, type SessionFit } from "@/lib/sessionFit";
import {
  equipmentFreeSwapFor,
  equipmentNouns,
  equipmentSentence,
  sessionEquipment,
  type SessionEquipment,
} from "@/lib/sessionEquipment";
import { poseDemoAvailability } from "@/data/poseDemoAvailability";
import { isFullSequencePose } from "@/data/liveActionPoseMedia";
import { poseImageCaveat } from "@/data/poseImageAccuracy";
import { poseLevelGuide } from "@/data/poseLevelGuides";
import { variationVisualMismatchFor, type VariationLevel } from "@/lib/poseLesson";
import { isFloorFree, swapPreservesConstraints } from "@/data/floorAccess";

export type PreflightPose = Asana & { sides?: "once" | "each"; holdSeconds: number };

export type SessionDifficulty = {
  /** Hardest level in the queue — the level the session actually demands. */
  level: "Beginner" | "Intermediate" | "Advanced";
  /** How many poses sit at that level. */
  atLevel: number;
  total: number;
};

export type SessionIntensity = {
  level: "Gentle" | "Moderate" | "Strong";
  /** One sentence naming why, in the practitioner's terms. */
  reason: string;
};

export type SessionModification = {
  slug: string;
  english: string;
  /** The catalog's own modification line — never rewritten here. */
  text: string;
};

export type EquipmentAlternative = {
  slug: string;
  english: string;
  swapToSlug: string;
  note: string;
};

export type SessionPreflight = {
  poseCount: number;
  totalSeconds: number;
  timeLabel: string;
  minutes: number;
  mode: InstructionMode;
  modeLabel: string;
  modeDescription: string;
  difficulty: SessionDifficulty;
  intensity: SessionIntensity;
  equipment: SessionEquipment;
  equipmentSentence: string;
  optionalEquipmentSentence: string;
  /** Swaps that remove a prop requirement, where a reviewed pair exists. */
  equipmentAlternatives: EquipmentAlternative[];
  modifications: SessionModification[];
  /** True when at least one pose has no reviewed movement demonstration. */
  usesStaticReference: boolean;
  /** True when every pose in the queue plays a labelled live-action preview. */
  usesLiveActionPreview: boolean;
  /**
   * Poses whose illustration does not match their own instructions, with the
   * difference spelled out. Surfaced before the practice so nobody copies a
   * picture that disagrees with the words.
   */
  imageCaveats: Array<{ slug: string; english: string; caveat: string }>;
  /** Present only when a requested length could not be honoured. */
  fit: SessionFit | null;
};

const LEVEL_ORDER = { Beginner: 0, Intermediate: 1, Advanced: 2 } as const;

/**
 * How much effort a family of shapes asks for, before difficulty and hold.
 *
 * A first pass counted "half the poses are Standing" as Strong, which called
 * the warm-up — a minute of Cat/Cow, twenty seconds of Bird Dog and a Low
 * Lunge — a strong practice. Effort is not a headcount: a thirty-second
 * standing shape at Beginner is not a two-minute Advanced inversion.
 */
const CATEGORY_EFFORT: Record<string, number> = {
  Restorative: 0,
  "Supine/Prone": 0.4,
  Seated: 0.6,
  "Forward Bends": 0.9,
  "Hip Openers": 1,
  Standing: 1.4,
  Backbends: 1.5,
  Core: 2,
  // Down Dog and Legs-on-a-Chair share this family. It is not a handstand
  // scale — the catalog has no arm-balance category of its own.
  Inversions: 1.8,
};

const DIFFICULTY_EFFORT: Record<string, number> = {
  Beginner: 0,
  Intermediate: 0.4,
  Advanced: 0.9,
};

export function sessionDifficulty(
  poses: Asana[],
  level?: VariationLevel | null,
): SessionDifficulty {
  // One pose at a chosen level is that level, whatever the catalog files it as.
  if (level) {
    const label = level === "beginner" ? "Beginner" : level === "advanced" ? "Advanced" : "Intermediate";
    return { level: label, atLevel: poses.length, total: poses.length };
  }
  let hardest: SessionDifficulty["level"] = "Beginner";
  for (const p of poses) {
    if (LEVEL_ORDER[p.difficulty] > LEVEL_ORDER[hardest]) hardest = p.difficulty;
  }
  return {
    level: hardest,
    atLevel: poses.filter((p) => p.difficulty === hardest).length,
    total: poses.length,
  };
}

/**
 * Intensity is about effort, not skill: a session of Beginner standing poses
 * asks more of the body than a session of Beginner restorative shapes, and the
 * difficulty badge alone cannot say so.
 *
 * Each pose scores for its family plus its difficulty, and the scores are
 * weighted by how long you actually spend there — a two-minute Warrior II
 * counts for more than a twenty-second one, which is the difference between a
 * warm-up and a class.
 */
export function sessionIntensity(poses: PreflightPose[] | Asana[]): SessionIntensity {
  if (poses.length === 0) {
    return { level: "Gentle", reason: "Nothing queued yet." };
  }
  let activeWeighted = 0;
  let activeWeight = 0;
  let restWeight = 0;
  let activeCount = 0;
  let restfulCount = 0;
  for (const p of poses) {
    // Capped so a five-minute Savasana does not outvote everything before it.
    const hold = Math.min(90, Math.max(10, "holdSeconds" in p ? p.holdSeconds : 30));
    const effort =
      (CATEGORY_EFFORT[p.category] ?? 1) +
      (DIFFICULTY_EFFORT[p.difficulty] ?? 0) +
      (p.stretchZones.some((z) => z.intensity === "strong") ? 0.2 : 0);
    if (effort <= 0.5) {
      restWeight += hold;
      restfulCount += 1;
      continue;
    }
    activeWeighted += effort * hold;
    activeWeight += hold;
    activeCount += 1;
  }
  // How hard the *working* part is. Rest is not a counter-argument to a hard
  // class; it decides whether the practice is a rest in the first place.
  const activeScore = activeWeight > 0 ? activeWeighted / activeWeight : 0;
  const restShare = restWeight / Math.max(1, restWeight + activeWeight);

  if (activeWeight === 0 || (restShare >= 0.55 && activeScore < 1.6)) {
    return {
      level: "Gentle",
      reason:
        poses.length === 1
          ? "A restful pose."
          : `${restfulCount} of ${poses.length} poses are restorative or lying down.`,
    };
  }
  if (activeScore >= 1.55) {
    return {
      level: "Strong",
      reason:
        poses.length === 1
          ? "A demanding pose held for real time."
          : `${activeCount} of ${poses.length} poses are demanding shapes held for real time.`,
    };
  }
  return {
    level: "Moderate",
    reason:
      poses.length === 1
        ? "An active pose at a steady pace."
        : restfulCount === 0
          ? "Active poses at a steady pace."
          : `A mix of ${activeCount} active and ${restfulCount} restful shapes.`,
  };
}

/** Catalog modification lines for the poses in this queue, deduplicated. */
export function sessionModifications(
  poses: Asana[],
  level?: VariationLevel | null,
): SessionModification[] {
  const seen = new Set<string>();
  const out: SessionModification[] = [];
  for (const p of poses) {
    const guide = level ? poseLevelGuide(p.slug, level) : null;
    const text = guide ? guide.modify.join(" ") : p.modifications?.trim();
    if (!text || seen.has(p.slug)) continue;
    seen.add(p.slug);
    out.push({ slug: p.slug, english: p.english, text });
  }
  return out;
}

export function toTimedPoses(poses: PreflightPose[]): GuidedTimedPose[] {
  return poses.map((p) => ({
    holdSeconds: p.holdSeconds,
    sides: p.sides,
    slug: p.slug,
    stepCount: p.steps?.length ?? 0,
  }));
}

export function buildSessionPreflight(opts: {
  poses: PreflightPose[];
  mode?: InstructionMode;
  /** The length the practitioner asked for, when a screen asked. */
  requestedMinutes?: number | null;
  /** Set when the practice is one pose at the level picked on its page. */
  level?: VariationLevel | null;
}): SessionPreflight {
  const level = opts.level ?? null;
  const mode = opts.mode ?? "guided";
  const poses = opts.poses;
  const timed = toTimedPoses(poses);
  const totalSeconds = Math.round(guidedSessionSeconds(timed, mode));
  const equipment = sessionEquipment(poses, level);

  const equipmentAlternatives: EquipmentAlternative[] = [];
  // A floor-free practice stays floor-free: no swap may put someone on the
  // floor, stand them up from a chair, or raise the difficulty.
  const keepOffFloor = isFloorFree(poses.map((p) => p.slug));
  for (const row of equipment.requiredBy) {
    const swap = equipmentFreeSwapFor(row.slug);
    if (!swap) continue;
    if (!swapPreservesConstraints(row.slug, swap.slug, { keepOffFloor })) continue;
    equipmentAlternatives.push({
      slug: row.slug,
      english: row.english,
      swapToSlug: swap.slug,
      note: swap.note,
    });
  }

  return {
    poseCount: poses.length,
    totalSeconds,
    timeLabel: guidedTimeLabel(totalSeconds),
    minutes: Math.max(1, Math.round(totalSeconds / 60)),
    mode,
    modeLabel: INSTRUCTION_MODE_LABEL[mode],
    modeDescription: instructionModeDescription(mode),
    difficulty: sessionDifficulty(poses, level),
    intensity: sessionIntensity(poses),
    equipment,
    equipmentSentence: equipmentSentence(equipment.required),
    optionalEquipmentSentence: equipmentNouns(equipment.optional),
    equipmentAlternatives,
    modifications: sessionModifications(poses, level),
    usesStaticReference: poses.some(
      (p) => poseDemoAvailability(p.slug).kind !== "movement" && !isFullSequencePose(p.slug),
    ),
    usesLiveActionPreview:
      poses.length > 0 && poses.every((p) => isFullSequencePose(p.slug)),
    imageCaveats: poses.flatMap((p) => {
      const caveat =
        poseImageCaveat(p.slug) ?? (level ? variationVisualMismatchFor(p, level) : null);
      return caveat ? [{ slug: p.slug, english: p.english, caveat }] : [];
    }),
    fit:
      opts.requestedMinutes != null
        ? evaluateSessionFit({
            requestedMinutes: opts.requestedMinutes,
            poses: timed,
            mode,
          })
        : null,
  };
}

/**
 * "11 min, including guidance" — the length in the words a card uses. Only
 * Learn and Flow have guidance to include; Timer only is just the length.
 */
export { durationPhrase, propsPhrase } from "./sessionSpecCopy";

/** "10 min · Beginner · Gentle" — the one-line spec used on cards. */
export function preflightSpecLine(p: SessionPreflight): string {
  return `${p.timeLabel} · ${p.difficulty.level} · ${p.intensity.level}`;
}

/** "You'll need a chair and a bolster (or a pillow)." Empty when nothing is needed. */
export function equipmentDisclosure(p: SessionPreflight): string {
  if (!p.equipmentSentence) return "";
  return `You'll need ${p.equipmentSentence}.`;
}
