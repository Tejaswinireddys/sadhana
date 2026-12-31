/**
 * Build-time QA for the finished pose catalog.
 *
 * Flags caption, pronunciation, level-copy, usage, and prop-chip gaps that
 * showed up on the first eleven pose pages. The eleven finished slugs fail
 * the process; the rest of the catalog is reported so a wider pass can land
 * later without blocking this check.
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
import { poseEquipment } from "../client/src/lib/sessionEquipment.ts";
import { buildPosePracticeGuide } from "../client/src/lib/posePracticeGuide.ts";
import { buildPoseExplanation } from "../client/src/lib/poseExplanation.ts";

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

function teachingText(slug: string): string {
  const asana = asanaBySlug(slug);
  if (!asana) return "";
  const guide = buildPosePracticeGuide(asana, "beginner");
  const expl = buildPoseExplanation(asana, "Beginner");
  return [
    ...guide.phases.flatMap((phase) => phase.lines),
    ...expl.formCues,
    asana.variations.beginner.description,
    ...asana.variations.beginner.cues,
  ].join("\n");
}

function listedProps(slug: string): Set<string> {
  const asana = asanaBySlug(slug)!;
  const listed = poseEquipment(asana, "beginner");
  return new Set([
    ...listed.required.flatMap((choice) => choice.options),
    ...listed.optional,
    ...asana.variations.beginner.props.filter((prop) => prop !== "none"),
  ]);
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
  const beginnerSteps = teachingText(slug);
  if (slug === "virabhadrasana-ii" && /knee bends deep|parallel to the floor/i.test(beginnerFeel)) {
    issues.push({
      slug,
      check: "feel-this",
      detail: `Beginner "You'll feel this in" still says "${beginnerFeel}"`,
    });
  }
  if (slug === "paschimottanasana" && /straight legs/i.test(beginnerFeel) && /knees bent|bent knees/i.test(beginnerSteps)) {
    issues.push({
      slug,
      check: "feel-this",
      detail: `Beginner sensation mentions straight legs while the steps keep the knees bent`,
    });
  }
  if (
    slug === "prasarita-padottanasana" &&
    /crown releases down|head hangs free/i.test(beginnerFeel) &&
    /halfway|half fold|look at the floor/i.test(beginnerSteps)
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

  const mentioned = new Set<string>();
  const text = teachingText(slug);
  for (const prop of PROP_PATTERNS) {
    if (prop.pattern.test(text)) mentioned.add(prop.id);
  }
  const listed = listedProps(slug);
  for (const prop of mentioned) {
    if (prop === "wall" && /Chair Pose|Wall Splits/i.test(text)) continue;
    if (!listed.has(prop)) {
      issues.push({
        slug,
        check: "props",
        detail: `${prop} is named in beginner steps or cues but missing from the prop chips`,
      });
    }
  }

  if (POSE_LEVEL_GUIDES[slug]) {
    const cheek = /one cheek|switch cheeks|other cheek/i.test(text);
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
