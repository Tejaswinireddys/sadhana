/**
 * Complete library of yoga sessions across styles, body needs, and durations.
 *
 * Every pose slug resolves to a real catalog asana in `ASANAS`, and every
 * session's wall-clock duration and equipment list are derived dynamically via
 * `sessionMinutes` / `catalogPreflight` — never hard-coded.
 */
import type { Mood } from "@/data/content";
import { sessionMinutes } from "@/data/quickSessions";

export type SessionCollectionCategory =
  | "Morning & Energy"
  | "Strength & Flow"
  | "Desk & Back Care"
  | "Hips & Flexibility"
  | "Gentle & Accessible"
  | "Rest & Sleep";

export const SESSION_CATEGORIES: readonly SessionCollectionCategory[] = [
  "Morning & Energy",
  "Strength & Flow",
  "Desk & Back Care",
  "Hips & Flexibility",
  "Gentle & Accessible",
  "Rest & Sleep",
] as const;

export type YogaSessionDef = {
  id: string;
  title: string;
  style: string;
  category: SessionCollectionCategory;
  level: "Beginner" | "Intermediate" | "Advanced";
  intent: string;
  mood: Mood;
  breathSlug?: string;
  poses: Array<{ slug: string; holdSeconds: number; sides?: "once" | "each" }>;
};

export const AI_YOGA_SESSIONS: readonly YogaSessionDef[] = [
  {
    id: "morning-mobility-wake",
    title: "Morning Mobility Wake-Up",
    style: "Gentle Vinyasa",
    category: "Morning & Energy",
    level: "Beginner",
    intent: "Awaken the spine, shoulders, and ankles cleanly at the start of the day.",
    mood: "Energized",
    breathSlug: "sama-vritti",
    poses: [
      { slug: "sukhasana", holdSeconds: 30 },
      { slug: "marjaryasana-bitilasana", holdSeconds: 35 },
      { slug: "adho-mukha-svanasana", holdSeconds: 35 },
      { slug: "ardha-uttanasana", holdSeconds: 25 },
      { slug: "urdhva-hastasana", holdSeconds: 25 },
      { slug: "anjaneyasana", holdSeconds: 30, sides: "each" },
      { slug: "balasana", holdSeconds: 40 },
      { slug: "savasana", holdSeconds: 45 },
    ],
  },
  {
    id: "sun-salutation-energizer",
    title: "Sun Salutation Energizer",
    style: "Vinyasa Flow",
    category: "Morning & Energy",
    level: "Intermediate",
    intent: "Build steady warmth and breath-linked momentum from standing into Warrior flow.",
    mood: "Energized",
    breathSlug: "ujjayi",
    poses: [
      { slug: "tadasana", holdSeconds: 25 },
      { slug: "urdhva-hastasana", holdSeconds: 20 },
      { slug: "uttanasana", holdSeconds: 30 },
      { slug: "kumbhakasana", holdSeconds: 25 },
      { slug: "bhujangasana", holdSeconds: 25 },
      { slug: "adho-mukha-svanasana", holdSeconds: 35 },
      { slug: "virabhadrasana-i", holdSeconds: 30, sides: "each" },
      { slug: "balasana", holdSeconds: 35 },
      { slug: "savasana", holdSeconds: 45 },
    ],
  },
  {
    id: "power-core-sculpt",
    title: "Core & Stability Practice",
    style: "Power Hatha",
    category: "Strength & Flow",
    level: "Intermediate",
    intent: "Strengthen deep core, glutes, and shoulder stabilizers without rushing.",
    mood: "Energized",
    breathSlug: "ujjayi",
    poses: [
      { slug: "marjaryasana-bitilasana", holdSeconds: 30 },
      { slug: "dolphin-plank", holdSeconds: 30 },
      { slug: "utkatasana", holdSeconds: 30 },
      { slug: "virabhadrasana-ii", holdSeconds: 35, sides: "each" },
      { slug: "navasana", holdSeconds: 25 },
      { slug: "ardha-navasana", holdSeconds: 20 },
      { slug: "dead-bug", holdSeconds: 35 },
      { slug: "supta-matsyendrasana", holdSeconds: 35, sides: "each" },
      { slug: "savasana", holdSeconds: 60 },
    ],
  },
  {
    id: "steady-standing-strength",
    title: "Standing Strength & Stamina",
    style: "Hatha Strength",
    category: "Strength & Flow",
    level: "Intermediate",
    intent: "Grounded standing shapes held steadily to build leg endurance and poise.",
    mood: "Grounded",
    breathSlug: "ujjayi",
    poses: [
      { slug: "tadasana", holdSeconds: 30 },
      { slug: "utkatasana", holdSeconds: 30 },
      { slug: "high-lunge", holdSeconds: 30, sides: "each" },
      { slug: "virabhadrasana-ii", holdSeconds: 40, sides: "each" },
      { slug: "utthita-parsvakonasana", holdSeconds: 35, sides: "each" },
      { slug: "trikonasana", holdSeconds: 35, sides: "each" },
      { slug: "prasarita-padottanasana", holdSeconds: 40 },
      { slug: "balasana", holdSeconds: 45 },
      { slug: "savasana", holdSeconds: 60 },
    ],
  },
  {
    id: "balance-and-focus",
    title: "Single-Leg Balance & Focus",
    style: "Mindful Hatha",
    category: "Strength & Flow",
    level: "Intermediate",
    intent: "Steady gaze and ankle stability through progressive standing balances.",
    mood: "Grounded",
    breathSlug: "box-breathing",
    poses: [
      { slug: "tadasana", holdSeconds: 30 },
      { slug: "vrksasana", holdSeconds: 30, sides: "each" },
      { slug: "garudasana", holdSeconds: 25, sides: "each" },
      { slug: "ardha-chandrasana", holdSeconds: 25, sides: "each" },
      { slug: "uttanasana", holdSeconds: 35 },
      { slug: "sukhasana", holdSeconds: 45 },
      { slug: "savasana", holdSeconds: 60 },
    ],
  },
  {
    id: "desk-neck-shoulder-reset",
    title: "Desk, Neck & Shoulder Reset",
    style: "Mobility Break",
    category: "Desk & Back Care",
    level: "Beginner",
    intent: "Undo screen posture by freeing tight upper back, chest, and neck tension.",
    mood: "Stressed",
    breathSlug: "dirga",
    poses: [
      { slug: "sukhasana", holdSeconds: 35 },
      { slug: "seated-side-bend", holdSeconds: 30, sides: "each" },
      { slug: "gomukhasana", holdSeconds: 35, sides: "each" },
      { slug: "thread-needle-rest", holdSeconds: 40, sides: "each" },
      { slug: "melting-heart", holdSeconds: 45 },
      { slug: "balasana", holdSeconds: 45 },
      { slug: "constructive-rest", holdSeconds: 60 },
    ],
  },
  {
    id: "lower-back-gentle-care",
    title: "Gentle Lower Back Care",
    style: "Therapeutic Rest",
    category: "Desk & Back Care",
    level: "Beginner",
    intent: "Decompress the lumbar spine with floor-based traction and gentle twists.",
    mood: "Calm",
    breathSlug: "dirga",
    poses: [
      { slug: "constructive-rest", holdSeconds: 45 },
      { slug: "pawanmuktasana", holdSeconds: 45 },
      { slug: "marjaryasana-bitilasana", holdSeconds: 40 },
      { slug: "salamba-bhujangasana", holdSeconds: 40 },
      { slug: "jathara-parivartanasana", holdSeconds: 45, sides: "each" },
      { slug: "salamba-setu-bandhasana", holdSeconds: 50 },
      { slug: "chair-viparita-karani", holdSeconds: 90 },
    ],
  },
  {
    id: "heart-opening-backbends",
    title: "Heart-Opening Backbend Flow",
    style: "Hatha Flow",
    category: "Desk & Back Care",
    level: "Intermediate",
    intent: "Safely lengthen hip flexors and thoracic spine before gentle backbending.",
    mood: "Energized",
    breathSlug: "ujjayi",
    poses: [
      { slug: "marjaryasana-bitilasana", holdSeconds: 35 },
      { slug: "anjaneyasana", holdSeconds: 35, sides: "each" },
      { slug: "salabhasana", holdSeconds: 30 },
      { slug: "bhujangasana", holdSeconds: 30 },
      { slug: "ustrasana", holdSeconds: 30 },
      { slug: "setu-bandhasana", holdSeconds: 40 },
      { slug: "apanasana", holdSeconds: 45 },
      { slug: "savasana", holdSeconds: 60 },
    ],
  },
  {
    id: "runners-hip-hamstring",
    title: "Runners' Hip & Hamstring Release",
    style: "Post-Run Stretch",
    category: "Hips & Flexibility",
    level: "Beginner",
    intent: "Target tight calves, hamstrings, outer hips, and quads after training.",
    mood: "Grounded",
    breathSlug: "sama-vritti",
    poses: [
      { slug: "adho-mukha-svanasana", holdSeconds: 40 },
      { slug: "anjaneyasana", holdSeconds: 40, sides: "each" },
      { slug: "ardha-hanumanasana", holdSeconds: 40, sides: "each" },
      { slug: "utthan-pristhasana", holdSeconds: 35, sides: "each" },
      { slug: "supta-kapotasana", holdSeconds: 50, sides: "each" },
      { slug: "paschimottanasana", holdSeconds: 45 },
      { slug: "viparita-karani", holdSeconds: 90 },
    ],
  },
  {
    id: "yin-deep-fascia",
    title: "Yin Deep Hip & Spine Release",
    style: "Yin Yoga",
    category: "Hips & Flexibility",
    level: "Beginner",
    intent: "Slow, unhurried floor holds with gravity doing the work.",
    mood: "Calm",
    breathSlug: "four-seven-eight",
    poses: [
      { slug: "baddha-konasana", holdSeconds: 60 },
      { slug: "wide-child-pose", holdSeconds: 60 },
      { slug: "eka-pada-rajakapotasana", holdSeconds: 60, sides: "each" },
      { slug: "upavistha-konasana", holdSeconds: 60 },
      { slug: "banana-pose", holdSeconds: 50, sides: "each" },
      { slug: "supta-baddha-konasana", holdSeconds: 75 },
      { slug: "savasana", holdSeconds: 90 },
    ],
  },
  {
    id: "splits-prep-progression",
    title: "Front Splits Prep Progression",
    style: "Flexibility Focus",
    category: "Hips & Flexibility",
    level: "Advanced",
    intent: "Warm hamstrings and psoas progressively toward deep lunges and Hanumanasana.",
    mood: "Grounded",
    breathSlug: "ujjayi",
    poses: [
      { slug: "marjaryasana-bitilasana", holdSeconds: 30 },
      { slug: "parsvottanasana", holdSeconds: 35, sides: "each" },
      { slug: "anjaneyasana", holdSeconds: 40, sides: "each" },
      { slug: "ardha-hanumanasana", holdSeconds: 45, sides: "each" },
      { slug: "hanumanasana", holdSeconds: 30, sides: "each" },
      { slug: "janu-sirsasana", holdSeconds: 40, sides: "each" },
      { slug: "supta-matsyendrasana", holdSeconds: 40, sides: "each" },
      { slug: "savasana", holdSeconds: 60 },
    ],
  },
  {
    id: "chair-accessible-flow",
    title: "Chair-Supported Accessible Practice",
    style: "Chair Yoga",
    category: "Gentle & Accessible",
    level: "Beginner",
    intent: "Zero floor-to-standing strain using a sturdy chair for support and calm.",
    mood: "Calm",
    breathSlug: "sama-vritti",
    poses: [
      { slug: "sukhasana", holdSeconds: 40 },
      { slug: "seated-side-bend", holdSeconds: 30, sides: "each" },
      { slug: "chair-forward-fold", holdSeconds: 40 },
      { slug: "utkatasana", holdSeconds: 25 },
      { slug: "chair-viparita-karani", holdSeconds: 90 },
      { slug: "constructive-rest", holdSeconds: 60 },
    ],
  },
  {
    id: "prenatal-gentle-support",
    title: "Prenatal Gentle Space & Rest",
    style: "Prenatal Support",
    category: "Gentle & Accessible",
    level: "Beginner",
    intent: "Pelvic ease, breath space, and side-lying comfort with zero belly compression.",
    mood: "Calm",
    breathSlug: "dirga",
    poses: [
      { slug: "prenatal-cat-cow", holdSeconds: 40 },
      { slug: "prenatal-pelvic-tilt", holdSeconds: 40 },
      { slug: "prenatal-thread-needle", holdSeconds: 35, sides: "each" },
      { slug: "baddha-konasana", holdSeconds: 45 },
      { slug: "prenatal-legs-elevated", holdSeconds: 60 },
      { slug: "prenatal-side-lying-rest", holdSeconds: 90 },
    ],
  },
  {
    id: "stress-nervous-reset",
    title: "Stress & Nervous System Reset",
    style: "Restorative + Breath",
    category: "Rest & Sleep",
    level: "Beginner",
    intent: "Downshift sympathetic overdrive with supported inversions and long exhales.",
    mood: "Stressed",
    breathSlug: "bhramari",
    poses: [
      { slug: "simhasana", holdSeconds: 25 },
      { slug: "salamba-balasana", holdSeconds: 60 },
      { slug: "supported-fish-block", holdSeconds: 60 },
      { slug: "wall-butterfly", holdSeconds: 75 },
      { slug: "viparita-karani", holdSeconds: 120 },
      { slug: "savasana", holdSeconds: 90 },
    ],
  },
  {
    id: "deep-evening-unwind",
    title: "Deep Evening Wind-Down",
    style: "Sleep Prep",
    category: "Rest & Sleep",
    level: "Beginner",
    intent: "Dim the tempo with reclined openers and side-lying savasana before bed.",
    mood: "Tired",
    breathSlug: "four-seven-eight",
    poses: [
      { slug: "vajrasana", holdSeconds: 45 },
      { slug: "shashankasana", holdSeconds: 50 },
      { slug: "supta-baddha-konasana", holdSeconds: 60 },
      { slug: "supta-matsyendrasana", holdSeconds: 45, sides: "each" },
      { slug: "legs-up-bolster", holdSeconds: 90 },
      { slug: "parsva-savasana", holdSeconds: 90 },
    ],
  },
  {
    id: "full-body-complete",
    title: "Complete All-Around Sadhana",
    style: "Classic Hatha",
    category: "Strength & Flow",
    level: "Intermediate",
    intent: "A balanced full-spectrum practice: warm-up, standing, balance, twist, backbend, rest.",
    mood: "Grounded",
    breathSlug: "nadi-shodhana",
    poses: [
      { slug: "sukhasana", holdSeconds: 30 },
      { slug: "marjaryasana-bitilasana", holdSeconds: 30 },
      { slug: "adho-mukha-svanasana", holdSeconds: 35 },
      { slug: "virabhadrasana-ii", holdSeconds: 35, sides: "each" },
      { slug: "trikonasana", holdSeconds: 30, sides: "each" },
      { slug: "vrksasana", holdSeconds: 30, sides: "each" },
      { slug: "bhujangasana", holdSeconds: 30 },
      { slug: "ardha-matsyendrasana", holdSeconds: 35, sides: "each" },
      { slug: "paschimottanasana", holdSeconds: 45 },
      { slug: "savasana", holdSeconds: 75 },
    ],
  },
];

export function aiYogaSessionById(id: string): YogaSessionDef | undefined {
  return AI_YOGA_SESSIONS.find((s) => s.id === id);
}

export function aiYogaSessionMinutes(session: YogaSessionDef): number {
  return sessionMinutes(session.poses);
}
