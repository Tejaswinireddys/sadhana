/**
 * The hold a pose card prints. It is the hold the pose page will show when the
 * card is opened, not the catalog's range across every level.
 */
import type { Asana } from "@/data/content";
import { formatHoldLabel } from "@/lib/formatDuration";
import { openingPoseLevel } from "@/lib/poseLevelPrefs";

export function libraryHoldSeconds(asana: Asana): number {
  return asana.variations[openingPoseLevel(asana)].holdSeconds;
}

export function libraryHoldLabel(asana: Asana): string {
  const level = openingPoseLevel(asana);
  const hold = formatHoldLabel(
    libraryHoldSeconds(asana),
    /each side/i.test(asana.hold) ? "each" : "once",
  );
  // Name the level only when it is not the one already on the card's badge.
  return level === asana.difficulty.toLowerCase()
    ? hold
    : `${hold} · ${level[0]!.toUpperCase()}${level.slice(1)}`;
}
