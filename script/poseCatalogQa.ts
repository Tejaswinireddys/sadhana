/**
 * Build-time QA for the finished pose catalog.
 *
 * Flags caption, pronunciation, level-copy, usage, prop-chip, "No props
 * needed" clashes, and level-blind taglines that showed up on the first
 * eleven pose pages. The eleven finished slugs fail the process; the rest
 * of the catalog is reported so a wider pass can land later without
 * blocking this check.
 */
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ASANAS, asanaBySlug } from "../client/src/data/content.ts";
import { LIVE_ACTION_POSE_SLUGS } from "../client/src/data/liveActionPoseMedia.ts";
import { POSE_LEVEL_GUIDES } from "../client/src/data/poseLevelGuides.ts";
import { usagesForAsana } from "../client/src/data/asanaUsage.ts";
import {
  hasAuthoredPronunciation,
  pronunciationFor,
  shouldShowPronunciation,
} from "../client/src/lib/sanskritPronunciation.ts";
import { stretchZonesForLevel } from "../client/src/lib/stretchZones.ts";
import { poseEquipmentIds } from "../client/src/lib/sessionEquipment.ts";
import { buildPosePracticeGuide, poseEquipmentLines } from "../client/src/lib/posePracticeGuide.ts";
import { buildPoseExplanation } from "../client/src/lib/poseExplanation.ts";
import { buildPoseLesson } from "../client/src/lib/poseLesson.ts";
import { poseSummaryForLevel } from "../client/src/lib/poseSummary.ts";
import type { VariationLevel } from "../client/src/data/poseDemoAvailability.ts";

export const FINISHED_POSE_SLUGS = [
  "tadasana",
  "uttanasana",
  "savasana",
  "urdhva-hastasana",
  "vrksasana",
  "virabhadrasana-ii",
  "balasana",
  "salamba-balasana",
  "paschimottanasana",
  "janu-sirsasana",
  "prasarita-padottanasana",
] as const;

const LIVE_ACTION = new Set<string>(LIVE_ACTION_POSE_SLUGS);

const PROP_PATTERNS: Array<{ id: string; pattern: RegExp }> = [
  { id: "bolster", pattern: /\bbolsters?\b/i },
  { id: "pillow", pattern: /\b(?:pillows?|cushions?)\b/i },
  { id: "blanket", pattern: /\bblankets?\b/i },
  { id: "block", pattern: /\bblocks?\b/i },
  { id: "strap", pattern: /\b(?:straps?|belts?)\b/i },
  { id: "chair", pattern: /\bchairs?\b/i },
  { id: "wall", pattern: /\bwall\b/i },
  { id: "towel", pattern: /\btowels?\b/i },
  { id: "wedge", pattern: /\bwedges?\b/i },
];

export type PoseQaIssue = {
  slug: string;
  check: string;
  detail: string;
};

function nonEmpty(file: string): boolean {
  try {
    return existsSync(file) && statSync(file).size > 0;
  } catch {
    return false;
  }
}

const LEVELS: VariationLevel[] = ["beginner", "intermediate", "advanced"];
const LEVEL_LABEL = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

function teachingText(slug: string, level: VariationLevel = "beginner"): string {
  const asana = asanaBySlug(slug);
  if (!asana) return "";
  const guide = buildPosePracticeGuide(asana, level);
  const expl = buildPoseExplanation(asana, LEVEL_LABEL[level]);
  const lesson = buildPoseLesson({ slug, level });
  return [
    ...guide.phases.filter((phase) => phase.id !== "exit").flatMap((phase) => phase.lines),
    ...expl.formCues,
    asana.variations[level].description,
    ...asana.variations[level].cues,
    ...(lesson?.steps.map((step) => step.text) ?? []),
  ].join("\n");
}

function mentionedProps(text: string): Set<string> {
  const mentioned = new Set<string>();
  for (const prop of PROP_PATTERNS) {
    if (prop.pattern.test(text)) mentioned.add(prop.id);
  }
  return mentioned;
}

function skipNamedPose(prop: string, text: string): boolean {
  return prop === "wall" && /Chair Pose|Wall Splits/i.test(text);
}

/** Props the header badge and Cues chips actually print for this level. */
function displayedChipProps(slug: string, level: VariationLevel): Set<string> {
  const asana = asanaBySlug(slug)!;
  const lesson = buildPoseLesson({ slug, level });
  return new Set([...(lesson?.props ?? []), ...poseEquipmentIds(asana, level)]);
}

export function inspectPose(root: string, slug: string): PoseQaIssue[] {
  const issues: PoseQaIssue[] = [];
  const asana = asanaBySlug(slug);
  if (!asana) {
    issues.push({ slug, check: "catalog", detail: "pose is missing from the catalog" });
    return issues;
  }

  if (LIVE_ACTION.has(slug)) {
    const vtt = path.join(root, "client/public/captions/poses", `${slug}.vtt`);
    if (!nonEmpty(vtt)) {
      issues.push({ slug, check: "captions", detail: "live-action video has no .vtt caption file" });
    }
  }

  if (shouldShowPronunciation(asana.english, asana.sanskrit) && !hasAuthoredPronunciation(slug)) {
    const pron = pronunciationFor(slug, asana.sanskrit);
    issues.push({
      slug,
      check: "pronunciation",
      detail: `generic fallback "${pron.approx} · ${pron.transliteration}"`,
    });
  }

  const beginnerZones = stretchZonesForLevel(slug, "beginner", asana.stretchZones);
  const beginnerFeel = beginnerZones.map((zone) => zone.sensation).join(" ");
  const beginnerStepsForFeel = teachingText(slug);
  if (slug === "virabhadrasana-ii" && /knee bends deep|parallel to the floor/i.test(beginnerFeel)) {
    issues.push({
      slug,
      check: "feel-this",
      detail: `Beginner "You'll feel this in" still says "${beginnerFeel}"`,
    });
  }
  if (slug === "paschimottanasana" && /straight legs/i.test(beginnerFeel) && /knees bent|bent knees/i.test(beginnerStepsForFeel)) {
    issues.push({
      slug,
      check: "feel-this",
      detail: `Beginner sensation mentions straight legs while the steps keep the knees bent`,
    });
  }
  if (
    slug === "prasarita-padottanasana" &&
    /crown releases down|head hangs free/i.test(beginnerFeel) &&
    /halfway|half fold|look at the floor/i.test(beginnerStepsForFeel)
  ) {
    issues.push({
      slug,
      check: "feel-this",
      detail: `Beginner sensation has the head hanging while the steps stay in a half fold`,
    });
  }

  if (usagesForAsana(slug).length === 0) {
    issues.push({ slug, check: "practice-it-in", detail: "no mood session, flow, or profile maps this pose" });
  }

  const beginnerSteps = teachingText(slug, "beginner");
  const tagline = poseSummaryForLevel(slug, "beginner", asana.summary);
  if (/straight legs/i.test(tagline) && /knees bent|bent knees|bend(?:ing)? (?:your |the )?knees/i.test(beginnerSteps)) {
    issues.push({
      slug,
      check: "tagline",
      detail: `Beginner tagline says straight legs while the steps keep the knees bent: "${tagline}"`,
    });
  }
  if (
    /deep bend|parallel to the floor/i.test(tagline) &&
    /partway|smaller range|shorten/i.test(beginnerSteps)
  ) {
    issues.push({
      slug,
      check: "tagline",
      detail: `Beginner tagline describes a deep bend while the steps stay partway: "${tagline}"`,
    });
  }

  for (const level of LEVELS) {
    const text = teachingText(slug, level);
    const mentioned = mentionedProps(text);
    const chips = displayedChipProps(slug, level);
    const chipLines = poseEquipmentLines(asana, level);
    const noProps = chipLines.some((line) => /no props needed/i.test(line));
    for (const prop of mentioned) {
      if (skipNamedPose(prop, text)) continue;
      if (!chips.has(prop)) {
        issues.push({
          slug,
          check: "props",
          detail: `${prop} is named in ${level} steps or cues but missing from the prop chips`,
        });
      }
      if (noProps) {
        issues.push({
          slug,
          check: "no-props",
          detail: `${level} chips say "No props needed" while steps or cues mention a ${prop}`,
        });
      }
    }
  }

  if (POSE_LEVEL_GUIDES[slug]) {
    const cheek = /one cheek|switch cheeks|other cheek/i.test(teachingText(slug));
    if (slug === "salamba-balasana" && cheek) {
      issues.push({
        slug,
        check: "copy",
        detail: "Supported Child's Pose still asks for a cheek turn; the picture rests the forehead down",
      });
    }
  }

  return issues;
}

export function scanPoseCatalog(root: string): {
  finished: PoseQaIssue[];
  rest: PoseQaIssue[];
} {
  const finishedSet = new Set<string>(FINISHED_POSE_SLUGS);
  const finished: PoseQaIssue[] = [];
  const rest: PoseQaIssue[] = [];
  for (const asana of ASANAS) {
    const issues = inspectPose(root, asana.slug);
    if (finishedSet.has(asana.slug)) finished.push(...issues);
    else rest.push(...issues);
  }
  return { finished, rest };
}

async function main(): Promise<void> {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const report = scanPoseCatalog(root);
  for (const issue of report.finished) {
    console.error(`FAIL ${issue.slug} [${issue.check}]: ${issue.detail}`);
  }
  for (const issue of report.rest) {
    console.log(`REPORT ${issue.slug} [${issue.check}]: ${issue.detail}`);
  }
  console.log(
    `Finished poses: ${report.finished.length} issue(s). Rest of catalog: ${report.rest.length} report(s).`,
  );
  if (report.finished.length > 0) process.exitCode = 1;
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
