/**
 * Related-pose ranking for the detail page.
 *
 * A photographic still next to a flat cream drawing made the row look
 * unfinished. Prefer poses that ship a live-action still, then fill with
 * illustrations of the same category.
 */
import { ASANAS, type Asana } from "@/data/content";
import { isLiveActionPoseMedia } from "@/data/liveActionPoseMedia";

export function relatedPosesFor(asana: Asana, limit = 8): Asana[] {
  const others = ASANAS.filter((pose) => pose.slug !== asana.slug && pose.category === asana.category);
  const sameDifficulty = others.filter((pose) => pose.difficulty === asana.difficulty);
  const rest = others.filter((pose) => pose.difficulty !== asana.difficulty);
  const ranked = [...sameDifficulty, ...rest];
  const photos = ranked.filter((pose) => isLiveActionPoseMedia(pose.slug));
  const drawings = ranked.filter((pose) => !isLiveActionPoseMedia(pose.slug));
  return [...photos, ...drawings].slice(0, limit);
}
