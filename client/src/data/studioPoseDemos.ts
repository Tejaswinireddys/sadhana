import { studioPoseDrafts } from "./studioPoseDrafts";

/** Only local development builds may offer these unreviewed previews. */
export const studioPoseDemos: typeof studioPoseDrafts = import.meta.env?.DEV ? studioPoseDrafts : new Map();

export const featuredStudioSlugs: readonly string[] = ["tadasana", "vrksasana"].filter(
  (slug) => studioPoseDemos.has(slug),
);
