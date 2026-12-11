/**
 * Polytonic Greek Unicode utilities, TLG Beta Code converter,
 * orthographic canonicalizer (lunate sigma, iota adscript),
 * syllabifier/mora counter, and Attic accent placement engine.
 */

import type { AccentAnalysis, AccentPositionType } from './types.ts';

// Combining marks (NFD)
export const COMBINING_GRAVE = '\u0300';
export const COMBINING_ACUTE = '\u0301';
export const COMBINING_MACRON = '\u0304';
export const COMBINING_BREVE = '\u0306';
export const COMBINING_DIAERESIS = '\u0308';
export const COMBINING_SMOOTH = '\u0313';
export const COMBINING_ROUGH = '\u0314';
export const COMBINING_CIRCUMFLEX = '\u0342';
export const COMBINING_IOTA_SUB = '\u0345';

const BASE_VOWELS = new Set(['α', 'ε', 'η', 'ι', 'ο', 'υ', 'ω']);
const ALWAYS_LONG = new Set(['η', 'ω']);
const ALWAYS_SHORT = new Set(['ε', 'ο']);
const DIPHTHONGS = new Set(['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ου', 'ηυ']);
const IMPROPER_DIPHTHONG_BASES = new Set(['α', 'η', 'ω']);

/** Normalize any Greek string to Unicode NFC. */
export function toNFC(str: string): string {
  return str.normalize('NFC');
}

/** Normalize to NFD so base characters and combining diacritics can be inspected cleanly. */
export function toNFD(str: string): string {
  return str.normalize('NFD');
}

/** Strip all diacritics (accents, breathings, macrons, breves, iota subscript) and lowercase. */
export function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0342\u0345\u1fbd\u1fbf\u02bc]/g, '')
    .replace(/ς/g, 'σ')
    .replace(/[ϲϹ]/g, 'σ')
    .toLowerCase()
    .normalize('NFC');
}

/** Strip only macrons and breves while keeping polytonic accents, breathings, and iota subscripts. */
export function stripQuantityMarks(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0304\u0306]/g, '')
    .normalize('NFC');
}

/** Detect whether a string contains any macron or breve combining marks (precomposed or combining). */
export function hasQuantityMarks(str: string): boolean {
  const nfd = str.normalize('NFD');
  return nfd.includes(COMBINING_MACRON) || nfd.includes(COMBINING_BREVE);
}

const GREEK_DICHRONOUS_BASES = new Set(['α', 'ι', 'υ', 'Α', 'Ι', 'Υ']);

/**
 * Convert all Greek vowel-length marks (precomposed ᾱ ᾰ ῑ ῐ ῡ ῠ Ᾱ Ᾰ Ῑ Ῐ Ῡ Ῠ or inner combining marks)
 * into trailing combining diacritics (U+0304 / U+0306) placed AFTER the base+breathing+tone+iota-subscript glyph.
 * Deliberately avoids precomposed Greek macron/breve code points so vowel length indicators stack above/outside tones.
 */
export function toCombiningVowelLengths(str: string): string {
  if (!str) return str;
  const nfd = str.normalize('NFD');
  if (!nfd.includes(COMBINING_MACRON) && !nfd.includes(COMBINING_BREVE)) {
    return str;
  }

  const clusters: { base: string; marks: string }[] = [];
  for (const ch of nfd) {
    if (/[\u0300-\u036f\u0342\u0345]/.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
    } else {
      clusters.push({ base: ch, marks: '' });
    }
  }

  let out = '';
  for (const c of clusters) {
    const hasQty = c.marks.includes(COMBINING_MACRON) || c.marks.includes(COMBINING_BREVE);
    if (hasQty && GREEK_DICHRONOUS_BASES.has(c.base)) {
      const qtyMark = c.marks.includes(COMBINING_MACRON) ? COMBINING_MACRON : COMBINING_BREVE;
      const otherMarks = c.marks.replace(/[\u0304\u0306]/g, '');
      // Compose base + breathing + tone + iota subscript cleanly to NFC, then append combining length AFTER (outside/above)
      const composedBaseAndTone = (c.base + otherMarks).normalize('NFC');
      out += composedBaseAndTone + qtyMark;
    } else {
      out += (c.base + c.marks).normalize('NFC');
    }
  }
  return out;
}

/** Recursively normalize all strings in an API response object so Greek vowel lengths always use combining diacritics. */
export function deepNormalizeCombiningQuantities<T>(value: T): T {
  if (typeof value === 'string') {
    return toCombiningVowelLengths(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepNormalizeCombiningQuantities(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = deepNormalizeCombiningQuantities(v);
    }
    return result as T;
  }
  return value;
}

/** Detect whether input looks like TLG Beta Code (ASCII letters + Greek diacritic symbols). */
export function looksLikeBetaCode(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (/[\u0370-\u03ff\u1f00-\u1fff]/.test(trimmed)) return false;
  return /^[A-Za-z*/\\=()+|_&'\s.,;·-]+$/.test(trimmed);
}

const BETA_TO_GREEK: Record<string, string> = {
  a: 'α',
  b: 'β',
  g: 'γ',
  d: 'δ',
  e: 'ε',
  z: 'ζ',
  h: 'η',
  q: 'θ',
  i: 'ι',
  k: 'κ',
  l: 'λ',
  m: 'μ',
  n: 'ν',
  c: 'ξ',
  o: 'ο',
  p: 'π',
  r: 'ρ',
  s: 'σ',
  t: 'τ',
  u: 'υ',
  f: 'φ',
  x: 'χ',
  y: 'ψ',
  w: 'ω',
};

/**
 * Convert TLG Beta Code (case-insensitive, with `*` for uppercase, `)` smooth, `(` rough,
 * `/` acute, `\` grave, `=` circumflex, `|` iota subscript, `+` diaeresis, `_` macron, `^` breve)
 * into clean NFC Polytonic Greek Unicode.
 */
export function betaCodeToUnicode(input: string): string {
  const out: string[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Uppercase marker `*`
    if (ch === '*' && i + 1 < input.length) {
      let j = i + 1;
      const prefixMarks: string[] = [];
      while (j < input.length && /[)(\\/=+|_^]/.test(input[j])) {
        prefixMarks.push(input[j]);
        j++;
      }
      if (j < input.length && BETA_TO_GREEK[input[j].toLowerCase()]) {
        const base = BETA_TO_GREEK[input[j].toLowerCase()].toUpperCase();
        j++;
        const suffixMarks: string[] = [];
        while (j < input.length && /[)(\\/=+|_^]/.test(input[j])) {
          suffixMarks.push(input[j]);
          j++;
        }
        out.push(applyBetaMarks(base, [...prefixMarks, ...suffixMarks]));
        i = j;
        continue;
      }
    }

    const lower = ch.toLowerCase();
    if (BETA_TO_GREEK[lower]) {
      let base = BETA_TO_GREEK[lower];
      let j = i + 1;
      const marks: string[] = [];
      while (j < input.length && /[)(\\/=+|_^]/.test(input[j])) {
        marks.push(input[j]);
        j++;
      }
      // Final sigma check
      if (base === 'σ') {
        const nextChar = input[j];
        if (!nextChar || /[\s.,;:!?·'")\]-]/.test(nextChar)) {
          base = 'ς';
        }
      }
      out.push(applyBetaMarks(base, marks));
      i = j;
      continue;
    }

    // Apostrophe for elision
    if (ch === "'") {
      out.push('’');
      i++;
      continue;
    }

    out.push(ch);
    i++;
  }

  return toCombiningVowelLengths(out.join(''));
}

function applyBetaMarks(base: string, marks: string[]): string {
  // Place breathing/diaeresis/accent/iota subscript on the base, and place combining macron/breve OUTSIDE/AFTER
  let quantity = '';
  let breathing = '';
  let diaeresis = '';
  let accent = '';
  let iota = '';

  for (const m of marks) {
    if (m === '_') quantity = COMBINING_MACRON;
    else if (m === '^') quantity = COMBINING_BREVE;
    else if (m === ')') breathing = COMBINING_SMOOTH;
    else if (m === '(') breathing = COMBINING_ROUGH;
    else if (m === '+') diaeresis = COMBINING_DIAERESIS;
    else if (m === '/') accent = COMBINING_ACUTE;
    else if (m === '\\') accent = COMBINING_GRAVE;
    else if (m === '=') accent = COMBINING_CIRCUMFLEX;
    else if (m === '|') iota = COMBINING_IOTA_SUB;
  }

  // Scholarly orthography: omit redundant macron on circumflexed vowel
  if (accent === COMBINING_CIRCUMFLEX && quantity === COMBINING_MACRON) {
    quantity = '';
  }

  const composed = (base + breathing + diaeresis + accent + iota).normalize('NFC');
  return quantity ? composed + quantity : composed;
}

/** Normalize user input: auto-convert Beta Code if ASCII, else normalize with combining Greek vowel lengths. */
export function normalizeGreekInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (looksLikeBetaCode(trimmed)) {
    return betaCodeToUnicode(trimmed);
  }
  return toCombiningVowelLengths(trimmed);
}

export interface OrthographicNormalizationResult {
  normalized: string;
  notes: string[];
}

/**
 * Canonicalize scholarly & epigraphic Greek orthographic variants:
 * - Lunate sigma (ϲ / Ϲ -> σ / ς / Σ)
 * - Iota adscript (τῶι -> τῷ, ἄιδω -> ᾄδω, ἦι -> ᾖ)
 * - Straight apostrophe / right single quote unification
 * - Non-final/final sigma cleanup
 */
export function canonicalizeOrthography(token: string): OrthographicNormalizationResult {
  const notes: string[] = [];
  let work = token.normalize('NFC');

  // 1. Lunate sigma
  if (/[ϲϹ]/.test(work)) {
    notes.push('Lunate sigma (ϲ/Ϲ) normalized to standard Attic medial/final sigma (σ/ς).');
    work = work.replace(/Ϲ/g, 'Σ');
    work = work.replace(/ϲ(?=$|[.,;·’'])/g, 'ς').replace(/ϲ/g, 'σ');
  }

  // 2. Iota adscript (e.g. τῶι, λόγωι, ἦι, ᾱι -> subscript ῷ, ῳ, ῇ, ᾳ)
  // Match accented or breathing-marked long α/η/ω followed immediately by unaccented, un-diaeresized ι
  const nfd = work.normalize('NFD');
  const adscriptRegex = /([αηωΑΗΩ](?:[\u0304\u0313\u0314\u0300\u0301\u0342])+)(ι)(?![\u0300-\u036f\u0342\u0345])/g;
  if (adscriptRegex.test(nfd)) {
    // Only convert when the first vowel is η or ω, or α with circumflex/macron (never short α + ι diphthong like καί)
    const converted = nfd.replace(adscriptRegex, (match, v1: string) => {
      const base = v1[0].toLowerCase();
      if (base === 'η' || base === 'ω' || v1.includes(COMBINING_CIRCUMFLEX) || v1.includes(COMBINING_MACRON)) {
        notes.push(`Iota adscript (${match.normalize('NFC')}) normalized to iota subscript (${(v1 + COMBINING_IOTA_SUB).normalize('NFC')}).`);
        return v1 + COMBINING_IOTA_SUB;
      }
      return match;
    });
    work = converted.normalize('NFC');
  }

  // 3. Apostrophe normalization for elision/aphaeresis
  if (work.includes("'") || work.includes('ʼ') || work.includes('᾽')) {
    work = work.replace(/['ʼ᾽]/g, '’');
  }

  // 4. Medial σ at word end -> ς (unless elided)
  if (/σ$/.test(work) && !work.endsWith('’')) {
    work = work.slice(0, -1) + 'ς';
  }

  return { normalized: work.normalize('NFC'), notes };
}

/** Inspect accent marks in a polytonic Greek word. */
export interface ParsedSyllable {
  text: string;
  nucleus: string;
  isLongByNature: boolean;
  isDiphthong: boolean;
  accent: 'acute' | 'grave' | 'circumflex' | null;
  hasRoughBreathing: boolean;
  hasSmoothBreathing: boolean;
  hasIotaSubscript: boolean;
}

/** Segment a Greek word into vocalic nuclei / syllables (from left to right) for accent analysis. */
export function extractSyllables(word: string): ParsedSyllable[] {
  const nfd = word.normalize('NFD');
  // Parse into letter+combining clusters
  const clusters: { base: string; marks: string; raw: string }[] = [];
  for (const ch of nfd) {
    if (/[\u0300-\u036f\u0342\u0345]/.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
      clusters[clusters.length - 1].raw += ch;
    } else {
      clusters.push({ base: ch, marks: '', raw: ch });
    }
  }

  const syllables: ParsedSyllable[] = [];
  let i = 0;
  let pendingConsonants = '';

  while (i < clusters.length) {
    const c = clusters[i];
    const lower = c.base.toLowerCase();

    if (BASE_VOWELS.has(lower)) {
      let nucleus = c.raw;
      let combinedMarks = c.marks;
      let isDiphthong = false;
      let isLongByNature = ALWAYS_LONG.has(lower) || c.marks.includes(COMBINING_MACRON) || c.marks.includes(COMBINING_IOTA_SUB) || c.marks.includes(COMBINING_CIRCUMFLEX);

      // Check diphthong with next vowel cluster (unless next has diaeresis or first already has accent/breathing/iota-sub)
      if (i + 1 < clusters.length) {
        const next = clusters[i + 1];
        const nextLower = next.base.toLowerCase();
        const pair = lower + nextLower;
        if (
          DIPHTHONGS.has(pair) &&
          !next.marks.includes(COMBINING_DIAERESIS) &&
          !c.marks.includes(COMBINING_ACUTE) &&
          !c.marks.includes(COMBINING_GRAVE) &&
          !c.marks.includes(COMBINING_CIRCUMFLEX) &&
          !c.marks.includes(COMBINING_SMOOTH) &&
          !c.marks.includes(COMBINING_ROUGH) &&
          !c.marks.includes(COMBINING_IOTA_SUB)
        ) {
          nucleus += next.raw;
          combinedMarks += next.marks;
          isDiphthong = true;
          isLongByNature = true;
          i++;
        }
      }

      const accent: ParsedSyllable['accent'] = combinedMarks.includes(COMBINING_CIRCUMFLEX)
        ? 'circumflex'
        : combinedMarks.includes(COMBINING_ACUTE)
          ? 'acute'
          : combinedMarks.includes(COMBINING_GRAVE)
            ? 'grave'
            : null;

      syllables.push({
        text: (pendingConsonants + nucleus).normalize('NFC'),
        nucleus: nucleus.normalize('NFC'),
        isLongByNature,
        isDiphthong,
        accent,
        hasRoughBreathing: combinedMarks.includes(COMBINING_ROUGH),
        hasSmoothBreathing: combinedMarks.includes(COMBINING_SMOOTH),
        hasIotaSubscript: combinedMarks.includes(COMBINING_IOTA_SUB),
      });
      pendingConsonants = '';
    } else {
      pendingConsonants += c.raw;
    }
    i++;
  }

  if (pendingConsonants && syllables.length > 0) {
    syllables[syllables.length - 1].text = (syllables[syllables.length - 1].text + pendingConsonants).normalize('NFC');
  }

  return syllables;
}

/** Determine the accent position type (oxytone, paroxytone, proparoxytone, perispomenon, properispomenon, etc.) of a word. */
export function classifyAccentPosition(word: string): AccentPositionType {
  const syls = extractSyllables(word);
  // Find rightmost accented syllable (handles enclitic double-acute like ἄνθρωπός by inspecting primary lexical accent if desired, or main accent)
  const accentedIndices = syls
    .map((s, idx) => (s.accent ? idx : -1))
    .filter((idx) => idx >= 0);

  if (accentedIndices.length === 0) return 'unaccented';

  const primaryIdx = accentedIndices[0];
  const syl = syls[primaryIdx];
  const distFromEnd = syls.length - 1 - primaryIdx;

  if (distFromEnd === 0) {
    return syl.accent === 'circumflex' ? 'perispomenon' : 'oxytone';
  }
  if (distFromEnd === 1) {
    return syl.accent === 'circumflex' ? 'properispomenon' : 'paroxytone';
  }
  return 'proparoxytone';
}

/** Check if a word carries a grave accent on its ultima. */
export function hasGraveOnUltima(word: string): boolean {
  const syls = extractSyllables(word);
  if (syls.length === 0) return false;
  return syls[syls.length - 1].accent === 'grave';
}

/** Check if a word has an acute accent on its ultima (oxytone). */
export function hasAcuteOnUltima(word: string): boolean {
  const syls = extractSyllables(word);
  if (syls.length === 0) return false;
  return syls[syls.length - 1].accent === 'acute';
}

/** Check if a word has two accents (caused by enclitic accent throwback, e.g., ἄνθρωπός). */
export function hasDoubleAccent(word: string): boolean {
  const syls = extractSyllables(word);
  return syls.filter((s) => s.accent !== null).length >= 2;
}

/** Check if a word starts with a rough breathing (aspirated vowel or initial ῥ-). */
export function startsWithRoughBreathing(word: string): boolean {
  const syls = extractSyllables(word);
  if (syls.length > 0 && syls[0].hasRoughBreathing) return true;
  const nfd = word.normalize('NFD');
  return nfd.startsWith('ρ' + COMBINING_ROUGH) || nfd.startsWith('Ρ' + COMBINING_ROUGH);
}

/** Check if a word starts with a vowel (smooth or rough breathing). */
export function startsWithVowel(word: string): boolean {
  const nfd = word.normalize('NFD');
  if (!nfd.length) return false;
  return BASE_VOWELS.has(nfd[0].toLowerCase());
}

/** Convert grave accent on ultima back to acute (citation form), e.g., ἀγαθὸς → ἀγαθός. */
export function graveToAcute(word: string): string {
  return word.normalize('NFD').replace(new RegExp(COMBINING_GRAVE, 'g'), COMBINING_ACUTE).normalize('NFC');
}

/** Convert acute accent on ultima to grave (in-context sandhi), e.g., ἀγαθός → ἀγαθὸς. */
export function acuteToGraveOnUltima(word: string): string {
  const nfd = word.normalize('NFD');
  const idx = nfd.lastIndexOf(COMBINING_ACUTE);
  if (idx === -1) return word;
  return (nfd.slice(0, idx) + COMBINING_GRAVE + nfd.slice(idx + 1)).normalize('NFC');
}

/** Remove secondary enclitic throwback acute on the ultima, e.g., ἄνθρωπός → ἄνθρωπος. */
export function stripEncliticThrowback(word: string): string {
  const nfd = word.normalize('NFD');
  const matches = [...nfd.matchAll(new RegExp(COMBINING_ACUTE, 'g'))];
  if (matches.length < 2) return word;
  const lastIdx = matches[matches.length - 1].index!;
  return (nfd.slice(0, lastIdx) + nfd.slice(lastIdx + 1)).normalize('NFC');
}

/**
 * Place a specific accent (acute or circumflex) on syllable index `targetFromEnd`
 * (0 = ultima, 1 = penult, 2 = antepenult) of an unaccented Greek word.
 * Preserves breathings, macrons/breves, and iota subscripts.
 */
export function applyAccentToSyllable(
  word: string,
  targetFromEnd: 0 | 1 | 2,
  accentType: 'acute' | 'circumflex',
): string {
  const nfd = word.normalize('NFD').replace(/[\u0300\u0301\u0342]/g, '');
  // Identify vocalic nuclei spans inside NFD clusters
  const clusters: { base: string; marks: string }[] = [];
  for (const ch of nfd) {
    if (/[\u0300-\u036f\u0342\u0345]/.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
    } else {
      clusters.push({ base: ch, marks: '' });
    }
  }

  // Record the index of the accent-bearing vowel cluster for each syllable
  const accentTargets: number[] = [];
  for (let i = 0; i < clusters.length; i++) {
    const lower = clusters[i].base.toLowerCase();
    if (BASE_VOWELS.has(lower)) {
      if (i + 1 < clusters.length) {
        const nextLower = clusters[i + 1].base.toLowerCase();
        if (
          DIPHTHONGS.has(lower + nextLower) &&
          !clusters[i + 1].marks.includes(COMBINING_DIAERESIS) &&
          !clusters[i].marks.includes(COMBINING_IOTA_SUB)
        ) {
          // Accent on a diphthong sits on the second vowel
          accentTargets.push(i + 1);
          i++;
          continue;
        }
      }
      accentTargets.push(i);
    }
  }

  if (accentTargets.length === 0) return word.normalize('NFC');
  const sylIdx = Math.max(0, accentTargets.length - 1 - targetFromEnd);
  const clusterIdx = accentTargets[sylIdx];

  const mark = accentType === 'circumflex' ? COMBINING_CIRCUMFLEX : COMBINING_ACUTE;
  let existingMarks = clusters[clusterIdx].marks;

  // Omit redundant macron if circumflex is placed on same vowel
  if (accentType === 'circumflex') {
    existingMarks = existingMarks.replace(new RegExp(COMBINING_MACRON, 'g'), '');
  }

  // Keep canonical combining order: quantity -> breathing -> diaeresis -> accent -> iota subscript
  const iotaSub = existingMarks.includes(COMBINING_IOTA_SUB) ? COMBINING_IOTA_SUB : '';
  const withoutIota = existingMarks.replace(new RegExp(COMBINING_IOTA_SUB, 'g'), '');
  clusters[clusterIdx].marks = withoutIota + mark + iotaSub;

  return toCombiningVowelLengths(clusters.map((c) => c.base + c.marks).join(''));
}

/**
 * Determine whether the ultima of a Greek word counts as long for accentuation rules.
 * Final -αι and -οι count as SHORT for accentuation unless in the optative mood or locative adverbs (e.g. οἴκοι).
 */
export function isUltimaLongForAccent(
  word: string,
  options?: { isOptative?: boolean; forceUltimaLong?: boolean; forceUltimaShort?: boolean },
): boolean {
  if (options?.forceUltimaLong) return true;
  if (options?.forceUltimaShort) return false;

  const syls = extractSyllables(word);
  if (syls.length === 0) return false;
  const last = syls[syls.length - 1];
  const bare = stripDiacritics(last.text);

  // Final -αι / -οι are short for accent unless optative
  if (!options?.isOptative && (bare === 'αι' || bare === 'οι' || /[^αεηιουω](αι|οι)$/.test(bare))) {
    // Make sure no trailing consonant after αι/οι (e.g. -αις, -οις ARE long!)
    if (bare.endsWith('αι') || bare.endsWith('οι')) {
      return false;
    }
  }

  // Final -αις / -οις / -ης / -ης / -ου / -ω / -ων / -η etc.
  if (last.isDiphthong || last.isLongByNature) return true;
  return false;
}

/**
 * Compute recessive accent on a Classical Greek form (standard for finite verbs)
 * and return both the accented string and an authoritative AccentAnalysis object.
 */
export function applyRecessiveAccent(
  unaccented: string,
  options?: {
    isOptative?: boolean;
    forceUltimaLong?: boolean;
    forceUltimaShort?: boolean;
    forcePenultLong?: boolean;
    historicalQuantityBasis?: string;
    koineIsochronyNote?: string;
  },
): { accented: string; analysis: AccentAnalysis } {
  const syls = extractSyllables(unaccented);
  const ultimaLong = isUltimaLongForAccent(unaccented, options);

  if (syls.length <= 1) {
    const singleLong = syls[0]?.isLongByNature || syls[0]?.isDiphthong;
    const accented = applyAccentToSyllable(unaccented, 0, 'acute');
    return {
      accented,
      analysis: {
        positionType: 'oxytone',
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: singleLong
          ? 'Monosyllabic finite form takes acute on its single syllable (Smyth §424).'
          : 'Monosyllabic short-vowel form takes acute on its single syllable.',
        historicalQuantityBasis: options?.historicalQuantityBasis,
        koineIsochronyNote: options?.koineIsochronyNote,
        smythRef: 'Smyth §424',
      },
    };
  }

  if (syls.length === 2) {
    const penult = syls[0];
    const penultLong = options?.forcePenultLong ?? (penult.isLongByNature || penult.isDiphthong);
    if (penultLong && !ultimaLong) {
      const accented = applyAccentToSyllable(unaccented, 1, 'circumflex');
      return {
        accented,
        analysis: {
          positionType: 'properispomenon',
          status: 'default-regular',
          isIrregularAccent: false,
          ruleApplied:
            'Recessive accent on disyllabic form: long penult + short ultima triggers the final-trochee (sōtēra) law, requiring a circumflex on the penult.',
          historicalQuantityBasis: options?.historicalQuantityBasis ?? 'Long penult followed by short ultima.',
          koineIsochronyNote: options?.koineIsochronyNote,
          smythRef: 'Smyth §167, §424',
        },
      };
    }
    const accented = applyAccentToSyllable(unaccented, 1, 'acute');
    return {
      accented,
      analysis: {
        positionType: 'paroxytone',
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: ultimaLong
          ? 'Recessive accent on disyllabic form: long ultima requires acute on the penult.'
          : 'Recessive accent on disyllabic form: short penult takes acute.',
        historicalQuantityBasis: options?.historicalQuantityBasis,
        koineIsochronyNote: options?.koineIsochronyNote,
        smythRef: 'Smyth §424',
      },
    };
  }

  // 3+ syllables
  if (ultimaLong) {
    const accented = applyAccentToSyllable(unaccented, 1, 'acute');
    return {
      accented,
      analysis: {
        positionType: 'paroxytone',
        status: 'rule-shifted',
        isIrregularAccent: false,
        ruleApplied:
          'Recessive accent restricted to penult (acute) because the ultima is long by nature (three-syllable / long-ultima law).',
        historicalQuantityBasis: options?.historicalQuantityBasis ?? 'Long ultima blocks antepenult accentuation.',
        koineIsochronyNote: options?.koineIsochronyNote,
        smythRef: 'Smyth §163, §424',
      },
    };
  }

  const accented = applyAccentToSyllable(unaccented, 2, 'acute');
  return {
    accented,
    analysis: {
      positionType: 'proparoxytone',
      status: 'default-regular',
      isIrregularAccent: false,
      ruleApplied: 'Recessive accent reaches the antepenult because the ultima is short for accentuation.',
      historicalQuantityBasis: options?.historicalQuantityBasis ?? 'Short ultima permits antepenult acute.',
      koineIsochronyNote: options?.koineIsochronyNote,
      smythRef: 'Smyth §163, §424',
    },
  };
}

/**
 * Helper to select display string based on QuantityMode (`macrons` | `full` | `standard`)
 * and clean up redundant macrons on circumflexed vowels.
 */
export function selectQuantityForm(
  form: string,
  macronizedForm: string | undefined,
  fullQuantityForm: string | undefined,
  mode: 'macrons' | 'full' | 'standard',
): string {
  if (mode === 'standard') return stripQuantityMarks(form);
  if (mode === 'full') return toCombiningVowelLengths(fullQuantityForm || macronizedForm || form);
  return toCombiningVowelLengths(macronizedForm || form);
}

/** Check if a vowel is one of the three dichronous (ambiguous-length) Greek vowels α, ι, υ. */
export function isDichronousVowel(ch: string): boolean {
  const base = stripDiacritics(ch);
  return base === 'α' || base === 'ι' || base === 'υ';
}

export { ALWAYS_LONG, ALWAYS_SHORT, IMPROPER_DIPHTHONG_BASES };
