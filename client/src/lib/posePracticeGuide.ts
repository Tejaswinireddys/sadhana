/**
 * Scannable pose-page guide: why / when, then a complete how-to.
 *
 * Derived from catalog fields, variation steps, and the lesson exit cue so
 * every pose gets Setup → Enter → Align & breath → Modifications → Exit.
 * The eight starter/featured poses add authored detail in posePracticeGuides.
 */
import type { Asana } from "@/data/content";
import { POSE_PRACTICE_GUIDES } from "@/data/posePracticeGuides";
import { classifyBenefit } from "@/lib/benefitClaims";
import { buildPoseExplanation } from "@/lib/poseExplanation";
import {
  exactExitCueFor,
  startingPositionFor,
  stepsForVariation,
  variationSetupCue,
  type VariationLevel,
} from "@/lib/poseLesson";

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

/** Display-only exits where the lesson's generic standing cue would be wrong. */
const DISPLAY_EXITS: Record<string, string> = {
  "urdhva-hastasana":
    "Exhale to lower both arms out to the sides and return them beside the body, keeping the feet grounded in Mountain Pose.",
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

export function buildPosePracticeGuide(
  asana: Asana,
  level: VariationLevel = catalogLevel(asana),
): PosePracticeGuide {
  const authored = POSE_PRACTICE_GUIDES[asana.slug];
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

  const setup = uniq([
    setupCue ?? `Start from ${startingPositionFor(asana)}.`,
    ...(authored?.setup ?? []),
  ]);
  const enter = uniq(steps);
  const align = uniq(
    authored
      ? [...authored.align, asana.breathing]
      : [asana.breathing, ...teaching.formCues.slice(0, 3)],
  );
  const modify = uniq([
    asana.modifications,
    props.length ? `Props that help: ${props.join(", ")}.` : "No props needed.",
  ]);
  const exit = uniq([DISPLAY_EXITS[asana.slug] ?? exactExitCueFor(asana)]);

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
