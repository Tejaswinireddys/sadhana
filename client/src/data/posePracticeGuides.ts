/**
 * Richer pose-page copy for the starter and featured poses.
 *
 * Catalog `steps` stay the spoken lesson script. These guides add the missing
 * "why / when / how to finish" detail on `/asanas/:slug` without changing
 * narration, captions, or session timing.
 *
 * Lines describe sensation, setup, and daily use. They do not add new clinical
 * claims — catalog benefits stay in the Benefits list with the review note.
 */

export type PosePracticeGuideCopy = {
  why: string;
  setup: string[];
  align: string[];
  exit?: string[];
};

export const POSE_PRACTICE_GUIDES: Record<string, PosePracticeGuideCopy> = {
  tadasana: {
    why: "Mountain Pose is the quiet reset under every standing shape. Use it to find even weight, a long spine, and a steady breath before the rest of a practice — or for thirty seconds at a desk when posture has collapsed.",
    setup: [
      "Stand at the top of the mat with a little space around you. Soften the knees so they are not locked.",
      "Place the feet together or hip-width apart, whichever lets the weight sit evenly through heel and toe.",
    ],
    align: [
      "Lift the kneecaps without gripping the thighs, and let the tailbone drop so the lower back is not jammed.",
      "Roll the shoulders back and down. Arms hang beside the body; the crown reaches up.",
      "Breathe through the nose, slow and even.",
    ],
    exit: [
      "Soften the knees, then walk away when you are ready.",
    ],
  },
  uttanasana: {
    why: "Standing Forward Fold lengthens the back of the legs and lets the head hang, which many people use as a short stress reset after sitting. Keep the knees bent if the hamstrings or low back feel grabby.",
    setup: [
      "Start in Mountain Pose. Hinge from the hips rather than rounding from the waist.",
      "Bend the knees as much as you need so the belly can rest toward the thighs.",
    ],
    align: [
      "Let the head hang heavy. Hands can rest on the floor, blocks, shins, or opposite elbows.",
      "On each inhale, lengthen the front of the spine; on each exhale, fold a little without yanking.",
      "Keep the weight even across both feet so one hip does not hike.",
    ],
  },
  savasana: {
    why: "Corpse Pose is the closing rest that lets a practice settle. Use it at the end of a session, or on its own when you want a few minutes of stillness without a workout.",
    setup: [
      "Lie on your back with enough room for the arms and legs to fall open.",
      "If the low back pinches, bend the knees and rest the feet on the floor. A bolster under the knees is welcome.",
    ],
    align: [
      "Legs extend, arms a little away from the body, palms up, unless a modification is more comfortable.",
      "Let the feet fall open and the body grow heavy. Soften the jaw, eyes, and breath.",
      "Stay still for the hold. Nothing to achieve — the pose is the rest itself.",
    ],
  },
  "urdhva-hastasana": {
    why: "Upward Salute is the lift that opens a sun salutation and a short morning stretch for the side body. Reach only as high as the shoulders stay easy.",
    setup: [
      "Stand in Mountain Pose with the feet grounded and the spine tall.",
      "Soften the ribs so the lift comes from the sides of the body, not from shoving the lower ribs forward.",
    ],
    align: [
      "Inhale and sweep both arms out and up. Palms can touch or stay shoulder-width apart.",
      "Keep a micro-bend in the elbows if the shoulders complain. Gaze forward if looking up makes you dizzy.",
      "Breathe wide into the ribs while the arms stay active.",
    ],
  },
  vrksasana: {
    why: "Tree Pose trains balance and a steady gaze. Use it when you want a short focus practice, one side at a time, with a wall nearby if you wobble.",
    setup: [
      "Begin in Mountain Pose and shift the weight into the standing foot.",
      "Keep a wall or chair within reach the first few times.",
    ],
    align: [
      "Place the lifted foot only where this level asks, and never on the knee joint.",
      "Press foot and standing leg into each other. Hands can stay at the heart; reach the arms up only if balance is steady.",
      "Fix the gaze on one still point. Hold, then switch sides.",
    ],
  },
  "virabhadrasana-ii": {
    why: "Warrior II builds leg stamina and a wide, steady stance. Use it in a standing sequence or as a midday strength pose, shortening the stance if the front knee complains.",
    setup: [
      "Stand in Mountain Pose, then step the feet to the stance this level asks for. Turn the front foot out and the back foot slightly in.",
      "Keep the front heel roughly in line with the back arch.",
    ],
    align: [
      "Bend the front knee toward the ankle, not collapsing inward. Keep the bend as deep as this level asks.",
      "Extend the arms to the height this level asks for and reach actively both ways. Soften the shoulders.",
      "Gaze over the front fingertips. Breathe into the ribs and hold, then repeat on the other side.",
    ],
  },
  balasana: {
    why: "Child's Pose is a pause. Use it between stronger poses, when you need the back body to soften, or whenever you want a short rest without lying down.",
    setup: [
      "Kneel on the mat. Bring the big toes together or keep them apart, whichever is kinder to the knees.",
      "Sit the hips toward the heels. Widen the knees if the belly, hips, or knees need space.",
    ],
    align: [
      "Fold forward and rest the forehead on the floor, a block, or stacked hands.",
      "Arms can reach forward or rest alongside the body. Let the shoulders drop.",
      "Breathe into the back of the ribs and stay for the hold.",
    ],
  },
  "salamba-balasana": {
    why: "Supported Child's Pose is Child's Pose with a bolster so the forehead and chest can rest. Use it to wind down, especially when the floor feels too hard for the knees or head.",
    setup: [
      "Kneel and place a bolster or a stack of pillows lengthwise in front of you, between or just ahead of the knees.",
      "Widen the knees if the hips or belly need room.",
    ],
    align: [
      "Fold forward and rest the torso and forehead straight down on the support.",
      "Arms can wrap the bolster or rest alongside it. Soften the jaw.",
      "Breathe slowly into the back ribs and let the support take the weight.",
    ],
  },
  "janu-sirsasana": {
    why: "Head-to-Knee Pose is a quiet seated fold that gently stretches one hamstring and back side at a time. Practice it after standing work or whenever one side feels tighter than the other.",
    setup: [
      "Sit tall on the mat (or a folded blanket) with your right leg extended forward and your right foot gently flexed.",
      "Bend your left knee out to the side and rest the sole of your left foot against your inner right thigh.",
    ],
    align: [
      "Square your chest toward your extended right leg, inhale, and lengthen your spine.",
      "Exhale and hinge forward from your hips with a long, flat back, resting your hands lightly on your lower shin.",
      "Keep a soft bend in the extended knee if your hamstring feels tight, and breathe slowly as your back softens.",
    ],
    exit: [
      "Inhale and rise slowly back up from your hips, leading with your chest.",
      "Sit tall for one quiet breath, then switch legs to practice the other side.",
    ],
  },
  "prasarita-padottanasana": {
    why: "Wide-Legged Forward Fold gently lengthens the hamstrings, inner thighs, and spine while giving the mind a calm reset. Practice it between standing poses or whenever your legs and hips feel tight.",
    setup: [
      "Step your feet wide apart along the mat with the outer edges roughly parallel and a soft bend in your knees.",
      "Rest your hands on your hips, inhale, lift your chest, and lengthen tall through your spine.",
    ],
    align: [
      "Exhale and hinge forward from your hips with a long back, bringing your hands to the mat or blocks under your shoulders.",
      "Root evenly through both feet, keep a gentle micro-bend in your knees if your hamstrings feel tight, and let your shoulders and neck stay relaxed.",
    ],
    exit: [
      "Bring your hands back to your hips, engage your core, and rise slowly with a long flat back.",
      "Stand tall for one quiet breath before stepping your feet back together.",
    ],
  },
  paschimottanasana: {
    why: "Seated Forward Bend is a quiet fold for the end of a practice or after a long day at a desk. Use it to feel a gentle stretch along the backs of the legs and a long, easy spine.",
    setup: [
      "Sit on a folded cushion or blanket so the hips are a little higher than the knees, legs extended forward and together.",
      "Loop a strap around the soles of the feet and hold one end in each hand. Soften the knees if the backs of the legs feel tight.",
    ],
    align: [
      "Inhale and sit tall, drawing the shoulders away from the ears.",
      "Exhale and hinge forward from the hips, keeping the spine long and the back flat rather than rounding.",
      "Hold the strap with relaxed arms and breathe slowly, letting the back ribs expand on each inhale.",
    ],
    exit: [
      "Inhale and slowly rise back up from the hips, leading with the chest.",
      "Sit tall, release the strap, and take one quiet breath.",
    ],
  },
};
