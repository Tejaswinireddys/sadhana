"""Render original coaching and synchronized English captions from the same timeline."""
from pathlib import Path
from kokoro_onnx import Kokoro
import numpy as np
import soundfile as sf

scripts = {
    "tadasana": [
        (0.4, "Let's find Mountain pose. Stand with your feet hip width apart."),
        (5.6, "Feel the weight spread evenly across both feet."),
        (10, "Soften your knees. Let your shoulders relax."),
        (14.6, "As you breathe in, sweep your arms up."),
        (19, "Reach gently through your fingertips."),
        (22.4, "Breathe out, and float your arms down."),
        (26.4, "Stand tall. Notice your balance."),
    ],
    "vrksasana": [
        (0.3, "For Tree pose, stay near a wall for support."),
        (4.3, "Shift left. Rest your right foot below the knee."),
        (8.6, "Inhale. Reach up slowly."),
        (12, "Keep your gaze steady."),
        (15.3, "Exhale. Lower your arms, then your foot."),
        (20, "Now balance on your right leg."),
        (23.4, "Turn your left knee out. Lift the foot."),
        (27.6, "You can also keep your toes on the floor."),
        (31.5, "Reach up and breathe."),
        (35, "Gently release, and stand on both feet."),
    ],
    "virabhadrasana-ii": [
        (0.3, "For Warrior Two, begin in a wide stance."),
        (4, "Turn your right toes out and your left toes in a little."),
        (8.5, "Reach wide. Bend your right knee in line with your toes."),
        (13.3, "Look past your right hand."),
        (16, "Straighten your leg and lower your arms."),
        (20, "Switch sides. Turn your left foot out."),
        (24, "Open your arms at shoulder height."),
        (27.5, "Bend your left knee. Keep the back heel grounded."),
        (32.1, "Soften your shoulders and breathe."),
        (35.6, "Straighten your leg. Let your arms rest."),
    ],
    "virabhadrasana-i": [
        (0.3, "For Warrior One, start with a wide stance."),
        (4, "Face right, angling your back foot in."),
        (8, "Bend your right knee toward your toes. Reach up."),
        (12.8, "Press through your back heel."),
        (16, "Straighten your leg. Lower your arms."),
        (20, "Turn through center to face left."),
        (24, "Keep your feet on separate tracks."),
        (27.4, "Bend your left knee and lift your arms."),
        (31.4, "Let your breath flow easily."),
        (35.3, "Stand tall again, and return to center."),
    ],
    "trikonasana": [
        (0.3, "Let's try Triangle. Start with your feet wide."),
        (4.2, "Turn your right foot out. Open your arms."),
        (8, "Reach right from your hip, then lower your hand to your shin."),
        (13.1, "Keep your chest open."),
        (16, "Inhale to come up. Release your arms."),
        (20, "Turn your left foot out, right toes slightly in."),
        (24.3, "Lift your arms. Lengthen both sides of your waist."),
        (28.6, "Reach left, then tilt. Keep your neck comfortable."),
        (33, "Breathe here."),
        (35.3, "Rise slowly. Lower your arms and turn back."),
    ],
}


def stamp(t):
    return f"00:00:{t:06.3f}"


work = Path(".qa/studio")
voice = Kokoro(str(work / "kokoro-v1.0.onnx"), str(work / "voices-v1.0.bin"))
for slug, lines in scripts.items():
    seconds = 30 if slug == "tadasana" else 40
    track = np.zeros(seconds * 24000, dtype=np.float32)
    captions = ["WEBVTT\n"]
    for (t, phrase), (stop, _) in zip(lines, lines[1:] + [(seconds, "")]):
        speed = 0.94
        while True:
            samples, rate = voice.create(phrase, voice="af_heart", speed=speed, lang="en-us")
            assert rate == 24000
            length = len(samples) / rate
            if length <= stop - t - 0.18:
                break
            speed *= 1.02 * length / (stop - t - 0.18)
            assert speed < 1.45, (phrase, speed)
        start = round(t * rate)
        track[start:start + len(samples)] = samples
        end = min(stop - 0.12, t + length + 0.45)
        captions.append(f"{stamp(t)} --> {stamp(end)}\n{phrase}\n")
        print(slug, t, round(speed, 2), round(length, 2), flush=True)
    sf.write(work / (slug + ".wav"), 0.92 * track / np.max(np.abs(track)), 24000)
    Path(f"media/videos/studio/{slug}-v1.vtt").write_text("\n".join(captions))
