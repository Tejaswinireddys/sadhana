# Standalone pose video previews

Standalone studio videos sit outside timed teaching. A clip is public only
when it is listed in `shared/studioPreviews.ts`. Unlisted files under
`/videos/studio/` return JSON 404.

The teaching surfaces stay on the pose illustration, labelled as a still.
`REVIEWED_MOVEMENT_DEMOS` stays empty until a named reviewer publishes a
real movement demonstration.

## Current public set

No studio preview is public. Mountain Pose `tadasana-v5` remains on disk as
a rejected draft.

Live review of `tadasana-v5` found:

- The first and last frames show one foot lifted while the caption says to
  stand tall or keep the weight even.
- Side and torso shots crop the feet for much of the breath section.
- Palms do not clearly face forward.
- Captions invent cues the catalog does not teach: opening the arms,
  floating the arms, and resting one hand on the chest.
- The body lags the caption. At about 0:41 the cue says to rest a hand on
  the chest while both arms are still open.

Recutting the same footage cannot fix those pose errors. The next Mountain
export has to be a new version.

## Locked Mountain Pose video details

Catalog steps, from `tadasana` in `client/src/data/content.ts`:

1. Stand at the top of your mat, feet together or hip-width apart, weight
   even across both feet.
2. Engage the thighs, lift the kneecaps gently, and lengthen the tailbone
   down.
3. Roll the shoulders back and down, arms relaxed alongside the body,
   palms facing forward.
4. Crown of the head reaches upward; soften the face and breathe steadily.

A replacement clip may be listed only when all of these are true:

- Both feet stay planted and fully in frame for the whole clip, including
  the first and last frames.
- The stance is feet together or hip-width apart, never mid-stride.
- Palms face forward with the arms relaxed alongside the body.
- Spoken words, burned-in text and captions stay inside the four catalog
  steps. No arm-opening sequence and no hand-on-chest cue.
- The body matches the cue on screen at that timestamp.
- The clip starts and ends in the finished Mountain shape.
- Landscape and portrait edits show the same pose, feet included.
- `studioCaptionsPass("tadasana", captions)` returns true.

The automatic caption gate lives in `shared/studioVideoAcceptance.ts`.
Framing, foot contact, palm direction and cue/body sync still need a visual
review of the actual frames.

## Next poses

Do not start Tree, Warrior I, Warrior II, Triangle or any later pose until
Mountain Pose has a published clip that passes the checklist above. Each
later pose needs its own catalog-locked cue list and the same framing and
sync checks before it is added to `studioPoseDemos`.

## Playback rules that stay in force

- Identify the synthetic instructor and AI narration.
- Disclose that the video has no instructor review.
- Keep the player off the timed practice clock.
- Serve only listed files from `media/videos/studio/`.
- Keep 3D demos unpublished.

Development and production serve the listed files at `/videos/studio/`.
The media stays outside the client bundle. Range requests work for seeking.
