/**
 * Intake log for synthetic (AI-generated) trainer clips that exist but are not
 * in the app.
 *
 * Why a separate list: `INSTRUCTOR_CLIP_MANIFEST` drives what the player shows.
 * A draft does not belong there until it has a hosted source, full
 * prepare/enter/hold/exit coverage and a qualified reviewer. Keeping drafts
 * here means their provenance is written down the day they are made, without
 * any chance of a draft reaching a practitioner.
 *
 * Every row separates what was measured from what was only observed. Nothing here is
 * reviewed, cleared or approved. The media files stay outside the repository;
 * `localFile` is where the person who downloaded it keeps it.
 *
 * See docs/media-provenance-and-rights.md.
 */
import {
  REQUIRED_PHASES,
  hasPlayableSource,
  isMovementDemonstration,
  manifestViolations,
  type AiGenerationRecord,
  type InstructorClipManifest,
} from "./instructorMediaManifest";

export type DraftIntake = {
  /** File name as downloaded. The file is not copied into the repo. */
  localFile: string;
  /** SHA-256 of that file, so a later copy can be matched to this record. */
  sha256: string | null;
  receivedOn: string;
  /** Measured from the file itself (ffprobe / frame inspection). */
  measured: string[];
  /**
   * Skydive assistant observations: what an AI assistant saw and heard when
   * viewing the file. Not a qualified review, an approval or a clearance, and
   * not checked here.
   */
  assistantObservations: string[];
  /**
   * Who cleared distribution rights (person or counsel, with date), or null.
   * Set by a human after review; never by code.
   */
  rightsClearedBy: string | null;
};

export type GeneratedTrainerDraft = {
  clip: InstructorClipManifest;
  intake: DraftIntake;
};

/** Gemini app guidelines link supplied by the project owner (generation + distribution rules). */
export const GEMINI_APPS_POLICY_URL = "https://support.google.com/gemini/answer/18481641";
/** Google Terms of Service: ownership of generated content (this is not clearance). */
export const GOOGLE_TERMS_URL = "https://policies.google.com/terms";

const GEMINI_APP_PRO: Omit<AiGenerationRecord, "soundtrack" | "soundtrackRightsNote" | "visibleWatermarkRetained"> = {
  service: "Google Gemini app — video generation (text-only prompt)",
  plan: "Gemini Pro consumer subscription. Not Gemini API access; app terms and API terms differ.",
  accountHolder: "Project collaborator's own Google account (not the repository owner's account)",
  termsReferences: [GEMINI_APPS_POLICY_URL, GOOGLE_TERMS_URL],
  promptRef: null,
  syntheticPerformer: true,
};

function draftClip(opts: {
  n: number;
  /** Catalog slug the draft is meant to teach. Defaults to Mountain Pose. */
  slug?: string;
  capturedOn: string;
  ai: AiGenerationRecord;
  durationSec: number | null;
  notes: string;
}): InstructorClipManifest {
  return {
    clipId: `pilot-${opts.slug ?? "tadasana"}/intermediate/both/front/ai-draft-${opts.n}`,
    poseId: `pilot-${opts.slug ?? "tadasana"}`,
    variantId: "intermediate",
    side: "both",
    angle: "front",
    segments: [],
    durationSec: opts.durationSec,
    sources: { hls: null, mp4: null, webm: null },
    poster: null,
    captionsVtt: null,
    narration: { url: null, cues: [] },
    equipment: [],
    modifies: null,
    provenance: {
      sourceKind: "ai_generated",
      creator: "Generated in the Gemini app for Sadhana; synthetic performer, not a filmed person",
      capturedOn: opts.capturedOn,
      rights: "internal_render",
      rightsNote:
        "Google's terms say it does not claim ownership of generated content. That is not clearance for this clip, its audio, or any jurisdiction. Not cleared for release.",
      generatedWith: "Google Gemini app video generation (model version not recorded in the file)",
      aiGeneration: opts.ai,
    },
    review: {
      stage: "draft",
      reviewer: null,
      reviewedOn: null,
      reviewerQualification: null,
      version: `0.0.${opts.n}`,
      notes: opts.notes,
    },
    label: "AI-generated trainer preview (draft) — not shown in the app.",
    missingAssetId: `filmed-instructor/${opts.slug ?? "tadasana"}/front`,
  };
}

export const GENERATED_TRAINER_DRAFTS: GeneratedTrainerDraft[] = [
  {
    clip: draftClip({
      n: 1,
      capturedOn: "2026-12-17",
      durationSec: 10.03,
      ai: {
        ...GEMINI_APP_PRO,
        visibleWatermarkRetained: true,
        soundtrack: "unknown",
        soundtrackRightsNote: "",
      },
      notes:
        "Draft only. Shows a standing arm-raise rather than a Mountain Pose hold; hands leave the frame at the top of the lift; no spoken coaching. Needs a qualified teacher's review.",
    }),
    intake: {
      localFile: "gemini_generated_video_fcf6009b.mp4",
      sha256: "17cadd289cba433641989f7d691ba33cfa3d4785f66405cb45364b8e2f8f485f",
      receivedOn: "2026-12-17",
      measured: [
        "10.03 s, 1280×720 at 24 fps, H.264 video with an AAC audio track",
        "The provider's sparkle watermark is visible bottom-right in sampled frames",
        "Sampled frames show arms lifting overhead and the hands leaving the top of the frame",
      ],
      assistantObservations: [
        "Text-only prompt; prompt text not saved in the repository",
        "Music and breathing sounds audible; no spoken coaching",
      ],
      rightsClearedBy: null,
    },
  },
  {
    clip: draftClip({
      n: 2,
      capturedOn: "2026-12-17",
      durationSec: null,
      ai: {
        ...GEMINI_APP_PRO,
        // From Skydive assistant observations; not frame-checked here.
        visibleWatermarkRetained: true,
        soundtrack: "speech_and_music",
        soundtrackRightsNote: "",
      },
      notes:
        "Draft only, partial preview. Skydive assistant observations: full-body synthetic instructor standing, one spoken cue, music audible although the prompt asked for none. Not frame-checked.",
    }),
    intake: {
      localFile: "gemini_generated_video_09016a0e.mp4",
      sha256: null,
      receivedOn: "2026-12-17",
      measured: [],
      assistantObservations: [
        "Full-body synthetic instructor standing",
        "Speaks one cue: “Stand comfortably, relax your shoulders, and breathe naturally”",
        "Music audible although the prompt asked for no music",
        "Visible watermark present (to be kept)",
      ],
      rightsClearedBy: null,
    },
  },
  {
    clip: draftClip({
      n: 3,
      capturedOn: "2026-12-17",
      durationSec: null,
      ai: {
        ...GEMINI_APP_PRO,
        // From Skydive assistant observations; not frame-checked here.
        visibleWatermarkRetained: true,
        soundtrack: "speech_and_music",
        soundtrackRightsNote: "",
      },
      notes:
        "Draft only. Skydive assistant observations: synthetic full-body instructor raising the arms to shoulder height and lowering them (an arm movement, not a full Mountain Pose lesson), one spoken cue, tonal music audible although the prompt asked for none. No motion, anatomy, audio or rights review.",
    }),
    intake: {
      localFile: "gemini_generated_video_cff21883.mp4",
      sha256: null,
      receivedOn: "2026-12-17",
      measured: [],
      assistantObservations: [
        "About 2.0 MB",
        "Synthetic full-body instructor raising the arms to shoulder height and lowering them",
        "Speaks one cue: “Lift gently, then lower your arms”",
        "Tonal background / music audible although the prompt asked for no music",
        "Visible watermark present (to be kept)",
      ],
      rightsClearedBy: null,
    },
  },
  {
    clip: draftClip({
      n: 4,
      slug: "marjaryasana-bitilasana",
      capturedOn: "2026-12-17",
      durationSec: null,
      ai: {
        ...GEMINI_APP_PRO,
        // From Skydive assistant observations; not frame-checked here.
        visibleWatermarkRetained: true,
        soundtrack: "unknown",
        soundtrackRightsNote: "",
      },
      notes:
        "Draft only, short. Skydive assistant observations: synthetic cat/tabletop movement with ambient audio and a visible Gemini mark. Not a qualified review.",
    }),
    intake: {
      localFile: "gemini_generated_video_545eaabf.mp4",
      sha256: null,
      receivedOn: "2026-12-17",
      measured: [],
      assistantObservations: [
        "Short synthetic cat/tabletop (Cat–Cow) draft",
        "Visible Gemini mark (to be kept)",
        "Ambient audio; source not identified",
      ],
      rightsClearedBy: null,
    },
  },
];

/**
 * Plain-language list of what stands between a draft and publication.
 * Returned as sentences so docs, tests and any future admin screen agree.
 */
export function releaseBlockers(draft: GeneratedTrainerDraft): string[] {
  const { clip, intake } = draft;
  const out: string[] = [];
  const ai = clip.provenance.aiGeneration;

  if (clip.review.stage !== "published" || !clip.review.reviewer) {
    out.push("Not reviewed by a qualified yoga teacher for pose accuracy, cueing and safety");
  }
  const present = new Set(clip.segments.map((s) => s.phase));
  const missing = REQUIRED_PHASES.filter((p) => !present.has(p));
  if (missing.length) out.push(`Missing phase coverage: ${missing.join(", ")}`);
  if (!hasPlayableSource(clip)) out.push("No hosted source (file is kept outside the app)");
  if (!clip.captionsVtt) out.push("No captions timed to this clip");
  if (!ai || ai.soundtrack === "unknown") out.push("Soundtrack not identified");
  else if (ai.soundtrack !== "none" && !ai.soundtrackRightsNote.trim()) {
    out.push("Audio rights not cleared (music and/or voice)");
  }
  if (!ai?.promptRef) out.push("Prompt not saved with the asset");
  if (!intake.sha256) out.push("File not yet fingerprinted (SHA-256)");
  if (!intake.rightsClearedBy?.trim()) {
    out.push("Rights for distribution not cleared (provider terms alone are not clearance)");
  }
  for (const v of manifestViolations(clip)) out.push(v);
  return out;
}

/** True only if a draft could be shown as instruction. Currently never. */
export function draftIsPublishable(draft: GeneratedTrainerDraft): boolean {
  return isMovementDemonstration(draft.clip) && releaseBlockers(draft).length === 0;
}
