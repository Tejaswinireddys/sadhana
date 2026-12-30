/**
 * Per-pose difficulty path. The LEVEL chips used to reset on reload because
 * the choice lived only in React state.
 */
import { KEYS, defaultPoseLevel, readJson, readString, writeJson } from "@/lib/localPrefs";

export type PoseLevel = "beginner" | "intermediate" | "advanced";

const LEVELS = new Set<PoseLevel>(["beginner", "intermediate", "advanced"]);

function isPoseLevel(value: unknown): value is PoseLevel {
  return typeof value === "string" && LEVELS.has(value as PoseLevel);
}

export function readPoseLevel(slug: string): PoseLevel | null {
  if (!slug) return null;
  const saved = readJson<Record<string, unknown>>(KEYS.poseLevels, {});
  const value = saved[slug];
  return isPoseLevel(value) ? value : null;
}

export function writePoseLevel(slug: string, level: PoseLevel): void {
  if (!slug) return;
  const saved = readJson<Record<string, unknown>>(KEYS.poseLevels, {});
  writeJson(KEYS.poseLevels, { ...saved, [slug]: level });
}

/**
 * The level a pose page opens at. The library card uses it too: cards printed
 * the catalog's range ("5–10 min") while the page held for the chosen level
 * ("3 min"), so nine of eleven poses disagreed with their own card.
 */
export function openingPoseLevel(asana: { slug: string; difficulty: string }): PoseLevel {
  return (
    readPoseLevel(asana.slug) ??
    defaultPoseLevel(readString(KEYS.experienceLevel), asana.difficulty)
  );
}
