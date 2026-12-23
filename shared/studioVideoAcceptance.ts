/**
 * Locked acceptance rules for standalone studio pose videos.
 *
 * A preview is public only after the export matches the catalog pose.
 * Caption checks are automatic. Framing, foot contact, palm direction and
 * cue/body sync still need a visual review of the actual frames before a
 * slug is added back to `studioPoseDemos`.
 */

export type StudioVideoAcceptance = {
  slug: string;
  /** Catalog lines the spoken/on-screen cues must stay inside. */
  catalogCues: readonly string[];
  /** Phrases that must appear in the caption track. */
  requiredCaptionPhrases: readonly string[];
  /** Phrases that mean the export invented a sequence the catalog does not teach. */
  forbiddenCaptionPhrases: readonly string[];
  /** Visual checks a reviewer must pass on landscape and portrait frames. */
  visualChecks: readonly string[];
};

export const MOUNTAIN_POSE_VIDEO_ACCEPTANCE: StudioVideoAcceptance = {
  slug: "tadasana",
  catalogCues: [
    "Stand at the top of your mat, feet together or hip-width apart, weight even across both feet.",
    "Engage the thighs, lift the kneecaps gently, and lengthen the tailbone down.",
    "Roll the shoulders back and down, arms relaxed alongside the body, palms facing forward.",
    "Crown of the head reaches upward; soften the face and breathe steadily.",
  ],
  requiredCaptionPhrases: [
    "feet together or hip-width",
    "weight even",
    "palms facing forward",
    "arms relaxed alongside",
  ],
  forbiddenCaptionPhrases: [
    "hand on your chest",
    "hand on chest",
    "float your arms",
    "open your arms",
    "step one foot",
    "stepping back",
    "bring your feet level",
  ],
  visualChecks: [
    "Both feet stay planted and fully in frame for the whole clip, including the first and last frames.",
    "The stance is feet together or hip-width apart, never mid-stride.",
    "Palms face forward with the arms relaxed alongside the body.",
    "The body matches the cue on screen at that timestamp.",
    "The clip starts and ends in the finished Mountain shape.",
    "No walking in, walking out, or cropped feet.",
  ],
};

const ACCEPTANCE_BY_SLUG: Record<string, StudioVideoAcceptance> = {
  tadasana: MOUNTAIN_POSE_VIDEO_ACCEPTANCE,
};

export function studioVideoAcceptance(slug: string): StudioVideoAcceptance | null {
  return ACCEPTANCE_BY_SLUG[slug] ?? null;
}

/** Caption-track failures. An empty list means the words can proceed to visual review. */
export function studioCaptionFailures(slug: string, captions: string): string[] {
  const rules = studioVideoAcceptance(slug);
  if (!rules) return [`No locked acceptance rules for ${slug}.`];
  const text = captions.toLowerCase();
  const failures: string[] = [];
  for (const phrase of rules.requiredCaptionPhrases) {
    if (!text.includes(phrase.toLowerCase())) {
      failures.push(`Missing catalog cue: ${phrase}`);
    }
  }
  for (const phrase of rules.forbiddenCaptionPhrases) {
    if (text.includes(phrase.toLowerCase())) {
      failures.push(`Invented cue: ${phrase}`);
    }
  }
  return failures;
}

export function studioCaptionsPass(slug: string, captions: string): boolean {
  return studioCaptionFailures(slug, captions).length === 0;
}
