/**
 * Sanskrit pronunciation helpers — transliteration hints for asana names.
 * Audio pronunciation can reuse pose narration where available; IPA is educational.
 */
export type SanskritPronunciation = {
  transliteration: string;
  approx: string;
  tip: string;
};

/** Written by hand. A pose without an entry shows no pronunciation line. */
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
  uttanasana: {
    transliteration: "uttānāsana",
    approx: "OOT-tah-NAHS-uh-nuh",
    tip: "Two long ā sounds, as in “father”.",
  },
  "urdhva-hastasana": {
    transliteration: "ūrdhva hastāsana",
    approx: "OORD-vuh hah-STAHS-uh-nuh",
    tip: "Ūrdhva = upward; hasta = hand.",
  },
  "salamba-balasana": {
    transliteration: "sālamba bālāsana",
    approx: "SAH-lum-buh bah-LAHS-uh-nuh",
    tip: "Sālamba = with support.",
  },
  paschimottanasana: {
    transliteration: "paścimottānāsana",
    approx: "PUSH-chee-moh-tah-NAHS-uh-nuh",
    tip: "Paścima = west, the back of the body.",
  },
  "janu-sirsasana": {
    transliteration: "jānu śīrṣāsana",
    approx: "JAH-noo sheer-SHAHS-uh-nuh",
    tip: "Jānu = knee; śīrṣa = head.",
  },
  "prasarita-padottanasana": {
    transliteration: "prasārita pādottānāsana",
    approx: "pruh-SAH-ree-tuh pah-doh-tah-NAHS-uh-nuh",
    tip: "Prasārita = spread; pāda = foot.",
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

/**
 * Null when nobody has written a guide for this pose. The old fallback printed
 * the name twice ("uttanasana · Uttanasana") under a tip about ā ī ū marks that
 * were not in the text. The name is already on the page, so say nothing.
 */
export function pronunciationFor(slug: string): SanskritPronunciation | null {
  return KNOWN[slug] ?? null;
}
