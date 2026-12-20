import { studioPoseDemos } from "@shared/studioPreviews";

export { studioPoseDemos };

export const featuredStudioSlugs: readonly string[] = ["tadasana", "vrksasana"].filter(
  (slug) => studioPoseDemos.has(slug),
);
