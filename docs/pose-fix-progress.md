# Pose fix progress

Which poses have been brought up to the standard of `/asanas/tadasana`
(PRs #118, #119, #120), what was checked for each, and what comes next.
One batch is ten poses and one pull request.

"Done" means every row under [What a pose is checked for](#what-a-pose-is-checked-for)
was looked at in a browser on the page **and** in `/guided`, at 1280px and at
375x812, at Beginner, Intermediate and Advanced. It does not mean a yoga teacher
or clinician has reviewed the wording. Nobody has.

**11 of 207 done.** 196 to go.

## What a pose is checked for

| # | Check | How it is kept true |
| --- | --- | --- |
| 1 | Caption matches the step when playing, on Next and on Back, and shows once, below the video | `poseLevelGuides.test.ts`, `pose-fix-batch.spec.ts` |
| 2 | One "AI-generated preview" label inside the frame; play, mute and CC work; one player at a time | `pose-fix-batch.spec.ts` |
| 3 | Large picture, whole body, cue and controls above the bottom nav at 375x812 | `pose-fix-batch.spec.ts`, by eye |
| 4 | Hold, lesson length, timer and Hold card agree at each level; the level survives a reload | both |
| 5 | No repeated or contradictory cues; each cue in its own phase | `poseLevelGuides.test.ts`, by eye |
| 6 | Props and cautions agree on the page and in `/guided`; one-sided poses teach both sides | both |
| 7 | The end screen shows the pose just practised; plain disclaimers | `pose-fix-batch.spec.ts`, by eye |
| 8 | No video: a still, labelled as a still, with no preview controls | `pose-fix-batch.spec.ts` |

To add a pose: write its three levels in `client/src/data/poseLevelGuides.ts`,
add it to `DONE` in `e2e/pose-fix-batch.spec.ts`, and open it in a browser. The
unit tests pick it up from the guide file on their own.

## Done

| Pose | Batch | Media | Sides | Page, 2 sizes, 3 levels | `/guided`, 2 sizes, 3 levels | What was wrong with this pose |
| --- | --- | --- | --- | --- | --- | --- |
| [Mountain Pose](/asanas/tadasana) `tadasana` | #118 to #120 | video | one | Reference; rechecked in batch 1 at Beginner and Advanced | Rechecked in batch 1 at Beginner and Advanced | The reference pose |
| [Standing Forward Fold](/asanas/uttanasana) `uttanasana` | 1 | video | one | Yes | Yes | Advanced asked for straight legs while the cautions said to bend the knees; bolster, block and strap lists disagreed. |
| [Corpse Pose](/asanas/savasana) `savasana` | 1 | video | one | Yes | Yes | Hold card said minutes while the lesson always ran 1:00; bolster and blanket were missing from the props list. |
| [Upward Salute](/asanas/urdhva-hastasana) `urdhva-hastasana` | 1 | video | one | Yes | Yes | Exit said to come up to standing from a pose that is already standing. |
| [Tree Pose](/asanas/vrksasana) `vrksasana` | 1 | video | both | Yes | Yes | Eyes-closed cue contradicted the steady gaze; foot placement differed between levels; "Practice now" taught one side. |
| [Warrior II](/asanas/virabhadrasana-ii) `virabhadrasana-ii` | 1 | video | both | Yes | Yes | Beginner cue put a hand on the hip while the picture and voice raise both arms; "Practice now" taught one side. |
| [Child's Pose](/asanas/balasana) `balasana` | 1 | video | one | Yes | Yes | Setup described sitting with legs forward instead of kneeling; bolster and blanket lists disagreed. |
| [Supported Child's Pose](/asanas/salamba-balasana) `salamba-balasana` | 1 | video | one | Yes | Yes | "Stay 5 minutes" and "Rise slowly" sat inside other steps and contradicted the hold. |
| [Seated Forward Bend](/asanas/paschimottanasana) `paschimottanasana` | 1 | still | one | Yes | Yes | Standing cue ("weight in heels") in a seated pose; bolster and cushion named for the same prop; tiny picture. |
| [Head-to-Knee Pose](/asanas/janu-sirsasana) `janu-sirsasana` | 1 | still | both | Yes | Yes | No way out was given; the switch of sides was inside the hold; "Practice now" taught one side; tiny picture. |
| [Wide-Legged Forward Fold](/asanas/prasarita-padottanasana) `prasarita-padottanasana` | 1 | still | one | Yes | Yes | No way out was given; the exit was inside the hold; tiny picture. |

### Not checked, or known and left open, in batch 1

- **Sessions were not all played to the end in real time.** Phones at Beginner
  were played through the hold (and the second side for Tree and Warrior II).
  Desktop, and the longer Intermediate and Advanced holds, were checked at the
  start, by stepping through, and on the end screen after skipping.
- **Real phones and Safari were not tested.** Everything ran in Chromium.
- **The recorded voice, video and pictures teach the standard version only.**
  Beginner and Advanced say so on screen and in the preflight. Fixing it needs
  new recordings.
- **In `/guided` the recording explains how to come out before the hold starts.**
  Each recording is one take, played before the timed hold. Moving that line
  means changing session timing, which is a product decision.
- **The narrated slide walkthrough prints its own hold range** (for example
  "1–3 min") that does not follow the chosen level. It is burned into the video.
- **Wording has not been reviewed by a qualified teacher**, and benefits have
  not been reviewed clinically (`docs/benefit-claim-review.md`).

### Re-test of batch 1

An outside re-test of the eleven poses found more. Fixed in the pull request
after #121: Mountain Pose now has its own steps for each level instead of the
catalog fallback; the library card shows the hold the page opens with, for all
207 poses; missing pronunciations; the crash in tabs left open across a deploy;
Back from the player; cropped or tiny library and end-screen pictures; and
wording that contradicted the picture (`e2e/pose-retest-fixes.spec.ts`).

Still open because it needs new pictures or video: Warrior II's fingertips at
the edge of its footage, the window and framing changing between poses, the
three poses that are still drawings, Supported Child's Pose resting the forehead
where the steps say to turn the head, and the slide walkthroughs.

## Up next

Related poses shown on the finished pages come first, in this order:

1. Wide-Angle Seated Forward Bend `upavistha-konasana` (Beginner)
2. Reclined Hand-to-Big-Toe `supta-padangusthasana` (Beginner)
3. Big Toe Pose `padangusthasana` (Beginner)
4. Caterpillar Pose `caterpillar` (Beginner)
5. Half-Kneeling Hamstring Stretch `half-kneeling-hamstring` (Beginner)
6. Legs Up the Wall `viparita-karani` (Beginner)
7. Cat-Cow `marjaryasana-bitilasana` (Beginner)
8. Supine Twist `supta-matsyendrasana` (Beginner)
9. Thread the Needle `parsva-balasana` (Beginner)
10. Reclining Butterfly `supta-baddha-konasana` (Beginner)
11. Knees-to-Chest Pose `apanasana` (Beginner)
12. Triangle Pose `trikonasana` (Beginner)
13. Chair Pose `utkatasana` (Beginner)
14. Goddess Pose `utkata-konasana` (Beginner)
15. Reverse Warrior `viparita-virabhadrasana` (Beginner)
16. Halfway Lift `ardha-uttanasana` (Beginner)

Already better for these and every pose below, because the shared code was fixed:
both sides in "Practice now" and "Timer only", level carried into `/guided`, hold
length in the lesson, captions and controls below the video. Still per-pose work:
cues, exits, props and level wording. Two known ones: `marjaryasana-bitilasana`
and `kumbhakasana` have a different number of written and recorded steps, so
their voice is not lined up with the steps yet.

## Everything else

Beginner first, in catalog order.

### Beginner (95)

- [ ] Easy Seat `sukhasana`
- [ ] Butterfly / Bound Angle `baddha-konasana`
- [ ] Low Lunge `anjaneyasana`
- [ ] Cobra Pose `bhujangasana`
- [ ] Bridge Pose `setu-bandhasana`
- [ ] Downward-Facing Dog `adho-mukha-svanasana`
- [ ] Bharadvaja's Twist `bharadvajasana`
- [ ] Locust Pose `salabhasana`
- [ ] Happy Baby Pose `ananda-balasana`
- [ ] Plank Pose `kumbhakasana`
- [ ] Reclined Figure-Four `supta-kapotasana`
- [ ] Puppy Pose `uttana-shishosana`
- [ ] Garland Pose `malasana`
- [ ] Hero Pose `virasana`
- [ ] Gate Pose `parighasana`
- [ ] Sphinx Pose `salamba-bhujangasana`
- [ ] Crocodile Pose `makarasana`
- [ ] Thunderbolt Pose `vajrasana`
- [ ] Bird Dog Pose `chakravakasana`
- [ ] Hare Pose `shashankasana`
- [ ] Knees-Chest-Chin `ashtanga-namaskara`
- [ ] Lion Pose `simhasana`
- [ ] Constructive Rest `constructive-rest`
- [ ] Wind-Relieving Pose `pawanmuktasana`
- [ ] Legs on a Chair `chair-viparita-karani`
- [ ] Supported Fish `salamba-matsyasana`
- [ ] Side-Lying Rest `parsva-savasana`
- [ ] Reclined Cow Face `supta-gomukhasana`
- [ ] Reclined Eagle `supta-garudasana`
- [ ] Staff Pose `dandasana`
- [ ] High Lunge `high-lunge`
- [ ] Humble Warrior `baddha-virabhadrasana`
- [ ] Revolved Abdomen Pose `jathara-parivartanasana`
- [ ] Three-Legged Dog `eka-pada-adho-mukha-svanasana`
- [ ] Supported Bridge Pose `salamba-setu-bandhasana`
- [ ] Standing Figure-Four `standing-figure-four`
- [ ] Reverse Tabletop `reverse-tabletop`
- [ ] Couch Hip-Flexor Stretch `couch-hip-flexor`
- [ ] Standing Side Stretch `standing-side-stretch`
- [ ] Kneeling Chest Opener `kneeling-thoracic-opener`
- [ ] Wall Chest Opener `wall-chest-opener`
- [ ] Banana Pose `banana-pose`
- [ ] Deer Pose `deer-pose`
- [ ] Dragonfly Pose `dragonfly`
- [ ] Swan Pose `swan-pose`
- [ ] Wall Butterfly `wall-butterfly`
- [ ] Wide-Knee Child's Pose `wide-child-pose`
- [ ] Seated Side Bend `seated-side-bend`
- [ ] Supported Squat `supported-squat`
- [ ] Wall Calf Stretch `wall-calf-stretch`
- [ ] Strap Shoulder Opener `strap-shoulder-opener`
- [ ] Sumo Hip Hinge `sumo-hinge`
- [ ] Supported Fish on Block `supported-fish-block`
- [ ] Reclined Goddess `reclined-goddess`
- [ ] Melting Heart Pose `melting-heart`
- [ ] Legs-Up with Bolster `legs-up-bolster`
- [ ] Side-Lying Stretch `side-lying-stretch`
- [ ] Adductor Rock-Back `adductor-rockback`
- [ ] Glute Bridge March `glute-bridge-march`
- [ ] Active Straight-Leg Raise `active-hamstring-raise`
- [ ] Ankle Rocker `ankle-rocker-wall`
- [ ] Prone Y-Lift `prone-y-lift`
- [ ] Kneeling Hip-Flexor Pulse `kneeling-hip-flexor-pulse`
- [ ] Pelvic Clock `pelvic-clock`
- [ ] Tabletop Hip Circles `hip-circles-tabletop`
- [ ] Butterfly Fold Pulse `butterfly-fold-pulse`
- [ ] Chair Forward Fold `chair-forward-fold`
- [ ] Bolster Heart Opener `bolster-heart-opener`
- [ ] Goddess Side Stretch `goddess-side-stretch`
- [ ] Womb Seat `womb-seat`
- [ ] Moon Lunge `moon-lunge`
- [ ] Soft Bridge Pulse `soft-bridge-pulse`
- [ ] Wide-Leg Side Fold `wide-leg-side-fold`
- [ ] Prenatal Pelvic Tilt `prenatal-pelvic-tilt`
- [ ] Prenatal Cat-Cow `prenatal-cat-cow`
- [ ] Prenatal Hip Circles `prenatal-hip-circles`
- [ ] Prenatal Butterfly `prenatal-butterfly`
- [ ] Prenatal Side-Lying Rest `prenatal-side-lying-rest`
- [ ] Prenatal Wall Squat `prenatal-wall-squat`
- [ ] Prenatal Chest Opener `prenatal-chest-opener`
- [ ] Prenatal Warrior II `prenatal-warrior-ii`
- [ ] Prenatal Tree at Wall `prenatal-tree-wall`
- [ ] Prenatal Legs Elevated `prenatal-legs-elevated`
- [ ] Dead Bug `dead-bug`
- [ ] Wall Angels `wall-angel`
- [ ] Seated Eagle Arms `seated-eagle-arms`
- [ ] Resting Thread the Needle `thread-needle-rest`
- [ ] Goddess Pulse `goddess-pulse`
- [ ] Supported Side Curl `supported-side-curl`
- [ ] Soft Reclined Figure Four `reclined-figure-four-soft`
- [ ] Prenatal Goddess `prenatal-goddess`
- [ ] Prenatal Supported Squat `prenatal-malasana`
- [ ] Prenatal Thread the Needle `prenatal-thread-needle`
- [ ] Prenatal Side Angle `prenatal-side-angle`
- [ ] Prenatal Supported Twist `prenatal-supported-twist`

### Intermediate (63)

- [ ] Warrior I `virabhadrasana-i`
- [ ] Half Moon Pose `ardha-chandrasana`
- [ ] Boat Pose `navasana`
- [ ] Pigeon Pose `eka-pada-rajakapotasana`
- [ ] Lizard Pose `utthan-pristhasana`
- [ ] Pyramid Pose `parsvottanasana`
- [ ] Camel Pose `ustrasana`
- [ ] Half Split `ardha-hanumanasana`
- [ ] Seated Twist `marichyasana-twist`
- [ ] Warrior III `virabhadrasana-iii`
- [ ] Extended Side Angle `utthita-parsvakonasana`
- [ ] Eagle Pose `garudasana`
- [ ] Cow Face Pose `gomukhasana`
- [ ] Bow Pose `dhanurasana`
- [ ] Fish Pose `matsyasana`
- [ ] Frog Pose `mandukasana`
- [ ] Side Plank Pose `vasisthasana`
- [ ] Four-Limbed Staff Pose `chaturanga-dandasana`
- [ ] Upward-Facing Dog `urdhva-mukha-svanasana`
- [ ] Half Lord of the Fishes `ardha-matsyendrasana`
- [ ] Plow Pose `halasana`
- [ ] Shoulder Stand `sarvangasana`
- [ ] Revolved Low Lunge `parivrtta-anjaneyasana`
- [ ] Upward Plank `purvottanasana`
- [ ] Dolphin Pose `ardha-pincha-mayurasana`
- [ ] Revolved Triangle `parivrtta-trikonasana`
- [ ] Dancer Pose `natarajasana`
- [ ] Fire Log Pose `agnistambhasana`
- [ ] Side Lunge `skandasana`
- [ ] Hands-to-Feet Pose `padahastasana`
- [ ] Extended Hand-to-Big-Toe `utthita-hasta-padangusthasana`
- [ ] Revolved Side Angle `parivrtta-parsvakonasana`
- [ ] Revolved Head-to-Knee `parivrtta-janu-sirsasana`
- [ ] Reclining Frog Pose `bhekasana`
- [ ] Ear Pressure Pose `karna-pidasana`
- [ ] Revolved Chair `parivrtta-utkatasana`
- [ ] Reclining Hero `supta-virasana`
- [ ] Side-Reclining Leg Stretch `anantasana`
- [ ] Heron Pose `krounchasana`
- [ ] Half Bound Lotus Forward Bend `ardha-baddha-padmottanasana`
- [ ] Bound Side Angle `baddha-parsvakonasana`
- [ ] Revolved Hand-to-Big-Toe Pose `parivrtta-hasta-padangusthasana`
- [ ] Revolved Seated Forward Bend `parivrtta-paschimottanasana`
- [ ] Raised Legs Pose `uttana-padasana`
- [ ] Scale Pose `tolasana`
- [ ] Half Boat Pose `ardha-navasana`
- [ ] Marichi's Pose A `marichyasana-a`
- [ ] Sideways Forward Fold `parsva-uttanasana`
- [ ] Revolved Wide-Angle Pose `parivrtta-upavistha-konasana`
- [ ] Wild Thing `camatkarasana`
- [ ] Runner's Lunge Twist `runner-lunge-twist`
- [ ] Dolphin Plank `dolphin-plank`
- [ ] Twisted Lizard `twisted-lizard`
- [ ] Bound Wide-Leg Forward Fold `prasarita-c`
- [ ] Mermaid Pose `mermaid-pose`
- [ ] 90/90 Hip Opener `ninety-ninety-hip`
- [ ] Shin Box Switch `shin-box-switch`
- [ ] Deep Squat Pry `deep-squat-pry`
- [ ] Hip Airplane `hip-airplane`
- [ ] Scapular Plank Push-Up `scapular-plank-push`
- [ ] Copenhagen Adductor `copenhagen-adductor`
- [ ] World's Greatest Stretch `world-greatest-stretch`
- [ ] Single-Leg Romanian Deadlift `single-leg-rdl`

### Advanced (22)

- [ ] Lotus Pose `padmasana`
- [ ] Wheel Pose `urdhva-dhanurasana`
- [ ] Headstand `sirsasana`
- [ ] Front Splits `hanumanasana`
- [ ] Standing Split `urdhva-prasarita-eka-padasana`
- [ ] Crow Pose `bakasana`
- [ ] Tortoise Pose `kurmasana`
- [ ] Forearm Stand `pincha-mayurasana`
- [ ] Middle Splits `samakonasana`
- [ ] Handstand `adho-mukha-vrksasana`
- [ ] Noose Pose `pasasana`
- [ ] Peacock Pose `mayurasana`
- [ ] King Pigeon Pose `rajakapotasana`
- [ ] Eight-Angle Pose `astavakrasana`
- [ ] Firefly Pose `tittibhasana`
- [ ] Side Crow Pose `parsva-bakasana`
- [ ] Koundinya’s Pose II `eka-pada-koundinyasana-ii`
- [ ] Scorpion Pose `vrischikasana`
- [ ] Revolved Half Moon Pose `parivrtta-ardha-chandrasana`
- [ ] Shoulder-Pressing Pose `bhujapidasana`
- [ ] Flying Pigeon Pose `galavasana`
- [ ] One-Legged Crow Pose `eka-pada-bakasana`
