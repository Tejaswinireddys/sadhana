/**
 * Pose-page tagline for the selected level.
 *
 * The catalog summary describes the full pose. Seated Forward Bend's
 * "over straight legs" is true of the advanced shape and false of Beginner,
 * which keeps the knees bent, sits on a cushion, and holds a strap.
 */
import type { VariationLevel } from "@/data/poseDemoAvailability";

const LEVEL_SUMMARIES: Record<string, Partial<Record<VariationLevel, string>>> = {
  paschimottanasana: {
    beginner:
      "A quieting seated fold with bent knees, a cushion under the hips, and a strap in hand.",
    intermediate: "A quieting forward fold over extended legs.",
    advanced: "A quieting forward fold over straight legs.",
  },
};

/** Tagline for the pose page at this level, falling back to the catalog summary. */
export function poseSummaryForLevel(
  slug: string,
  level: VariationLevel,
  fallback: string,
): string {
  return LEVEL_SUMMARIES[slug]?.[level] ?? fallback;
}
