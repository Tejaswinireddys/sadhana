# Studio lessons for local review

Run `npm run dev` to preview these exports. Only the development server serves
`media/videos/studio/`. Production builds omit the videos and their controls.
Keep the [release checks](media-provenance-and-rights.md) in place until
instructor and distribution rights reviews are complete.

The first batch covers Mountain, Tree, Warrior I, Warrior II and Triangle.
Open `/asanas?studio=1` and select a pose, or choose **Demo** in the
practice preview. Each lesson plays on demand in a native video player.
The app serves the MP4, JPEG poster and English WebVTT file from its own
`/videos/studio/` directory. The user can pause, scrub, replay or turn off
captions. There is no video provider account or AI service at playback time.

Mountain and Tree are available directly on the practice hub. Both use
the same generated instructor. Tree also uses a 3D rig for the legs.
The other three lessons use a 3D character. The videos
use fixed timing, independent of guided practice and the selected variation.
They have had no instructor review. Keep them separate from
`REVIEWED_MOVEMENT_DEMOS` and the published instructor media manifest.
Before treating them as validated instruction, have a qualified yoga
instructor check the movement, verbal cues and accessibility of each pose.

## Mountain Pose, version 4

The first 20 seconds show the instructor stepping back one foot at a time,
centering her weight and finding an upright stance. From 0:20 to 0:52 she
stays planted for four breaths of four seconds in and four seconds out.
She opens and lowers her arms on breaths one and three. Side views show
the smaller movement of the chest on breaths two and four. At 0:52 she
shifts her weight and steps forward to finish. The breath guide is part
of the video and remains visible with subtitles disabled. English WebVTT
provides the spoken instructions.

The character references were AI-generated for Sadhana. The motion was
generated locally with [LTX-Video 2B distilled, April 2025](https://huggingface.co/Lightricks/LTX-Video/blob/main/ltxv-2b-0.9.6-distilled-04-25.safetensors).
The edit uses multiple angles, slow motion and optical flow interpolation.
The entry uses the step-out shot in reverse. Both arm openings use the
same take, played backwards for the lowering motion. The instructor is upscaled from
lower-resolution sources. The landscape video is 1920 × 1080. Phones
in portrait orientation open a 720 × 1280 edit with the breath guide below
the instructor. Both run at 24 frames per second and share the same audio
and captions. The player chooses the source when the dialog opens so a
rotation preserves playback position. The AI voice is the same
Kokoro voice described below. No YouTube footage, Artlist trial material,
third-party class recording or music is included.

The source clips, model license and local generation scripts are under
`.qa/motion/`. The edit, narration, export and timing checks are under
`.qa/lesson4/`. Those working directories are local only. Mountain Pose uses
two MP4s, two JPEG posters and one WebVTT file named `tadasana-v4*`.
These source notes do not provide legal clearance for distribution.

## Tree Pose, version 2

The 110-second lesson starts in Mountain Pose. It mirrors the viewer,
first balancing on the left foot from 0:20 to 0:50 and then on the right
from 1:10 to 1:40. Each hold has three breaths, five seconds in and five
seconds out. The instructor returns to standing between sides and at the end.

The local edit combines motion from LTX-Video, including the Mountain
instructor's face, with a new bilateral animation of the leg rig from
version 1. The planted ankle is fixed while the hips shift and the other
foot moves to the calf. Short upper-body sequences repeat in the forward
direction. The edit uses optical flow, upscaling and animated weight shifts.
The pose and breathing motion are simulated. The voice is Kokoro as below.
The working files are local to `.qa/tree/` and `.qa/motion/`.

The two `vrksasana-v2` MP4s are 1920 × 1080 and 720 × 1280 at 24 fps.
Both have embedded breath countdowns and share an English WebVTT track.
Like Mountain, this is an unreviewed standalone video. The practice timer
and narration pause while the video is open. The source notes do not
establish legal clearance.

## Sources for version 1

- The character is the [Priya character file](https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/characters/hd/priya.glb)
  from Open Yoga Poses. The project identifies its character meshes as
  [CC0](https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/ATTRIBUTION.md).
  See the [scope of its licenses](https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/LICENSE)
  and [CC0 terms](https://creativecommons.org/publicdomain/zero/1.0/).
  Only the character file was used. All pose trajectories and timings
  were written here, independently of the project's licensed pose library.
  The renderer supplies the clothing colors, hair, lighting and studio art.
- The English narration uses the stock `af_heart` voice of
  [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M), whose
  model card lists Apache 2.0 weights and training data credits.
  [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) runs locally.
  The app distributes rendered audio only. No custom voice cloning, music,
  recorded classes or third-party video clips were used.
- The scripts, movement and artwork are in `script/studio/`. These notes
  record source declarations for these five videos and do not constitute
  legal clearance of any asset or the app.

## Rebuild version 1

Run from the repo root with the project's JS packages installed, Python
3.11, Chrome and FFmpeg with libx264. The render uses the Metal backend on
macOS. Use the following inputs under the ignored `.qa/studio/` directory.

```sh
mkdir -p .qa/studio
curl -fL https://raw.githubusercontent.com/syntithenai/open-yoga-poses/36b699fb4c7b05d707094539077a7270bc07f11e/characters/hd/priya.glb -o .qa/studio/priya.glb
for file in kokoro-v1.0.onnx voices-v1.0.bin; do
  curl -fL "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$file" -o ".qa/studio/$file"
done
shasum -a 256 .qa/studio/{priya.glb,kokoro-v1.0.onnx,voices-v1.0.bin}
```

| Input | SHA-256 |
| --- | --- |
| priya.glb | 235ec97893dd160a891e33c278b38481b4cc98f987b2f65fe7affef770ef50d0 |
| kokoro-v1.0.onnx | 7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5 |
| voices-v1.0.bin | bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d |

```sh
python3.11 -m venv .qa/studio/tts
.qa/studio/tts/bin/pip install kokoro-onnx==0.6.1 soundfile==0.14.0 onnxruntime==1.32.0
.qa/studio/tts/bin/python script/studio/narrate.py
STILLS=0,7,13,19,32 node script/studio/render.mjs vrksasana virabhadrasana-i virabhadrasana-ii trikonasana
node script/studio/render.mjs tadasana vrksasana virabhadrasana-i virabhadrasana-ii trikonasana
```

The stills go into `.qa/studio/`. Check the transitions, both sides, foot
contact and framing before encoding. The final render writes versioned
files under `media/videos/studio/`. Check duration, 1920×1080
resolution, H.264 and AAC with ffprobe. Run the studio browser tests
against the resulting assets. Bump the path revision for replacements.
