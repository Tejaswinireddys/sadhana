/**
 * Spoken-cue map for the eight live-action pose lessons.
 *
 * Each VTT was inspected line by line. Lesson steps follow those cues, not a
 * proportional slice of the catalog hold, so Step 2 cannot land on a setup line
 * and a step-back cannot leave the Hold caption on the previous sentence.
 *
 * The clips and voiceovers are one pass of about a minute. Two-sided catalog
 * lessons are longer than that pass, so the live-action lesson follows the
 * spoken pass the picture and captions actually contain.
 */

export type LiveActionCue = { start: number; end: number; text: string };

export const LIVE_ACTION_CUES: Record<string, LiveActionCue[]> = {
  "tadasana": [
    { start: 0.3, end: 10.452, text: "Mountain Pose, or Tadasana, builds steady posture, grounding, and calm focus—ideal to reset after desk work or begin your practice." },
    { start: 10.752, end: 16.608, text: "Stand tall with feet hip-width apart and weight balanced evenly across both soles." },
    { start: 16.908, end: 24.228, text: "Engage your thighs gently, lengthen your tailbone down, and roll your shoulders back and away from your ears." },
    { start: 24.528, end: 29.952, text: "Turn your palms softly forward as the crown of your head lifts toward the ceiling." },
    { start: 30.252, end: 38.004, text: "Hold with slow, steady breaths, lengthening your spine on each inhale and softening your jaw on each exhale." },
    { start: 38.304, end: 44.856, text: "If balance feels unsteady, widen your stance slightly or practice with your heels near a wall." },
    { start: 45.2, end: 51.08, text: "To release, bring your palms together at heart center for one final grounding breath." },
    { start: 51.38, end: 57.596, text: "Then lower your arms gently back to your sides, carrying this quiet steadiness with you." },
  ],
  "uttanasana": [
    { start: 0.3, end: 10.14, text: "Standing Forward Fold, or Uttanasana, lengthens the hamstrings, decompresses the spine, and calms the mind after long hours of sitting." },
    { start: 10.44, end: 15.864, text: "Stand tall with feet hip-width apart and rest your hands lightly on your hips." },
    { start: 16.164, end: 22.788, text: "Take a soft micro-bend in your knees and exhale as you hinge smoothly forward from your hip creases." },
    { start: 23.088, end: 30.096, text: "Slide your hands down toward your shins, ankles, or the mat, letting your head and neck hang heavy." },
    { start: 30.396, end: 37.404, text: "Breathe slowly into the back of your ribs, allowing gravity to lengthen your spine with every exhale." },
    { start: 37.704, end: 44.952, text: "For tight hamstrings, bend your knees generously or rest your hands on blocks to protect your lower back." },
    { start: 45.252, end: 52.476, text: "To exit safely, press firmly through both feet, keep your knees softly bent, and engage your core." },
    { start: 52.776, end: 59.496, text: "Slowly roll up to tall standing neutral, lifting your head last, and take one calm breath." },
  ],
  "savasana": [
    { start: 0.3, end: 11.124, text: "Corpse Pose, or Savasana, settles your nervous system, eases stress, and helps your body absorb practice—ideal before sleep or after a busy day." },
    { start: 11.424, end: 17.304, text: "Sit calmly on your mat and lower down onto your back, one vertebra at a time." },
    { start: 17.604, end: 25.356, text: "Extend both legs long, let your feet fall softly open, and tuck your shoulder blades beneath your upper back." },
    { start: 25.656, end: 31.944, text: "Rest your arms slightly away from your sides with palms facing up and eyes softly closed." },
    { start: 32.244, end: 40.524, text: "Surrender into stillness, softening your jaw, forehead, and shoulders while following the slow rise and fall of your belly." },
    { start: 40.824, end: 46.872, text: "If your lower back feels tender, place a rolled blanket or bolster beneath your knees." },
    { start: 47.172, end: 53.076, text: "When you are ready to return, deepen your breath and gently wiggle your fingers and toes." },
    { start: 53.376, end: 59.592, text: "Bend your knees, roll softly onto your right side, and pause here for a quiet breath." },
  ],
  "urdhva-hastasana": [
    { start: 0.3, end: 9.06, text: "Upward Salute, or Urdhva Hastasana, lengthens the spine and lifts low energy—ideal in the morning or after desk work." },
    { start: 9.36, end: 14.568, text: "Stand tall with feet hip-width apart and weight even across both soles." },
    { start: 15.2, end: 21.368, text: "Inhale and sweep both arms overhead, shoulder-width apart with palms facing inward." },
    { start: 21.668, end: 27.068, text: "Soften your shoulders away from your ears and knit your front ribs gently in." },
    { start: 30.2, end: 36.44, text: "Hold with steady breaths, reaching softly through your fingertips while grounding through your heels." },
    { start: 36.74, end: 42.26, text: "If shoulders feel tight, widen your hands slightly or soften your elbows." },
    { start: 45.2, end: 51.32, text: "To exit, bring your palms together overhead and lower them slowly through heart center." },
    { start: 51.62, end: 56.804, text: "Release your arms smoothly to your sides for one calm, upright breath." },
  ],
  "vrksasana": [
    { start: 0.3, end: 8.82, text: "Tree Pose, or Vrksasana, strengthens the legs and builds calm focus—great whenever your mind feels scattered." },
    { start: 9.12, end: 15.696, text: "Stand tall with hands on hips, fix a soft gaze ahead, and shift onto your left foot." },
    { start: 15.996, end: 22.356, text: "Place your right sole gently against your inner left calf below the knee, avoiding the knee joint." },
    { start: 22.656, end: 28.224, text: "Turn your right knee open, square your hips, and bring your palms to heart center." },
    { start: 30.2, end: 36.08, text: "Breathe slowly, lengthening through the crown of your head as your standing foot roots down." },
    { start: 36.38, end: 42.476, text: "For extra balance, rest your right toes lightly on the mat or stand near a wall." },
    { start: 45.2, end: 51.056, text: "To release, rotate your right knee forward and lower your foot slowly back to the mat." },
    { start: 51.356, end: 57.02, text: "Release your hands to your sides, noticing the steady ground beneath both feet." },
  ],
  "virabhadrasana-ii": [
    { start: 0.3, end: 9.612, text: "Warrior Two, or Virabhadrasana Two, builds leg strength and steady endurance—ideal for energizing, grounded focus." },
    { start: 9.912, end: 15.744, text: "Step your feet wide apart, turn your right foot out, and anchor your back left heel." },
    { start: 16.044, end: 21.54, text: "Exhale and bend your front right knee over your ankle while keeping your back leg straight." },
    { start: 21.84, end: 28.704, text: "Lift both arms to shoulder height, palms down, and gaze calmly over your front fingertips." },
    { start: 30.2, end: 36.44, text: "Hold with steady breaths, rooting evenly through both feet while relaxing your shoulders down." },
    { start: 36.74, end: 42.428, text: "If your front thigh fatigues, shorten your stance or ease into a gentler knee bend." },
    { start: 45.2, end: 50.816, text: "To exit, press through your front heel to straighten your leg and lower your arms." },
    { start: 51.116, end: 56.852, text: "Pivot your feet parallel and step calmly back to standing neutral for one breath." },
  ],
  "balasana": [
    { start: 0.3, end: 9.516, text: "Child's Pose, or Balasana, eases lower-back tension and quiets the nervous system—ideal to rest or unwind before bed." },
    { start: 9.816, end: 15.432, text: "Kneel back on your heels with big toes touching and hands resting on your thighs." },
    { start: 15.732, end: 22.668, text: "Widen your knees slightly, exhale, and hinge forward, walking your hands smoothly along the mat." },
    { start: 22.968, end: 28.752, text: "Soften your torso between your thighs and rest your forehead lightly down on the mat." },
    { start: 30.2, end: 36.968, text: "Breathe slowly into your back ribs, letting your hips sink heavier toward your heels each exhale." },
    { start: 37.268, end: 43.532, text: "If your forehead does not reach the mat, rest it on stacked fists or a folded blanket." },
    { start: 45.2, end: 51.152, text: "To exit safely, press into your palms and walk your hands back toward your knees." },
    { start: 51.452, end: 57.212, text: "Roll your spine upright slowly, lifting your head last for one quiet breath." },
  ],
  "janu-sirsasana": [
    { start: 0.3, end: 7.812, text: "Head-to-Knee Pose, or Janu Sirsasana, stretches one hamstring at a time while calming the nervous system." },
    { start: 8.6, end: 16.328, text: "Sit tall with your right leg extended forward, and bend your left knee to place your sole against your inner right thigh." },
    { start: 16.8, end: 22.416, text: "Square your chest toward your extended leg, inhale, and lengthen your spine." },
    { start: 22.6, end: 29.752, text: "Exhale and hinge slowly from your hips over your extended leg, resting your hands lightly on your shin." },
    { start: 30.2, end: 36.032, text: "Hold with a long spine, breathing slowly as your back softens on each exhale." },
    { start: 37.6, end: 43.696, text: "Keep a soft bend in your knee if your hamstring feels tight, or sit on a folded blanket." },
    { start: 45.2, end: 51.272, text: "To come out, inhale and rise slowly back up from your hips, leading with your chest." },
    { start: 52.2, end: 57.984, text: "Sit tall for one quiet breath, then switch legs to practice the other side." },
  ],
  "prasarita-padottanasana": [
    { start: 0.3, end: 8.177, text: "Wide-Legged Forward Fold, or Prasarita Padottanasana, gently stretches the hamstrings and inner thighs while calming the mind." },
    { start: 9.2, end: 15.637, text: "Step your feet wide apart along your mat, with the outer edges roughly parallel and a soft bend in your knees." },
    { start: 16.5, end: 21.929, text: "Rest your hands on your hips, inhale, lift your chest, and lengthen tall through your spine." },
    { start: 22.8, end: 29.866, text: "Exhale and hinge slowly forward from your hips with a long back, bringing your hands to the mat or blocks under your shoulders." },
    { start: 30.8, end: 36.515, text: "Hold here with steady, unhurried breaths, letting your shoulders soften and your neck stay relaxed." },
    { start: 38.0, end: 43.695, text: "Keep a gentle micro-bend in your knees if your hamstrings feel tight, rooting evenly through both feet." },
    { start: 45.4, end: 51.875, text: "To come out, bring your hands back to your hips, engage your core, and rise slowly with a long flat back." },
    { start: 52.8, end: 58.362, text: "Stand tall for one quiet breath, feeling grounded and steady before stepping your feet together." },
  ],
  "paschimottanasana": [
    { start: 0.3, end: 9.3, text: "Seated Forward Bend, or Paschimottanasana, gently stretches the backs of the legs and calms the mind after long hours of sitting." },
    { start: 10.0, end: 17.128, text: "Sit tall on a folded cushion, legs extended forward, and loop a strap around the soles of your feet." },
    { start: 17.7, end: 22.956, text: "Inhale and lengthen your spine, drawing your shoulders away from your ears." },
    { start: 23.6, end: 29.504, text: "Exhale and hinge forward from your hips, keeping your spine long and your back flat." },
    { start: 30.2, end: 36.08, text: "Hold with a long spine, breathing slowly as your back ribs expand and soften." },
    { start: 37.6, end: 43.696, text: "If your hamstrings feel tight, bend your knees a little more, or sit higher on the cushion." },
    { start: 45.2, end: 51.344, text: "To come out, inhale and slowly rise back up from your hips, leading with your chest." },
    { start: 52.2, end: 57.432, text: "Sit tall once more, release the strap, and take one quiet breath." },
  ],
  "salamba-balasana": [
    { start: 0.3, end: 9.852, text: "Supported Child's Pose, or Salamba Balasana, deeply soothes fatigue and hip tension—perfect when you feel tired or ready for sleep." },
    { start: 10.152, end: 17.016, text: "Place a bolster lengthwise ahead, kneel on your heels with wide knees, and rest hands on top." },
    { start: 17.316, end: 23.82, text: "Exhale and fold slowly forward, letting your belly and chest melt softly onto the bolster." },
    { start: 24.12, end: 29.808, text: "Rest one cheek comfortably on the cushion and drape your arms loosely along the mat." },
    { start: 30.2, end: 36.464, text: "Surrender your weight into the bolster, softening your jaw and shoulders with every slow breath." },
    { start: 36.764, end: 43.292, text: "Add a folded blanket under your ankles if needed, and switch cheeks halfway on longer holds." },
    { start: 45.2, end: 51.176, text: "To rise, lift your head gently and bring your palms beneath your shoulders on the mat." },
    { start: 51.476, end: 57.452, text: "Press softly up to an upright kneeling seat, pausing for one restorative breath." },
  ],
};

/** 1-based VTT cue numbers for each numbered lesson step, then the exit. */
export const LIVE_ACTION_STEP_CUES: Record<string, { steps: number[][]; exit: number[] }> = {
  "tadasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "uttanasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "savasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "urdhva-hastasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "vrksasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "virabhadrasana-ii": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "balasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "salamba-balasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "janu-sirsasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "prasarita-padottanasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
  "paschimottanasana": {
    "steps": [
      [
        1,
        2
      ],
      [
        3
      ],
      [
        4
      ],
      [
        5,
        6
      ]
    ],
    "exit": [
      7,
      8
    ]
  },
};

export const LIVE_ACTION_LESSON_END_SEC = 60;

/**
 * Stop just short of the exit line when a hold rests on the last frame, so the
 * picture never shows someone already coming out.
 */
export const HOLD_REST_LEAD_SEC = 0.3;

/** The second of the clip that shows the finished pose, for a hold to rest on. */
export function liveActionHoldFrame(slug: string): number {
  const exitCue = LIVE_ACTION_STEP_CUES[slug]?.exit[0];
  const start = exitCue ? LIVE_ACTION_CUES[slug]?.[exitCue - 1]?.start : undefined;
  return start == null ? LIVE_ACTION_LESSON_END_SEC : start - HOLD_REST_LEAD_SEC;
}

/**
 * Which second of a live-action clip the guided player should show.
 *
 * The clip runs through the whole pose, including standing back up. The player
 * used to leave it on its last second, so a forward fold was held for 45
 * seconds beside a picture of someone standing. Without the recording the
 * written steps take 12 seconds, and the clip was still on its introduction.
 */
export function guidedPictureTime(opts: {
  slug: string;
  phase: string;
  /** True while the recorded voice is setting the pace. */
  recorded: boolean;
  narrationTime: number;
  stepIndex: number;
  stepProgress: number;
}): number {
  const { slug, phase } = opts;
  const map = LIVE_ACTION_STEP_CUES[slug];
  const cues = LIVE_ACTION_CUES[slug];
  if (!map || !cues) return opts.narrationTime;
  if (phase === "hold") return liveActionHoldFrame(slug);
  if (phase === "sideSwitch") return LIVE_ACTION_LESSON_END_SEC;
  if (phase !== "instruction") return 0;
  if (opts.recorded) return opts.narrationTime;
  const step = map.steps[Math.min(map.steps.length - 1, Math.max(0, opts.stepIndex))]!;
  // The first step's opening line is an introduction; the pose starts after it.
  const own = opts.stepIndex <= 0 ? step.slice(-1) : step;
  const from = cues[own[0]! - 1]!.start;
  const to = cues[own[own.length - 1]! - 1]!.end;
  return from + Math.max(0, Math.min(1, opts.stepProgress)) * (to - from);
}
