/**
 * Classical Attic phonological rules:
 * - Complete Attic vowel contraction table (α / ε / ο stems) with accentuation outcome
 * - Augment (syllabic & temporal) and reduplication helpers
 * - Broad Hellenistic Koine orthographic/phonological shifts (-ττ- → -σσ-, -ρρ- → -ρσ-, γίγν- → γίν-)
 */

import {
  COMBINING_ACUTE,
  COMBINING_CIRCUMFLEX,
  COMBINING_IOTA_SUB,
  COMBINING_MACRON,
  stripDiacritics,
} from './greekUnicode.ts';

export interface ContractionResult {
  result: string;
  rule: string;
  accentNote: string;
}

/**
 * Standard Attic vowel contraction matrix (Smyth §59).
 * Key format: `${firstVowel}+${secondVowel}` where vowels are bare lowercase Greek
 * (e.g. "α+ε", "α+ο", "ε+ε", "ε+ο", "ο+ε", "ο+ει", "α+ει").
 */
const ATTIC_CONTRACTION_MAP: Record<string, { out: string; longOut: boolean; rule: string }> = {
  // Alpha-contract (-άω, etc.)
  'α+α': { out: 'α', longOut: true, rule: 'α + α → ᾱ' },
  'α+ε': { out: 'α', longOut: true, rule: 'α + ε → ᾱ' },
  'α+η': { out: 'α', longOut: true, rule: 'α + η → ᾱ' },
  'α+ει': { out: 'ᾳ', longOut: true, rule: 'α + ει → ᾳ (iota subscripted from true diphthong)' },
  'α+ῃ': { out: 'ᾳ', longOut: true, rule: 'α + ῃ → ᾳ' },
  'α+ι': { out: 'ᾳ', longOut: true, rule: 'α + ι → ᾳ' },
  'α+ο': { out: 'ω', longOut: true, rule: 'α + ο → ω (o-color dominates)' },
  'α+ω': { out: 'ω', longOut: true, rule: 'α + ω → ω' },
  'α+ου': { out: 'ω', longOut: true, rule: 'α + ου → ω' },
  'α+οι': { out: 'ῳ', longOut: true, rule: 'α + οι → ῳ' },

  // Epsilon-contract (-έω, -ος/-ους, etc.)
  'ε+α': { out: 'η', longOut: true, rule: 'ε + α → η (or ᾱ after ε/ι/ρ in Attic nouns)' },
  'ε+ε': { out: 'ει', longOut: true, rule: 'ε + ε → ει (spurious diphthong)' },
  'ε+η': { out: 'η', longOut: true, rule: 'ε + η → η' },
  'ε+ει': { out: 'ει', longOut: true, rule: 'ε + ει → ει' },
  'ε+ῃ': { out: 'ῃ', longOut: true, rule: 'ε + ῃ → ῃ' },
  'ε+ι': { out: 'ει', longOut: true, rule: 'ε + ι → ει' },
  'ε+ο': { out: 'ου', longOut: true, rule: 'ε + ο → ου (spurious diphthong)' },
  'ε+ω': { out: 'ω', longOut: true, rule: 'ε + ω → ω' },
  'ε+ου': { out: 'ου', longOut: true, rule: 'ε + ου → ου' },
  'ε+οι': { out: 'οι', longOut: true, rule: 'ε + οι → οι' },

  // Omicron-contract (-όω, νόος → νοῦς, etc.)
  'ο+α': { out: 'ω', longOut: true, rule: 'ο + α → ω (or ᾱ in neuter pl. ὀστᾶ)' },
  'ο+ε': { out: 'ου', longOut: true, rule: 'ο + ε → ου (spurious diphthong)' },
  'ο+η': { out: 'ω', longOut: true, rule: 'ο + η → ω' },
  'ο+ει': { out: 'οι', longOut: true, rule: 'ο + ει → οι (spurious ει yields ου in inf. -οῦν < -όειν)' },
  'ο+ῃ': { out: 'οι', longOut: true, rule: 'ο + ῃ → οι' },
  'ο+ι': { out: 'οι', longOut: true, rule: 'ο + ι → οι' },
  'ο+ο': { out: 'ου', longOut: true, rule: 'ο + ο → ου (spurious diphthong)' },
  'ο+ω': { out: 'ω', longOut: true, rule: 'ο + ω → ω' },
  'ο+ου': { out: 'ου', longOut: true, rule: 'ο + ου → ου' },
  'ο+οι': { out: 'οι', longOut: true, rule: 'ο + οι → οι' },
};

/**
 * Contract two Attic vowel segments while applying the Classical contraction accent law (Smyth §170):
 * - Accented first + unaccented second → circumflex (e.g., τιμάει → τιμᾷ, νόος → νοῦς)
 * - Unaccented first + accented second → acute (e.g., ἑσταώς → ἑστώς, τιμαόμενος → τιμώμενος if accent stays)
 * - Neither accented → unaccented long vowel/diphthong (accent remains elsewhere in the word)
 */
export function contractAtticVowels(
  v1: string,
  v2: string,
  options?: { isOmicronInfinitive?: boolean; keepMacronOnAlpha?: boolean },
): ContractionResult | null {
  const b1 = stripDiacritics(v1);
  const b2 = stripDiacritics(v2);

  // Special case: -όω present active infinitive -όειν → -οῦν (spurious diphthong ει from *-εεν, Smyth §385)
  if (options?.isOmicronInfinitive && b1 === 'ο' && b2 === 'ει') {
    const v1Acc = hasAccentMark(v1);
    const out = v1Acc ? 'οῦ' : 'ου';
    return {
      result: out,
      rule: 'ο + ει (spurious < *-εεν) → ου (infinitive -οῦν)',
      accentNote: v1Acc
        ? 'Accented ό + unaccented ει contracts with circumflex (Smyth §170, §385).'
        : 'Unaccented contraction.',
    };
  }

  const entry = ATTIC_CONTRACTION_MAP[`${b1}+${b2}`];
  if (!entry) return null;

  const v1Acc = hasAccentMark(v1);
  const v2Acc = hasAccentMark(v2);
  let out = entry.out;
  let accentNote = 'Neither contracting vowel bore the accent; word accent remains outside the contracted syllable (Smyth §170).';

  if (v1Acc && !v2Acc) {
    out = addCircumflexToContracted(out);
    accentNote = `First contracting vowel was accented (${v1} + ${v2} → ${out}): contraction yields a circumflex (Smyth §170).`;
  } else if (!v1Acc && v2Acc) {
    out = addAcuteToContracted(out, options?.keepMacronOnAlpha);
    accentNote = `Second contracting vowel was accented (${v1} + ${v2} → ${out}): contraction yields an acute (Smyth §170).`;
  } else if (!v1Acc && !v2Acc && out === 'α' && options?.keepMacronOnAlpha) {
    out = ('α' + COMBINING_MACRON).normalize('NFC');
  }

  return {
    result: out.normalize('NFC'),
    rule: entry.rule,
    accentNote,
  };
}

function hasAccentMark(s: string): boolean {
  const nfd = s.normalize('NFD');
  return nfd.includes(COMBINING_ACUTE) || nfd.includes(COMBINING_CIRCUMFLEX);
}

function addCircumflexToContracted(vowel: string): string {
  if (vowel.length === 2) {
    // Diphthong: circumflex on second vowel
    return (vowel[0] + vowel[1] + COMBINING_CIRCUMFLEX).normalize('NFC');
  }
  if (vowel === 'ᾳ') return ('α' + COMBINING_CIRCUMFLEX + COMBINING_IOTA_SUB).normalize('NFC');
  if (vowel === 'ῃ') return ('η' + COMBINING_CIRCUMFLEX + COMBINING_IOTA_SUB).normalize('NFC');
  if (vowel === 'ῳ') return ('ω' + COMBINING_CIRCUMFLEX + COMBINING_IOTA_SUB).normalize('NFC');
  return (vowel + COMBINING_CIRCUMFLEX).normalize('NFC');
}

function addAcuteToContracted(vowel: string, macronOnAlpha?: boolean): string {
  if (vowel.length === 2) {
    return (vowel[0] + vowel[1] + COMBINING_ACUTE).normalize('NFC');
  }
  if (vowel === 'ᾳ') return ('α' + COMBINING_ACUTE + COMBINING_IOTA_SUB).normalize('NFC');
  if (vowel === 'ῃ') return ('η' + COMBINING_ACUTE + COMBINING_IOTA_SUB).normalize('NFC');
  if (vowel === 'ῳ') return ('ω' + COMBINING_ACUTE + COMBINING_IOTA_SUB).normalize('NFC');
  if (vowel === 'α' && macronOnAlpha) {
    return ('α' + COMBINING_MACRON + COMBINING_ACUTE).normalize('NFC');
  }
  return (vowel + COMBINING_ACUTE).normalize('NFC');
}

/**
 * Apply pan-Koine orthographic transformations to an Attic Greek form
 * (-ττ- → -σσ-, -ρρ- → -ρσ-, γίγν- → γίν-).
 */
export function applyPanKoineOrthography(form: string): { form: string; shifts: string[] } {
  let out = form.normalize('NFC');
  const shifts: string[] = [];

  if (out.includes('ττ')) {
    out = out.replace(/ττ/g, 'σσ');
    shifts.push('Attic -ττ- → pan-Hellenic Koine -σσ- (Horrocks §4.4; BDF §34).');
  }
  if (out.includes('ρρ') && !/ἐρρ|ἀρρ|περρ/.test(out)) {
    // Guard against augmented ρ- verbs like ἔρριψα / ἐρρήθην
    out = out.replace(/ρρ/g, 'ρσ');
    shifts.push('Attic -ρρ- → pan-Hellenic Koine -ρσ- (BDF §34).');
  }
  if (/γίγν|γιγν|γίγνε|γίγνο/.test(out)) {
    out = out.replace(/γίγν/g, 'γίν').replace(/γιγν/g, 'γιν');
    shifts.push('Attic γιγν- → Koine γιν- via nasal cluster simplification (BDF §34.3).');
  }

  return { form: out, shifts };
}

/**
 * Standard Koine isochrony explanation displayed in the Form Inspector when DialectMode = 'koine'.
 */
export const KOINE_ISOCHRONY_STANDARD_NOTE =
  'In spoken Hellenistic and Roman Koine, isochrony leveled phonemic vowel-length distinctions (ᾱ/ᾰ, ῑ/ῐ, ῡ/ῠ) and shifted pitch accent toward stress; critical editions (Polybius, Epictetus, LXX, NA28) nonetheless retain written accents governed by historical Attic vowel quantities (Horrocks §5.3; Allen Vox Graeca).';
