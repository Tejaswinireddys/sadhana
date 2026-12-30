/**
 * Scannable pose-page guide: why / when, then a complete how-to.
 *
 * Derived from catalog fields, variation steps, and the lesson exit cue so
 * every pose gets Setup → Enter → Align & breath → Modifications → Exit.
 * The eight starter/featured poses add authored detail in posePracticeGuides.
 */
import type { Asana } from "@/data/content";
import { POSE_PRACTICE_GUIDES } from "@/data/posePracticeGuides";
import { poseLevelGuide, type PoseLevelGuide } from "@/data/poseLevelGuides";
import { classifyBenefit } from "@/lib/benefitClaims";
import { buildPoseExplanation } from "@/lib/poseExplanation";
import {
  exactExitCueFor,
  startingPositionFor,
  stepsForVariation,
  variationSetupCue,
  type VariationLevel,
} from "@/lib/poseLesson";
import {
  EQUIPMENT_BY_ID,
  equipmentNouns,
  equipmentSentence,
  optionalPropsLine,
  poseEquipment,
} from "@/lib/sessionEquipment";

export type PoseGuidePhaseId = "setup" | "enter" | "align" | "modify" | "exit";

export type PoseGuidePhase = {
  id: PoseGuidePhaseId;
  title: string;
  lines: string[];
};

export type PosePracticeGuide = {
  why: string;
  when: string[];
  benefits: string[];
  phases: PoseGuidePhase[];
};

const PHASE_TITLES: Record<PoseGuidePhaseId, string> = {
  setup: "Starting setup",
  enter: "Entering the pose",
  align: "Alignment and breath",
  modify: "Modifications and props",
  exit: "Exiting safely",
};

function uniq(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of lines) {
    const text = raw.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

/** True when two teaching lines say the same thing with small wording changes. */
export function linesAreNearDuplicates(a: string, b: string): boolean {
  const left = normalizeLine(a);
  const right = normalizeLine(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.length >= 24 && longer.includes(shorter)) return true;
  const leftTokens = new Set(left.split(" ").filter((word) => word.length > 3));
  const rightTokens = new Set(right.split(" ").filter((word) => word.length > 3));
  if (leftTokens.size === 0 || rightTokens.size === 0) return false;
  let shared = 0;
  for (const word of leftTokens) if (rightTokens.has(word)) shared++;
  const smaller = Math.min(leftTokens.size, rightTokens.size);
  if (smaller >= 4 && shared / smaller >= 0.85) return true;
  const opening = (line: string) =>
    normalizeLine(line)
      .split(" ")
      .filter((word) => word !== "your" && word !== "the" && word !== "a")
      .slice(0, 3)
      .join(" ");
  const openA = opening(a);
  const openB = opening(b);
  if (openA.length >= 10 && openA === openB) return true;
  // "Soften the knees, then walk away" repeats the longer exit that also starts by softening the knees.
  const knees = (line: string) => /^soften (your |the )?knees\b/.test(normalizeLine(line));
  return knees(a) && knees(b);
}

function normalizeLine(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Drop lines that repeat an earlier teaching, even with small wording changes. */
function uniqLoose(lines: string[], already: string[] = []): string[] {
  const kept = [...already];
  const out: string[] = [];
  for (const raw of lines) {
    const text = raw.trim();
    if (!text) continue;
    const n = normalizeLine(text);
    const duplicate = kept.some((existing) => linesAreNearDuplicates(existing, text));
    if (duplicate) {
      const index = out.findIndex((existing) => linesAreNearDuplicates(existing, text));
      if (index >= 0 && text.length > out[index]!.length) out[index] = text;
      continue;
    }
    kept.push(text);
    out.push(text);
  }
  return out;
}

function isExitLine(line: string): boolean {
  return /\b(walk away|come out|exiting|to release|soften the knees before)\b/i.test(line);
}

function isBreathLine(line: string): boolean {
  return /\b(breath|breathe|inhale|exhale|nose)\b/i.test(line);
}

function derivedWhy(asana: Asana): string {
  const safeWhen = asana.bestFor.filter((item) => classifyBenefit(item).risk === "sensation");
  if (safeWhen.length === 0) return asana.summary;
  const phrases = safeWhen.slice(0, 3).map((item) => item.charAt(0).toLowerCase() + item.slice(1));
  const list =
    phrases.length === 1
      ? phrases[0]
      : `${phrases.slice(0, -1).join(", ")}, or ${phrases[phrases.length - 1]}`;
  return `${asana.summary} Use it for ${list}.`;
}

function catalogLevel(asana: Asana): VariationLevel {
  if (asana.difficulty === "Beginner") return "beginner";
  if (asana.difficulty === "Advanced") return "advanced";
  return "intermediate";
}

/** "You'll need a wall." / "Optional prop: a block." / "No props needed." */
export function poseEquipmentLines(asana: Asana, level: VariationLevel): string[] {
  const { required, optional } = poseEquipment(asana, level);
  const lines = [];
  if (required.length) lines.push(`You'll need ${equipmentSentence(required)}.`);
  if (optional.length) {
    lines.push(optionalPropsLine(equipmentNouns(optional.map((id) => EQUIPMENT_BY_ID[id])), optional.length));
  }
  return lines.length ? lines : ["No props needed."];
}

/** Authored poses are written phase by phase, so nothing is filtered or guessed. */
function guideFromLevel(
  asana: Asana,
  level: VariationLevel,
  guide: PoseLevelGuide,
  why?: string,
): PosePracticeGuide {
  const exit = [exactExitCueFor(asana)];
  if (/each side/i.test(asana.hold)) exit.push("Pause for a breath, then repeat on the other side.");
  return {
    why: why ?? derivedWhy(asana),
    when: asana.bestFor,
    benefits: asana.benefits,
    phases: [
      { id: "setup", title: PHASE_TITLES.setup, lines: guide.setup },
      { id: "enter", title: PHASE_TITLES.enter, lines: guide.enter },
      { id: "align", title: PHASE_TITLES.align, lines: [guide.hold, ...guide.align] },
      {
        id: "modify",
        title: PHASE_TITLES.modify,
        lines: [...guide.modify, ...poseEquipmentLines(asana, level)],
      },
      { id: "exit", title: PHASE_TITLES.exit, lines: exit },
    ],
  };
}

export function buildPosePracticeGuide(
  asana: Asana,
  level: VariationLevel = catalogLevel(asana),
): PosePracticeGuide {
  const authored = POSE_PRACTICE_GUIDES[asana.slug];
  const levelGuide = poseLevelGuide(asana.slug, level);
  if (levelGuide) return guideFromLevel(asana, level, levelGuide, authored?.why);
  const variation = asana.variations[level];
  const steps = stepsForVariation(asana, level).map((step) => step.text);
  const teaching = buildPoseExplanation(
    asana,
    level === "beginner" ? "Beginner" : level === "advanced" ? "Advanced" : "Intermediate",
  );
  const props = (variation?.props ?? []).filter((prop) => prop && prop !== "none");
  const variationDescription = variation?.description?.trim() ?? "";
  // Intermediate/advanced descriptions often just repeat the summary, and the
  // default beginner description is the modifications line. Neither is a setup.
  const variationIsDistinct =
    variationDescription.length > 0 &&
    variationDescription !== asana.summary.trim() &&
    variationDescription !== asana.modifications.trim();
  const setupCue = variationIsDistinct ? variationSetupCue(asana, level) : null;

  const setup = uniqLoose(
    setupCue
      ? [
          setupCue,
          ...(authored?.setup ?? []).filter(
            (line) => !/\b(feet|stance|heels|toes)\b/i.test(line),
          ),
        ]
      : authored?.setup?.length
        ? authored.setup
        : [`Start from ${startingPositionFor(asana)}.`],
  );
  const enterSteps =
    setupCue && steps.length > 1 && /\b(feet|stance|wall|kickstand|toes)\b/i.test(setupCue)
      ? steps.slice(1)
      : steps;
  const enter = uniqLoose(enterSteps, setup);
  const alignSource = authored
    ? authored.align
    : [asana.breathing, ...teaching.formCues.slice(0, 3)];
  const movedExits = alignSource.filter(isExitLine);
  const align = uniqLoose(
    [
      ...alignSource.filter((line) => !isExitLine(line)),
      alignSource.some(isBreathLine) ? "" : asana.breathing,
    ],
    [...setup, ...enter],
  );
  const modify = uniqLoose(
    [
      asana.modifications,
      props.length
        ? `Optional prop: ${props.join(", ")}.`
        : "No props needed.",
    ],
    [...setup, ...enter, ...align],
  );
  // uniqLoose returns a mutable array; keep a fallback so the phase is never empty.
  if (modify.length === 0) {
    modify.push(props.length ? `Optional prop: ${props.join(", ")}.` : "No props needed.");
  }
  const exitSource = [
    ...(authored?.exit ?? []),
    ...movedExits,
    exactExitCueFor(asana),
  ];
  const exit = uniqLoose(exitSource, [...setup, ...enter, ...align, ...modify]);
  if (exit.length === 0 && exitSource.length > 0) exit.push(exitSource[exitSource.length - 1]!);

  return {
    why: authored?.why ?? derivedWhy(asana),
    when: asana.bestFor,
    benefits: asana.benefits,
    phases: [
      { id: "setup", title: PHASE_TITLES.setup, lines: setup },
      { id: "enter", title: PHASE_TITLES.enter, lines: enter },
      { id: "align", title: PHASE_TITLES.align, lines: align },
      { id: "modify", title: PHASE_TITLES.modify, lines: modify },
      { id: "exit", title: PHASE_TITLES.exit, lines: exit },
    ],
  };
}
