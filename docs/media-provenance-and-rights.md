# Media provenance, rights and release blockers

Status as of 2026-12-17. **Nothing listed here is cleared for a public release.**
This is a record of what the repository shows and what is still open, not legal
advice, and it does not make legal risk zero. Have a qualified person (counsel
for rights, a registered yoga teacher for safety) settle each open item and
write their name and date here before releasing to everyone.

Machine-readable versions, pinned by tests:

- `client/src/data/mediaProvenanceLedger.ts`: one row per family of shipped media
- `client/src/data/generatedTrainerDrafts.ts`: synthetic trainer drafts kept
  out of the app, each with `releaseBlockers()`
- `client/src/data/instructorMediaManifest.ts`: the publish gate for anything
  shown as a movement demonstration

## Standalone studio previews

The [studio lessons](studio-lessons.md) are separate from the Gemini
drafts and the earlier AI trainer v3 files. These locally rendered exports
are versioned under `media/videos/studio/`. Mountain Pose `tadasana-v5` is
kept on disk and withheld from the public list because the clip does not
match the catalog pose. Instructor review and distribution rights clearance
remain open. The teaching manifest, AI trainer v3 hold and class approval
checks are unchanged.

## What the app shows today

No media in the app shows a real, filmed person teaching. In particular:

| Family | What it actually is | Shown as |
| --- | --- | --- |
| Pose illustrations (207) | Drawn stills for most poses. Eight starter/featured slugs use a photorealistic studio still | Reference images; labelled static reference while teaching |
| `videos/poses/*` (207) | ~5 s crossfades of 2–3 stills, often opening on a different pose. Eight slugs ship photorealistic studio clips instead: three starter poses are ~60 s full sequences, the other five are ~6 s | Idle decoration labelled “AI-generated preview”. Starter sequences may play in the guided starter player; they are not reviewed movement demonstrations |
| `assets/gemini-videos/*` | Local narrated slideshows (illustration + step text + synthetic voice) | "Narrated slide walkthrough" card (copy corrected in this change) |
| `videos/ai-trainer/*-v3` (3 poses) | Photoreal **synthetic** trainer on a slide. Generator not in repo | **On release hold**: not played anywhere (see below). Files kept |
| Narration MP3s | edge-tts. Most poses use `en-US-JennyNeural`. The three starter poses (`tadasana`, `uttanasana`, `savasana`) use `en-US-AriaNeural` at rate `-6%`, delivered with the 60 s starter package | Coaching voice |
| Kids media | Illustrations + crossfades | Kids section |
| Product overview | Playwright screen recording | Landing page |
| Placeholder classes (6) | Seeded with Mux's public test clip (a Mux staff demo about provisioning, ~4 min, Mux logo) | **Gated**: no playback, poster or chapters; "No approved class video is available yet" |

## Open issues before a public release

1. **AI trainer v3: in-frame AI disclosure removed.** Commit `52d42a8`
   re-encoded the three clips and the burned-in "AI-generated demonstration"
   pill no longer appears (compared frame at 100 s before and after). The player
   also crops to the trainer window. The app still labels the clip outside the
   video, but the file itself no longer carries its disclosure. Gemini Apps
   guidelines prohibit misrepresenting generated-content provenance. Decide
   whether to restore the original files or retire these clips. This change
   does not alter the files; it puts them on a release hold (below).
2. **AI trainer v3: provenance unknown.** Generator, account, plan, prompt,
   soundtrack and date are not recorded, and no check has been made of whether
   the performer resembles a real person.
3. **Narration voice.** edge-tts is an unofficial client for Microsoft's online
   read-aloud service. Whether its output may be redistributed commercially
   is unresolved. The README's "calm female voice" should say it is synthetic.
4. **Illustrations.** Generator and terms are not recorded per image, and some
   images are known not to match their instructions (`poseImageAccuracy.ts`).
5. **Benefit and safety copy.** 85 benefit lines name conditions or mechanisms
   and await a qualified reviewer (`docs/benefit-claim-review.md`).
   Contraindications are author notes, not clinical review.
6. **Paid generation from the web.** Before this change, with `GEMINI_API_KEY`
   set, any visitor could `POST /api/gemini/pose-video` and spend the account's
   video quota, and the unreviewed result appeared on the pose page. Now see
   below.
7. **Placeholder classes played non-yoga footage.** All six seeded classes
   (`gentle-morning-wake-up`, `desk-back-relief`, `unwind-before-sleep`,
   `steady-strength-flow`, `deep-hamstring-release`,
   `full-practice-stress-reset`) carry Mux's public test clip. Locally, the
   free ones played it as "10-minute beginner yoga" with a yoga chapter at 6:42
   on a 4:09 clip. Now gated (below). The seeded rows and files are unchanged.
8. **Class playback is now fail-closed.** `shared/classVideoApprovals.ts`
   holds human approvals (slug + exact playback id + named reviewer,
   qualification, date, provenance, rights). It is empty, so **no class plays**
   in any storage backend, including any filmed class on production, until
   someone reviews it and adds a row. Stored rows are not changed. Tested
   against the memory store; the Postgres path shares the same route code but
   was not run against a database here.
10. **AI disclosure in the class player does not exist (release blocker).**
   An approval can record `aiDisclosure`, but the player does not render it,
   so `ai_generated` class approvals are refused
   (`AI_CLASS_DISCLOSURE_RENDERED = false`) until the player shows it with
   playback and a test proves that.
9. **Policy update pending.** Google announced a policy update effective
   2027-01-05. Recheck the Gemini Apps terms and the Generative AI Prohibited
   Use Policy before any release.

## Synthetic trainer drafts (Gemini app, collaborator's Pro plan)

Four drafts (three Mountain Pose, one Cat–Cow) were generated on 2026-12-17 in a project
collaborator's **consumer** Gemini Pro subscription, from text-only prompts. A
consumer plan is not Gemini API access, and the repo's `GEMINI_API_KEY` path is
a different product with different terms. The files stay in the downloader's
`~/Downloads` and are **not** in the repository or the player.

| Draft | File | Measured here (ffprobe / frames) | Skydive assistant observations (AI assistant's viewing; not qualified review or approval) |
| --- | --- | --- | --- |
| 1 | `gemini_generated_video_fcf6009b.mp4` | 10.03 s, 1280×720, 24 fps, AAC; sha256 `17cadd28…8f485f`; visible sparkle watermark; arms go overhead and hands leave frame | music/breathing, no spoken coaching |
| 2 | `gemini_generated_video_09016a0e.mp4` | not inspected | standing instructor, one spoken cue, music despite a no-music prompt, watermark present |
| 3 | `gemini_generated_video_cff21883.mp4` | not inspected | arms raise to shoulder height and lower, one spoken cue, tonal music despite a no-music prompt, watermark present |
| 4 | `gemini_generated_video_545eaabf.mp4` | not inspected | short Cat–Cow / tabletop movement, ambient audio, visible Gemini mark |

None is a complete pose lesson. Draft 1 shows an overhead arm-raise and
draft 3 a shoulder-height arm movement, rather than a Mountain Pose hold. All
four remain unreviewed for safety, motion, anatomy, audio and rights. The four
are separate generations and are **not** an established single, consistent
trainer. None has prepare/entry/hold/exit coverage,
captions, a qualified teacher's review, or audio/rights clearance. Provider
video length (3–10 s in the Gemini app, per Google's Gemini Apps help, as relayed in the session)
means one lesson would need several reviewed clips, each logged on its own.

### Sources consulted (data, not clearance)

- Gemini Apps guidelines: https://support.google.com/gemini/answer/18481641.
  Covers generation **and distribution**, including misleading information
  that poses a physical-safety risk, wellness misinformation, impersonation
  without consent and misrepresenting generated-content provenance.
- Google Terms of Service: https://policies.google.com/terms. Google does not
  claim ownership of original generated content. That alone does not clear a
  clip, its soundtrack, or its use in any jurisdiction.
- Google service-specific terms:
  https://policies.google.com/terms/service-specific?hl=en-US lists Gemini
  Apps under the Terms of Service and the Generative AI Prohibited Use Policy
  (https://policies.google.com/terms/generative-ai/use-policy?hl=en-US). That
  policy forbids violating others' privacy or IP rights and deceptively
  misrepresenting generated provenance or health expertise. An update takes
  effect 2027-01-05.
- Gemini Apps Help https://support.google.com/gemini/answer/17405358 describes
  an optional media watermark setting for visible marks (SynthID and Content
  Credentials stay), with regional limits. The Skydive assistant did not find
  that setting in the collaborator's Gemini settings. That does **not**
  establish that Gemini forces the mark on this account; it is only a
  setting that was not found. In Flow, the collaborator's Pro profile
  explicitly says "Visible watermarking is required in your region", and the
  control is unavailable.
  **Record: all four Gemini previews carry visible marks; no removal setting
  was found; Flow states the mark is required in the region.**
- Google Flow Help answer/17102997: own-likeness avatar data cannot be shared
  through Flow tools or public project links, and needs a mobile device to
  create. It is not a Sadhana API.
- LTX (https://ltx.io/model/license): LTX-2.5+ weights are under the LTX-2.x
  Community License, and hosted API/services have separate terms. Its FAQ says
  built-in watermark/provenance features must not be removed or disabled,
  machine-generated content must be clearly disclosed, and entities under
  $10M may use outputs subject to the licence and acceptable-use policy, with
  no warranty and third-party/likeness rights left to the user. Not evaluated
  or installed here, and not clearance of any route. LTX Studio pricing
  (ltx.io/studio/pricing): Free is personal-use; Lite adds no watermarking;
  paid Standard adds consistent "Elements" and a commercial-use licence.
  Nothing bought or generated. LTX Desktop requirements: Apple Silicon under
  24 GB is API-only, 32 GB is limited to 540p / 5 s, 48 GB+ for local
  generation, 100 GB+ disk. This machine is an M2 with 8 GB, so local LTX
  generation is not feasible here.
- Grok Help (grok.com/help/imagine/why-do-my-generated-images-videos-have-a-grok-watermark):
  generated images and videos carry a Grok watermark, no setting removes it,
  and removing or obscuring it or other provenance signals breaks its
  acceptable-use policy. Not a no-visible-logo route. Nothing generated.

## Gates added in this change

- **Manifest (`manifestViolations`)**: an `ai_generated` clip must carry an
  `aiGeneration` record (service, plan, account role, terms, prompt ref,
  soundtrack). At any stage it is blocked if the visible watermark was removed
  or if it imitates a real person. To publish it also needs cited terms and an
  identified, rights-noted soundtrack. Every published clip now also needs the
  reviewer's stated teaching qualification.
- **Drafts log**: `releaseBlockers()` lists, in plain language, what each draft
  still needs. Tests fail if a draft gains a playable source, enters the
  player's manifest, or is copied into `client/public`.
- **Server**: `POST /api/gemini/pose-video` builds the free local slide
  walkthrough unless the request carries `x-media-admin-key` matching
  `GEMINI_VIDEO_ADMIN_KEY` (unset by default, so paid generation is off). The
  public `GET`/`POST` responses hide any clip whose model is not the local
  walkthrough, so an unreviewed generated video cannot appear on a pose page.

## Release holds in this change

- **AI trainer v3** (`AI_TRAINER_RELEASE_HOLD` in `aiTrainerLessons.ts`):
  `aiTrainerLessonFor`, `hasAiTrainerLesson` and `teachingVisual` treat the
  three clips as absent. Guided practice, the pose-detail lesson and the
  library "With AI video" filter (hidden while empty) all fall back to the
  pose's labeled still and the explicit "no movement demonstration" state.
  Files stay on disk. Lifting the hold is a human decision recorded here.
- **Placeholder classes** (`isNotClassFootage` in `shared/classLibrary.ts`):
  `classPlayback` returns null for Mux's test clip for every viewer, and
  `presentClass` drops its Mux poster and yoga chapters and sets
  `noApprovedVideo`. The stale "video is Mux's public test clip" sentence in
  stored descriptions is rewritten at presentation; other descriptions are
  untouched.
- **Class approvals** (`shared/classVideoApprovals.ts`): list, detail and
  thumbnail routes withhold playback, video-derived posters and chapters for
  any class without a complete human approval.
- **Copy**: the welcome session cards, health disclaimer and landing FAQ no
  longer promise "AI video on featured poses".

## Logo-free, realistic trainer video: honest status

Wanted: one realistic trainer, the same across every pose, with no logo.
Current position:

- **Do not remove marks.** Cropping, blurring or re-encoding a provider's
  visible watermark out of a file misrepresents provenance and breaks Google's
  and LTX's stated terms. The manifest blocks any `ai_generated` clip with
  `visibleWatermarkRetained: false`.
- **No mark-free route is established on this account.** All four Gemini
  previews carry a visible mark, and no setting to remove it was found. It
  was not established that Gemini forces it. Flow explicitly states visible
  watermarking is required in the region. Grok's help says no setting removes
  its watermark. Keep every source mark on existing files.
- **A future mark-free provider** would need its own verified provenance and
  terms (who generated it, on what plan, under which licence), recorded in the
  manifest before review. The gates stay fail-closed until then.
- **Legitimate routes, none established:** (a) film a real instructor with a
  signed performer release, which is logo-free and the clearest rights
  position; (b) a generator whose terms allow unwatermarked output *and*
  require disclosure; it still needs on-screen "AI-generated" disclosure in
  Sadhana, its provenance metadata kept, and the same reviews. Self-hosted
  open-weight models need installing and compute, which was not done.
- **Consistent trainer identity.** Write one character sheet (synthetic, not
  modelled on any real person: build, clothing, mat, room, camera height and
  distance, lighting) and keep it with the prompts. Generate every pose from
  it, and have a reviewer confirm each clip matches it. Never use a real
  person's photo or name as a reference without their written consent. The
  four current drafts do not match each other and do not establish this
  identity.

## Proposal: a person's own photo as trainer and student (not built)

Requested: let a user optionally upload their own photo and see themselves as
trainer and student. Not implemented, because no generator exists in the app
that could honestly do this. Without one, the feature would be a placeholder.
A defensible design:

1. Opt-in only, behind a separate consent screen that says what is processed,
   by whom (any external processor named), where, and for how long, with
   deletion at any time. No default-on and no bundled consent.
2. Store the photo on the device by default. Send it to a processor only with
   a second, explicit consent that names the processor and its retention
   terms. Never use it to train anything.
3. Label every output "AI-generated from your photo". It is not a filmed
   demonstration, and the user's likeness is not expertise; reviewed
   instructor guidance stays the teaching source.
4. Treat a photo of someone else as disallowed; require the uploader to
   confirm it is themselves and that they are an adult.
5. Open questions for the product owner: what is shown (still overlay,
   generated clip, side-by-side?), which processor, which jurisdictions
   (biometric and likeness law differs), and how children's accounts are
   excluded.

## Path to real trainer coverage

1. For each clip, save the prompt, keep the provider watermark, and log it in
   `generatedTrainerDrafts.ts` the day it is made.
2. A registered yoga teacher reviews shape, entry/exit safety, cueing and
   modification for each clip (checklist in `instructor-content-workflow.md`),
   with their name, qualification and date.
3. Clear the soundtrack (prefer generating silent and adding Sadhana's own
   reviewed narration), and get distribution rights reviewed.
4. Only then host the file on the stream CDN, add segments and captions, and
   move the row through `content_review → playback_qa → published`.

Filmed footage of a real instructor needs a signed performer release instead;
the same review gates apply.
