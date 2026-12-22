import { studioPoseDemos } from "@shared/studioPreviews";

export { studioPoseDemos };

export const featuredStudioSlugs: readonly string[] = ["tadasana"].filter(
  (slug) => studioPoseDemos.has(slug),
);
