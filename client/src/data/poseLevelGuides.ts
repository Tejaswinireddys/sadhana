/**
 * Authored teaching text per pose and level.
 *
 * The generic path rebuilt a level by editing the catalog's four or five step
 * sentences. That put "Hold, then switch sides" inside the hold, told an
 * advanced fold to straighten the legs and bend the knees at once, and left the
 * on-screen cue describing a different moment from the voice and caption.
 *
 * For the poses listed here one record drives every surface: the lesson steps,
 * the "How to complete" phases, the Align tab, the props line on the page and
 * in /guided, and the note about what the picture shows.
 *
 * Rules for an entry (`poseLevelGuides.test.ts` enforces the checkable ones):
 *  - `setup`, `enter`, `hold` never contain an exit or a side switch.
 *  - The number of steps (`setup[0]` + `enter` + `hold`) is the same at every
 *    level. A live-action pose has exactly four, because its captions do.
 *  - Text is written for the first side only. The second side is mirrored.
 *  - A level changes depth, support or time. It never becomes another pose.
 *  - No health claims. Cautions stay in the catalog.
 *
 * `asana.steps` is left alone: the recorded narration was made from it.
 */
import type { VariationLevel } from "@/data/poseDemoAvailability";
import type { EquipmentId } from "@/lib/sessionEquipment";

export type PoseLevelGuide = {
  /** First line is lesson step 1. Later lines are extra setup detail. */
  setup: string[];
  /** One line per lesson step between the setup and the hold. */
  enter: string[];
  /** The last lesson step: what to do while the timer runs. */
  hold: string;
  /** Extra alignment and breath detail. Never repeats a step. */
  align: string[];
  /** How to make this level easier, in this level's own terms. */
  modify: string[];
  /** Each entry is one thing to fetch; any of its options will do. */
  required?: EquipmentId[][];
  optional?: EquipmentId[];
  /**
   * How this level differs from the picture on screen, or null when the picture
   * shows this level. Written after looking at the picture.
   */
  pictureDiffers: string | null;
};

export type PoseTeachingGuide = {
  levels: Record<VariationLevel, PoseLevelGuide>;
  /** How to come out, written for the first side. */
  exit: string;
  /** One detail the picture shows differently from the words at every level. */
  pictureNote?: string;
};

export const POSE_LEVEL_GUIDES: Record<string, PoseTeachingGuide> = {
  tadasana: {
    exit: "Bring your palms together at your chest, lower your arms to your sides, and keep your weight even through both feet as you move out of Mountain Pose.",
    levels: {
      beginner: {
        setup: [
          "Stand with your feet hip-width apart and your weight even across both feet.",
          "Stand with your back close to a wall if you want something to line up against.",
        ],
        enter: [
          "Engage your thighs gently, lengthen your tailbone down, and roll your shoulders back.",
          "Turn your palms forward and lift the crown of your head.",
        ],
        hold: "Breathe slowly, growing taller as you inhale and softening your jaw as you exhale.",
        align: [
          "Your knees stay soft, not locked.",
          "Feel the ball and heel of each foot press down evenly.",
        ],
        modify: ["Take your feet wider, or rest your back on the wall, if you feel unsteady."],
        optional: ["wall"],
        pictureDiffers: null,
      },
      intermediate: {
        setup: [
          "Stand with your big toes touching, your heels slightly apart, and your weight even across both feet.",
          "Spread your toes before you settle.",
        ],
        enter: [
          "Engage your thighs, lengthen your tailbone down, and roll your shoulders back.",
          "Turn your palms forward and lift the crown of your head.",
        ],
        hold: "Breathe slowly, growing taller as you inhale and softening your jaw as you exhale.",
        align: [
          "Lift your kneecaps without pushing your knees back.",
          "Keep your lower ribs in line with your hips.",
        ],
        modify: ["Step your feet hip-width apart if you sway."],
        optional: ["wall"],
        pictureDiffers: "your feet are together instead of hip-width apart",
      },
      advanced: {
        setup: [
          "Stand with your big toes touching, your heels slightly apart, and your weight even across both feet.",
          "Keep a wall within reach before you try this with your eyes closed.",
        ],
        enter: [
          "Engage your thighs, lengthen your tailbone down, and roll your shoulders back.",
          "Turn your palms forward, lift the crown of your head, and close your eyes once you feel steady.",
        ],
        hold: "Breathe slowly and notice the small shifts of weight in your feet, letting each one settle.",
        align: [
          "Keep your arms beside your body. Lifting them overhead is Upward Salute, a different pose.",
          "Your face and jaw stay relaxed.",
        ],
        modify: ["Open your eyes, or step your feet hip-width apart, as soon as you feel unsteady."],
        optional: ["wall"],
        pictureDiffers: "your feet are together and the hold is longer",
      },
    },
  },
  uttanasana: {
    exit: "Soften both knees first, bring your hands to your hips, press evenly through your feet, and rise to standing with your head coming up last.",
    levels: {
      beginner: {
        setup: [
          "Stand with your feet hip-width apart and rest your hands on your hips.",
          "Keep blocks within reach if the floor feels far away.",
        ],
        enter: [
          "Bend your knees generously, exhale, and hinge forward from your hip creases.",
          "Rest your hands on your shins or on blocks, and let your head and neck hang.",
        ],
        hold: "Stay with bent knees and breathe slowly into the back of your ribs.",
        align: [
          "Let your belly come toward your thighs. Bending the knees more makes that easier.",
          "Keep your weight even across both feet.",
        ],
        modify: [
          "Raise the blocks, or slide your hands higher up your shins, if you feel a pull behind the knees.",
          "A folded blanket under the heels eases the calves.",
        ],
        optional: ["blanket", "block"],
        pictureDiffers: "your knees bend more and your hands rest on your shins or on blocks",
      },
      intermediate: {
        setup: [
          "Stand with your feet hip-width apart and rest your hands on your hips.",
          "Spread your toes and feel your weight settle evenly.",
        ],
        enter: [
          "Keep a soft bend in your knees, exhale, and hinge forward from your hip creases.",
          "Slide your hands down to your shins, ankles, or the floor, and let your head hang heavy.",
        ],
        hold: "Breathe slowly into the back of your ribs and let your spine lengthen with each exhale.",
        align: [
          "Fold from the hips, not from the waist.",
          "Keep your hips level, with neither side hiking up.",
        ],
        modify: ["Bend your knees more, or rest your hands on blocks, if your hamstrings feel tight."],
        optional: ["block"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Stand with your feet hip-width apart, legs active, and hands on your hips.",
          "Lift through your chest before you begin to fold.",
        ],
        enter: [
          "Exhale and hinge from your hip creases, straightening your legs without locking your knees.",
          "Place your palms flat beside your feet and draw your chest toward your thighs.",
        ],
        hold: "Lengthen your spine on each inhale and settle a little closer to your legs on each exhale.",
        align: [
          "Keep your hips stacked over your ankles.",
          "Relax your neck so the crown of your head points at the floor.",
        ],
        modify: ["Soften your knees whenever your lower back rounds or your hamstrings tug."],
        pictureDiffers: "your legs are straighter and your palms rest flat beside your feet",
      },
    },
  },

  savasana: {
    exit: "Deepen your breath and wiggle your fingers and toes first, bend your knees, roll gently onto your side, and rest there before you press up to a seat.",
    levels: {
      beginner: {
        setup: [
          "Sit on your mat with a bolster or firm pillow ready for your knees, then lower onto your back one vertebra at a time.",
          "Spread a blanket over yourself if you tend to get cold.",
        ],
        enter: [
          "Drape your knees over the bolster and let your feet fall softly open.",
          "Rest your arms a little away from your sides, palms up, and close your eyes if that is comfortable.",
        ],
        hold: "Stay still and soften your jaw, forehead, and shoulders as you follow the rise and fall of your belly.",
        align: [
          "Let the bolster take the whole weight of your legs.",
          "Your chin stays level, neither lifted nor tucked hard.",
        ],
        modify: ["Bend your knees and stand your feet on the mat if you have no bolster."],
        required: [["bolster", "pillow"]],
        optional: ["blanket"],
        pictureDiffers: "a bolster supports your knees and a blanket can cover you",
      },
      intermediate: {
        setup: [
          "Sit on your mat, then lower onto your back one vertebra at a time.",
          "Leave enough room for your arms and legs to spread.",
        ],
        enter: [
          "Extend both legs, let your feet fall open, and settle your shoulder blades under your upper back.",
          "Rest your arms a little away from your sides, palms up, and close your eyes if that is comfortable.",
        ],
        hold: "Stay still and soften your jaw, forehead, and shoulders as you follow the rise and fall of your belly.",
        align: [
          "Your legs lie a little wider than your hips.",
          "Let your breath move on its own, with nothing to control.",
        ],
        modify: ["Place a rolled blanket or bolster under your knees if your lower back feels tender."],
        optional: ["bolster", "blanket"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Sit on your mat, then lower onto your back one vertebra at a time.",
          "Set a timer or let this one run, so you do not need to check the time.",
        ],
        enter: [
          "Extend both legs, let your feet fall open, and settle your shoulder blades under your upper back.",
          "Rest your arms a little away from your sides, palms up, and close your eyes.",
        ],
        hold: "Stay completely still and move your attention slowly from your feet to the crown of your head, releasing each part.",
        align: [
          "When your mind wanders, return to the last place you noticed.",
          "Let your breath move on its own, with nothing to control.",
        ],
        modify: ["Shorten the rest, or place a bolster under your knees, if lying flat becomes uncomfortable."],
        optional: ["bolster"],
        pictureDiffers: null,
      },
    },
  },

  "urdhva-hastasana": {
    exit: "Exhale, bring your palms together overhead, and lower both arms slowly past your heart to your sides, back to Mountain Pose.",
    levels: {
      beginner: {
        setup: [
          "Stand tall with your feet hip-width apart and your weight even across both soles.",
          "Let your arms rest beside your body.",
        ],
        enter: [
          "Inhale and sweep both arms overhead, shoulder-width apart, with soft elbows.",
          "Relax your shoulders away from your ears and draw your front ribs gently in.",
        ],
        hold: "Keep the lift gentle and breathe steadily while your heels stay grounded.",
        align: [
          "Look straight ahead rather than up.",
          "Your palms face each other.",
        ],
        modify: ["Take your arms wider, or lift one arm at a time, if your shoulders feel tight."],
        pictureDiffers: null,
      },
      intermediate: {
        setup: [
          "Stand tall with your feet hip-width apart and your weight even across both soles.",
          "Firm your thighs lightly without locking your knees.",
        ],
        enter: [
          "Inhale and sweep both arms out and up until your palms touch overhead.",
          "Relax your shoulders away from your ears and draw your front ribs gently in.",
        ],
        hold: "Reach up through both sides of your waist and breathe steadily while your heels stay grounded.",
        align: [
          "Your arms frame your ears without squeezing them.",
          "Look straight ahead, or slightly up if your neck is comfortable.",
        ],
        modify: ["Keep your hands shoulder-width apart, with soft elbows, if your shoulders feel tight."],
        pictureDiffers: "your palms touch overhead",
      },
      advanced: {
        setup: [
          "Stand tall with your feet hip-width apart, legs strong, and weight even across both soles.",
          "Lengthen your tailbone toward the floor.",
        ],
        enter: [
          "Inhale and sweep both arms overhead with straight, active elbows.",
          "Draw your front ribs in, lift your chest, and let your gaze travel up toward your hands.",
        ],
        hold: "Keep your legs firm and breathe wide into your ribs as your chest stays lifted.",
        align: [
          "The small backbend comes from your upper back, not your waist.",
          "Keep the back of your neck long as you look up.",
        ],
        modify: ["Look straight ahead and stand upright if you feel dizzy or pinched in the lower back."],
        pictureDiffers: "your chest lifts into a slight backbend and you look up",
      },
    },
  },

  vrksasana: {
    exit: "Bring your hands to your hips first, turn your right knee forward to center, set your right foot down beside the left, and stand tall in Mountain Pose.",
    levels: {
      beginner: {
        setup: [
          "Stand beside a wall with one hand resting on it, and shift your weight onto your left foot. The toes of the lifted foot will stay on the floor.",
          "Look ahead at one still point before you move.",
        ],
        enter: [
          "Turn your right knee out and rest your right heel on your left ankle, keeping the toes of the lifted foot on the floor like a kickstand.",
          "Keep your hips level and bring your free hand to your heart or your hip.",
        ],
        hold: "Breathe slowly and grow tall through the crown of your head as your left foot presses down.",
        align: [
          "Touch the wall lightly, without leaning on it.",
          "Your standing knee stays soft.",
        ],
        modify: ["Keep your whole hand on the wall, or step the right foot down, whenever you wobble."],
        required: [["wall"]],
        pictureDiffers:
          "the toes of the lifted foot stay on the floor and one hand rests on a wall",
      },
      intermediate: {
        setup: [
          "Stand tall with your hands on your hips, look at one still point, and shift your weight onto your left foot.",
          "Stand near a wall if you would like a backup.",
        ],
        enter: [
          "Place your right sole against your inner left calf, below the knee and never on the joint.",
          "Turn your right knee open, square your hips forward, and bring your palms together at your heart.",
        ],
        hold: "Breathe slowly and grow tall through the crown of your head as your left foot presses down.",
        align: [
          "Press your right foot and left leg into each other.",
          "Your standing knee stays soft.",
        ],
        modify: ["Lower your right toes to the mat, or touch a wall, for extra balance."],
        optional: ["wall"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Stand tall in the middle of your mat and shift your weight onto your left foot.",
          "Spread the toes of your left foot before you lift the right.",
        ],
        enter: [
          "Use your hand to place your right sole high on your inner left thigh, above the knee.",
          "Turn your right knee open, level your hips, and reach both arms overhead.",
        ],
        hold: "Breathe slowly with a soft gaze, and close your eyes for a few breaths only if you feel steady.",
        align: [
          "Press your right foot and left thigh into each other.",
          "Keep your lower ribs in as your arms reach up.",
        ],
        modify: ["Bring your palms to your heart, or lower the foot to your calf, if you lose your balance."],
        pictureDiffers: "your foot is higher on the inner thigh and your arms reach overhead",
      },
    },
  },

  "virabhadrasana-ii": {
    exit: "Press through your right heel to straighten your right knee first, lower your arms, turn your feet parallel, and step them together to stand tall in Mountain Pose.",
    levels: {
      beginner: {
        setup: [
          "Step your feet into a shorter stance, turn your right foot out, and anchor your left heel.",
          "Your right heel lines up roughly with the arch of your left foot.",
        ],
        enter: [
          "Exhale and bend the right knee only partway, pointing it the same way as your toes.",
          "Lift both arms to shoulder height, palms down, and look over your right fingertips.",
        ],
        hold: "Press evenly through both feet and breathe steadily with your shoulders relaxed.",
        align: [
          "Keep your chest stacked over your hips instead of leaning forward.",
          "Your left leg stays straight.",
        ],
        modify: ["Rest your left hand on your hip, or straighten the right knee a little, if you tire."],
        pictureDiffers: "your stance is shorter and your front knee bends only partway",
      },
      intermediate: {
        setup: [
          "Step your feet wide apart, turn your right foot out, and anchor your left heel.",
          "Your right heel lines up roughly with the arch of your left foot.",
        ],
        enter: [
          "Exhale and bend the right knee over your ankle, keeping your left leg straight.",
          "Lift both arms to shoulder height, palms down, and look over your right fingertips.",
        ],
        hold: "Press evenly through both feet and breathe steadily with your shoulders relaxed.",
        align: [
          "Keep your right knee from rolling inward.",
          "Reach equally through both arms.",
        ],
        modify: ["Shorten your stance, or ease the bend, if your front thigh gets tired."],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Step your feet wide enough for a deep bend, turn your right foot out, and anchor your left heel.",
          "Your right heel lines up with the arch of your left foot.",
        ],
        enter: [
          "Exhale and bend the right knee until your thigh is parallel to the floor, with the knee over your ankle.",
          "Lift both arms to shoulder height, palms down, and look over your right fingertips.",
        ],
        hold: "Stay low and steady, breathing slowly and evenly while your outer left foot presses down.",
        align: [
          "Draw your lower belly in and up to keep your spine vertical.",
          "Reach equally through both arms.",
        ],
        modify: ["Rise a little out of the bend if your knee drifts inward or your breath gets short."],
        pictureDiffers: "your stance is wider and your front thigh is parallel to the floor",
      },
    },
  },

  balasana: {
    exit: "Press into your palms and walk your hands back toward your knees first, then roll up slowly to a kneeling seat with your head coming up last.",
    levels: {
      beginner: {
        setup: [
          "Kneel with a bolster or firm pillow lengthwise in front of you, and sit back toward your heels.",
          "Slide a folded blanket under your ankles if they feel tight.",
        ],
        enter: [
          "Take your knees as wide as feels kind, exhale, and fold forward over the bolster.",
          "Rest your torso on the bolster and support your forehead, or turn one cheek to the side.",
        ],
        hold: "Let the support take your weight and breathe slowly into your back ribs.",
        align: [
          "Your hips can hover above your heels.",
          "Let your elbows rest on the floor beside the bolster.",
        ],
        modify: ["Add another pillow if your chest or head is not fully supported."],
        required: [["bolster", "pillow"]],
        optional: ["blanket"],
        pictureDiffers: "a bolster supports your torso",
      },
      intermediate: {
        setup: [
          "Kneel with your big toes touching and sit back toward your heels.",
          "Rest your hands on your thighs and take one full breath.",
        ],
        enter: [
          "Widen your knees, exhale, and hinge forward, walking your hands along the mat.",
          "Settle your torso between your thighs and rest your forehead on the mat.",
        ],
        hold: "Breathe slowly into your back ribs and let your hips sink toward your heels.",
        align: [
          "Your arms stay long and relaxed, with your shoulders away from your ears.",
          "Let your jaw soften.",
        ],
        modify: ["Rest your forehead on a block, stacked fists, or a folded blanket if it does not reach the mat."],
        optional: ["blanket", "block"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Kneel with your big toes touching and sit all the way back on your heels.",
          "Lengthen up through your spine before you fold.",
        ],
        enter: [
          "Widen your knees, exhale, and hinge forward, walking your hands as far as they reach.",
          "Rest your forehead on the mat with your hips still on your heels.",
        ],
        hold: "Keep your arms long and send each breath into your back ribs.",
        align: [
          "Lengthen from your hips to your fingertips.",
          "Release any effort in your neck.",
        ],
        modify: ["Slide a folded blanket between your hips and heels if they do not meet."],
        optional: ["blanket"],
        pictureDiffers: null,
      },
    },
  },

  "salamba-balasana": {
    pictureNote:
      "In the video the forehead rests on the bolster. The voice and steps turn one cheek to the side. Choose whichever is comfortable.",
    exit: "Lift your head gently, bring your palms under your shoulders, and press up slowly to a kneeling seat.",
    levels: {
      beginner: {
        setup: [
          "Build a high stack of pillows lengthwise in front of you, or use a bolster, and kneel with wide knees.",
          "The higher the stack, the less you need to fold.",
        ],
        enter: [
          "Exhale and fold slowly forward until your belly and chest rest on the support.",
          "Turn your head to rest one cheek on the support, and let your arms lie beside it.",
        ],
        hold: "Let the support take your weight, softening your jaw and shoulders with each breath.",
        align: [
          "Your hips stay heavy, even if they do not reach your heels.",
          "Turn to the other cheek halfway through.",
        ],
        modify: ["Add another pillow whenever any part of your torso is hanging."],
        required: [["pillow", "bolster"]],
        pictureDiffers: "a higher stack of pillows can take the place of the bolster",
      },
      intermediate: {
        setup: [
          "Place a bolster or a stack of pillows lengthwise in front of you and kneel with wide knees, hands resting on top.",
          "Pull the near end of the support in close to your body.",
        ],
        enter: [
          "Exhale and fold slowly forward, letting your belly and chest rest on the support.",
          "Turn your head to rest one cheek on the support, and let your arms lie along the mat.",
        ],
        hold: "Give your weight to the support, softening your jaw and shoulders with each breath.",
        align: [
          "Feel your back ribs widen as you inhale.",
          "Turn to the other cheek halfway through.",
        ],
        modify: ["Put a folded blanket under your ankles, or another on top for extra height."],
        required: [["bolster", "pillow"]],
        optional: ["blanket"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Place a bolster or a stack of pillows lengthwise in front of you and kneel with wide knees, hands resting on top.",
          "Have everything you need within reach, since this is the longest stay.",
        ],
        enter: [
          "Exhale and fold slowly forward, letting your belly and chest rest on the support.",
          "Turn your head to rest one cheek on the support, and let your arms lie along the mat.",
        ],
        hold: "Stay completely passive and rest your attention on the slow movement of your breath.",
        align: [
          "Notice any place that still grips, and let it go on an exhale.",
          "Turn to the other cheek halfway through.",
        ],
        modify: ["Put a folded blanket under your ankles, and come up sooner if your knees ask you to."],
        required: [["bolster", "pillow"]],
        optional: ["blanket"],
        pictureDiffers: null,
      },
    },
  },

  paschimottanasana: {
    exit: "Release your hands first, then inhale and walk them back along your legs until you are sitting upright.",
    levels: {
      beginner: {
        setup: [
          "Sit on a cushion or folded blanket with your legs in front of you and your knees bent.",
          "Loop a strap or towel around the soles of your feet.",
        ],
        enter: [
          "Inhale and sit tall, holding one end of the strap in each hand.",
          "Exhale and tip forward from your hips, keeping your knees bent.",
        ],
        hold: "Hold the strap with relaxed shoulders and keep your spine long as you breathe.",
        align: [
          "Tilt your pelvis forward before you think about reaching.",
          "A small fold with a long back is the full version of this level.",
        ],
        modify: ["Bend your knees more, or sit on a higher cushion, if your lower back rounds."],
        required: [["pillow", "blanket"], ["strap", "towel"]],
        pictureDiffers: "you sit on a cushion with bent knees and hold a strap",
      },
      intermediate: {
        setup: [
          "Sit with both legs extended in front of you and your spine tall.",
          "Point your toes and kneecaps toward the ceiling.",
        ],
        enter: [
          "Inhale and reach both arms up to lengthen your spine.",
          "Exhale and hinge from your hips, reaching toward your feet.",
        ],
        hold: "Hold your shins, your feet, or a strap, and keep your spine long as you breathe.",
        align: [
          "Lead with your chest, not your head.",
          "Lengthen on each inhale and fold a little on each exhale.",
        ],
        modify: ["Sit on a cushion, or bend your knees slightly, if your back rounds."],
        optional: ["pillow", "strap"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Sit with both legs straight and active, feet flexed, and your spine tall.",
          "Draw the flesh of your seat back so you sit on the front of your sitting bones.",
        ],
        enter: [
          "Inhale and reach both arms up to lengthen your spine.",
          "Exhale and hinge from your hips, bringing your chest toward your thighs.",
        ],
        hold: "Clasp your hands beyond your feet and let your torso rest along your legs as you breathe.",
        align: [
          "Let your elbows widen instead of pulling hard with your arms.",
          "Keep the back of your neck long.",
        ],
        modify: ["Hold your feet or shins, and soften your knees, on days when the full fold is not there."],
        pictureDiffers: "your hands clasp beyond your feet and your chest comes closer to your thighs",
      },
    },
  },

  "janu-sirsasana": {
    exit: "Release your hands first, inhale and walk them back until you are sitting upright, then straighten your left leg beside the right.",
    levels: {
      beginner: {
        setup: [
          "Sit on a folded blanket with your right leg extended, and bring your left sole to your inner right thigh.",
          "Rest your left knee on a pillow if it does not reach the floor.",
        ],
        enter: [
          "Loop a strap or towel around your right foot and turn your chest toward that leg.",
          "Inhale and sit tall, lifting the crown of your head.",
          "Exhale and tip forward a little from your hips.",
        ],
        hold: "Hold the strap with relaxed shoulders and keep your chest lifted as you breathe.",
        align: [
          "Keep your right kneecap pointing up.",
          "A tall spine matters more than reaching your foot.",
        ],
        modify: ["Bend your right knee slightly, or sit higher, if your back rounds."],
        required: [["blanket", "pillow"], ["strap", "towel"]],
        pictureDiffers: "you sit on a folded blanket, stay more upright, and hold a strap",
      },
      intermediate: {
        setup: [
          "Sit with your right leg extended, bend your left knee, and place the sole against your inner right thigh.",
          "Let your left knee relax toward the floor.",
        ],
        enter: [
          "Square your chest toward your right leg and sit tall.",
          "Inhale and lengthen your spine through the crown of your head.",
          "Exhale and hinge from your hips over your right leg.",
        ],
        hold: "Rest your hands on your shin or foot and keep your back long as you breathe.",
        align: [
          "Turn your belly toward the straight leg.",
          "Keep your right foot flexed and your kneecap pointing up.",
        ],
        modify: ["Loop a strap around your foot, or sit on a blanket, if your back rounds."],
        optional: ["blanket", "strap"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Sit with your right leg extended and active, and draw your left heel in close with the sole on your inner right thigh.",
          "Ground both sitting bones evenly.",
        ],
        enter: [
          "Square your chest toward your right leg and sit tall.",
          "Inhale and reach both arms up to lengthen your spine.",
          "Exhale and hinge from your hips until your torso rests along your right leg.",
        ],
        hold: "Clasp your hands beyond your foot and soften your shoulders away from your ears as you breathe.",
        align: [
          "Lengthen the front of your body over the leg before you go lower.",
          "Let your elbows widen instead of pulling.",
        ],
        modify: ["Hold your shin or foot on days when the full fold is not there."],
        pictureDiffers: "your torso rests along your leg and your hands clasp beyond your foot",
      },
    },
  },

  "prasarita-padottanasana": {
    exit: "Bring your hands to your hips first, press through your feet, inhale to rise with a long back, and step your feet together.",
    levels: {
      beginner: {
        setup: [
          "Step your feet wide apart with their outer edges parallel, and place blocks or a chair in front of you.",
          "Set the support high enough that you never have to strain for it.",
        ],
        enter: [
          "Rest your hands on your hips, soften your knees, and lift your chest.",
          "Inhale to lengthen your spine, then exhale and hinge forward from your hips.",
          "Stop halfway and rest your hands on the blocks or chair, under your shoulders.",
        ],
        hold: "Stay in the half fold with a long, flat back and breathe steadily.",
        align: [
          "Look at the floor so your neck stays in line with your spine.",
          "Spread your weight between your heels and the balls of your feet.",
        ],
        modify: ["Raise the support or bend your knees more if your back rounds."],
        required: [["block", "chair"]],
        pictureDiffers: "you stop halfway with a flat back and your hands on blocks or a chair",
      },
      intermediate: {
        setup: [
          "Step your feet wide apart with their outer edges parallel.",
          "Firm your thighs lightly and spread your toes.",
        ],
        enter: [
          "Rest your hands on your hips and lift your chest.",
          "Inhale to lengthen your spine, then exhale and hinge forward from your hips.",
          "Lower your hands to the floor or blocks under your shoulders, then walk them back between your feet.",
        ],
        hold: "Let the crown of your head hang toward the floor and breathe steadily.",
        align: [
          "Keep your hips over your ankles rather than leaning back.",
          "Spread your weight between your heels and the balls of your feet.",
        ],
        modify: ["Keep a soft bend in your knees and your hands on blocks if your hamstrings feel tight."],
        optional: ["block"],
        pictureDiffers: null,
      },
      advanced: {
        setup: [
          "Step your feet wide apart with their outer edges parallel and your legs active.",
          "Your stance may need to be a little wider for your head to reach the floor.",
        ],
        enter: [
          "Rest your hands on your hips and lift your chest.",
          "Inhale to lengthen your spine, then exhale and hinge forward from your hips.",
          "Walk your hands back in line with your feet and bend your elbows straight behind you.",
        ],
        hold: "Lower the crown of your head lightly to the mat and breathe steadily, keeping the weight in your legs.",
        align: [
          "Lift your sitting bones as your head descends.",
          "Draw your shoulders away from your ears.",
        ],
        modify: ["Rest your head on a block, or let it hang, if it does not reach the mat easily."],
        optional: ["block"],
        pictureDiffers: "the crown of your head rests on the mat",
      },
    },
  },
};

export function poseLevelGuide(slug: string, level: VariationLevel): PoseLevelGuide | null {
  return POSE_LEVEL_GUIDES[slug]?.levels[level] ?? null;
}

/** The lesson's numbered steps for an authored pose, or null for the rest. */
export function authoredLessonSteps(slug: string, level: VariationLevel): string[] | null {
  const guide = poseLevelGuide(slug, level);
  return guide ? [guide.setup[0]!, ...guide.enter, guide.hold] : null;
}

/**
 * The level the guided player teaches. A composed session has no level of its
 * own, so an authored pose is taught at the level the picture and the recorded
 * voice show (hip-width feet in Mountain Pose, the middle level elsewhere).
 */
export function guidedPoseLevel(
  slug: string,
  chosen: VariationLevel | null | undefined,
): VariationLevel | null {
  if (chosen) return chosen;
  const levels = POSE_LEVEL_GUIDES[slug]?.levels;
  if (!levels) return null;
  const shown = (["intermediate", "beginner", "advanced"] as const).find(
    (level) => levels[level].pictureDiffers === null,
  );
  return shown ?? "intermediate";
}
