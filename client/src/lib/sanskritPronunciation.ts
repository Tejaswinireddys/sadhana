/**
 * Sanskrit pronunciation helpers — transliteration hints for asana names.
 * Audio pronunciation can reuse pose narration where available; IPA is educational.
 */
export type SanskritPronunciation = {
  transliteration: string;
  approx: string;
  tip: string;
};

/** Lightweight map for common catalog poses; falls back to slug-based hint. */
const KNOWN: Record<string, SanskritPronunciation> = {
  tadasana: {
    transliteration: "tāḍāsana",
    approx: "tah-DAHS-uh-nuh",
    tip: "Long ā in tā; soft ḍ.",
  },
  balasana: {
    transliteration: "bālāsana",
    approx: "bah-LAHS-uh-nuh",
    tip: "Bā as in “bah”; stress on lā.",
  },
  "adho-mukha-svanasana": {
    transliteration: "adho mukha śvānāsana",
    approx: "AH-doh MOO-kuh shvah-NAHS-uh-nuh",
    tip: "Śvā sounds like “shvah”.",
  },
  savasana: {
    transliteration: "śavāsana",
    approx: "shuh-VAHS-uh-nuh",
    tip: "Also spelled shavasana; śa like “sha”.",
  },
  virabhadrasana: {
    transliteration: "vīrabhadrāsana",
    approx: "veer-uh-buh-DRAHS-uh-nuh",
    tip: "Long ī in vīra (hero).",
  },
  "virabhadrasana-i": {
    transliteration: "vīrabhadrāsana I",
    approx: "veer-uh-buh-DRAHS-uh-nuh",
    tip: "Warrior I — same root as Virabhadra.",
  },
  "virabhadrasana-ii": {
    transliteration: "vīrabhadrāsana II",
    approx: "veer-uh-buh-DRAHS-uh-nuh",
    tip: "Warrior II — hips open to the side.",
  },
  vrksasana: {
    transliteration: "vṛkṣāsana",
    approx: "vrik-SHAHS-uh-nuh",
    tip: "Vṛkṣa = tree; ṣ like “sh”.",
  },
  uttanasana: {
    transliteration: "uttānāsana",
    approx: "oot-tahn-AHS-uh-nuh",
    tip: "Ut = intense; tān = stretch. Hold the long ā.",
  },
  "urdhva-hastasana": {
    transliteration: "ūrdhva hastāsana",
    approx: "OORD-vuh huh-STAHS-uh-nuh",
    tip: "Ūrdhva = upward; hasta = hand.",
  },
  "salamba-balasana": {
    transliteration: "sālamba bālāsana",
    approx: "sah-LUM-buh bah-LAHS-uh-nuh",
    tip: "Sālamba = supported; same bālā as Child's Pose.",
  },
  paschimottanasana: {
    transliteration: "paścimottānāsana",
    approx: "puhsh-chee-moh-tahn-AHS-uh-nuh",
    tip: "Paścima = west, the back body; ś like “sh”.",
  },
  "janu-sirsasana": {
    transliteration: "jānu śīrṣāsana",
    approx: "JAH-noo sheer-SHAHS-uh-nuh",
    tip: "Jānu = knee; śīrṣa = head.",
  },
  "prasarita-padottanasana": {
    transliteration: "prasārita pādottānāsana",
    approx: "pruh-SAH-ree-tuh pah-doh-tahn-AHS-uh-nuh",
    tip: "Prasārita = spread; pāda = foot.",
  },
  bhujangasana: {
    transliteration: "bhujaṅgāsana",
    approx: "boo-juhn-GAHS-uh-nuh",
    tip: "Cobra — soft “ng” in aṅga.",
  },
  sukhasana: {
    transliteration: "sukhāsana",
    approx: "soo-KHAHS-uh-nuh",
    tip: "Sukha = ease; aspirated kh.",
  },
};

/** Collapse case, punctuation, and whitespace so English/Sanskrit labels can be compared. */
function normalizePoseName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** True when the Sanskrit label is a distinct name worth pronouncing — not a copy of English. */
export function shouldShowPronunciation(english: string, sanskrit?: string | null): boolean {
  return normalizePoseName(english) !== normalizePoseName(sanskrit ?? "");
}

/** True when this slug has an authored phonetic, not the duplicated-name fallback. */
export function hasAuthoredPronunciation(slug: string): boolean {
  return slug in KNOWN;
}

const MACRON_VOWEL = /[āīūṛṝḷḹēōĀĪŪṚṜḶḸĒŌ]/;

/** Long-vowel hint is only honest when the IAST spelling actually uses a macron. */
export function iastHasMacron(iast: string): boolean {
  return MACRON_VOWEL.test(iast);
}

export const MACRON_HINT = "Say each syllable evenly; long vowels (ā ī ū) are held slightly longer.";

export function pronunciationFor(slug: string, sanskrit?: string | null): SanskritPronunciation {
  if (KNOWN[slug]) return KNOWN[slug];
  const base = sanskrit?.trim() || slug.replace(/-/g, " ");
  return {
    transliteration: base,
    approx: base.toLowerCase(),
    tip: iastHasMacron(base) ? MACRON_HINT : "Say each syllable evenly.",
  };
}

/** Hide the macron hint when the IAST on screen has no long vowels. */
export function pronunciationTipFor(pron: SanskritPronunciation): string | null {
  if (!pron.tip) return null;
  if (pron.tip === MACRON_HINT && !iastHasMacron(pron.transliteration)) return null;
  return pron.tip;
}
