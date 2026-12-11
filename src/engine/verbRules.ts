/**
 * Expanded Deterministic Attic Verb Phonology, Preverb Compounding,
 * Temporal Augmentation, Stop/Liquid Stem Rules, -νυμι Verbs, Verbal Adjectives (-τός, -τέος),
 * and Dickinson College Commentaries (DCC) Core Verb Adapter.
 */

import type { InflectedFormCell, PrincipalPartEntry } from './types.ts';
import type { CuratedVerbEntry, VerbConjugationType } from './lexiconVerbs.ts';
import { DCC_SOURCE_CITATION, type DccCoreEntry } from './dccCorpus.ts';
import {
  applyAccentToSyllable,
  applyRecessiveAccent,
  classifyAccentPosition,
  extractSyllables,
  stripDiacritics,
} from './greekUnicode.ts';
import { KOINE_ISOCHRONY_STANDARD_NOTE } from './phonology.ts';

function stripAccentOnly(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0342]/g, '').normalize('NFC');
}

function stripBreathingsAndAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0313\u0314\u0342]/g, '').normalize('NFC');
}

export interface AtticPreverbSpec {
  canonical: string;
  displayPreverb: string;
  beforeConsonant: string;
  beforeSmoothVowel: string;
  beforeRoughVowel: string;
  /** Form before internal syllabic augment ἐ- (always smooth vowel-initial) */
  beforeAugment: string;
  /** Surface bare prefix spellings and the phonological onset they require on the following simplex */
  surfacePrefixes: { bare: string; requires: 'rough' | 'smooth' | 'cons' | 'any' }[];
}

export const ATTIC_PREVERB_SPECS: AtticPreverbSpec[] = [
  {
    canonical: 'ἀμφί',
    displayPreverb: 'ἀμφι-',
    beforeConsonant: 'ἀμφι',
    beforeSmoothVowel: 'ἀμφ',
    beforeRoughVowel: 'ἀμφ',
    beforeAugment: 'ἀμφ',
    surfacePrefixes: [
      { bare: 'αμφι', requires: 'cons' },
      { bare: 'αμφ', requires: 'any' },
    ],
  },
  {
    canonical: 'ἀντί',
    displayPreverb: 'ἀντι-',
    beforeConsonant: 'ἀντι',
    beforeSmoothVowel: 'ἀντ',
    beforeRoughVowel: 'ἀνθ',
    beforeAugment: 'ἀντ',
    surfacePrefixes: [
      { bare: 'αντι', requires: 'cons' },
      { bare: 'ανθ', requires: 'rough' },
      { bare: 'αντ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'κατά',
    displayPreverb: 'κατα-',
    beforeConsonant: 'κατα',
    beforeSmoothVowel: 'κατ',
    beforeRoughVowel: 'καθ',
    beforeAugment: 'κατ',
    surfacePrefixes: [
      { bare: 'κατα', requires: 'cons' },
      { bare: 'καθ', requires: 'rough' },
      { bare: 'κατ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'μετά',
    displayPreverb: 'μετα-',
    beforeConsonant: 'μετα',
    beforeSmoothVowel: 'μετ',
    beforeRoughVowel: 'μεθ',
    beforeAugment: 'μετ',
    surfacePrefixes: [
      { bare: 'μετα', requires: 'cons' },
      { bare: 'μεθ', requires: 'rough' },
      { bare: 'μετ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'παρά',
    displayPreverb: 'παρα-',
    beforeConsonant: 'παρα',
    beforeSmoothVowel: 'παρ',
    beforeRoughVowel: 'παρ',
    beforeAugment: 'παρ',
    surfacePrefixes: [
      { bare: 'παρα', requires: 'cons' },
      { bare: 'παρ', requires: 'any' },
    ],
  },
  {
    canonical: 'περί',
    displayPreverb: 'περι-',
    beforeConsonant: 'περι',
    beforeSmoothVowel: 'περι',
    beforeRoughVowel: 'περι',
    beforeAugment: 'περι',
    surfacePrefixes: [{ bare: 'περι', requires: 'any' }],
  },
  {
    canonical: 'πρός',
    displayPreverb: 'προσ-',
    beforeConsonant: 'προσ',
    beforeSmoothVowel: 'προσ',
    beforeRoughVowel: 'προσ',
    beforeAugment: 'προσ',
    surfacePrefixes: [{ bare: 'προσ', requires: 'any' }],
  },
  {
    canonical: 'ὑπέρ',
    displayPreverb: 'ὑπερ-',
    beforeConsonant: 'ὑπερ',
    beforeSmoothVowel: 'ὑπερ',
    beforeRoughVowel: 'ὑπερ',
    beforeAugment: 'ὑπερ',
    surfacePrefixes: [{ bare: 'υπερ', requires: 'any' }],
  },
  {
    canonical: 'ἀπό',
    displayPreverb: 'ἀπο-',
    beforeConsonant: 'ἀπο',
    beforeSmoothVowel: 'ἀπ',
    beforeRoughVowel: 'ἀφ',
    beforeAugment: 'ἀπ',
    surfacePrefixes: [
      { bare: 'απο', requires: 'cons' },
      { bare: 'αφ', requires: 'rough' },
      { bare: 'απ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'ἀνά',
    displayPreverb: 'ἀνα-',
    beforeConsonant: 'ἀνα',
    beforeSmoothVowel: 'ἀν',
    beforeRoughVowel: 'ἀν',
    beforeAugment: 'ἀν',
    surfacePrefixes: [
      { bare: 'ανα', requires: 'cons' },
      { bare: 'αν', requires: 'any' },
    ],
  },
  {
    canonical: 'διά',
    displayPreverb: 'δια-',
    beforeConsonant: 'δια',
    beforeSmoothVowel: 'δι',
    beforeRoughVowel: 'δι',
    beforeAugment: 'δι',
    surfacePrefixes: [
      { bare: 'δια', requires: 'cons' },
      { bare: 'δι', requires: 'any' },
    ],
  },
  {
    canonical: 'εἰς',
    displayPreverb: 'εἰσ-',
    beforeConsonant: 'εἰσ',
    beforeSmoothVowel: 'εἰσ',
    beforeRoughVowel: 'εἰσ',
    beforeAugment: 'εἰσ',
    surfacePrefixes: [{ bare: 'εισ', requires: 'any' }],
  },
  {
    canonical: 'ἐπί',
    displayPreverb: 'ἐπι-',
    beforeConsonant: 'ἐπι',
    beforeSmoothVowel: 'ἐπ',
    beforeRoughVowel: 'ἐφ',
    beforeAugment: 'ἐπ',
    surfacePrefixes: [
      { bare: 'επι', requires: 'cons' },
      { bare: 'εφ', requires: 'rough' },
      { bare: 'επ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'ὑπό',
    displayPreverb: 'ὑπο-',
    beforeConsonant: 'ὑπο',
    beforeSmoothVowel: 'ὑπ',
    beforeRoughVowel: 'ὑφ',
    beforeAugment: 'ὑπ',
    surfacePrefixes: [
      { bare: 'υπο', requires: 'cons' },
      { bare: 'υφ', requires: 'rough' },
      { bare: 'υπ', requires: 'smooth' },
    ],
  },
  {
    canonical: 'σύν',
    displayPreverb: 'συν-',
    beforeConsonant: 'συν',
    beforeSmoothVowel: 'συν',
    beforeRoughVowel: 'συν',
    beforeAugment: 'συν',
    surfacePrefixes: [
      { bare: 'συν', requires: 'any' },
      { bare: 'συμ', requires: 'cons' },
      { bare: 'συγ', requires: 'cons' },
      { bare: 'συλ', requires: 'cons' },
      { bare: 'συρ', requires: 'cons' },
      { bare: 'συσ', requires: 'cons' },
    ],
  },
  {
    canonical: 'πρό',
    displayPreverb: 'προ-',
    beforeConsonant: 'προ',
    beforeSmoothVowel: 'προ',
    beforeRoughVowel: 'προ',
    beforeAugment: 'προ',
    surfacePrefixes: [{ bare: 'προ', requires: 'any' }],
  },
  {
    canonical: 'ἐκ',
    displayPreverb: 'ἐκ-',
    beforeConsonant: 'ἐκ',
    beforeSmoothVowel: 'ἐξ',
    beforeRoughVowel: 'ἐξ',
    beforeAugment: 'ἐξ',
    surfacePrefixes: [
      { bare: 'εξ', requires: 'any' },
      { bare: 'εκ', requires: 'cons' },
    ],
  },
  {
    canonical: 'ἐν',
    displayPreverb: 'ἐν-',
    beforeConsonant: 'ἐν',
    beforeSmoothVowel: 'ἐν',
    beforeRoughVowel: 'ἐν',
    beforeAugment: 'ἐν',
    surfacePrefixes: [
      { bare: 'εν', requires: 'any' },
      { bare: 'εμ', requires: 'cons' },
      { bare: 'εγ', requires: 'cons' },
      { bare: 'ελ', requires: 'cons' },
    ],
  },
];

type PreverbRule = AtticPreverbSpec;

const SORTED_PREVERB_MATCHERS = ATTIC_PREVERB_SPECS.flatMap((spec) =>
  spec.surfacePrefixes.map((sp) => ({ spec, bare: sp.bare, requires: sp.requires })),
).sort((a, b) => b.bare.length - a.bare.length);

/** Classify the phonological onset of a Greek simplex form (vowel rough, vowel smooth, or consonant). */
export function classifyGreekOnset(form: string): 'rough' | 'smooth' | 'cons' {
  const trimmed = form.trim();
  if (!trimmed) return 'cons';
  const nfd = trimmed.normalize('NFD');
  const firstBase = nfd[0]?.toLowerCase() ?? '';
  if (!'αεηιουω'.includes(firstBase)) return 'cons';
  // Check combining marks on the first vowel or second vowel of an initial diphthong
  const bare = stripDiacritics(trimmed);
  const diphthong = bare.length >= 2 && ['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ηυ', 'ου'].includes(bare.slice(0, 2));
  const window = nfd.slice(0, diphthong ? 7 : 4);
  if (window.includes('\u0314')) return 'rough';
  return 'smooth';
}

/** Check whether a preverb surface requirement matches a simplex onset. */
export function onsetMatchesPreverbRequirement(
  onset: 'rough' | 'smooth' | 'cons',
  requires: 'rough' | 'smooth' | 'cons' | 'any',
): boolean {
  if (requires === 'any') return true;
  return onset === requires;
}

/** Strip ONLY breathing diacritics (U+0313 smooth, U+0314 rough) from the leading vowel/diphthong of a simplex stem/form, preserving accents, iota-subscripts, and macrons. */
function stripLeadingBreathingOnly(simplexForm: string): string {
  const nfd = simplexForm.normalize('NFD');
  // Breathings only ever occur on the initial vowel or second element of an initial diphthong (first ~6 NFD code units)
  const head = nfd.slice(0, 6).replace(/[\u0313\u0314]/g, '');
  return (head + nfd.slice(6)).normalize('NFC');
}

/**
 * Attach an Attic preverb to a simplex Greek form or stem with exact Attic phonological sandhi:
 * - Elision & aspiration before rough breathing (κατά + ὁράω → καθοράω, ἀπό + ἵημι → ἀφίημι)
 * - Elision without aspiration before smooth breathing (κατά + ὄψομαι → κατόψομαι, κατά + εἶδον → κατεῖδον)
 * - Nasal assimilation before stops/liquids (σύν + λαμβάνω → συλλαμβάνω, ἐν + βάλλω → ἐμβάλλω)
 * - Initial ῥ- doubling after vowel-final preverb (κατά + ῥέω → καταρρέω)
 * - Slash-separated alternates (ἑώραμαι / ὦμμαι → καθεώραμαι / κατῶμμαι) handled independently.
 */
export function attachPreverbToGreekForm(spec: AtticPreverbSpec, simplexForm: string): string {
  const trimmed = simplexForm.trim();
  if (!trimmed || trimmed === '—') return trimmed;

  // Preserve trailing parenthetical annotations like "εἶμι (poet. / Koine ἐλεύσομαι)" cleanly
  const parenIdx = trimmed.indexOf('(');
  if (parenIdx > 0) {
    const mainPart = trimmed.slice(0, parenIdx).trim();
    const notePart = trimmed.slice(parenIdx);
    return `${attachPreverbToGreekForm(spec, mainPart)} ${notePart}`;
  }

  if (trimmed.includes('/')) {
    return trimmed
      .split('/')
      .map((part) => attachPreverbToGreekForm(spec, part.trim()))
      .join(' / ');
  }

  // Only prefix actual Greek words (never English annotations)
  if (!/^[*\u0370-\u03FF\u1F00-\u1FFF]/.test(trimmed)) {
    return trimmed;
  }

  const isHypothetical = trimmed.startsWith('*');
  const core = isHypothetical ? trimmed.slice(1) : trimmed;
  const onset = classifyGreekOnset(core);
  const bareCore = stripDiacritics(core);

  let prefix: string;
  let body: string;

  if (onset === 'rough') {
    prefix = spec.beforeRoughVowel;
    body = stripLeadingBreathingOnly(core);
  } else if (onset === 'smooth') {
    prefix = spec.beforeSmoothVowel;
    body = stripLeadingBreathingOnly(core);
  } else {
    prefix = spec.beforeConsonant;
    body = core;
    const firstCons = bareCore[0] ?? '';

    // Attic nasal assimilation for σύν and ἐν (Smyth §92–95)
    if (spec.canonical === 'σύν') {
      if ('πβφψμ'.includes(firstCons)) prefix = 'συμ';
      else if ('κγχξ'.includes(firstCons)) prefix = 'συγ';
      else if (firstCons === 'λ') prefix = 'συλ';
      else if (firstCons === 'ρ') prefix = 'συρ';
      else if (firstCons === 'σ' && bareCore.length >= 2 && !'αεηιουω'.includes(bareCore[1])) prefix = 'συ';
    } else if (spec.canonical === 'ἐν') {
      if ('πβφψμ'.includes(firstCons)) prefix = 'ἐμ';
      else if ('κγχξ'.includes(firstCons)) prefix = 'ἐγ';
      else if (firstCons === 'λ') prefix = 'ἐλ';
    }

    // Initial ῥ- doubling after vowel-final preverb (Smyth §80)
    if (firstCons === 'ρ' && /[αεηιουω]$/.test(stripDiacritics(prefix))) {
      body = 'ρ' + stripLeadingBreathingOnly(core);
    }
  }

  return ((isHypothetical ? '*' : '') + prefix + body).normalize('NFC');
}

export interface PreverbCandidateSplit {
  spec: AtticPreverbSpec;
  matchedBare: string;
  requires: 'rough' | 'smooth' | 'cons' | 'any';
  rawPrefix: string;
  remainder: string;
  bareRemainder: string;
}

/** Return all valid Attic preverb decompositions of a Greek form (longest prefix first). */
export function findPreverbSplits(form: string): PreverbCandidateSplit[] {
  const bare = stripDiacritics(form);
  const chars = Array.from(form);
  const results: PreverbCandidateSplit[] = [];
  const seen = new Set<string>();

  for (const m of SORTED_PREVERB_MATCHERS) {
    if (bare.startsWith(m.bare) && bare.length - m.bare.length >= 2) {
      let matched = 0;
      let cutIdx = 0;
      while (cutIdx < chars.length && matched < m.bare.length) {
        if (stripDiacritics(chars[cutIdx]).length > 0) matched++;
        cutIdx++;
      }
      const rawPrefix = chars.slice(0, cutIdx).join('');
      const remainder = chars.slice(cutIdx).join('');
      const bareRemainder = stripDiacritics(remainder);
      if (bareRemainder.length >= 2) {
        const key = `${m.spec.canonical}:${m.bare}:${bareRemainder}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            spec: m.spec,
            matchedBare: m.bare,
            requires: m.requires,
            rawPrefix,
            remainder,
            bareRemainder,
          });
        }
      }
    }
  }
  return results;
}

export interface PreverbSplit {
  preverb?: PreverbRule;
  simpleStem: string; // unaccented simple stem (may have breathing if vowel-initial)
  rawPrefix: string;  // original unaccented preverb spelling in present
}

/** Detect productive Attic preverbs on compound verbs (ensuring at least 2 chars remain in simple stem). */
export function splitPreverb(unaccPresentStem: string): PreverbSplit {
  const splits = findPreverbSplits(unaccPresentStem);
  // For regular stem rules without a curated simplex lookup, prefer full unelided/assimilated prefixes
  const preferred = splits.find((s) => s.matchedBare.length >= 3 || s.spec.canonical === 'ἐκ' || s.spec.canonical === 'ἐν') ?? splits[0];
  if (preferred) {
    return {
      preverb: preferred.spec,
      simpleStem: preferred.remainder,
      rawPrefix: preferred.rawPrefix,
    };
  }
  return { simpleStem: unaccPresentStem, rawPrefix: '' };
}

/** Apply Classical Attic syllabic (ἐ-) or temporal vowel augment (α/ε→η, ο→ω, αι→ῃ, οι→ῳ, αυ→ηυ; Smyth §434–435). */
export function augmentSimpleStem(unaccSimpleStem: string, isCompoundInternal = false): { augmented: string; note: string } {
  const nfd = unaccSimpleStem.normalize('NFD');
  const firstBase = nfd[0]?.toLowerCase() ?? '';
  const hasRough = nfd.slice(0, 4).includes('\u0314');
  const breathing = isCompoundInternal ? '' : hasRough ? '\u0314' : '\u0313';
  const bare = stripDiacritics(unaccSimpleStem);

  // Diphthong temporal augments
  if (bare.startsWith('αι')) {
    return { augmented: ('η' + breathing + '\u0345' + stripBreathingsAndAccents(unaccSimpleStem).slice(2)).normalize('NFC'), note: 'Temporal augment αι → ῃ (Smyth §435).' };
  }
  if (bare.startsWith('οι')) {
    return { augmented: ('ω' + breathing + '\u0345' + stripBreathingsAndAccents(unaccSimpleStem).slice(2)).normalize('NFC'), note: 'Temporal augment οι → ῳ (Smyth §435).' };
  }
  if (bare.startsWith('αυ')) {
    return { augmented: ('ηυ' + breathing + stripBreathingsAndAccents(unaccSimpleStem).slice(2)).normalize('NFC'), note: 'Temporal augment αυ → ηυ (Smyth §435).' };
  }
  if (bare.startsWith('ει') || bare.startsWith('ευ') || bare.startsWith('ου')) {
    return { augmented: unaccSimpleStem, note: 'Initial diphthong ει/ευ/ου normally remains unaugmented in Attic prose (Smyth §435).' };
  }

  // Monophthong temporal augments
  if (firstBase === 'α' || firstBase === 'ε') {
    const rest = stripBreathingsAndAccents(unaccSimpleStem).slice(1);
    return { augmented: ('η' + breathing + rest).normalize('NFC'), note: `Temporal augment ${firstBase} → η (Smyth §435).` };
  }
  if (firstBase === 'ο') {
    const rest = stripBreathingsAndAccents(unaccSimpleStem).slice(1);
    return { augmented: ('ω' + breathing + rest).normalize('NFC'), note: 'Temporal augment ο → ω (Smyth §435).' };
  }
  if (firstBase === 'ι' || firstBase === 'υ' || firstBase === 'η' || firstBase === 'ω') {
    return { augmented: unaccSimpleStem, note: `Temporal augment on initial ${firstBase} (lengthened if dichronous; Smyth §435).` };
  }
  // Initial ῥ- doubles to ἐρρ-
  if (firstBase === 'ρ') {
    const rest = stripBreathingsAndAccents(unaccSimpleStem).slice(1);
    return { augmented: ((isCompoundInternal ? 'ερρ' : 'ἐρρ') + rest).normalize('NFC'), note: 'Syllabic augment with initial ῥ- doubling (ἐρρ-, Smyth §434).' };
  }

  return {
    augmented: ((isCompoundInternal ? 'ε' : 'ἐ') + stripBreathingsAndAccents(unaccSimpleStem)).normalize('NFC'),
    note: 'Syllabic augment ἐ- (Smyth §434).',
  };
}

/** Augment either a simple verb stem or a preverb compound (internal augment between preverb and root!). */
export function augmentVerbStem(unaccPresentStem: string): {
  augmented: string;
  preverb?: PreverbRule;
  note: string;
} {
  const split = splitPreverb(unaccPresentStem);
  if (split.preverb) {
    const aug = augmentSimpleStem(split.simpleStem, true);
    const combined = (split.preverb.beforeAugment + aug.augmented).normalize('NFC');
    return {
      augmented: combined,
      preverb: split.preverb,
      note: `Internal compound augment after preverb ${split.preverb.displayPreverb} (${aug.note}; Smyth §448).`,
    };
  }
  const aug = augmentSimpleStem(unaccPresentStem, false);
  return { augmented: aug.augmented, note: aug.note };
}

/** Apply Attic recessive accent, enforcing Smyth §426 compound blocking (never receding past the augment!). */
export function applyCompoundSafeRecessiveAccent(
  unaccented: string,
  preverbPrefix?: string,
  options?: { isOptative?: boolean; forceUltimaLong?: boolean; forceUltimaShort?: boolean },
) {
  const base = applyRecessiveAccent(unaccented, {
    ...options,
    koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
  });
  if (!preverbPrefix) return base;

  const totalSyls = extractSyllables(unaccented).length;
  const preverbSyls = extractSyllables(preverbPrefix).length;
  // Target syllable index from start for standard recessive accent
  const accentedSyls = extractSyllables(base.accented);
  const accIdx = accentedSyls.findIndex((s) => s.accent !== null);
  // If accent receded into the preverb (accIdx < preverbSyls) AND there are syllables after preverb:
  // Block accent on the augment/first post-preverb syllable (Smyth §426)!
  if (accIdx >= 0 && accIdx < preverbSyls && totalSyls > preverbSyls) {
    const distFromEnd = totalSyls - 1 - preverbSyls;
    if (distFromEnd === 0 || distFromEnd === 1 || distFromEnd === 2) {
      const blocked = applyAccentToSyllable(unaccented, distFromEnd as 0 | 1 | 2, 'acute');
      return {
        accented: blocked,
        analysis: {
          ...base.analysis,
          positionType: classifyAccentPosition(blocked),
          status: 'rule-shifted' as const,
          ruleApplied: 'Compound verb accent law: recessive accent cannot recede past the augment or onto the preverb (Smyth §426).',
          smythRef: 'Smyth §426',
        },
      };
    }
  }
  return base;
}

/** Compute Attic reduplication for regular perfect stems (consonant + ε, rough→smooth via Grassmann's Law, or temporal augment for vowels/double cons.). */
function reduplicateSimpleStem(unaccSimpleStem: string): string {
  const bare = stripDiacritics(unaccSimpleStem);
  if (!bare) return unaccSimpleStem;
  const first = bare[0];
  // Vowel-initial or double consonants (ζ, ξ, ψ) or ρ- take temporal/syllabic augment as reduplication
  if ('αεηιουωζξψρ'.includes(first)) {
    return augmentSimpleStem(unaccSimpleStem, false).augmented;
  }
  // Mute + liquid cluster (e.g., γρ, πλ, κρ, τρ) reduplicates initial stop (γράφω → γέγραφα); other clusters take ἐ-
  if (bare.length >= 2 && 'βγδζθκλμνξπρστφχψ'.includes(bare[1])) {
    const isMute = 'πβφτδθκγχ'.includes(first);
    const isLiquid = 'λρμν'.includes(bare[1]);
    if (!(isMute && isLiquid)) {
      return ('ἐ' + stripBreathingsAndAccents(unaccSimpleStem)).normalize('NFC');
    }
  }
  // Grassmann's Law: aspirated stops φ→π, θ→τ, χ→κ
  const redupCons = first === 'φ' ? 'π' : first === 'θ' ? 'τ' : first === 'χ' ? 'κ' : first;
  return (redupCons + 'ε' + stripBreathingsAndAccents(unaccSimpleStem)).normalize('NFC');
}

export interface DerivedRegularVerbStems {
  conjType: VerbConjugationType;
  classLabel: string;
  presentStem: string;
  uncontractedHeadword?: string;
  headword: string;
  futureStem: string;
  futureIsContract: boolean;
  aoristType: 'first-sigmatic' | 'first-liquid';
  aoristUnaugStem: string;
  aoristAugStem: string;
  perfectActStem?: string;
  perfectMidPassStem?: string;
  aoristPassStem?: string;
  imperfectStem: string;
  preverbPrefix?: string;
  stemNote: string;
  smythRef: string;
  verbalAdjStem: string;
}

/** Derive full Attic verbal stems for regular -ω, contract (-άω/-έω/-όω), labial/velar/dental stop-stem, liquid/nasal, -νυμι, and preverb-compound verbs. */
export function deriveRegularVerbStems(normalized: string): DerivedRegularVerbStems | null {
  const bare = stripDiacritics(normalized);
  if (bare.length < 3) return null;

  // 1. Regular -νυμι / -ννυμι verbs (e.g., δείκνυμι, μείγνυμι, ζεύγνυμι)
  if (bare.endsWith('νυμι') && bare.length >= 6) {
    const unacc = stripAccentOnly(normalized);
    const rootWithNu = unacc.slice(0, -2); // δεικνυ
    const rootBeforeNu = unacc.slice(0, -4); // δεικ
    const bareRoot = stripDiacritics(rootBeforeNu);
    const split = splitPreverb(rootWithNu);
    const imp = augmentVerbStem(rootWithNu);
    // Stop assimilation for future/aorist (δείκνυμι → δείξω, ἔδειξα; ζεύγνυμι → ζεύξω)
    let fut = rootBeforeNu + 'σ';
    let vaStem = rootBeforeNu;
    if (/[κγχ]$/.test(bareRoot)) {
      fut = rootBeforeNu.slice(0, -1) + 'ξ';
      vaStem = rootBeforeNu.slice(0, -1) + 'κ';
    } else if (/[πβφ]$/.test(bareRoot)) {
      fut = rootBeforeNu.slice(0, -1) + 'ψ';
      vaStem = rootBeforeNu.slice(0, -1) + 'π';
    }
    const aorAug = augmentVerbStem(fut);
    return {
      conjType: 'athematic-numi',
      classLabel: 'Athematic -νυμι Verb (Present/Imperfect -νῡ-/-νῠ-)',
      presentStem: rootWithNu,
      headword: normalized,
      futureStem: fut,
      futureIsContract: false,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: fut,
      aoristAugStem: aorAug.augmented,
      imperfectStem: imp.augmented,
      preverbPrefix: split.preverb?.beforeAugment,
      stemNote: 'Athematic -νυμι present (long -νῡ- in sg., short -νῠ- in pl.) with sigmatic thematic future/aorist (Smyth §746, §754).',
      smythRef: 'Smyth §754',
      verbalAdjStem: vaStem,
    };
  }

  // Deponent -ομαι regular verbs (with full labial/velar/dental stop assimilation & liquid handling)
  if (bare.endsWith('ομαι') && bare.length >= 6) {
    const stem = stripAccentOnly(normalized.slice(0, -4));
    const stemBare = stripDiacritics(stem);
    const split = splitPreverb(stem);
    const imp = augmentVerbStem(stem);

    let futStem = stem + 'σ';
    let futureIsContract = false;
    let aoristType: 'first-sigmatic' | 'first-liquid' = 'first-sigmatic';
    let aorUnaug = futStem;
    let vaStem = stem;
    let stemNote = 'Middle/deponent thematic conjugation (Smyth §383).';

    if (stemBare.endsWith('πτ') || /[πβφ]$/.test(stemBare)) {
      const cutLen = stemBare.endsWith('πτ') ? 2 : 1;
      const baseRoot = stem.slice(0, -cutLen);
      futStem = baseRoot + 'ψ';
      aorUnaug = futStem;
      vaStem = baseRoot + 'π';
      stemNote = 'Deponent labial stem (π/β/φ/πτ) + σ → ψ in future & aorist middle (Smyth §82, §486).';
    } else if (stemBare.endsWith('ττ') || stemBare.endsWith('σσ') || /[κγχ]$/.test(stemBare)) {
      const cutLen = stemBare.endsWith('ττ') || stemBare.endsWith('σσ') ? 2 : 1;
      const baseRoot = stem.slice(0, -cutLen);
      futStem = baseRoot + 'ξ';
      aorUnaug = futStem;
      vaStem = baseRoot + 'κ';
      stemNote = 'Deponent velar stem (κ/γ/χ/ττ/σσ) + σ → ξ in future & aorist middle (Smyth §82, §486).';
    } else if (/[τδθζ]$/.test(stemBare)) {
      const baseRoot = stem.slice(0, -1);
      futStem = baseRoot + 'σ';
      aorUnaug = futStem;
      vaStem = baseRoot + 'σ';
      stemNote = 'Deponent dental stem (τ/δ/θ/ζ) drops before σ in future & aorist middle (Smyth §82, §486).';
    } else if (/[λρμν]$/.test(stemBare)) {
      const singleStem = stemBare.endsWith('λλ') ? stem.slice(0, -1) : stem;
      futStem = singleStem;
      futureIsContract = true;
      aoristType = 'first-liquid';
      aorUnaug = singleStem;
      vaStem = singleStem;
      stemNote = 'Deponent liquid/nasal stem (λ/μ/ν/ρ) with contracted future (-οῦμαι) & liquid aorist (Smyth §535, §547).';
    }

    return {
      conjType: 'deponent',
      classLabel: 'Thematic Deponent Verb (-ομαι)',
      presentStem: stem,
      headword: normalized,
      futureStem: futStem,
      futureIsContract,
      aoristType,
      aoristUnaugStem: aorUnaug,
      aoristAugStem: augmentVerbStem(aorUnaug).augmented,
      imperfectStem: imp.augmented,
      preverbPrefix: split.preverb?.beforeAugment,
      stemNote,
      smythRef: 'Smyth §383',
      verbalAdjStem: vaStem,
    };
  }

  if (!bare.endsWith('ω')) return null;

  const unaccWithoutOmega = stripAccentOnly(normalized.slice(0, -1));
  const split = splitPreverb(unaccWithoutOmega);
  const preverbPrefix = split.preverb?.beforeAugment;

  // 2. Contract verbs (-άω, -έω, -όω)
  if (bare.endsWith('αω') || bare.endsWith('εω') || bare.endsWith('οω')) {
    const stem = stripAccentOnly(normalized.slice(0, -2));
    const cv = bare.endsWith('αω') ? 'α' : bare.endsWith('εω') ? 'ε' : 'ο';
    const conjType: VerbConjugationType =
      cv === 'α' ? 'contract-alpha' : cv === 'ε' ? 'contract-epsilon' : 'contract-omicron';
    // Pure alpha-contract after ε, ι, ρ lengthens to ᾱ (e.g. δράω → δράσω, ἐάω → ἐάσω); else η (τιμάω → τιμήσω)
    const lengthened =
      cv === 'ο' ? 'ω' : cv === 'ε' ? 'η' : /[ειρ]$/.test(stripDiacritics(stem)) ? 'α' : 'η';
    const futStem = stem + lengthened + 'σ';
    const imp = augmentVerbStem(stem);
    const aorAug = augmentVerbStem(futStem);
    const perfSimple = reduplicateSimpleStem(splitPreverb(stem).simpleStem) + lengthened + 'κ';
    const perfAct = split.preverb ? split.rawPrefix + perfSimple : perfSimple;
    return {
      conjType,
      classLabel: `Attic Contract Verb (-${cv}ω)`,
      presentStem: stem,
      uncontractedHeadword: normalized,
      headword: (stem + 'ῶ').normalize('NFC'),
      futureStem: futStem,
      futureIsContract: false,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: futStem,
      aoristAugStem: aorAug.augmented,
      perfectActStem: perfAct,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: `Contract -${cv}ω verb: stem vowel lengthens to -${lengthened}- before future/aorist/perfect suffixes (Smyth §385, §486).`,
      smythRef: 'Smyth §385',
      verbalAdjStem: stem + lengthened,
    };
  }

  const stem = unaccWithoutOmega;
  const stemBare = stripDiacritics(stem);
  const imp = augmentVerbStem(stem);

  // 3. Dental -ίζω verbs (Attic contract future -ιῶ, aorist -ισα, Smyth §538)
  if (stemBare.endsWith('ιζ') && stemBare.length >= 4) {
    const root = stem.slice(0, -1); // νομίζω -> νομι
    const aorUnaug = root + 'σ';
    const aorAug = augmentVerbStem(aorUnaug);
    const perfSimple = reduplicateSimpleStem(splitPreverb(root).simpleStem) + 'κ';
    return {
      conjType: 'omega-regular',
      classLabel: 'Dental-Stem Verb in -ίζω (Attic Contract Future -ιῶ)',
      presentStem: stem,
      headword: normalized,
      futureStem: root, // contracted -ιῶ (< -ιέω)
      futureIsContract: true,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: aorUnaug,
      aoristAugStem: aorAug.augmented,
      perfectActStem: split.preverb ? split.rawPrefix + perfSimple : perfSimple,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: 'Polysyllabic -ίζω verbs take Attic contracted future -ιῶ (< -ιέω) and dental-drop aorist -ισα (Smyth §538).',
      smythRef: 'Smyth §538',
      verbalAdjStem: root + 'σ',
    };
  }

  // 4. Labial stop stems (-π, -β, -φ, -πτ → ψ, φθ, μμ; Smyth §486)
  if (stemBare.endsWith('πτ') || /[πβφ]$/.test(stemBare)) {
    const cutLen = stemBare.endsWith('πτ') ? 2 : 1;
    const baseRoot = stem.slice(0, -cutLen);
    const fut = baseRoot + 'ψ';
    const aorAug = augmentVerbStem(fut);
    return {
      conjType: 'omega-regular',
      classLabel: 'Labial Stop-Stem Verb (-π/-β/-φ/-πτ → -ψω)',
      presentStem: stem,
      headword: normalized,
      futureStem: fut,
      futureIsContract: false,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: fut,
      aoristAugStem: aorAug.augmented,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: 'Labial stop (π/β/φ/πτ) + σ → ψ in future & 1st aorist; + τ → πτ in verbal adjective (Smyth §82, §486).',
      smythRef: 'Smyth §82, §486',
      verbalAdjStem: baseRoot + 'π',
    };
  }

  // 5. Velar stop stems (-κ, -γ, -χ, -ττ, -σσ → ξ, χθ, γμ; Smyth §486)
  if (stemBare.endsWith('ττ') || stemBare.endsWith('σσ') || /[κγχ]$/.test(stemBare)) {
    const cutLen = stemBare.endsWith('ττ') || stemBare.endsWith('σσ') ? 2 : 1;
    const baseRoot = stem.slice(0, -cutLen);
    const fut = baseRoot + 'ξ';
    const aorAug = augmentVerbStem(fut);
    return {
      conjType: 'omega-regular',
      classLabel: 'Velar Stop-Stem Verb (-κ/-γ/-χ/-ττ/-σσ → -ξω)',
      presentStem: stem,
      headword: normalized,
      futureStem: fut,
      futureIsContract: false,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: fut,
      aoristAugStem: aorAug.augmented,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: 'Velar stop (κ/γ/χ/ττ/σσ) + σ → ξ in future & 1st aorist; + τ → κτ in verbal adjective (Smyth §82, §486).',
      smythRef: 'Smyth §82, §486',
      verbalAdjStem: baseRoot + 'κ',
    };
  }

  // 6. Dental stop stems (-τ, -δ, -θ, -ζ → σ, σθ, σμ; Smyth §486)
  if (/[τδθζ]$/.test(stemBare)) {
    const baseRoot = stem.slice(0, -1);
    const fut = baseRoot + 'σ';
    const aorAug = augmentVerbStem(fut);
    return {
      conjType: 'omega-regular',
      classLabel: 'Dental Stop-Stem Verb (-τ/-δ/-θ/-ζ → -σω)',
      presentStem: stem,
      headword: normalized,
      futureStem: fut,
      futureIsContract: false,
      aoristType: 'first-sigmatic',
      aoristUnaugStem: fut,
      aoristAugStem: aorAug.augmented,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: 'Dental stop (τ/δ/θ/ζ) drops before σ in future & 1st aorist; + τ → στ in verbal adjective (Smyth §82, §486).',
      smythRef: 'Smyth §82, §486',
      verbalAdjStem: baseRoot + 'σ',
    };
  }

  // 7. Liquid/Nasal stems (-λ, -ρ, -μ, -ν; contracted liquid future -ῶ & sigmaless liquid aorist; Smyth §535, §547)
  if (/[λρμν]$/.test(stemBare)) {
    const singleStem = stemBare.endsWith('λλ') ? stem.slice(0, -1) : stem;
    // Compensatory lengthening in sigmaless liquid aorist: ε→ει (μένω→ἔμεινα, στέλλω→ἔστειλα), α→η (φαίνω→ἔφηνα)
    let aorLiquidBase = singleStem;
    const sb = stripDiacritics(singleStem);
    if (/ε[λρμν]$/.test(sb)) {
      aorLiquidBase = singleStem.slice(0, -2) + 'ει' + singleStem.slice(-1);
    } else if (/αι[λρμν]$/.test(sb)) {
      aorLiquidBase = singleStem.slice(0, -3) + 'η' + singleStem.slice(-1);
    }
    const aorAug = augmentVerbStem(aorLiquidBase);
    return {
      conjType: 'liquid-nasal',
      classLabel: 'Liquid / Nasal Stem Verb (Contract Future -ῶ, Sigmaless Aorist)',
      presentStem: stem,
      headword: normalized,
      futureStem: singleStem,
      futureIsContract: true,
      aoristType: 'first-liquid',
      aoristUnaugStem: aorLiquidBase,
      aoristAugStem: aorAug.augmented,
      imperfectStem: imp.augmented,
      preverbPrefix,
      stemNote: 'Liquid/nasal stems (λ/μ/ν/ρ) form contracted futures (-έω → -ῶ) and sigmaless aorists with compensatory lengthening (Smyth §535, §547).',
      smythRef: 'Smyth §535, §547',
      verbalAdjStem: singleStem,
    };
  }

  // 8. Standard vocalic/thematic -ω verb (e.g., παιδεύω, κελεύω, πιστεύω, παύω)
  const fut = stem + 'σ';
  const aorAug = augmentVerbStem(fut);
  const perfSimple = reduplicateSimpleStem(split.simpleStem) + 'κ';
  return {
    conjType: 'omega-regular',
    classLabel: 'Thematic -ω Verb (Vocalic Stem)',
    presentStem: stem,
    headword: normalized,
    futureStem: fut,
    futureIsContract: false,
    aoristType: 'first-sigmatic',
    aoristUnaugStem: fut,
    aoristAugStem: aorAug.augmented,
    perfectActStem: split.preverb ? split.rawPrefix + perfSimple : perfSimple,
    imperfectStem: imp.augmented,
    preverbPrefix,
    stemNote: 'Regular thematic vocalic -ω conjugation (Smyth §383).',
    smythRef: 'Smyth §383',
    verbalAdjStem: stem,
  };
}

/** Build Classical Greek verbal adjectives (-τός passive/capability & -τέος obligation, Smyth §471–473). */
export function buildVerbalAdjectives(verbalAdjStem: string): {
  passivePossible: InflectedFormCell;
  obligation: InflectedFormCell;
} {
  const unacc = stripAccentOnly(verbalAdjStem);
  const tos = applyAccentToSyllable(unacc + 'τος', 0, 'acute');
  const teos = applyAccentToSyllable(unacc + 'τεος', 1, 'acute');

  return {
    passivePossible: {
      form: tos,
      isIrregular: false,
      regularityNote: 'Verbal adjective in -τός, -τή, -τόν expressing completed passive state or capability ("-ed / -able"; Smyth §472).',
      accentAnalysis: {
        positionType: 'oxytone',
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: 'Simple verbal adjectives in -τός are regularly oxytone (Smyth §472).',
        koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
        smythRef: 'Smyth §472',
      },
      features: { case: 'Nom', number: 'Sg', gender: 'Masc' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      dialect: 'Attic / Koine',
    },
    obligation: {
      form: teos,
      isIrregular: false,
      regularityNote: 'Verbal adjective of obligation/necessity in -τέος, -τέᾱ, -τέον ("must be -ed"; Smyth §473).',
      accentAnalysis: {
        positionType: 'paroxytone',
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: 'Verbal adjectives in -τέος are always paroxytone on -τέ- (Smyth §473).',
        koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
        smythRef: 'Smyth §473',
      },
      features: { case: 'Nom', number: 'Sg', gender: 'Masc' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      dialect: 'Attic / Koine',
    },
  };
}

/** Convert a DCC Greek Core verb entry (with real DCC principal parts) into a full CuratedVerbEntry. */
export function dccVerbToCuratedEntry(dcc: DccCoreEntry): {
  entry: CuratedVerbEntry;
  verbalAdjStem: string;
} | null {
  const derived = deriveRegularVerbStems(dcc.headword);
  if (!derived) return null;

  const ppList = dcc.principalParts ?? [dcc.headword];
  const ppLabels = ['Present', 'Future', 'Aorist', 'Perfect Active', 'Perfect Mid/Pass', 'Aorist Passive'];

  // Override future/aorist/perfect stems from real DCC principal parts when present!
  let futureStem = derived.futureStem;
  let futureIsMiddle = dcc.dccClass.includes('deponent');
  let futureIsContract = derived.futureIsContract;
  if (ppList[1]) {
    const fBare = stripDiacritics(ppList[1]);
    if (fBare.endsWith('ομαι')) {
      futureIsMiddle = true;
      futureStem = stripAccentOnly(ppList[1].slice(0, -4));
      futureIsContract = false;
    } else if (fBare.endsWith('ουμαι')) {
      futureIsMiddle = true;
      futureStem = stripAccentOnly(ppList[1].slice(0, -5));
      futureIsContract = true;
    } else if (ppList[1].endsWith('ῶ')) {
      futureIsMiddle = false;
      futureStem = stripAccentOnly(ppList[1].slice(0, -1));
      futureIsContract = true;
    } else if (fBare.endsWith('ω')) {
      futureIsMiddle = false;
      futureStem = stripAccentOnly(ppList[1].slice(0, -1));
      futureIsContract = false;
    }
  }

  let aoristType: CuratedVerbEntry['aoristType'] = derived.aoristType;
  let aoristAugStem = derived.aoristAugStem;
  let aoristUnaugStem = derived.aoristUnaugStem;
  let aoristIsMiddle = false;
  if (ppList[2]) {
    const aBare = stripDiacritics(ppList[2]);
    if (aBare.endsWith('αμην')) {
      aoristType = 'first-sigmatic';
      aoristIsMiddle = true;
      aoristAugStem = stripAccentOnly(ppList[2].slice(0, -4));
      aoristUnaugStem = aoristAugStem.replace(/^ἐ/, '');
    } else if (aBare.endsWith('ομην')) {
      aoristType = 'second-thematic';
      aoristIsMiddle = true;
      aoristAugStem = stripAccentOnly(ppList[2].slice(0, -4));
      aoristUnaugStem = aoristAugStem.replace(/^ἐ/, '');
    } else if (aBare.endsWith('ον')) {
      aoristType = 'second-thematic';
      aoristAugStem = stripAccentOnly(ppList[2].slice(0, -2));
      aoristUnaugStem = aoristAugStem.replace(/^ἐ/, '');
    } else if (aBare.endsWith('α')) {
      aoristType = aBare.endsWith('σα') || aBare.endsWith('ξα') || aBare.endsWith('ψα') ? 'first-sigmatic' : 'first-liquid';
      aoristAugStem = stripAccentOnly(ppList[2].slice(0, -1));
      aoristUnaugStem = aoristAugStem.replace(/^ἐ/, '');
    }
  }

  let perfectActStem = derived.perfectActStem;
  if (ppList[3]) {
    const pBare = stripDiacritics(ppList[3]);
    if (pBare.endsWith('α')) {
      perfectActStem = stripAccentOnly(ppList[3].slice(0, -1));
    }
  }

  const principalParts: PrincipalPartEntry[] = ppList.slice(0, 6).map((form, i) => ({
    index: (i + 1) as 1 | 2 | 3 | 4 | 5 | 6,
    label: ppLabels[i] ?? `Part ${i + 1}`,
    form: i === 0 && derived.uncontractedHeadword ? derived.headword : form,
    uncontracted: i === 0 ? derived.uncontractedHeadword : undefined,
    derivationStatus: dcc.dccClass.includes('irregular') ? 'irregular' : 'regular-phonological',
    rootDerivation: i === 0 ? `DCC citation: ${dcc.citation}` : `Attested DCC principal part #${i + 1}`,
    isIrregular: dcc.dccClass.includes('irregular'),
    accentAnalysis: {
      positionType: classifyAccentPosition(form),
      status: 'default-regular',
      isIrregularAccent: false,
      ruleApplied: 'Recessive finite verb accentuation (Smyth §424).',
      smythRef: 'Smyth §424',
    },
    attestation: 'attic-prose',
    isHypothetical: false,
    isPoeticOnly: false,
    isDefective: false,
    sources: [DCC_SOURCE_CITATION],
  }));

  const entry: CuratedVerbEntry = {
    aliases: [dcc.headword, derived.headword],
    conjugationType: derived.conjType,
    preverbPrefix: derived.preverbPrefix,
    presentStem: derived.presentStem,
    imperfectStem: derived.imperfectStem,
    futureStem,
    futureIsMiddle,
    futureIsContract,
    aoristType,
    aoristAugStem,
    aoristUnaugStem,
    aoristIsMiddle,
    perfectActStem,
    lemma: {
      id: `dcc-verb-${dcc.rank}-${stripDiacritics(dcc.headword)}`,
      headword: derived.headword,
      uncontractedHeadword: derived.uncontractedHeadword,
      partOfSpeech: 'verb',
      gloss: dcc.gloss,
      inflectionClass: `${derived.classLabel} · DCC Core`,
      phenomenaTags: [
        'DCC Core',
        ...(derived.conjType.startsWith('contract') ? ['Contract'] : []),
        ...(derived.preverbPrefix ? ['Compound'] : []),
        'Accent Rules',
      ],
      isIrregular: dcc.dccClass.includes('irregular'),
      regularitySummary: `Core Classical Greek verb from the DCC 500-word corpus (${dcc.citation}), conjugated using attested DCC principal parts and deterministic Attic rules.`,
      defaultAccent: {
        position: 'recessive',
        label: derived.preverbPrefix ? 'Recessive (compound augment-blocked)' : 'Recessive on finite forms',
        ruleSummary: derived.preverbPrefix
          ? 'Finite compound verbs take recessive accent but never recede past the augment (Smyth §424, §426).'
          : 'Finite Greek verbs take recessive accent as far back as the quantity of the ultima permits (Smyth §424).',
        smythRef: derived.preverbPrefix ? 'Smyth §424, §426' : 'Smyth §424',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      sources: [DCC_SOURCE_CITATION, { authority: 'Smyth', citation: derived.smythRef }],
      nuances: [
        `DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`,
        derived.stemNote,
      ],
      provenance: 'curated-lexicon',
    },
    principalParts,
  };

  return { entry, verbalAdjStem: derived.verbalAdjStem };
}

/**
 * Compose a full compound CuratedVerbEntry by attaching an Attic preverb (with exact elision,
 * rough-breathing aspiration, nasal assimilation, and Smyth §426 accent blocking) to every stem
 * and principal part of a curated or DCC simplex verb (e.g. κατά + ὁράω → καθορῶ, κατόψομαι,
 * κατεῖδον, καθεώρακα / καθεόρακα, καθεώραμαι / κατῶμμαι, κατώφθην).
 */
export function composeCompoundVerbEntry(
  spec: AtticPreverbSpec,
  simplex: CuratedVerbEntry,
): CuratedVerbEntry {
  const p = (s?: string) => (s ? attachPreverbToGreekForm(spec, s) : undefined);

  const compHeadword = attachPreverbToGreekForm(spec, simplex.lemma.headword);
  const compUncontr = p(simplex.lemma.uncontractedHeadword);
  const compMacron = p(simplex.lemma.macronizedHeadword);
  const compFullQty = p(simplex.lemma.fullQuantityHeadword);
  const compKoine = p(simplex.lemma.koineHeadword);

  const principalParts: PrincipalPartEntry[] = simplex.principalParts.map((pp) => {
    if (pp.isDefective || !pp.form || pp.form === '—') return pp;
    const compForm = attachPreverbToGreekForm(spec, pp.form);
    const onset = classifyGreekOnset(pp.form.split('/')[0] ?? pp.form);
    const sandhiNote =
      onset === 'rough'
        ? `Preverb ${spec.canonical}- elides & aspirates to ${spec.beforeRoughVowel}- before rough breathing.`
        : onset === 'smooth'
          ? `Preverb ${spec.canonical}- elides to ${spec.beforeSmoothVowel}- (unaspirated) before smooth breathing.`
          : `Preverb ${spec.canonical}- attached before consonant stem.`;
    return {
      ...pp,
      form: compForm,
      macronizedForm: p(pp.macronizedForm),
      uncontracted: p(pp.uncontracted),
      rootDerivation: pp.rootDerivation
        ? `${spec.canonical}- + (${pp.rootDerivation}) — ${sandhiNote}`
        : `${spec.canonical}- + ${pp.form} — ${sandhiNote}`,
      accentAnalysis: {
        ...pp.accentAnalysis,
        positionType: classifyAccentPosition(compForm.split('/')[0] ?? compForm),
      },
      koineVariants: pp.koineVariants?.map((kv) => ({
        ...kv,
        form: attachPreverbToGreekForm(spec, kv.form),
      })),
    };
  });

  // In compounds, the 5 irregular oxytone 2nd aorist active imperatives (εἰπέ, ἐλθέ, εὑρέ, ἰδέ, λαβέ)
  // retract their accent back onto the preverb (Smyth §424b: e.g. κάτιδε, ἄπελθε, κατάλαβε).
  let irregularAoristImpv2Sg = simplex.irregularAoristImpv2Sg;
  if (irregularAoristImpv2Sg) {
    const compRaw = stripAccentOnly(attachPreverbToGreekForm(spec, irregularAoristImpv2Sg.attic));
    const retracted = applyRecessiveAccent(compRaw, { forceUltimaShort: true }).accented;
    irregularAoristImpv2Sg = {
      attic: retracted,
      koineForm: irregularAoristImpv2Sg.koineForm ? retracted : undefined,
      koineNote: `In compound verbs, the simplex oxytone 2nd aorist imperative (${simplex.irregularAoristImpv2Sg!.attic}) retracts its accent onto the preverb (${retracted}; Smyth §424b).`,
      smythRef: 'Smyth §424b',
    };
  }

  return {
    ...simplex,
    aliases: [compHeadword, ...(compUncontr ? [compUncontr] : [])],
    preverbPrefix: spec.beforeSmoothVowel,
    presentStem: attachPreverbToGreekForm(spec, simplex.presentStem),
    presentStemMacron: p(simplex.presentStemMacron),
    imperfectStem: p(simplex.imperfectStem),
    futureStem: p(simplex.futureStem),
    futureStemMacron: p(simplex.futureStemMacron),
    aoristAugStem: p(simplex.aoristAugStem),
    aoristUnaugStem: p(simplex.aoristUnaugStem),
    aoristStemMacron: p(simplex.aoristStemMacron),
    perfectActStem: p(simplex.perfectActStem),
    perfectActStemFull: p(simplex.perfectActStemFull),
    aoristPassAugStem: p(simplex.aoristPassAugStem),
    aoristPassUnaugStem: p(simplex.aoristPassUnaugStem),
    irregularAoristImpv2Sg,
    lemma: {
      ...simplex.lemma,
      id: `compound-${stripDiacritics(spec.canonical)}-${simplex.lemma.id}`,
      headword: compHeadword,
      uncontractedHeadword: compUncontr,
      macronizedHeadword: compMacron,
      fullQuantityHeadword: compFullQty,
      koineHeadword: compKoine,
      gloss: `compound (${spec.canonical} + ${simplex.lemma.uncontractedHeadword ?? simplex.lemma.headword}): ${simplex.lemma.gloss}`,
      inflectionClass: `Preverb Compound (${spec.canonical}-) · ${simplex.lemma.inflectionClass}`,
      phenomenaTags: Array.from(new Set(['Compound', ...simplex.lemma.phenomenaTags])),
      regularitySummary: `Compound of ${spec.canonical}- + ${simplex.lemma.uncontractedHeadword ?? simplex.lemma.headword}. Preverb undergoes Attic elision, rough-breathing aspiration (${spec.beforeRoughVowel}- vs. ${spec.beforeSmoothVowel}-), and Smyth §426 compound accent blocking across all principal parts. ${simplex.lemma.regularitySummary}`,
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive (compound augment-blocked, Smyth §426)',
        ruleSummary: `Finite compound forms take recessive accent but never recede past an internal augment (Smyth §426). Simplex rule: ${simplex.lemma.defaultAccent.ruleSummary}`,
        smythRef: 'Smyth §424, §426',
      },
      nuances: [
        `Deterministic preverb composition (${spec.canonical}- + ${simplex.lemma.uncontractedHeadword ?? simplex.lemma.headword}) applying per-stem rough/smooth breathing sandhi (${spec.beforeRoughVowel}- before rough breathing, ${spec.beforeSmoothVowel}- before smooth breathing).`,
        ...simplex.lemma.nuances,
      ],
    },
    principalParts,
  };
}

