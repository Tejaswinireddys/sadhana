/**
 * Repository-wide media provenance ledger: one row per family of shipped media,
 * saying what it actually is, where it came from as far as the repo shows, and
 * what is unresolved before a public release.
 *
 * This is a record, not a clearance. `clearedForPublicRelease` is false for
 * every row until a named person has reviewed the rights for that family; no
 * code path may flip it. See docs/media-provenance-and-rights.md.
 */

export type MediaFamilyId =
  | "pose-illustrations"
  | "pose-crossfade-clips"
  | "pose-live-action-clips"
  | "narrated-slide-walkthroughs"
  | "ai-trainer-v3"
  | "pose-narration-audio"
  | "kids-media"
  | "product-overview-video"
  | "generated-trainer-drafts";

export type MediaFamily = {
  id: MediaFamilyId;
  /** Where it lives. */
  paths: string[];
  /** What a viewer actually sees or hears — plain description, no marketing. */
  whatItIs: string;
  /** Does it show a real, filmed person? */
  depictsFilmedPerson: false;
  /** Generator / tool, as far as the repo records it. "Not recorded" when unknown. */
  source: string;
  /** How the app presents it today. */
  presentedAs: string;
  /** Unresolved issues to settle before releasing to everyone. */
  openIssues: string[];
  clearedForPublicRelease: false;
};

export const MEDIA_PROVENANCE_LEDGER: MediaFamily[] = [
  {
    id: "pose-illustrations",
    paths: ["client/public/poses/*.png|webp", "client/public/poses/thumbs/"],
    whatItIs:
      "Still illustrations of a drawn practitioner for most catalog poses. Eight starter/featured slugs now use a photorealistic studio still matching the live-action clip.",
    depictsFilmedPerson: false,
    source:
      "Not recorded for most files. script/gen-pose-gemini.ts can regenerate some with a Gemini image model via GEMINI_API_KEY. Live-action stills: generator not recorded in this repo.",
    presentedAs: "Pose reference images; labelled static reference while teaching.",
    openIssues: [
      "Generator, account, plan and date are not recorded per image",
      "Some images are reviewed as not matching their instructions (poseImageAccuracy.ts)",
      "Live-action stills look like a real person; whether the performer resembles an identifiable person has not been checked",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "pose-crossfade-clips",
    paths: ["client/public/videos/poses/{slug}.mp4|webm"],
    whatItIs:
      "~5 s crossfades between 2–3 stills. For most poses the first still is a different pose picked by category. Eight slugs now ship live-action clips instead (see pose-live-action-clips).",
    depictsFilmedPerson: false,
    source: "script/gen-pose-videos.ts (ffmpeg, from the illustrations above).",
    presentedAs: "Looping decoration on idle pose pages, cards and search; refused while teaching.",
    openIssues: [
      "Inherits the illustrations' unrecorded provenance",
      "docs/pose-videos.md calls these “HD how-to video”; they are not movement demonstrations",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "pose-live-action-clips",
    paths: [
      "client/public/videos/poses/tadasana.mp4|webm",
      "client/public/videos/poses/uttanasana.mp4|webm",
      "client/public/videos/poses/savasana.mp4|webm",
      "client/public/videos/poses/urdhva-hastasana.mp4|webm",
      "client/public/videos/poses/vrksasana.mp4|webm",
      "client/public/videos/poses/virabhadrasana-ii.mp4|webm",
      "client/public/videos/poses/balasana.mp4|webm",
      "client/public/videos/poses/salamba-balasana.mp4|webm",
      "client/public/videos/poses/paschimottanasana.mp4|webm",
      "client/public/videos/poses/janu-sirsasana.mp4|webm",
      "client/public/videos/poses/prasarita-padottanasana.mp4|webm",
    ],
    whatItIs:
      "720×1280 silent photorealistic clips of one instructor in a minimalist studio. All eight starter and featured poses are ~60 s full sequences. Same person and outfit across the eight files.",
    depictsFilmedPerson: false,
    source:
      "Not recorded. Six-second set delivered as sadhana-real-poses; 60 s starter set delivered as sadhana-starter-60s with a manifest dated 2026-12-28; 60 s featured set delivered as sadhana-batch2 with manifests dated 2026-12-29.",
    presentedAs:
      "Preview labelled “AI-generated preview”; plays once and holds the last frame. The eight full sequences may play on the pose page and in the guided player, locked to the matching voiceover. They are not reviewed movement demonstrations.",
    openIssues: [
      "Generator, account, plan, prompt and terms are not recorded",
      "Whether the performer resembles a real person has not been checked",
      "No qualified teacher's review on record, so the clips are not treated as reviewed instruction",
      "Most clips open on a setup shape and finish in the named pose, so they are not seamless loops",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "narrated-slide-walkthroughs",
    paths: ["assets/gemini-videos/{slug}.mp4|vtt|jpg|json"],
    whatItIs:
      "Narrated slideshows: a pose illustration beside step text, with recorded narration. No moving person.",
    depictsFilmedPerson: false,
    source: "server/localPoseVideo.ts (model field “local-narrated-walkthrough”), built from the illustrations and narration audio.",
    presentedAs: "“Narrated slide walkthrough” card on the pose page.",
    openIssues: [
      "Inherits the illustrations' and narration's open issues",
      "The same catalog illustration is shown on every step, including entry and the other shape of a two-shape practice",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "ai-trainer-v3",
    paths: ["client/public/videos/ai-trainer/*-v3.mp4|jpg", "client/public/captions/ai-trainer/"],
    whatItIs:
      "About 2½ minutes per pose for three poses: a photorealistic synthetic trainer in a 16:9 window on a 720×1280 slide with captions.",
    depictsFilmedPerson: false,
    source: "Not recorded. docs/ai-trainer-lessons.md says the generator is not in this repo.",
    presentedAs: "“AI trainer preview” with an AI-generated label outside the video; not a reviewed demonstration.",
    openIssues: [
      "Generator, account, plan, prompt and terms are not recorded",
      "Commit 52d42a8 re-encoded the files and removed the burned-in “AI-generated demonstration” pill; the player also crops to the trainer window. The in-frame disclosure is gone",
      "Whether the performer resembles a real person has not been checked",
      "Soundtrack rights not recorded",
      "No qualified teacher's review on record",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "pose-narration-audio",
    paths: ["client/public/voice/pose-*.mp3", "client/public/voice/timings/"],
    whatItIs: "Synthetic female voice reading each pose's steps.",
    depictsFilmedPerson: false,
    source:
      "script/gen-missing-voices.py and regen-pose-narration.py use edge-tts (voice en-US-JennyNeural). The eight starter and featured MP3s were delivered as edge-tts en-US-AriaNeural at rate -6% with the 60 s packages.",
    presentedAs: "Coaching voice in guided sessions and pose lessons.",
    openIssues: [
      "edge-tts is an unofficial client for Microsoft's online read-aloud voice; whether commercial redistribution of its output is permitted is unresolved",
      "README calls it a calm female voice; it should say it is synthetic",
    ],
    clearedForPublicRelease: false,
  },
  {
    id: "kids-media",
    paths: ["client/public/kids/", "client/public/videos/kids/"],
    whatItIs: "Kids pose illustrations and crossfade clips built from them.",
    depictsFilmedPerson: false,
    source: "Clips: script/gen-kids-pose-videos.ts. Illustrations: not recorded.",
    presentedAs: "Kids section, behind the parent gate.",
    openIssues: ["Illustration provenance not recorded", "Children's content may carry extra obligations by jurisdiction"],
    clearedForPublicRelease: false,
  },
  {
    id: "product-overview-video",
    paths: ["client/public/videos/product-overview.mp4|webm"],
    whatItIs: "Screen recording of the app.",
    depictsFilmedPerson: false,
    source: "script/record-product-demo.mjs (Playwright) + encode-product-demo.mjs.",
    presentedAs: "Landing page product demo.",
    openIssues: ["Shows whatever media it recorded; inherits those families' issues"],
    clearedForPublicRelease: false,
  },
  {
    id: "generated-trainer-drafts",
    paths: ["(outside the repo) see generatedTrainerDrafts.ts"],
    whatItIs: "Short synthetic Mountain Pose previews made in the Gemini app. Drafts.",
    depictsFilmedPerson: false,
    source: "Google Gemini app, a collaborator's Pro subscription. Text-only prompts.",
    presentedAs: "Not shown in the app.",
    openIssues: ["See releaseBlockers() for each draft"],
    clearedForPublicRelease: false,
  },
];
