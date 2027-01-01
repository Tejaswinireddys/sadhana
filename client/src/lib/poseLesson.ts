/**
 * One authoritative timeline for teaching a catalog pose.
 *
 * Everything the lesson shows — demonstration segment, narration, caption,
 * step number, body-area highlight, side, variation, phase and remaining time
 * — is read from the segment that is current at time t. Previously the step
 * index came from narration timing, the figure came from a video scrub, the
 * highlight came from a regex over the cue text, and the "Hold ~45s" label came
 * from a catalog field none of them consulted, so they routinely disagreed.
 *
 * Static poses:   preparation → entry → hold → exit ( → side change → repeat )
 * Dynamic poses:  preparation → entry → cycle × rounds → exit
 *
 * Every pose teaches the complete trainer progression:
 * Starting position → small movement steps → breathing → alignment checks →
 * easier option → hold → exact exit → next-pose transition.
 */
import type { Asana, Variation } from "@/data/content";
import { asanaBySlug } from "@/data/content";
import { isFullSequencePose, isLiveActionPoseMedia } from "@/data/liveActionPoseMedia";
import {
  HOLD_REST_LEAD_SEC,
  LIVE_ACTION_CUES,
  LIVE_ACTION_LESSON_END_SEC,
  LIVE_ACTION_STEP_CUES,
} from "@/data/liveActionLessonCues";
import {
  isDynamicPractice,
  poseDemoAvailability,
  type PoseDemoAvailability,
  type VariationLevel,
} from "@/data/poseDemoAvailability";
import type { FocusZone } from "@/lib/poseMoments";
import { NARRATION_STEP_MARKS } from "@/data/narrationWindows.generated";
import { formatClock, formatDuration } from "@/lib/formatDuration";
import { POSE_LEVEL_GUIDES, authoredLessonSteps, poseLevelGuide } from "@/data/poseLevelGuides";
import { poseEquipmentIds } from "@/lib/sessionEquipment";

export type { VariationLevel };

export type LessonPhase =
  | "preparation"
  | "entry"
  | "hold"
  | "cycle"
  | "exit"
  | "side_change";

export type BreathMovement = "inhale" | "exhale" | "neutral";

export type LessonSegment = {
  id: string;
  phase: LessonPhase;
  /** 1-based teaching step, or null for transitions that are not steps. */
  stepNumber: number | null;
  startSec: number;
  durationSec: number;
  /** The single primary instruction on screen. */
  cue: string;
  caption: string;
  breathCue: string | null;
  side: "left" | "right" | "both";
  /**
   * Authored highlight only. Inferred coordinates pointed at the wrong body
   * part often enough (Warrior II "arms extended" → the head) that guessing is
   * worse than omitting.
   */
  focus: FocusZone | null;
  /**
   * The seconds of the recording that belong to this segment. A live-action
   * pose takes picture, voice and captions from it; a still takes the voice.
   * When the segment outlasts the recording (a five-minute Savasana hold), the
   * picture rests on the last frame and the voice is quiet.
   */
  media: { startSec: number; endSec: number } | null;
  /**
   * False on the second side. The recording says "right" while the lesson is
   * teaching the left, so the voice stays quiet and the words are mirrored.
   */
  voiced: boolean;
  /** Present on `cycle` segments. */
  cycle: { round: number; totalRounds: number; movement: BreathMovement } | null;
};

export type PoseLesson = {
  slug: string;
  english: string;
  level: VariationLevel;
  kind: "dynamic" | "static";
  sides: "once" | "each";
  segments: LessonSegment[];
  totalSec: number;
  /** Rounds for a dynamic practice; null for a hold. */
  rounds: number | null;
  /** "8 rounds · about 1:20" or "Hold about 40s each side" — never both. */
  durationLabel: string;
  props: string[];
  demo: PoseDemoAvailability;
  /**
   * Set when the picture on screen does not depict the selected variation —
   * e.g. Tree's beginner setup is toes-down with a hand on a wall, but the only
   * image is the unsupported balance. Disclosing beats silently showing a
   * different variation.
   */
  variationVisualMismatch: string | null;
  /** Steps as displayed in the numbered list, matching the segments. */
  steps: Array<{ number: number; text: string }>;
};

function pushSegment(
  out: LessonSegment[],
  cursor: { t: number },
  seg: Omit<LessonSegment, "startSec" | "media" | "voiced">,
): void {
  out.push({ media: null, voiced: true, ...seg, startSec: cursor.t });
  cursor.t += Math.max(0, seg.durationSec);
}

/**
 * Poses whose authored focus zones have been checked against the illustration
 * that is actually on screen, at the framing it is actually rendered at.
 *
 * Empty, deliberately. The catalog's zones are hand-written normalized
 * coordinates that assume a particular figure framing, and at least one is
 * demonstrably wrong: Warrior II's "Arms extended" is {cy: 0.30, r: 0.26},
 * which spans from the crown to the waist — the reported bug where the arms
 * cue highlighted the head. Until a reviewer confirms a pose's zones land on
 * the right body parts, no halo is drawn for it.
 */
export const VERIFIED_FOCUS_POSES = new Set<string>();

/**
 * Authored zones only, and only for poses whose zones have been verified.
 * Pointing at the wrong body part teaches the wrong thing, so the fallback is
 * no highlight rather than an approximate one.
 */
function authoredFocus(
  slug: string,
  step: { focusZone?: FocusZone | null } | undefined,
): FocusZone | null {
  if (!VERIFIED_FOCUS_POSES.has(slug)) return null;
  return step?.focusZone ?? null;
}

function variationFor(asana: Asana, level: VariationLevel): Variation | undefined {
  return asana.variations?.[level];
}

/**
 * Identify the starting position for a pose so preparation cues always begin
 * from an explicit anatomical base.
 */
export function startingPositionFor(asana: Asana): string {
  const first = asana.steps[0]?.text ?? "";
  if (/all fours|tabletop|hands and knees/i.test(first)) {
    return "neutral Tabletop on hands and knees";
  }
  if (/lie on your back|supine|on your back/i.test(first)) {
    return "a comfortable supine position on your back";
  }
  if (/belly|prone|on your stomach/i.test(first)) {
    return "a prone position on your belly";
  }
  // Kneeling first: "Kneel and sit back toward the heels" is Child's Pose, and
  // the word "sit" used to send it to Staff Pose with the legs out in front.
  if (/\bkneel/i.test(first)) {
    return "a comfortable kneeling position on your shins";
  }
  if (/sit|seated|dandasana|cross-legged|staff/i.test(first) || asana.category === "Seated") {
    return "Staff Pose (Dandasana) with a tall spine";
  }
  if (/shins/i.test(first)) {
    return "a comfortable kneeling position on your shins";
  }
  return "Mountain Pose (Tadasana) at the top of your mat";
}

/**
 * Adapt every step of a pose to the selected difficulty and modification so
 * beginner instructions never contradict themselves (e.g. Warrior II saying
 * "bend the front knee partway" in setup and then "bend toward 90°" in Step 2,
 * or Tree Pose saying "toes on the floor" and then "sole on the inner thigh").
 * Poses in `poseLevelGuides` are written out level by level instead.
 */
export function stepsForVariation(
  asana: Asana,
  level: VariationLevel,
): Array<{ text: string; pose?: string; focusZone?: FocusZone | null }> {
  const v = variationFor(asana, level);
  if (v?.steps && v.steps.length > 0) return v.steps;

  const base = asana.steps;
  const authored = authoredLessonSteps(asana.slug, level);
  if (authored) {
    return authored.map((text, i) => ({
      text,
      pose: base[Math.min(i, base.length - 1)]?.pose,
      focusZone: null,
    }));
  }
  const slug = asana.slug;

  if (slug === "marjaryasana-bitilasana" && level === "beginner") {
    return [
      {
        text: "Start on all fours in Tabletop with a folded blanket under your knees, wrists under shoulders, and knees under hips.",
        pose: base[0]?.pose,
        focusZone: base[0]?.focusZone ?? null,
      },
      {
        text: "Inhale: let the belly soften slightly and lift the chest and gaze forward in a gentle, comfortable arc (Cow Pose).",
        pose: base[1]?.pose,
        focusZone: base[1]?.focusZone ?? null,
      },
      {
        text: "Exhale: press into your palms, draw the navel in, and round the upper back gently toward the ceiling (Cat Pose).",
        pose: base[2]?.pose,
        focusZone: base[2]?.focusZone ?? null,
      },
      {
        text: "Press into your palms first and inhale to lengthen the spine back into a flat, neutral Tabletop.",
        pose: base[3]?.pose,
        focusZone: base[3]?.focusZone ?? null,
      },
    ];
  }

  if (level === "beginner" && v) {
    const desc = v.description ?? "";
    const partialBend = /partway|smaller range|shorten|gentle|micro-bend|bend the knees/i.test(desc);
    return base.map((s, idx) => {
      let text = s.text;
      if (partialBend) {
        text = text
          .replace(/toward 90°/gi, "partway to a comfortable angle (about 45°–60°)")
          .replace(/to 90°/gi, "to a comfortable, supported angle")
          .replace(/parallel to the floor/gi, "toward a comfortable, supported depth");
      }
      if (idx === base.length - 1 && asana.modifications && !text.includes(asana.modifications)) {
        text = `${text} Easier option: ${asana.modifications}`;
      }
      return {
        text,
        pose: s.pose,
        focusZone: s.focusZone ?? null,
      };
    });
  }

  return base;
}

function stepsFor(asana: Asana, level: VariationLevel): Array<{ text: string; focusZone?: FocusZone | null }> {
  return stepsForVariation(asana, level);
}

function sidesFor(asana: Asana): "once" | "each" {
  return /each side/i.test(asana.hold ?? "") ? "each" : "once";
}

/**
 * Swap the left/right words in a cue.
 *
 * Catalog steps are written for one side ("turn the right foot out 90°").
 * Replaying that verbatim on the second side tells the practitioner to set up
 * the side they have just finished.
 */
export function mirrorCue(text: string): string {
  return text.replace(/\b(left|right|Left|Right)\b/g, (m) => {
    switch (m) {
      case "left":
        return "right";
      case "right":
        return "left";
      case "Left":
        return "Right";
      default:
        return "Left";
    }
  });
}

/** Which side the catalog steps are written for, so the mirror goes the right way. */
export function namedSideIn(steps: Array<{ text: string }>): "left" | "right" {
  let left = 0;
  let right = 0;
  for (const s of steps) {
    left += (s.text.match(/\bleft\b/gi) ?? []).length;
    right += (s.text.match(/\bright\b/gi) ?? []).length;
  }
  // Warrior II and Tree both name the working side more often than the
  // supporting one; ties fall back to right, the conventional first side.
  return left > right ? "left" : "right";
}

/**
 * The variation actually changes the shape, but the catalog authors no
 * per-variation steps — every level falls back to the same generic cues. That
 * is how a beginner reading "place the sole on the inner thigh" was shown a
 * variation described as "toes on the floor, one hand on a wall".
 *
 * The variation's own description is authored content, so surface it as the
 * setup instruction rather than inventing new cueing.
 */
export function variationSetupCue(asana: Asana, level: VariationLevel): string | null {
  const v = variationFor(asana, level);
  const description = v?.description?.trim();
  if (!description) return null;
  const props = (v?.props ?? []).filter((p) => p && p !== "none");
  const propLine = props.length ? ` Optional prop: ${props.join(", ")}.` : "";
  return `${description}${propLine}`;
}

/**
 * Exact anatomical exit cue explaining which body part moves first and how to
 * return to a neutral position — never a vague "Come out of … with control."
 */
export function exactExitCueFor(
  asana: Asana,
  mirrored = false,
): string {
  const say = (text: string) => (mirrored ? mirrorCue(text) : text);
  const slug = asana.slug;
  const guideExit = POSE_LEVEL_GUIDES[slug]?.exit;
  if (guideExit) return say(guideExit);

  const authoredExits: Record<string, string> = {
    "virabhadrasana-i":
      "Exhale to lower your hands to your hips first, inhale to press into the right heel and straighten the front leg, then step the back foot forward into neutral Mountain Pose.",
    "virabhadrasana-iii":
      "Soften the standing knee first, lower the lifted leg to the mat beside your standing foot, bring your hands to your hips, and rise upright into neutral Mountain Pose.",
    trikonasana:
      "Look down at your front foot and soften the right knee first, press through the right heel to inhale the torso upright, lower your arms, turn the right toes in, and step back to Mountain Pose.",
    "utthita-parsvakonasana":
      "Press firmly through the back heel and front foot first, inhale to lift the torso upright, straighten the right knee, lower both arms, and step the feet together into Mountain Pose.",
    anjaneyasana:
      "Exhale to frame the front foot with both hands first, shift the hips slightly back to take weight off the front knee, and step the front knee back beside the other into neutral Tabletop.",
    "ardha-uttanasana":
      "Soften both knees first, bring your hands to your hips, and inhale to rise all the way up into neutral Mountain Pose.",
    "adho-mukha-svanasana":
      "Exhale to bend both knees first and lower them gently to the mat, untuck the toes, and stack your shoulders over your wrists in neutral Tabletop.",
    "marjaryasana-bitilasana":
      "Press evenly into your palms first, inhale to lengthen the spine back to a flat, neutral Tabletop, and let your breath settle.",
    kumbhakasana:
      "Exhale to lower both knees gently to the mat first, untuck the toes, and shift your hips back slightly into neutral Tabletop.",
    bhujangasana:
      "Exhale to bend the elbows first and slowly lower the lower ribs, chest, and forehead back to the mat, resting in neutral prone position.",
    "setu-bandhasana":
      "Release your hands out from under your back first, lift the heels slightly, and exhale to roll the upper spine, mid-back, and sacrum down to the mat into neutral constructive rest.",
    "setu-bandha-sarvangasana":
      "Release your hands out from under your back first, lift the heels slightly, and exhale to roll the upper spine, mid-back, and sacrum down to the mat into neutral constructive rest.",
    "baddha-konasana":
      "Use your hands on the outer thighs to draw both knees together first, plant the feet flat on the floor, and lengthen the spine in a neutral upright seat.",
    "viparita-karani":
      "Bend both knees first and slide your feet down the wall toward your pelvis, roll gently onto one side for a breath, and press up with your hands to a neutral seat.",
    // Already the standing base. The generic standing exit told people to
    // "come up to stand in neutral Mountain Pose" while they were leaving it.
    tadasana:
      "Soften your knees, roll your shoulders down your back, and keep your weight even through both feet as you move out of Mountain Pose.",
  };

  if (authoredExits[slug]) {
    return say(authoredExits[slug]!);
  }

  const startPos = startingPositionFor(asana);
  if (asana.category === "Standing") {
    const steps = asana.steps.map((step) => step.text).join(" ");
    // A generic "working knee" line is a lunge cue. Mountain Pose and other
    // symmetrical stands were reading it on the way out.
    const asymmetric = /\b(front|back) (knee|foot|leg)\b|\blunge\b|\bwarrior\b|\bone leg\b/i.test(
      `${asana.english} ${steps}`,
    );
    if (!asymmetric) {
      return say(
        `Soften your knees and bring your hands to your hips first, press through both feet, and come up to stand in neutral ${startPos}.`,
      );
    }
    return say(
      `Soften the working knee and bring your hands to your hips first, press through your feet to lift the torso upright, and step back into neutral ${startPos}.`,
    );
  }
  if (asana.category === "Forward Bends" || asana.category === "Seated") {
    return say(
      `Release your hands first, walk your palms back toward your hips, and inhale to stack the spine upright into neutral ${startPos}.`,
    );
  }
  if (asana.category === "Backbends") {
    return say(
      `Release your grip or soften your elbows first, and exhale to lower the spine vertebra by vertebra back into neutral ${startPos}.`,
    );
  }
  return say(
    `Release the active limb first, unwind the spine slowly on an exhale, and return to neutral ${startPos}.`,
  );
}

function escapeReg(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when the next pose begins from the shape you are already in, so the
 * transition should teach the entry — not an exit that returns to that base.
 */
function alreadyAtNextStart(from: Asana, to: Asana): boolean {
  const entry = to.steps[0]?.text ?? "";
  if (from.slug === "tadasana" && /from standing|mountain pose/i.test(entry)) return true;
  if (startingPositionFor(from) === startingPositionFor(to) && /from standing|lie |sit |kneel|all fours/i.test(entry)) {
    return true;
  }
  return false;
}

/**
 * The Get ready line between two poses. It leads into the pose you are
 * entering. Using the previous pose's exit here told people to come up into
 * Mountain Pose while they were leaving it for a forward fold, and the same
 * mismatch showed up whenever an exit arrived at the pose being left.
 */
export function transitionCue(from: Asana, to: Asana): string {
  const entry = (to.steps[0]?.text ?? "").trim().replace(/\.+$/, "");
  const exit = exactExitCueFor(from);
  const arrivesAtLeaving = new RegExp(
    `(into|to stand in) (neutral )?${escapeReg(from.english)}`,
    "i",
  ).test(exit);
  if (alreadyAtNextStart(from, to) || arrivesAtLeaving) {
    return entry ? `${entry}. Next: ${to.english}.` : `Move into ${to.english}.`;
  }
  const exitSaysMountain = /Mountain Pose/i.test(exit);
  const nextWantsMountain = /Mountain Pose/i.test(startingPositionFor(to));
  if (exitSaysMountain && !nextWantsMountain) {
    const lead = entry
      ? entry.charAt(0).toLowerCase() + entry.slice(1)
      : `move into ${to.english}`;
    return `Release ${from.english}, then ${lead}. Next: ${to.english}.`;
  }
  if (!entry) return `${exit} Next: ${to.english}.`;
  const lead = entry.charAt(0).toLowerCase() + entry.slice(1);
  return `${exit} Then ${lead}. Next: ${to.english}.`;
}

/**
 * Exact side-change cue explaining how to release the first side to neutral
 * before setting up on the second side.
 */
export function exactSideChangeCueFor(
  asana: Asana,
  firstSide: "left" | "right",
  secondSide: "left" | "right",
): string {
  if (asana.slug === "virabhadrasana-ii") {
    return `Release ${asana.english}: press through the ${firstSide} heel to straighten the ${firstSide} knee first, lower your arms, parallel your feet in Mountain Pose, then turn the ${secondSide} foot out 90° for the ${secondSide} side.`;
  }
  if (asana.slug === "vrksasana") {
    return `Release ${asana.english}: bring your hands to your hips first, set the ${firstSide} foot down beside the ${secondSide} in neutral Mountain Pose, then shift your weight into the ${firstSide} foot for the ${secondSide} side.`;
  }
  if (asana.slug === "janu-sirsasana") {
    return `Release ${asana.english}: walk your hands back and sit upright first, straighten the ${secondSide} leg, then bend the ${firstSide} knee and set up on the ${secondSide} side.`;
  }
  return `Release ${asana.english} by unwinding the ${firstSide} side first, return to ${startingPositionFor(asana)}, and set up on the ${secondSide} side.`;
}

/** Rounds for a flowing practice, derived from the variation's time budget. */
export function roundsFor(asana: Asana, level: VariationLevel): number {
  const seconds = variationFor(asana, level)?.holdSeconds ?? asana.holdSeconds ?? 60;
  // One round is one full breath in and out — about 8 seconds at a teaching pace.
  return Math.max(4, Math.min(12, Math.round(seconds / 8)));
}

const SECONDS_PER_HALF_CYCLE = 4;

/**
 * Cat–Cow and friends: a neutral setup, then distinct inhale and exhale
 * movements repeated for a number of rounds, finishing back in neutral.
 */
function buildDynamicSegments(opts: {
  asana: Asana;
  level: VariationLevel;
  steps: Array<{ text: string; focusZone?: FocusZone | null }>;
  out: LessonSegment[];
  cursor: { t: number };
}): number {
  const { asana, level, steps, out, cursor } = opts;
  const rounds = roundsFor(asana, level);
  const slug = asana.slug;

  // Step 1 — the starting position, held still long enough to copy.
  const setup = variationSetupCue(asana, level);
  pushSegment(out, cursor, {
    id: `${slug}-prep`,
    phase: "preparation",
    stepNumber: 1,
    durationSec: 10,
    cue: steps[0]?.text ?? setup ?? "Set up your starting position.",
    caption: `${asana.english} · set up`,
    breathCue: "Settle your breath before you move.",
    side: "both",
    focus: authoredFocus(slug, steps[0]),
    cycle: null,
  });

  // The two shapes taught once each, slowly, before they are repeated.
  const inhaleStep = steps[1];
  const exhaleStep = steps[2];

  pushSegment(out, cursor, {
    id: `${slug}-teach-inhale`,
    phase: "entry",
    stepNumber: 2,
    durationSec: 8,
    cue: inhaleStep?.text ?? "Inhale into the first shape.",
    caption: `${asana.english} · first shape`,
    breathCue: "Inhale",
    side: "both",
    focus: authoredFocus(slug, inhaleStep),
    cycle: null,
  });

  pushSegment(out, cursor, {
    id: `${slug}-teach-exhale`,
    phase: "entry",
    stepNumber: 3,
    durationSec: 8,
    cue: exhaleStep?.text ?? "Exhale into the second shape.",
    caption: `${asana.english} · second shape`,
    breathCue: "Exhale",
    side: "both",
    focus: authoredFocus(slug, exhaleStep),
    cycle: null,
  });

  // Then the practice itself: one movement per breath, for real rounds.
  for (let round = 1; round <= rounds; round++) {
    pushSegment(out, cursor, {
      id: `${slug}-cycle-${round}-inhale`,
      phase: "cycle",
      stepNumber: 4,
      durationSec: SECONDS_PER_HALF_CYCLE,
      cue: inhaleStep?.text ?? "Inhale into the first shape.",
      caption: `Round ${round} of ${rounds} · inhale`,
      breathCue: "Inhale",
      side: "both",
      focus: authoredFocus(slug, inhaleStep),
      cycle: { round, totalRounds: rounds, movement: "inhale" },
    });
    pushSegment(out, cursor, {
      id: `${slug}-cycle-${round}-exhale`,
      phase: "cycle",
      stepNumber: 4,
      durationSec: SECONDS_PER_HALF_CYCLE,
      cue: exhaleStep?.text ?? "Exhale into the second shape.",
      caption: `Round ${round} of ${rounds} · exhale`,
      breathCue: "Exhale",
      side: "both",
      focus: authoredFocus(slug, exhaleStep),
      cycle: { round, totalRounds: rounds, movement: "exhale" },
    });
  }

  // Finish where we started with an explicit anatomical exit.
  pushSegment(out, cursor, {
    id: `${slug}-exit`,
    phase: "exit",
    stepNumber: steps.length,
    durationSec: 8,
    cue: exactExitCueFor(asana),
    caption: `${asana.english} · return to neutral`,
    breathCue: "Let the breath settle.",
    side: "both",
    focus: authoredFocus(slug, steps[steps.length - 1]),
    cycle: null,
  });

  return rounds;
}

/** A held shape: prepare, enter, hold, exit — per side when the pose needs both. */
function buildStaticSideSegments(opts: {
  asana: Asana;
  level: VariationLevel;
  steps: Array<{ text: string; focusZone?: FocusZone | null }>;
  side: "left" | "right" | "both";
  holdSec: number;
  /** True when this side's cues must be mirrored from the authored text. */
  mirrored: boolean;
  out: LessonSegment[];
  cursor: { t: number };
}): void {
  const { asana, level, steps, side, holdSec, mirrored, out, cursor } = opts;
  const slug = asana.slug;
  const tag = side === "both" ? "" : `-${side}`;
  const say = (text: string) => (mirrored ? mirrorCue(text) : text);

  // Everything before the last step teaches getting in; the last step is the
  // hold itself. Splitting here is what lets the hold timer start after entry.
  const entrySteps = steps.slice(0, Math.max(1, steps.length - 1));
  const holdStep = steps[steps.length - 1];
  const guided = poseLevelGuide(slug, level) != null;
  const setup = guided ? null : variationSetupCue(asana, level);

  pushSegment(out, cursor, {
    id: `${slug}${tag}-prep`,
    phase: "preparation",
    stepNumber: 1,
    durationSec: 10,
    // The variation's own setup is the starting instruction. Appending the
    // catalog first step made Mountain say hip-width by a wall and then
    // "feet together or hip-width" in the same breath.
    cue: setup
      ? setup
      : say(entrySteps[0]?.text ?? `Set up for ${asana.english}.`),
    caption: `${asana.english} · ${level} · set up${side === "both" ? "" : ` · ${side} side`}`,
    breathCue: guided
      ? "Settle your breath before you move."
      : `Start in ${startingPositionFor(asana)} and settle your breath.`,
    side,
    focus: authoredFocus(slug, entrySteps[0]),
    cycle: null,
  });

  for (let i = 1; i < entrySteps.length; i++) {
    const stepText = say(entrySteps[i]!.text);
    // A step that already says when to breathe needs no second instruction.
    const stepBreath = /\b(inhale|exhale|breath|breathe)\b/i.test(stepText)
      ? null
      : "Keep breathing smoothly as you move.";
    pushSegment(out, cursor, {
      id: `${slug}${tag}-entry-${i}`,
      phase: "entry",
      stepNumber: i + 1,
      durationSec: 8,
      cue: stepText,
      caption: `${asana.english} · step ${i + 1}${side === "both" ? "" : ` · ${side} side`}`,
      breathCue: stepBreath,
      side,
      focus: authoredFocus(slug, entrySteps[i]),
      cycle: null,
    });
  }

  pushSegment(out, cursor, {
    id: `${slug}${tag}-hold`,
    phase: "hold",
    stepNumber: steps.length,
    durationSec: holdSec,
    cue: say(holdStep?.text ?? "Hold with steady breath."),
    caption: `Hold${side === "both" ? "" : ` · ${side} side`}`,
    // Authored holds already say how to breathe in this level's own words.
    breathCue: guided ? null : asana.breathing,
    side,
    focus: authoredFocus(slug, holdStep),
    cycle: null,
  });

  pushSegment(out, cursor, {
    id: `${slug}${tag}-exit`,
    phase: "exit",
    stepNumber: null,
    durationSec: 6,
    cue: exactExitCueFor(asana, mirrored),
    caption: `Exit to neutral${side === "both" ? "" : ` · ${side} side`}`,
    // The exit line says which way to breathe. A fixed "Exhale to release" under
    // "inhale to rise" gave two opposite instructions at once.
    breathCue: null,
    side,
    focus: null,
    cycle: null,
  });
}

/**
 * There is one base catalog illustration per pose, so any variation whose setup
 * differs visibly from that base artwork is noted while the stage trainer guide
 * adjusts to demonstrate the selected variation.
 */
export function variationVisualMismatchFor(
  asana: Asana,
  level: VariationLevel,
): string | null {
  const guide = poseLevelGuide(asana.slug, level);
  if (guide) {
    if (!guide.pictureDiffers) return null;
    const what = isLiveActionPoseMedia(asana.slug)
      ? "The video, voice and captions show"
      : "The picture and voice show";
    return `${what} the standard version, not the ${level} variation. At this level, ${guide.pictureDiffers}. Follow the written steps.`;
  }
  const v = variationFor(asana, level);
  const description = v?.description?.trim();
  if (!v || !description) return null;
  const props = (v.props ?? []).filter((p) => p && p !== "none");
  const changesTheShape =
    props.length > 0 ||
    /\b(kickstand|toes? on the floor|hand on a wall|knees? down|forearms?|fists?|partway|shorten(ed)? (the )?stance|chair|blanket|bolster|block|strap|wall)\b/i.test(
      description,
    );
  if (!changesTheShape) return null;
  const picture = isLiveActionPoseMedia(asana.slug) ? "picture" : "illustration";
  return `The ${picture} shows ${asana.english} in its usual shape, not the ${level} variation${
    props.length ? ` with ${props.join(", ")}` : ""
  }. Follow the setup cues for this level — the picture is a reference, not a different pose.`;
}

export function buildPoseLesson(opts: {
  slug: string;
  level?: VariationLevel;
}): PoseLesson | null {
  const asana = asanaBySlug(opts.slug);
  if (!asana) return null;
  const level = opts.level ?? "intermediate";
  const steps = stepsFor(asana, level);
  const dynamic = isDynamicPractice(asana);
  const sides = dynamic ? "once" : sidesFor(asana);
  const variation = variationFor(asana, level);
  const holdSec = variation?.holdSeconds ?? asana.holdSeconds ?? 30;

  const segments: LessonSegment[] = [];
  const cursor = { t: 0 };
  let rounds: number | null = null;

  if (dynamic) {
    rounds = buildDynamicSegments({ asana, level, steps, out: segments, cursor });
  } else if (sides === "each") {
    // Teach the side the catalog text is written for first, then mirror.
    const firstSide = namedSideIn(asana.steps);
    const secondSide = firstSide === "right" ? "left" : "right";
    buildStaticSideSegments({
      asana,
      level,
      steps,
      side: firstSide,
      holdSec,
      mirrored: false,
      out: segments,
      cursor,
    });
    pushSegment(segments, cursor, {
      id: `${asana.slug}-side-change`,
      phase: "side_change",
      stepNumber: null,
      durationSec: 8,
      cue: exactSideChangeCueFor(asana, firstSide, secondSide),
      caption: `Switch sides · now the ${secondSide} side`,
      breathCue: "Take a resetting breath in neutral before the second side.",
      side: "both",
      focus: null,
      cycle: null,
    });
    buildStaticSideSegments({
      asana,
      level,
      steps,
      side: secondSide,
      holdSec,
      mirrored: true,
      out: segments,
      cursor,
    });
  } else {
    buildStaticSideSegments({
      asana,
      level,
      steps,
      side: "both",
      holdSec,
      mirrored: false,
      out: segments,
      cursor,
    });
  }

  if (isFullSequencePose(asana.slug)) alignLiveActionSegments(asana.slug, segments, holdSec);
  else alignStepNarration(asana.slug, segments, steps.length);

  const totalSec = segments.length
    ? segments[segments.length - 1]!.startSec + segments[segments.length - 1]!.durationSec
    : cursor.t;

  return {
    slug: asana.slug,
    english: asana.english,
    level,
    kind: dynamic ? "dynamic" : "static",
    sides,
    segments,
    totalSec,
    rounds,
    durationLabel: durationLabelFor({
      dynamic,
      rounds,
      totalSec,
      holdSec,
      sides,
    }),
    // Authored levels list props from the same equipment source as the Cues
    // tab. Variation.props drifted: Standing Forward Fold beginner listed only
    // a block while the steps and cues also used a blanket and a wedge.
    props: poseLevelGuide(asana.slug, level)
      ? poseEquipmentIds(asana, level)
      : variation?.props?.length
        ? variation.props.filter((p) => p !== "none")
        : [],
    demo: poseDemoAvailability(asana.slug, level),
    variationVisualMismatch: variationVisualMismatchFor(asana, level),
    steps: steps.map((s, i) => ({ number: i + 1, text: s.text })),
  };
}

export function formatLessonClock(totalSec: number): string {
  return formatClock(totalSec);
}

/**
 * A flowing practice gets rounds and a duration; a held shape gets a hold.
 * Never "Hold ~45s" for something the instructions tell you to keep moving in.
 */
export function durationLabelFor(opts: {
  dynamic: boolean;
  rounds: number | null;
  totalSec: number;
  holdSec: number;
  sides: "once" | "each";
}): string {
  if (opts.dynamic && opts.rounds) {
    return `${opts.rounds} rounds · about ${formatLessonClock(opts.totalSec)}`;
  }
  const each = opts.sides === "each" ? " each side" : "";
  const hold = Math.round(opts.holdSec);
  return `Hold about ${hold < 60 ? `${hold}s` : formatDuration(hold)}${each}`;
}

/** The spoken cue numbers taught by one live-action segment. */
function cueNumbersForLiveActionSegment(slug: string, segment: LessonSegment): number[] {
  const map = LIVE_ACTION_STEP_CUES[slug];
  if (!map) return [];
  if (segment.stepNumber == null) return map.exit;
  return map.steps[segment.stepNumber - 1] ?? map.exit;
}

/**
 * Move live-action lesson boundaries onto the inspected VTT cues.
 *
 * Step 1 starts at 0 so the opening line is on screen immediately; every later
 * step starts at its first mapped cue. The recording holds each pose for about
 * fifteen seconds, whatever the level says, so the hold segment is stretched to
 * the level's own hold and the exit waits for it.
 */
function alignLiveActionPass(
  slug: string,
  segments: LessonSegment[],
  offsetSec: number,
  holdSec: number,
): number {
  const cues = LIVE_ACTION_CUES[slug];
  if (!cues || segments.length === 0) return offsetSec;
  const starts = segments.map((segment) => {
    if (segment.stepNumber === 1) return 0;
    const first = cueNumbersForLiveActionSegment(slug, segment)[0];
    return (first ? cues[first - 1]?.start : undefined) ?? 0;
  });
  let t = offsetSec;
  segments.forEach((segment, i) => {
    const start = starts[i]!;
    const end = starts[i + 1] ?? LIVE_ACTION_LESSON_END_SEC;
    const recorded = Math.max(0.2, end - start);
    segment.startSec = t;
    segment.durationSec = segment.phase === "hold" ? Math.max(recorded, holdSec) : recorded;
    segment.media = {
      startSec: start,
      endSec: segment.phase === "hold" ? end - HOLD_REST_LEAD_SEC : end,
    };
    t += segment.durationSec;
  });
  return t;
}

function alignLiveActionSegments(slug: string, segments: LessonSegment[], holdSec: number): void {
  const switchAt = segments.findIndex((segment) => segment.phase === "side_change");
  if (switchAt < 0) {
    alignLiveActionPass(slug, segments, 0, holdSec);
    return;
  }
  const change = segments[switchAt]!;
  change.startSec = alignLiveActionPass(slug, segments.slice(0, switchAt), 0, holdSec);
  change.voiced = false;
  // The clip shows one side only. The second pass uses the same step clock with
  // the picture and the words mirrored.
  const second = segments.slice(switchAt + 1);
  for (const segment of second) segment.voiced = false;
  alignLiveActionPass(slug, second, change.startSec + change.durationSec, holdSec);
}

/**
 * Give every step of an illustrated pose its own sentence of the recording.
 *
 * The narration used to run from its first second whatever step was on screen,
 * so the voice was still introducing the pose at step 3, and its closing line
 * ("Hold for about 45 to 60 seconds") contradicted the level's hold.
 */
function alignStepNarration(slug: string, segments: LessonSegment[], stepCount: number): void {
  const marks = NARRATION_STEP_MARKS[slug];
  if (!marks || marks.length !== stepCount + 1) return;
  const spoken = new Set<number>();
  let secondSide = false;
  let t = 0;
  for (const segment of segments) {
    if (segment.phase === "side_change") secondSide = true;
    const n = segment.stepNumber;
    const teaches =
      segment.phase === "preparation" || segment.phase === "entry" || segment.phase === "hold";
    segment.voiced = false;
    if (n != null && teaches && !secondSide && !spoken.has(n)) {
      spoken.add(n);
      const window = { startSec: marks[n - 1]!, endSec: marks[n]! };
      segment.media = window;
      segment.voiced = true;
      if (segment.phase !== "hold") {
        // Never cut a sentence off to keep a round number of seconds.
        segment.durationSec = Math.max(
          segment.durationSec,
          Math.ceil(window.endSec - window.startSec),
        );
      }
    }
    segment.startSec = t;
    t += segment.durationSec;
  }
}

/** Second of the recording that matches the picture at `timeSec`. */
export function liveActionMediaTime(lesson: PoseLesson, timeSec: number): number {
  const segment = segmentAt(lesson, timeSec);
  if (!segment?.media) return LIVE_ACTION_LESSON_END_SEC;
  const at = segment.media.startSec + Math.max(0, timeSec - segment.startSec);
  return Math.min(segment.media.endSec, at);
}

/**
 * Second of the narration to play at `timeSec`, or null when the voice should
 * be quiet: a hold that has outlasted its line, a side change, the second side.
 */
export function lessonVoiceTime(lesson: PoseLesson, timeSec: number): number | null {
  // No step marks for this level's step list, so the recording just runs along.
  if (!lesson.segments.some((segment) => segment.media)) return timeSec;
  const segment = segmentAt(lesson, timeSec);
  if (!segment?.media || !segment.voiced) return null;
  const at = segment.media.startSec + Math.max(0, timeSec - segment.startSec);
  return at < segment.media.endSec ? at : null;
}

/** Spoken lines that belong to a segment, in the words this side needs. */
export function liveActionCaptionsForSegment(slug: string, segment: LessonSegment): string[] {
  if (segment.phase === "side_change") return [segment.caption];
  const cues = LIVE_ACTION_CUES[slug] ?? [];
  return cueNumbersForLiveActionSegment(slug, segment)
    .map((n) => cues[n - 1]?.text)
    .filter((text): text is string => Boolean(text))
    .map((text) => (segment.voiced ? text : mirrorCue(text)));
}

/**
 * The one caption to show under a live-action lesson at `timeSec`.
 *
 * Once a long hold outlasts the recording it returns to the hold's first line
 * ("Breathe slowly…"). The last line spoken is usually an easier option, which
 * is the wrong thing to leave up for five minutes.
 */
export function liveActionCaptionAt(lesson: PoseLesson, timeSec: number): string | null {
  const segment = segmentAt(lesson, timeSec);
  if (!segment) return null;
  const lines = liveActionCaptionsForSegment(lesson.slug, segment);
  if (!segment.media || lines.length === 0) return lines[0] ?? null;
  const at = segment.media.startSec + Math.max(0, timeSec - segment.startSec);
  if (at >= segment.media.endSec) return segment.phase === "hold" ? lines[0]! : lines[lines.length - 1]!;
  const cues = LIVE_ACTION_CUES[lesson.slug] ?? [];
  const numbers = cueNumbersForLiveActionSegment(lesson.slug, segment);
  let line = lines[0]!;
  numbers.forEach((n, i) => {
    if (at >= (cues[n - 1]?.start ?? Infinity)) line = lines[i] ?? line;
  });
  return line;
}

/** Seconds left in the hold at `timeSec`, or null outside a hold. */
export function holdRemainingAt(lesson: PoseLesson, timeSec: number): number | null {
  const segment = segmentAt(lesson, timeSec);
  if (segment?.phase !== "hold") return null;
  // The small allowance keeps a 20-second hold from opening on "0:21".
  return Math.max(0, Math.ceil(segment.startSec + segment.durationSec - timeSec - 0.05));
}

export function segmentAt(lesson: PoseLesson, timeSec: number): (LessonSegment & { index: number }) | null {
  const segs = lesson.segments;
  if (segs.length === 0) return null;
  const t = Math.max(0, timeSec);
  for (let i = segs.length - 1; i >= 0; i--) {
    if (t >= segs[i]!.startSec) return { ...segs[i]!, index: i };
  }
  return { ...segs[0]!, index: 0 };
}

/** Start of the segment containing `timeSec` — used by Replay. */
export function segmentStartAt(lesson: PoseLesson, timeSec: number): number {
  return segmentAt(lesson, timeSec)?.startSec ?? 0;
}

/**
 * Step boundaries for Back / Next. Consecutive segments that share a step
 * number are one teaching step, so Next from mid-cycle goes to the exit rather
 * than to the next breath.
 */
export function stepBoundaries(lesson: PoseLesson): number[] {
  const out: number[] = [];
  let lastKey = "";
  for (const seg of lesson.segments) {
    const key = `${seg.stepNumber ?? "x"}-${seg.side}-${seg.phase === "cycle" ? "cycle" : seg.phase}`;
    if (key !== lastKey) {
      out.push(seg.startSec);
      lastKey = key;
    }
  }
  return out;
}

export function nextStepStart(lesson: PoseLesson, timeSec: number): number {
  const bounds = stepBoundaries(lesson);
  for (const b of bounds) if (b > timeSec + 0.01) return b;
  return lesson.totalSec;
}

export function previousStepStart(lesson: PoseLesson, timeSec: number): number {
  const bounds = stepBoundaries(lesson);
  const current = bounds.filter((b) => b <= timeSec + 0.01).pop() ?? 0;
  const before = bounds.filter((b) => b < current - 0.01).pop();
  return before ?? 0;
}

export function phaseLabelFor(phase: LessonPhase): string {
  switch (phase) {
    case "preparation":
      return "Set up";
    case "entry":
      return "Move in";
    case "hold":
      return "Hold";
    case "cycle":
      return "Flow";
    case "exit":
      return "Come out";
    case "side_change":
      return "Switch sides";
  }
}
