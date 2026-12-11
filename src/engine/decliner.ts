/**
 * Classical Attic & Broad Hellenistic Koine Decliner Engine.
 * Resolution order:
 *  1. Hand-curated authoritative philological nominals (`CURATED_NOMINALS`)
 *  2. Dickinson College Commentaries (DCC) 517-word Greek Core Vocabulary (CC BY-SA 3.0)
 *     fed into deterministic Attic declension templates
 *  3. Deterministic Attic regular declension rules for unlisted nominals:
 *     - 1st declension (-η, pure -ᾱ after ε/ι/ρ, impure short -ᾰ, masc. -ης/-ᾱς)
 *     - 2nd declension (-ος, neuter -ον, two-ending compound -ος/-ον)
 *     - Productive 3rd declension (-μα/-ματος, -σις/-σεως, neuter -ος/-ους, -εύς/-έως,
 *       consonant stop-stems with dative plural sandhi)
 *     - Regular adjectives (-ος/-η/-ᾱ/-ον, -ής/-ές, -ύς/-εῖα/-ύ, -ων/-ον) with
 *       rhythmic comparative/superlative (-ότερος vs -ώτερος, Smyth §313) and -ως adverbs
 */

import type {
  DeclensionResponse,
  DeclensionTable,
  DefaultAccentProfile,
  DialectMode,
  InflectedFormCell,
  LemmaRecord,
  PartOfSpeech,
  ProvenanceSource,
  QuantityMode,
  SourceCitation,
} from './types.ts';
import { CURATED_NOMINALS, mkCell } from './lexiconNominals.ts';
import { CURATED_PRONOUNS } from './lexiconPronouns.ts';
import { DCC_SOURCE_CITATION, findDccNominal, type DccCoreEntry } from './dccCorpus.ts';
import {
  applyAccentToSyllable,
  classifyAccentPosition,
  deepNormalizeCombiningQuantities,
  extractSyllables,
  normalizeGreekInput,
  stripDiacritics,
  stripQuantityMarks,
} from './greekUnicode.ts';
import { applyPanKoineOrthography, KOINE_ISOCHRONY_STANDARD_NOTE } from './phonology.ts';

function promoteCellForDialect(cell: InflectedFormCell, dialectMode: DialectMode): InflectedFormCell {
  if (dialectMode === 'attic') return cell;

  const primaryKoine =
    cell.koineVariants?.find((v) => v.register === 'general') ??
    cell.koineVariants?.find((v) => v.register === 'lxx-nt');

  const pan = applyPanKoineOrthography(cell.form);
  const surface = primaryKoine ? primaryKoine.form : pan.form;

  return {
    ...cell,
    form: surface,
    dialect: primaryKoine ? `Koine (${primaryKoine.register})` : pan.shifts.length > 0 ? 'Koine (general)' : 'Attic / Koine',
    accentAnalysis: {
      ...cell.accentAnalysis,
      historicalQuantityBasis:
        cell.accentAnalysis.historicalQuantityBasis ??
        cell.vowelQuantityNotes ??
        'Written critical-edition accent preserves historical Attic syllable quantities.',
      koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
    },
    notes: [
      ...(cell.notes ?? []),
      ...(primaryKoine ? [`Koine shift (${primaryKoine.register}): ${primaryKoine.shiftType} — ${primaryKoine.note}`] : []),
      ...pan.shifts,
    ],
  };
}

function adaptTableForDialect(table: DeclensionTable, dialectMode: DialectMode): DeclensionTable {
  if (dialectMode === 'attic') return table;
  return {
    ...table,
    koineCategoryNote:
      'Broad Hellenistic Koine mode: Dual number is obsolete in living Koine prose (Polybius, Epictetus, LXX, NT) and omitted; vowel-quantity marks are hidden by default due to Hellenistic isochrony (historical Attic quantities remain inspectable per form).',
    rows: table.rows.map((r) => ({
      case: r.case,
      singular: r.singular ? promoteCellForDialect(r.singular, dialectMode) : undefined,
      dual: undefined,
      plural: r.plural ? promoteCellForDialect(r.plural, dialectMode) : undefined,
    })),
  };
}

/** Strip accents (keeping breathings & iota subscript) from a Greek stem so new accent can be placed cleanly. */
function stripAccentOnly(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0342]/g, '').normalize('NFC');
}

/** Check whether stem ends in ε, ι, or ρ (governing pure long -ᾱ in 1st declension, Smyth §218). */
function takesPureAlpha(stem: string): boolean {
  const bare = stripDiacritics(stem);
  return /[ειρ]$/.test(bare);
}

/** Check whether the final syllable of a nominal stem is heavy (long by nature or by position) for rhythmic -ότερος vs -ώτερος (Smyth §313). */
function isFinalStemSyllableHeavy(stemWithoutEnding: string): boolean {
  const syls = extractSyllables(stemWithoutEnding);
  if (syls.length === 0) return true;
  const last = syls[syls.length - 1];
  if (last.isLongByNature || last.isDiphthong) return true;
  // Check trailing consonants after last vowel nucleus
  const bareText = stripDiacritics(last.text);
  const trailingConsMatch = bareText.match(/[βγδζθκλμνξπρστφχψ]+$/);
  if (!trailingConsMatch) return false;
  const cons = trailingConsMatch[0];
  // Double consonant (ζ, ξ, ψ) or 2+ consonants makes syllable heavy by position
  if (/[ζξψ]/.test(cons) || cons.length >= 2) return true;
  return false;
}

/** Compute rhythmic comparative, superlative, and -ως adverb for a regular 1st/2nd-decl. adjective (Smyth §313, §343). */
function buildRegularAdjComparison(
  headword: string,
  stemRaw: string,
  genPlMascForm: string,
): DeclensionResponse['comparisonForms'] {
  const heavy = isFinalStemSyllableHeavy(stemRaw);
  const unaccStem = stripAccentOnly(stemRaw);
  const linking = heavy ? 'ο' : 'ω';
  const compForm = applyAccentToSyllable(unaccStem + linking + 'τερος', 2, 'acute');
  const supForm = applyAccentToSyllable(unaccStem + linking + 'τατος', 2, 'acute');
  // Adverb: replace -ων of Gen. Pl. Masc. with -ως (retaining accent position & type!)
  const advForm = genPlMascForm.replace(/ῶν$/, 'ῶς').replace(/ων$/, 'ως');

  return {
    comparative: mkCell(compForm, { degree: 'Comp', case: 'Nom', number: 'Sg', gender: 'Masc' }, {
      accentPos: classifyAccentPosition(compForm),
      accentRule: heavy
        ? 'Stem syllable before -ος is heavy (long by nature/position) → short linking vowel -ό-τερος (rhythmic law, Smyth §313).'
        : 'Stem syllable before -ος is light (short vowel + single consonant) → lengthened linking vowel -ώ-τερος (rhythmic law, Smyth §313).',
      smythRef: 'Smyth §313',
      regularityNote: heavy ? 'Heavy stem syllable takes -ότερος.' : 'Light stem syllable takes -ώτερος.',
    }),
    superlative: mkCell(supForm, { degree: 'Sup', case: 'Nom', number: 'Sg', gender: 'Masc' }, {
      accentPos: classifyAccentPosition(supForm),
      accentRule: heavy
        ? 'Heavy stem syllable → -ό-τατος (Smyth §313).'
        : 'Light stem syllable → -ώ-τατος (Smyth §313).',
      smythRef: 'Smyth §313',
    }),
    adverb: mkCell(advForm, { degree: 'Pos' }, {
      accentPos: classifyAccentPosition(advForm),
      accentRule: `Regular adverb of manner formed by replacing -ων of Gen. Pl. Masc. (${genPlMascForm}) with -ως, keeping identical accent (Smyth §343).`,
      smythRef: 'Smyth §343',
    }),
  };
}

/** Build a 2nd-declension table (Masc, Fem, or Neut). */
function buildSecondDeclTable(
  headword: string,
  stemRaw: string,
  gender: 'Masc' | 'Fem' | 'Neut',
  label: string,
): DeclensionTable {
  const accentPos = classifyAccentPosition(headword);
  const isOxytone = accentPos === 'oxytone';
  const isProperispomenon = accentPos === 'properispomenon';
  const unaccStem = stripAccentOnly(stemRaw);

  const place = (ending: string, longUlt: boolean, isGenDat: boolean): string => {
    const combined = unaccStem + ending;
    if (isOxytone) {
      return applyAccentToSyllable(combined, 0, isGenDat ? 'circumflex' : 'acute');
    }
    if (accentPos === 'proparoxytone') {
      return applyAccentToSyllable(combined, longUlt ? 1 : 2, 'acute');
    }
    if (isProperispomenon) {
      return applyAccentToSyllable(combined, 1, longUlt ? 'acute' : 'circumflex');
    }
    return applyAccentToSyllable(combined, 1, 'acute');
  };

  const mk = (ending: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', longUlt: boolean, isGenDat: boolean) => {
    const f = place(ending, longUlt, isGenDat);
    const shifted =
      (isOxytone && isGenDat) ||
      (accentPos === 'proparoxytone' && longUlt) ||
      (isProperispomenon && longUlt);
    return mkCell(f, { case: kase, number: num, gender }, {
      accentPos: classifyAccentPosition(f),
      accentStatus: shifted ? 'rule-shifted' : 'default-regular',
      accentRule:
        isOxytone && isGenDat
          ? 'Oxytone 2nd-decl. gen./dat. circumflex law (Smyth §213).'
          : accentPos === 'proparoxytone' && longUlt
            ? 'Long ultima shifts antepenult acute to penult (Smyth §163).'
            : isProperispomenon && longUlt
              ? 'Long ultima converts properispomenon circumflex to penult acute (Smyth §167).'
              : 'Persistent lexical accent (Smyth §231).',
      smythRef: isOxytone && isGenDat ? 'Smyth §213' : 'Smyth §231',
    });
  };

  if (gender === 'Neut') {
    return {
      label,
      gender: 'Neut',
      rows: [
        { case: 'Nom', singular: mk('ον', 'Nom', 'Sg', false, false), dual: mk('ω', 'Nom', 'Du', true, false), plural: mk('α', 'Nom', 'Pl', false, false) },
        { case: 'Gen', singular: mk('ου', 'Gen', 'Sg', true, true), dual: mk('οιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true) },
        { case: 'Dat', singular: mk('ῳ', 'Dat', 'Sg', true, true), dual: mk('οιν', 'Dat', 'Du', true, true), plural: mk('οις', 'Dat', 'Pl', true, true) },
        { case: 'Acc', singular: mk('ον', 'Acc', 'Sg', false, false), dual: mk('ω', 'Acc', 'Du', true, false), plural: mk('α', 'Acc', 'Pl', false, false) },
        { case: 'Voc', singular: mk('ον', 'Voc', 'Sg', false, false), dual: mk('ω', 'Voc', 'Du', true, false), plural: mk('α', 'Voc', 'Pl', false, false) },
      ],
    };
  }

  return {
    label,
    gender,
    rows: [
      { case: 'Nom', singular: mk('ος', 'Nom', 'Sg', false, false), dual: mk('ω', 'Nom', 'Du', true, false), plural: mk('οι', 'Nom', 'Pl', false, false) },
      { case: 'Gen', singular: mk('ου', 'Gen', 'Sg', true, true), dual: mk('οιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true) },
      { case: 'Dat', singular: mk('ῳ', 'Dat', 'Sg', true, true), dual: mk('οιν', 'Dat', 'Du', true, true), plural: mk('οις', 'Dat', 'Pl', true, true) },
      { case: 'Acc', singular: mk('ον', 'Acc', 'Sg', false, false), dual: mk('ω', 'Acc', 'Du', true, false), plural: mk('ους', 'Acc', 'Pl', true, false) },
      { case: 'Voc', singular: mk('ε', 'Voc', 'Sg', false, false), dual: mk('ω', 'Voc', 'Du', true, false), plural: mk('οι', 'Voc', 'Pl', false, false) },
    ],
  };
}

/** Build a 1st-declension feminine table (-η, pure long -ᾱ, or impure short -ᾰ) or masculine (-ης/-ᾱς). */
function buildFirstDeclTable(
  headword: string,
  stemRaw: string,
  subtype: 'fem-eta' | 'fem-alpha-pure' | 'fem-alpha-short' | 'masc-es' | 'masc-as',
  label: string,
  isAdjectiveFem = false,
): DeclensionTable {
  const accentPos = classifyAccentPosition(headword);
  const isOxytone = accentPos === 'oxytone';
  const isProperispomenon = accentPos === 'properispomenon';
  const isProparoxytone = accentPos === 'proparoxytone';
  const unaccStem = stripAccentOnly(stemRaw);
  const gender: 'Masc' | 'Fem' = subtype.startsWith('masc') ? 'Masc' : 'Fem';

  const place = (ending: string, longUlt: boolean, isGenDat: boolean, isGenPl = false): string => {
    const combined = unaccStem + ending;
    // Barytone 1st-decl. feminine adjectives do NOT shift Gen. Pl. to -ῶν (Smyth §214a)! Nouns always do!
    if (isGenPl && !isAdjectiveFem) {
      return applyAccentToSyllable(combined, 0, 'circumflex');
    }
    if (isOxytone) {
      return applyAccentToSyllable(combined, 0, isGenDat ? 'circumflex' : 'acute');
    }
    if (isProparoxytone) {
      return applyAccentToSyllable(combined, longUlt ? 1 : 2, 'acute');
    }
    if (isProperispomenon) {
      return applyAccentToSyllable(combined, 1, longUlt ? 'acute' : 'circumflex');
    }
    return applyAccentToSyllable(combined, 1, 'acute');
  };

  const mk = (
    ending: string,
    kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
    num: 'Sg' | 'Du' | 'Pl',
    longUlt: boolean,
    isGenDat: boolean,
    isGenPl = false,
    macEnding?: string,
  ) => {
    const f = place(ending, longUlt, isGenDat, isGenPl);
    const mf = macEnding ? place(macEnding, longUlt, isGenDat, isGenPl) : undefined;
    const shifted = (isGenPl && !isAdjectiveFem) || (isOxytone && isGenDat) || (isProparoxytone && longUlt) || (isProperispomenon && longUlt);
    return mkCell(f, { case: kase, number: num, gender }, {
      macronizedForm: mf && mf !== f ? mf : undefined,
      accentPos: classifyAccentPosition(f),
      accentStatus: shifted ? 'rule-shifted' : 'default-regular',
      accentRule:
        isGenPl && !isAdjectiveFem
          ? '1st-decl. noun gen. pl. always takes perispomenon -ῶν < *-άων (Smyth §214).'
          : isGenPl && isAdjectiveFem
            ? 'Feminine of barytone -ος/-η/-ον adjectives keeps penult accent in Gen. Pl. (matching Masc./Neut., Smyth §214a).'
            : isOxytone && isGenDat
              ? 'Oxytone 1st-decl. gen./dat. circumflex law (Smyth §213).'
              : 'Persistent lexical accent (Smyth §216–222).',
      smythRef: isGenPl ? 'Smyth §214' : 'Smyth §216',
    });
  };

  if (subtype === 'fem-eta') {
    return {
      label,
      gender: 'Fem',
      rows: [
        { case: 'Nom', singular: mk('η', 'Nom', 'Sg', true, false), dual: mk('α', 'Nom', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Nom', 'Pl', false, false) },
        { case: 'Gen', singular: mk('ης', 'Gen', 'Sg', true, true), dual: mk('αιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true, true) },
        { case: 'Dat', singular: mk('ῃ', 'Dat', 'Sg', true, true), dual: mk('αιν', 'Dat', 'Du', true, true), plural: mk('αις', 'Dat', 'Pl', true, true) },
        { case: 'Acc', singular: mk('ην', 'Acc', 'Sg', true, false), dual: mk('α', 'Acc', 'Du', true, false, false, 'ᾱ'), plural: mk('ας', 'Acc', 'Pl', true, false, false, 'ᾱς') },
        { case: 'Voc', singular: mk('η', 'Voc', 'Sg', true, false), dual: mk('α', 'Voc', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Voc', 'Pl', false, false) },
      ],
    };
  }

  if (subtype === 'fem-alpha-pure') {
    return {
      label,
      gender: 'Fem',
      rows: [
        { case: 'Nom', singular: mk('α', 'Nom', 'Sg', true, false, false, 'ᾱ'), dual: mk('α', 'Nom', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Nom', 'Pl', false, false) },
        { case: 'Gen', singular: mk('ας', 'Gen', 'Sg', true, true, false, 'ᾱς'), dual: mk('αιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true, true) },
        { case: 'Dat', singular: mk('ᾳ', 'Dat', 'Sg', true, true), dual: mk('αιν', 'Dat', 'Du', true, true), plural: mk('αις', 'Dat', 'Pl', true, true) },
        { case: 'Acc', singular: mk('αν', 'Acc', 'Sg', true, false, false, 'ᾱν'), dual: mk('α', 'Acc', 'Du', true, false, false, 'ᾱ'), plural: mk('ας', 'Acc', 'Pl', true, false, false, 'ᾱς') },
        { case: 'Voc', singular: mk('α', 'Voc', 'Sg', true, false, false, 'ᾱ'), dual: mk('α', 'Voc', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Voc', 'Pl', false, false) },
      ],
    };
  }

  if (subtype === 'fem-alpha-short') {
    return {
      label,
      gender: 'Fem',
      rows: [
        { case: 'Nom', singular: mk('α', 'Nom', 'Sg', false, false), dual: mk('α', 'Nom', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Nom', 'Pl', false, false) },
        { case: 'Gen', singular: mk('ης', 'Gen', 'Sg', true, true), dual: mk('αιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true, true) },
        { case: 'Dat', singular: mk('ῃ', 'Dat', 'Sg', true, true), dual: mk('αιν', 'Dat', 'Du', true, true), plural: mk('αις', 'Dat', 'Pl', true, true) },
        { case: 'Acc', singular: mk('αν', 'Acc', 'Sg', false, false), dual: mk('α', 'Acc', 'Du', true, false, false, 'ᾱ'), plural: mk('ας', 'Acc', 'Pl', true, false, false, 'ᾱς') },
        { case: 'Voc', singular: mk('α', 'Voc', 'Sg', false, false), dual: mk('α', 'Voc', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Voc', 'Pl', false, false) },
      ],
    };
  }

  // Masculine 1st declension (-ης or -ᾱς)
  const isEs = subtype === 'masc-es';
  const vocEnding = isEs ? (stripDiacritics(stemRaw).endsWith('τ') ? 'α' : 'η') : 'α';
  const vocLong = !isEs || vocEnding === 'η';
  return {
    label,
    gender: 'Masc',
    rows: [
      { case: 'Nom', singular: mk(isEs ? 'ης' : 'ας', 'Nom', 'Sg', true, false, false, isEs ? undefined : 'ᾱς'), dual: mk('α', 'Nom', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Nom', 'Pl', false, false) },
      { case: 'Gen', singular: mk('ου', 'Gen', 'Sg', true, true), dual: mk('αιν', 'Gen', 'Du', true, true), plural: mk('ων', 'Gen', 'Pl', true, true, true) },
      { case: 'Dat', singular: mk(isEs ? 'ῃ' : 'ᾳ', 'Dat', 'Sg', true, true), dual: mk('αιν', 'Dat', 'Du', true, true), plural: mk('αις', 'Dat', 'Pl', true, true) },
      { case: 'Acc', singular: mk(isEs ? 'ην' : 'αν', 'Acc', 'Sg', true, false, false, isEs ? undefined : 'ᾱν'), dual: mk('α', 'Acc', 'Du', true, false, false, 'ᾱ'), plural: mk('ας', 'Acc', 'Pl', true, false, false, 'ᾱς') },
      { case: 'Voc', singular: mk(vocEnding, 'Voc', 'Sg', vocLong, false), dual: mk('α', 'Voc', 'Du', true, false, false, 'ᾱ'), plural: mk('αι', 'Voc', 'Pl', false, false) },
    ],
  };
}

/** Build 3rd-declension neuter -μα, -ματος table (e.g., σῶμα, ὄνομα, πρᾶγμα, πνεῦμα). */
function buildThirdNeuterMaTable(headword: string): DeclensionTable {
  const unaccRoot = stripAccentOnly(headword.slice(0, -1)); // strip final -α -> σωμ-, ὀνομ-
  const nomAccPos = classifyAccentPosition(headword);
  const baseSylls = extractSyllables(headword).length; // 2 for σῶμα, 3 for ὄνομα

  const place = (suffix: string, longUlt: boolean): string => {
    const combined = unaccRoot + suffix;
    const syls = extractSyllables(combined);
    if (syls.length <= 2) {
      return applyAccentToSyllable(combined, 1, nomAccPos === 'properispomenon' && !longUlt ? 'circumflex' : 'acute');
    }
    return applyAccentToSyllable(combined, longUlt ? 1 : 2, 'acute');
  };

  const mk = (suffix: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', longUlt: boolean, note?: string) => {
    const f = place(suffix, longUlt);
    return mkCell(f, { case: kase, number: num, gender: 'Neut' }, {
      accentPos: classifyAccentPosition(f),
      accentStatus: longUlt || (baseSylls === 2 && extractSyllables(f).length > 2) ? 'rule-shifted' : 'default-regular',
      accentRule: note ?? 'Persistent 3rd-decl. neuter -μα/-ματος accent (recedes as far as ultima permits; Smyth §258).',
      smythRef: 'Smyth §258',
    });
  };

  return {
    label: '3rd-Declension Neuter -μα, -ματος Paradigm',
    gender: 'Neut',
    rows: [
      { case: 'Nom', singular: mk('α', 'Nom', 'Sg', false), dual: mk('ατε', 'Nom', 'Du', false), plural: mk('ατα', 'Nom', 'Pl', false) },
      { case: 'Gen', singular: mk('ατος', 'Gen', 'Sg', false), dual: mk('ατοιν', 'Gen', 'Du', true), plural: mk('ατων', 'Gen', 'Pl', true) },
      { case: 'Dat', singular: mk('ατι', 'Dat', 'Sg', false), dual: mk('ατοιν', 'Dat', 'Du', true), plural: mk('ασι(ν)', 'Dat', 'Pl', false, 'Dental -τ- drops before -σι(ν): *-ματ-σι → -μασι(ν) (Smyth §258).') },
      { case: 'Acc', singular: mk('α', 'Acc', 'Sg', false), dual: mk('ατε', 'Acc', 'Du', false), plural: mk('ατα', 'Acc', 'Pl', false) },
      { case: 'Voc', singular: mk('α', 'Voc', 'Sg', false), dual: mk('ατε', 'Voc', 'Du', false), plural: mk('ατα', 'Voc', 'Pl', false) },
    ],
  };
}

/** Build 3rd-declension i-stem feminine -ις, -εως table (e.g., φύσις, δύναμις, κρίσις, τάξις). */
function buildThirdIStemTable(headword: string): DeclensionTable {
  const unaccStem = stripAccentOnly(headword.slice(0, -2)); // strip -ις -> φυσ-, δυναμ-
  const nomPos = classifyAccentPosition(headword);

  const placeNormal = (ending: string, longUlt: boolean): string => {
    const combined = unaccStem + ending;
    const syls = extractSyllables(combined);
    if (syls.length <= 2) {
      return applyAccentToSyllable(combined, 1, nomPos === 'properispomenon' && !longUlt ? 'circumflex' : 'acute');
    }
    return applyAccentToSyllable(combined, longUlt ? 1 : 2, 'acute');
  };

  const placeMetathesis = (ending: string): string => {
    // Attic quantitative metathesis: -εως and -εων keep antepenult accent despite long ω (Smyth §268)!
    return applyAccentToSyllable(unaccStem + ending, 2, 'acute');
  };

  const mk = (
    ending: string,
    kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
    num: 'Sg' | 'Du' | 'Pl',
    longUlt: boolean,
    isMetathesis = false,
  ) => {
    const f = isMetathesis ? placeMetathesis(ending) : placeNormal(ending, longUlt);
    return mkCell(f, { case: kase, number: num, gender: 'Fem' }, {
      accentPos: classifyAccentPosition(f),
      accentStatus: isMetathesis ? 'irregular-exception' : 'default-regular',
      isIrregularAccent: isMetathesis,
      accentRule: isMetathesis
        ? 'Attic quantitative metathesis (*-ηος > -εως): antepenult acute persists despite long ultima -ω- (Smyth §268).'
        : '3rd-declension i-stem accent (Smyth §268).',
      smythRef: 'Smyth §268',
    });
  };

  return {
    label: '3rd-Declension i-Stem (-ις, -εως) Paradigm',
    gender: 'Fem',
    rows: [
      { case: 'Nom', singular: mk('ις', 'Nom', 'Sg', false), dual: mk('ει', 'Nom', 'Du', true), plural: mk('εις', 'Nom', 'Pl', true) },
      { case: 'Gen', singular: mk('εως', 'Gen', 'Sg', true, true), dual: mk('εοιν', 'Gen', 'Du', true), plural: mk('εων', 'Gen', 'Pl', true, true) },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', true), dual: mk('εοιν', 'Dat', 'Du', true), plural: mk('εσι(ν)', 'Dat', 'Pl', false) },
      { case: 'Acc', singular: mk('ιν', 'Acc', 'Sg', false), dual: mk('ει', 'Acc', 'Du', true), plural: mk('εις', 'Acc', 'Pl', true) },
      { case: 'Voc', singular: mk('ι', 'Voc', 'Sg', false), dual: mk('ει', 'Voc', 'Du', true), plural: mk('εις', 'Voc', 'Pl', true) },
    ],
  };
}

/** Build 3rd-declension neuter s-stem -ος, -ους table (e.g., μέρος, γένος, πλῆθος, εἶδος, πάθος, ἔτος). */
function buildThirdNeuterSStemTable(headword: string): DeclensionTable {
  const unaccStem = stripAccentOnly(headword.slice(0, -2)); // strip -ος -> μερ-, πληθ-
  const nomPos = classifyAccentPosition(headword);

  const mk = (
    ending: string,
    uncontrEnd: string | undefined,
    contrRule: string | undefined,
    kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
    num: 'Sg' | 'Du' | 'Pl',
    accentTarget: 0 | 1 | 2,
    accentType: 'acute' | 'circumflex',
  ) => {
    const f = applyAccentToSyllable(unaccStem + ending, accentTarget, accentType);
    const un = uncontrEnd ? applyAccentToSyllable(unaccStem + uncontrEnd, uncontrEnd.length > 2 ? 2 : 1, 'acute') : undefined;
    return mkCell(f, { case: kase, number: num, gender: 'Neut' }, {
      uncontracted: un,
      contractionApplied: contrRule,
      accentPos: classifyAccentPosition(f),
      accentStatus: contrRule ? 'rule-shifted' : 'default-regular',
      accentRule: contrRule ? `S-stem contraction (${contrRule}, Smyth §264).` : '3rd-decl. neuter s-stem accent (Smyth §264).',
      smythRef: 'Smyth §264',
    });
  };

  const nomAccType: 'acute' | 'circumflex' = nomPos === 'properispomenon' ? 'circumflex' : 'acute';

  return {
    label: '3rd-Declension Neuter s-Stem (-ος, -ους) Paradigm',
    gender: 'Neut',
    rows: [
      { case: 'Nom', singular: mk('ος', undefined, undefined, 'Nom', 'Sg', 1, nomAccType), dual: mk('ει', 'εε', 'ε + ε → ει', 'Nom', 'Du', 1, 'acute'), plural: mk('η', 'εα', 'ε + α → η', 'Nom', 'Pl', 1, 'acute') },
      { case: 'Gen', singular: mk('ους', 'εος', 'ε + ο → ου', 'Gen', 'Sg', 1, 'acute'), dual: mk('οιν', 'εοιν', 'ε + οι → οι', 'Gen', 'Du', 0, 'circumflex'), plural: mk('ων', 'εων', 'έ + ω → ῶ', 'Gen', 'Pl', 0, 'circumflex') },
      { case: 'Dat', singular: mk('ει', 'εϊ', 'ε + ι → ει', 'Dat', 'Sg', 1, 'acute'), dual: mk('οιν', 'εοιν', 'ε + οι → οι', 'Dat', 'Du', 0, 'circumflex'), plural: mk('εσι(ν)', 'εσσι(ν)', 'σσ → σ simplification', 'Dat', 'Pl', 2, 'acute') },
      { case: 'Acc', singular: mk('ος', undefined, undefined, 'Acc', 'Sg', 1, nomAccType), dual: mk('ει', 'εε', 'ε + ε → ει', 'Acc', 'Du', 1, 'acute'), plural: mk('η', 'εα', 'ε + α → η', 'Acc', 'Pl', 1, 'acute') },
      { case: 'Voc', singular: mk('ος', undefined, undefined, 'Voc', 'Sg', 1, nomAccType), dual: mk('ει', 'εε', 'ε + ε → ει', 'Voc', 'Du', 1, 'acute'), plural: mk('η', 'εα', 'ε + α → η', 'Voc', 'Pl', 1, 'acute') },
    ],
  };
}

/** Build 3rd-declension -εύς, -έως table (e.g., βασιλεύς, ἱερεύς, γονεύς). */
function buildThirdEusTable(headword: string): DeclensionTable {
  const unaccStem = stripAccentOnly(headword.slice(0, -3)); // strip -εύς
  const mk = (ending: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', target: 0 | 1, accType: 'acute' | 'circumflex', note?: string) => {
    const f = applyAccentToSyllable(unaccStem + ending, target, accType);
    return mkCell(f, { case: kase, number: num, gender: 'Masc' }, {
      accentPos: classifyAccentPosition(f),
      accentRule: note ?? '3rd-declension -εύς, -έως paradigm (Smyth §275).',
      smythRef: 'Smyth §275',
    });
  };
  return {
    label: '3rd-Declension -εύς, -έως Paradigm',
    gender: 'Masc',
    rows: [
      { case: 'Nom', singular: mk('ευς', 'Nom', 'Sg', 0, 'acute'), dual: mk('η', 'Nom', 'Du', 0, 'acute'), plural: mk('εις', 'Nom', 'Pl', 0, 'circumflex', 'Late Attic/Koine -εῖς (Old Attic -ῆς).') },
      { case: 'Gen', singular: mk('εως', 'Gen', 'Sg', 1, 'acute', 'Quantitative metathesis *-ηος > -έως (Smyth §275).'), dual: mk('εοιν', 'Gen', 'Du', 1, 'acute'), plural: mk('εων', 'Gen', 'Pl', 1, 'acute') },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', 0, 'circumflex'), dual: mk('εοιν', 'Dat', 'Du', 1, 'acute'), plural: mk('ευσι(ν)', 'Dat', 'Pl', 1, 'circumflex') },
      { case: 'Acc', singular: mk('εα', 'Acc', 'Sg', 1, 'acute', 'Long final -ᾱ from quantitative metathesis (*-ῆα > -έᾱ).'), dual: mk('η', 'Acc', 'Du', 0, 'acute'), plural: mk('εας', 'Acc', 'Pl', 1, 'acute') },
      { case: 'Voc', singular: mk('ευ', 'Voc', 'Sg', 0, 'circumflex', 'Vocative takes perispomenon -εῦ (Smyth §275).'), dual: mk('η', 'Voc', 'Du', 0, 'acute'), plural: mk('εις', 'Voc', 'Pl', 0, 'circumflex') },
    ],
  };
}

/** Apply consonant sandhi before 3rd-declension dative plural -σι(ν) (Smyth §255–257). */
function applyDatPlSandhi(obliqueStemUnacc: string): { stemPlusSi: string; sandhiNote: string } {
  const bare = stripDiacritics(obliqueStemUnacc);
  if (bare.endsWith('ντ')) {
    return { stemPlusSi: obliqueStemUnacc.slice(0, -2) + 'ουσι(ν)', sandhiNote: 'ντ + σι → ουσι(ν) with compensatory lengthening (Smyth §257).' };
  }
  if (/[κγχ]$/.test(bare)) {
    return { stemPlusSi: obliqueStemUnacc.slice(0, -1) + 'ξι(ν)', sandhiNote: 'Velar stop (κ/γ/χ) + σι → ξι(ν) (Smyth §255).' };
  }
  if (/[πβφ]$/.test(bare)) {
    return { stemPlusSi: obliqueStemUnacc.slice(0, -1) + 'ψι(ν)', sandhiNote: 'Labial stop (π/β/φ) + σι → ψι(ν) (Smyth §255).' };
  }
  if (/[τδθν]$/.test(bare)) {
    return { stemPlusSi: obliqueStemUnacc.slice(0, -1) + 'σι(ν)', sandhiNote: 'Dental stop/nasal (τ/δ/θ/ν) drops before -σι(ν) (Smyth §256).' };
  }
  return { stemPlusSi: obliqueStemUnacc + 'σι(ν)', sandhiNote: '3rd-declension dative plural -σι(ν) (Smyth §255).' };
}

/** Build 3rd-declension consonant-stem noun from headword + genitive (e.g., φύλαξ/φύλακος, ἐλπίς/ἐλπίδος, πούς/ποδός, ὕδωρ/ὕδατος, χείρ/χειρός). */
function buildThirdConsonantStemTable(
  headword: string,
  genitive: string,
  gender: 'Masc' | 'Fem' | 'Neut',
): DeclensionTable {
  const isMono = extractSyllables(headword).length === 1;
  const genBare = stripDiacritics(genitive);
  const oblStemRaw = genBare.endsWith('οσ') ? genitive.slice(0, -2) : headword;
  const oblStemUnacc = stripAccentOnly(oblStemRaw);
  const { stemPlusSi, sandhiNote } = applyDatPlSandhi(oblStemUnacc);

  const placeObl = (ending: string, isGenDat: boolean, longUlt: boolean): string => {
    const combined = oblStemUnacc + ending;
    if (isMono && isGenDat) {
      return applyAccentToSyllable(combined, 0, longUlt ? 'circumflex' : 'acute');
    }
    const syls = extractSyllables(combined);
    if (syls.length <= 2) {
      return applyAccentToSyllable(combined, 1, 'acute');
    }
    return applyAccentToSyllable(combined, longUlt ? 1 : 2, 'acute');
  };

  const datPlForm = isMono
    ? applyAccentToSyllable(stemPlusSi, 0, 'acute')
    : applyAccentToSyllable(stemPlusSi, extractSyllables(stemPlusSi).length >= 3 ? 2 : 1, 'acute');

  const mk = (form: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', note?: string) =>
    mkCell(form, { case: kase, number: num, gender }, {
      accentPos: classifyAccentPosition(form),
      accentRule: note ?? (isMono ? 'Monosyllabic 3rd-decl. stem shifts accent to ultima in gen./dat. (Smyth §252).' : 'Persistent 3rd-declension consonant-stem accent (Smyth §255).'),
      smythRef: isMono ? 'Smyth §252' : 'Smyth §255',
    });

  const accSg = gender === 'Neut' ? headword : placeObl('α', false, false);
  const nomPl = gender === 'Neut' ? placeObl('α', false, false) : placeObl('ες', false, false);
  const accPl = gender === 'Neut' ? placeObl('α', false, false) : placeObl('ας', false, false);

  return {
    label: `3rd-Declension Consonant Stem (${headword}, ${genitive})`,
    gender,
    rows: [
      { case: 'Nom', singular: mk(headword, 'Nom', 'Sg'), dual: mk(placeObl('ε', false, false), 'Nom', 'Du'), plural: mk(nomPl, 'Nom', 'Pl') },
      { case: 'Gen', singular: mk(genitive, 'Gen', 'Sg'), dual: mk(placeObl('οιν', true, true), 'Gen', 'Du'), plural: mk(placeObl('ων', true, true), 'Gen', 'Pl') },
      { case: 'Dat', singular: mk(placeObl('ι', true, false), 'Dat', 'Sg'), dual: mk(placeObl('οιν', true, true), 'Dat', 'Du'), plural: mk(datPlForm, 'Dat', 'Pl', sandhiNote) },
      { case: 'Acc', singular: mk(accSg, 'Acc', 'Sg'), dual: mk(placeObl('ε', false, false), 'Acc', 'Du'), plural: mk(accPl, 'Acc', 'Pl') },
      { case: 'Voc', singular: mk(headword, 'Voc', 'Sg'), dual: mk(placeObl('ε', false, false), 'Voc', 'Du'), plural: mk(nomPl, 'Voc', 'Pl') },
    ],
  };
}

/** Build 3rd-declension adjective -ής, -ές (e.g., ἀληθής, σαφής, εὐγενής). */
function buildThirdAdjEsTables(headword: string): { tables: DeclensionTable[]; comparisonForms: DeclensionResponse['comparisonForms'] } {
  const unaccStem = stripAccentOnly(headword.slice(0, -2)); // ἀληθ-
  const mk = (ending: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', gender: 'Masc' | 'Neut', target: 0 | 1, accType: 'acute' | 'circumflex', uncontr?: string) => {
    const f = applyAccentToSyllable(unaccStem + ending, target, accType);
    return mkCell(f, { case: kase, number: num, gender }, {
      uncontracted: uncontr ? unaccStem + uncontr : undefined,
      accentPos: classifyAccentPosition(f),
      accentRule: '3rd-declension s-stem adjective (-ής, -ές) with Attic contraction (Smyth §292).',
      smythRef: 'Smyth §292',
    });
  };

  const mfTable: DeclensionTable = {
    label: 'Masculine & Feminine (-ής)',
    gender: 'Masc',
    rows: [
      { case: 'Nom', singular: mk('ης', 'Nom', 'Sg', 'Masc', 0, 'acute'), dual: mk('ει', 'Nom', 'Du', 'Masc', 0, 'circumflex', 'έε'), plural: mk('εις', 'Nom', 'Pl', 'Masc', 0, 'circumflex', 'έες') },
      { case: 'Gen', singular: mk('ους', 'Gen', 'Sg', 'Masc', 0, 'circumflex', 'έος'), dual: mk('οιν', 'Gen', 'Du', 'Masc', 0, 'circumflex', 'έοιν'), plural: mk('ων', 'Gen', 'Pl', 'Masc', 0, 'circumflex', 'έων') },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', 'Masc', 0, 'circumflex', 'έϊ'), dual: mk('οιν', 'Dat', 'Du', 'Masc', 0, 'circumflex', 'έοιν'), plural: mk('εσι(ν)', 'Dat', 'Pl', 'Masc', 1, 'acute') },
      { case: 'Acc', singular: mk('η', 'Acc', 'Sg', 'Masc', 0, 'circumflex', 'έα'), dual: mk('ει', 'Acc', 'Du', 'Masc', 0, 'circumflex', 'έε'), plural: mk('εις', 'Acc', 'Pl', 'Masc', 0, 'circumflex', 'έας') },
      { case: 'Voc', singular: mk('ες', 'Voc', 'Sg', 'Masc', 0, 'acute'), dual: mk('ει', 'Voc', 'Du', 'Masc', 0, 'circumflex', 'έε'), plural: mk('εις', 'Voc', 'Pl', 'Masc', 0, 'circumflex', 'έες') },
    ],
  };

  const nTable: DeclensionTable = {
    label: 'Neuter (-ές)',
    gender: 'Neut',
    rows: [
      { case: 'Nom', singular: mk('ες', 'Nom', 'Sg', 'Neut', 0, 'acute'), dual: mk('ει', 'Nom', 'Du', 'Neut', 0, 'circumflex', 'έε'), plural: mk('η', 'Nom', 'Pl', 'Neut', 0, 'circumflex', 'έα') },
      { case: 'Gen', singular: mk('ους', 'Gen', 'Sg', 'Neut', 0, 'circumflex', 'έος'), dual: mk('οιν', 'Gen', 'Du', 'Neut', 0, 'circumflex', 'έοιν'), plural: mk('ων', 'Gen', 'Pl', 'Neut', 0, 'circumflex', 'έων') },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', 'Neut', 0, 'circumflex', 'έϊ'), dual: mk('οιν', 'Dat', 'Du', 'Neut', 0, 'circumflex', 'έοιν'), plural: mk('εσι(ν)', 'Dat', 'Pl', 'Neut', 1, 'acute') },
      { case: 'Acc', singular: mk('ες', 'Acc', 'Sg', 'Neut', 0, 'acute'), dual: mk('ει', 'Acc', 'Du', 'Neut', 0, 'circumflex', 'έε'), plural: mk('η', 'Acc', 'Pl', 'Neut', 0, 'circumflex', 'έα') },
      { case: 'Voc', singular: mk('ες', 'Voc', 'Sg', 'Neut', 0, 'acute'), dual: mk('ει', 'Voc', 'Du', 'Neut', 0, 'circumflex', 'έε'), plural: mk('η', 'Voc', 'Pl', 'Neut', 0, 'circumflex', 'έα') },
    ],
  };

  const comp = applyAccentToSyllable(unaccStem + 'εστερος', 2, 'acute');
  const sup = applyAccentToSyllable(unaccStem + 'εστατος', 2, 'acute');
  const adv = applyAccentToSyllable(unaccStem + 'ως', 0, 'circumflex');
  return {
    tables: [mfTable, nTable],
    comparisonForms: {
      comparative: mkCell(comp, { degree: 'Comp', case: 'Nom', number: 'Sg', gender: 'Masc' }, { accentPos: classifyAccentPosition(comp), accentRule: 'Regular -έστερος comparative of -ής/-ές adjective (Smyth §315).', smythRef: 'Smyth §315' }),
      superlative: mkCell(sup, { degree: 'Sup', case: 'Nom', number: 'Sg', gender: 'Masc' }, { accentPos: classifyAccentPosition(sup), accentRule: 'Regular -έστατος superlative of -ής/-ές adjective (Smyth §315).', smythRef: 'Smyth §315' }),
      adverb: mkCell(adv, { degree: 'Pos' }, { accentPos: 'perispomenon', accentRule: 'Adverb from contracted Gen. Pl. -ῶν → -ῶς (Smyth §343).', smythRef: 'Smyth §343' }),
    },
  };
}

/** Build 3rd-declension adjective -ύς, -εῖα, -ύ (e.g., εὐθύς, ταχύς, ἡδύς, βαρύς). */
function buildThirdAdjUsTables(headword: string): { tables: DeclensionTable[]; comparisonForms: DeclensionResponse['comparisonForms'] } {
  const unaccStem = stripAccentOnly(headword.slice(0, -2)); // ταχ-, εὐθ-
  const mk = (ending: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', gender: 'Masc' | 'Fem' | 'Neut', target: 0 | 1, accType: 'acute' | 'circumflex') => {
    const f = applyAccentToSyllable(unaccStem + ending, target, accType);
    return mkCell(f, { case: kase, number: num, gender }, {
      accentPos: classifyAccentPosition(f),
      accentRule: '3rd-declension -ύς, -εῖα, -ύ adjective paradigm (Smyth §297).',
      smythRef: 'Smyth §297',
    });
  };

  const mTable: DeclensionTable = {
    label: 'Masculine (-ύς)',
    gender: 'Masc',
    rows: [
      { case: 'Nom', singular: mk('υς', 'Nom', 'Sg', 'Masc', 0, 'acute'), dual: mk('εε', 'Nom', 'Du', 'Masc', 1, 'acute'), plural: mk('εις', 'Nom', 'Pl', 'Masc', 0, 'circumflex') },
      { case: 'Gen', singular: mk('εος', 'Gen', 'Sg', 'Masc', 1, 'acute'), dual: mk('εοιν', 'Gen', 'Du', 'Masc', 1, 'acute'), plural: mk('εων', 'Gen', 'Pl', 'Masc', 1, 'acute') },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', 'Masc', 0, 'circumflex'), dual: mk('εοιν', 'Dat', 'Du', 'Masc', 1, 'acute'), plural: mk('εσι(ν)', 'Dat', 'Pl', 'Masc', 1, 'acute') },
      { case: 'Acc', singular: mk('υν', 'Acc', 'Sg', 'Masc', 0, 'acute'), dual: mk('εε', 'Acc', 'Du', 'Masc', 1, 'acute'), plural: mk('εις', 'Acc', 'Pl', 'Masc', 0, 'circumflex') },
      { case: 'Voc', singular: mk('υ', 'Voc', 'Sg', 'Masc', 0, 'acute'), dual: mk('εε', 'Voc', 'Du', 'Masc', 1, 'acute'), plural: mk('εις', 'Voc', 'Pl', 'Masc', 0, 'circumflex') },
    ],
  };

  const fTable: DeclensionTable = {
    label: 'Feminine (-εῖα)',
    gender: 'Fem',
    rows: [
      { case: 'Nom', singular: mk('εια', 'Nom', 'Sg', 'Fem', 1, 'circumflex'), dual: mk('εια', 'Nom', 'Du', 'Fem', 1, 'acute'), plural: mk('ειαι', 'Nom', 'Pl', 'Fem', 1, 'circumflex') },
      { case: 'Gen', singular: mk('ειας', 'Gen', 'Sg', 'Fem', 1, 'acute'), dual: mk('ειαιν', 'Gen', 'Du', 'Fem', 1, 'acute'), plural: mk('ειων', 'Gen', 'Pl', 'Fem', 0, 'circumflex') },
      { case: 'Dat', singular: mk('ειᾳ', 'Dat', 'Sg', 'Fem', 1, 'acute'), dual: mk('ειαιν', 'Dat', 'Du', 'Fem', 1, 'acute'), plural: mk('ειαις', 'Dat', 'Pl', 'Fem', 1, 'acute') },
      { case: 'Acc', singular: mk('ειαν', 'Acc', 'Sg', 'Fem', 1, 'circumflex'), dual: mk('εια', 'Acc', 'Du', 'Fem', 1, 'acute'), plural: mk('ειας', 'Acc', 'Pl', 'Fem', 1, 'acute') },
      { case: 'Voc', singular: mk('εια', 'Voc', 'Sg', 'Fem', 1, 'circumflex'), dual: mk('εια', 'Voc', 'Du', 'Fem', 1, 'acute'), plural: mk('ειαι', 'Voc', 'Pl', 'Fem', 1, 'circumflex') },
    ],
  };

  const nTable: DeclensionTable = {
    label: 'Neuter (-ύ)',
    gender: 'Neut',
    rows: [
      { case: 'Nom', singular: mk('υ', 'Nom', 'Sg', 'Neut', 0, 'acute'), dual: mk('εε', 'Nom', 'Du', 'Neut', 1, 'acute'), plural: mk('εα', 'Nom', 'Pl', 'Neut', 1, 'acute') },
      { case: 'Gen', singular: mk('εος', 'Gen', 'Sg', 'Neut', 1, 'acute'), dual: mk('εοιν', 'Gen', 'Du', 'Neut', 1, 'acute'), plural: mk('εων', 'Gen', 'Pl', 'Neut', 1, 'acute') },
      { case: 'Dat', singular: mk('ει', 'Dat', 'Sg', 'Neut', 0, 'circumflex'), dual: mk('εοιν', 'Dat', 'Du', 'Neut', 1, 'acute'), plural: mk('εσι(ν)', 'Dat', 'Pl', 'Neut', 1, 'acute') },
      { case: 'Acc', singular: mk('υ', 'Acc', 'Sg', 'Neut', 0, 'acute'), dual: mk('εε', 'Acc', 'Du', 'Neut', 1, 'acute'), plural: mk('εα', 'Acc', 'Pl', 'Neut', 1, 'acute') },
      { case: 'Voc', singular: mk('υ', 'Voc', 'Sg', 'Neut', 0, 'acute'), dual: mk('εε', 'Voc', 'Du', 'Neut', 1, 'acute'), plural: mk('εα', 'Voc', 'Pl', 'Neut', 1, 'acute') },
    ],
  };

  const adv = applyAccentToSyllable(unaccStem + 'εως', 1, 'acute');
  return {
    tables: [mTable, fTable, nTable],
    comparisonForms: {
      adverb: mkCell(adv, { degree: 'Pos' }, { accentPos: classifyAccentPosition(adv), accentRule: 'Adverb from Gen. Pl. Masc. -έων → -έως (Smyth §343).', smythRef: 'Smyth §343' }),
    },
  };
}

/** Build 3rd-declension -ων, -ον adjective (e.g., εὐδαίμων, σώφρων, ἐλάσσων). */
function buildThirdAdjOnTables(headword: string): { tables: DeclensionTable[]; comparisonForms: DeclensionResponse['comparisonForms'] } {
  const unaccStem = stripAccentOnly(headword.slice(0, -2)); // εὐδαιμ-, σωφρ-
  const place = (ending: string, longUlt: boolean) =>
    applyAccentToSyllable(unaccStem + ending, longUlt ? 1 : 2, 'acute');

  const mk = (ending: string, kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc', num: 'Sg' | 'Du' | 'Pl', gender: 'Masc' | 'Neut', longUlt: boolean) => {
    const f = place(ending, longUlt);
    return mkCell(f, { case: kase, number: num, gender }, {
      accentPos: classifyAccentPosition(f),
      accentRule: '3rd-declension -ων, -ον adjective (recessive accent in Voc./Neut. Sg., Smyth §293).',
      smythRef: 'Smyth §293',
    });
  };

  const mfTable: DeclensionTable = {
    label: 'Masculine & Feminine (-ων)',
    gender: 'Masc',
    rows: [
      { case: 'Nom', singular: mk('ων', 'Nom', 'Sg', 'Masc', true), dual: mk('ονε', 'Nom', 'Du', 'Masc', false), plural: mk('ονες', 'Nom', 'Pl', 'Masc', false) },
      { case: 'Gen', singular: mk('ονος', 'Gen', 'Sg', 'Masc', false), dual: mk('ονοιν', 'Gen', 'Du', 'Masc', true), plural: mk('ονων', 'Gen', 'Pl', 'Masc', true) },
      { case: 'Dat', singular: mk('ονι', 'Dat', 'Sg', 'Masc', false), dual: mk('ονοιν', 'Dat', 'Du', 'Masc', true), plural: mk('οσι(ν)', 'Dat', 'Pl', 'Masc', false) },
      { case: 'Acc', singular: mk('ονα', 'Acc', 'Sg', 'Masc', false), dual: mk('ονε', 'Acc', 'Du', 'Masc', false), plural: mk('ονας', 'Acc', 'Pl', 'Masc', false) },
      { case: 'Voc', singular: mk('ον', 'Voc', 'Sg', 'Masc', false), dual: mk('ονε', 'Voc', 'Du', 'Masc', false), plural: mk('ονες', 'Voc', 'Pl', 'Masc', false) },
    ],
  };

  const nTable: DeclensionTable = {
    label: 'Neuter (-ον)',
    gender: 'Neut',
    rows: [
      { case: 'Nom', singular: mk('ον', 'Nom', 'Sg', 'Neut', false), dual: mk('ονε', 'Nom', 'Du', 'Neut', false), plural: mk('ονα', 'Nom', 'Pl', 'Neut', false) },
      { case: 'Gen', singular: mk('ονος', 'Gen', 'Sg', 'Neut', false), dual: mk('ονοιν', 'Gen', 'Du', 'Neut', true), plural: mk('ονων', 'Gen', 'Pl', 'Neut', true) },
      { case: 'Dat', singular: mk('ονι', 'Dat', 'Sg', 'Neut', false), dual: mk('ονοιν', 'Dat', 'Du', 'Neut', true), plural: mk('οσι(ν)', 'Dat', 'Pl', 'Neut', false) },
      { case: 'Acc', singular: mk('ον', 'Acc', 'Sg', 'Neut', false), dual: mk('ονε', 'Acc', 'Du', 'Neut', false), plural: mk('ονα', 'Acc', 'Pl', 'Neut', false) },
      { case: 'Voc', singular: mk('ον', 'Voc', 'Sg', 'Neut', false), dual: mk('ονε', 'Voc', 'Du', 'Neut', false), plural: mk('ονα', 'Voc', 'Pl', 'Neut', false) },
    ],
  };

  const adv = applyAccentToSyllable(unaccStem + 'ονως', 1, 'acute');
  return {
    tables: [mfTable, nTable],
    comparisonForms: {
      adverb: mkCell(adv, { degree: 'Pos' }, { accentPos: classifyAccentPosition(adv), accentRule: 'Adverb from Gen. Pl. -όνων → -όνως (Smyth §343).', smythRef: 'Smyth §343' }),
    },
  };
}

function makeDefaultAccent(headword: string, smythRef: string, summary: string): DefaultAccentProfile {
  const pos = classifyAccentPosition(headword);
  return {
    position: pos === 'oxytone' || pos === 'perispomenon' ? 'persistent-ultima' : pos === 'proparoxytone' ? 'persistent-antepenult' : 'persistent-penult',
    label: pos === 'oxytone' ? 'Persistent oxytone' : pos === 'proparoxytone' ? 'Persistent antepenult' : pos === 'properispomenon' ? 'Persistent properispomenon' : 'Persistent penult',
    ruleSummary: summary,
    smythRef,
  };
}

/** Generate a complete DeclensionResponse from a DCC Greek Core entry (CC BY-SA 3.0). */
function declineDccEntry(
  dcc: DccCoreEntry,
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): DeclensionResponse | null {
  const hw = dcc.headword;
  const bare = stripDiacritics(hw);
  const sources: SourceCitation[] = [DCC_SOURCE_CITATION, { authority: 'Smyth', citation: 'Attic Declension Paradigm' }];
  const provenance: ProvenanceSource = 'curated-lexicon';

  // 1. Adjectives
  if (dcc.pos === 'adjective') {
    if (dcc.dccClass.includes('-ης, -ες') || bare.endsWith('ησ')) {
      const built = buildThirdAdjEsTables(hw);
      const lemma: LemmaRecord = {
        id: `dcc-adj-${dcc.rank}-${bare}`,
        headword: hw,
        partOfSpeech: 'adjective',
        gloss: dcc.gloss,
        inflectionClass: '3rd-Declension s-Stem Adjective (-ής, -ές · DCC Core)',
        phenomenaTags: ['Contract', 'DCC Core', 'Accent Rules'],
        isIrregular: false,
        regularitySummary: `Core Attic 3rd-declension s-stem adjective (${dcc.citation}), declined via deterministic Attic contraction rules.`,
        defaultAccent: makeDefaultAccent(hw, 'Smyth §292', 'Oxytone -ής/-ές stem contracts to circumflex in oblique cases (Smyth §292).'),
        dialectScope: 'Attic / Koine',
        attestation: 'attic-prose',
        sources,
        nuances: [`DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`],
        provenance,
      };
      return {
        schemaVersion: '1.2.0',
        operation: 'decline',
        query: rawQuery,
        dialectMode,
        quantityMode,
        lemma,
        tables: built.tables.map((t) => adaptTableForDialect(t, dialectMode)),
        comparisonForms: built.comparisonForms,
      };
    }

    if (dcc.dccClass.includes('-ύς') || bare.endsWith('υσ')) {
      const built = buildThirdAdjUsTables(hw);
      const lemma: LemmaRecord = {
        id: `dcc-adj-${dcc.rank}-${bare}`,
        headword: hw,
        partOfSpeech: 'adjective',
        gloss: dcc.gloss,
        inflectionClass: '3rd-Declension Adjective (-ύς, -εῖα, -ύ · DCC Core)',
        phenomenaTags: ['DCC Core', 'Accent Rules'],
        isIrregular: false,
        regularitySummary: `Core Attic -ύς, -εῖα, -ύ adjective (${dcc.citation}).`,
        defaultAccent: makeDefaultAccent(hw, 'Smyth §297', 'Oxytone masc./neut. -ύς/-ύ with properispomenon feminine -εῖα (Smyth §297).'),
        dialectScope: 'Attic / Koine',
        attestation: 'attic-prose',
        sources,
        nuances: [`DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`],
        provenance,
      };
      return {
        schemaVersion: '1.2.0',
        operation: 'decline',
        query: rawQuery,
        dialectMode,
        quantityMode,
        lemma,
        tables: built.tables.map((t) => adaptTableForDialect(t, dialectMode)),
        comparisonForms: built.comparisonForms,
      };
    }

    if (dcc.dccClass.includes('-ων, -ον') || bare.endsWith('ων')) {
      const built = buildThirdAdjOnTables(hw);
      const lemma: LemmaRecord = {
        id: `dcc-adj-${dcc.rank}-${bare}`,
        headword: hw,
        partOfSpeech: 'adjective',
        gloss: dcc.gloss,
        inflectionClass: '3rd-Declension Nasal-Stem Adjective (-ων, -ον · DCC Core)',
        phenomenaTags: ['DCC Core', 'Accent Rules'],
        isIrregular: false,
        regularitySummary: `Core Attic two-termination -ων, -ον adjective (${dcc.citation}).`,
        defaultAccent: makeDefaultAccent(hw, 'Smyth §293', 'Persistent/recessive accent in -ων/-ον adjectives (Smyth §293).'),
        dialectScope: 'Attic / Koine',
        attestation: 'attic-prose',
        sources,
        nuances: [`DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`],
        provenance,
      };
      return {
        schemaVersion: '1.2.0',
        operation: 'decline',
        query: rawQuery,
        dialectMode,
        quantityMode,
        lemma,
        tables: built.tables.map((t) => adaptTableForDialect(t, dialectMode)),
        comparisonForms: built.comparisonForms,
      };
    }

    // 1st/2nd declension adjective (-ος, -η/-ᾱ, -ον or two-ending -ος, -ον)
    if (bare.endsWith('οσ')) {
      const stemRaw = hw.slice(0, -2);
      const mTable = buildSecondDeclTable(hw, stemRaw, 'Masc', 'Masculine (-ος)');
      const nTable = buildSecondDeclTable(hw, stemRaw, 'Neut', 'Neuter (-ον)');
      const isTwoEnding = !dcc.feminine && Boolean(dcc.neuter);
      const tables: DeclensionTable[] = [];
      if (isTwoEnding) {
        tables.push({ ...mTable, label: 'Masculine & Feminine (-ος, 2-ending)' }, nTable);
      } else {
        const femSubtype = dcc.feminine
          ? stripDiacritics(dcc.feminine).endsWith('α') ? 'fem-alpha-pure' : 'fem-eta'
          : takesPureAlpha(stemRaw) ? 'fem-alpha-pure' : 'fem-eta';
        const femHead = dcc.feminine ?? (stripAccentOnly(stemRaw) + (femSubtype === 'fem-alpha-pure' ? 'α' : 'η'));
        const fTable = buildFirstDeclTable(
          classifyAccentPosition(hw) === 'oxytone' ? applyAccentToSyllable(femHead, 0, 'acute') : hw,
          stemRaw,
          femSubtype,
          femSubtype === 'fem-alpha-pure' ? 'Feminine (-ᾱ, pure)' : 'Feminine (-η)',
          classifyAccentPosition(hw) !== 'oxytone',
        );
        tables.push(mTable, fTable, nTable);
      }

      const genPlMasc = mTable.rows[1].plural?.form ?? (stripAccentOnly(stemRaw) + 'ων');
      const comparisonForms = buildRegularAdjComparison(hw, stemRaw, genPlMasc);

      const lemma: LemmaRecord = {
        id: `dcc-adj-${dcc.rank}-${bare}`,
        headword: hw,
        partOfSpeech: 'adjective',
        gloss: dcc.gloss,
        inflectionClass: isTwoEnding
          ? '1st/2nd-Declension Two-Ending Adjective (-ος, -ον · DCC Core)'
          : '1st/2nd-Declension Adjective (-ος, -η/-ᾱ, -ον · DCC Core)',
        phenomenaTags: ['DCC Core', 'Accent Rules'],
        isIrregular: false,
        regularitySummary: `Core Attic 1st/2nd-declension adjective (${dcc.citation}) with rhythmic comparative/superlative and -ως adverb.`,
        defaultAccent: makeDefaultAccent(hw, 'Smyth §287', 'Persistent accent; feminine of barytone adjectives follows masculine accent in Gen. Pl. (Smyth §214a, §287).'),
        dialectScope: 'Attic / Koine',
        attestation: 'attic-prose',
        sources,
        nuances: [`DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`],
        provenance,
      };
      return {
        schemaVersion: '1.2.0',
        operation: 'decline',
        query: rawQuery,
        dialectMode,
        quantityMode,
        lemma,
        tables: tables.map((t) => adaptTableForDialect(t, dialectMode)),
        comparisonForms: {
          comparative: comparisonForms?.comparative ? promoteCellForDialect(comparisonForms.comparative, dialectMode) : undefined,
          superlative: comparisonForms?.superlative ? promoteCellForDialect(comparisonForms.superlative, dialectMode) : undefined,
          adverb: comparisonForms?.adverb ? promoteCellForDialect(comparisonForms.adverb, dialectMode) : undefined,
        },
      };
    }
  }

  // 2. Nouns
  if (dcc.pos === 'noun') {
    const gender: 'Masc' | 'Fem' | 'Neut' =
      dcc.gender === 'Neut' ? 'Neut' : dcc.gender === 'Fem' ? 'Fem' : 'Masc';

    let table: DeclensionTable | null = null;
    let inflectionClass = `${dcc.dccClass} (DCC Core)`;
    let smythRef = 'Smyth §231';

    if (dcc.dccClass.includes('2nd declension') && (bare.endsWith('οσ') || bare.endsWith('ον'))) {
      const stemRaw = hw.slice(0, -2);
      table = buildSecondDeclTable(hw, stemRaw, gender, `2nd-Declension ${gender === 'Neut' ? 'Neuter' : gender === 'Fem' ? 'Feminine' : 'Masculine'} Paradigm`);
      smythRef = 'Smyth §231';
    } else if (dcc.dccClass.includes('1st declension')) {
      if (bare.endsWith('ησ')) {
        table = buildFirstDeclTable(hw, hw.slice(0, -2), 'masc-es', '1st-Declension Masculine (-ης) Paradigm');
        smythRef = 'Smyth §222';
      } else if (bare.endsWith('ασ')) {
        table = buildFirstDeclTable(hw, hw.slice(0, -2), 'masc-as', '1st-Declension Masculine (-ᾱς) Paradigm');
        smythRef = 'Smyth §222';
      } else if (bare.endsWith('η')) {
        table = buildFirstDeclTable(hw, hw.slice(0, -1), 'fem-eta', '1st-Declension Feminine (-η) Paradigm');
        smythRef = 'Smyth §216';
      } else if (bare.endsWith('α')) {
        const stemRaw = hw.slice(0, -1);
        const genEndsInAs = dcc.genitive ? stripDiacritics(dcc.genitive).endsWith('ασ') : takesPureAlpha(stemRaw);
        const sub = genEndsInAs ? 'fem-alpha-pure' : 'fem-alpha-short';
        table = buildFirstDeclTable(hw, stemRaw, sub, sub === 'fem-alpha-pure' ? '1st-Declension Feminine (Pure -ᾱ) Paradigm' : '1st-Declension Feminine (Short -ᾰ) Paradigm');
        smythRef = sub === 'fem-alpha-pure' ? 'Smyth §218' : 'Smyth §219';
      }
    } else if (dcc.dccClass.includes('ι-stem') || (bare.endsWith('ισ') && dcc.genitive && stripDiacritics(dcc.genitive).endsWith('εωσ'))) {
      table = buildThirdIStemTable(hw);
      inflectionClass = '3rd Declension i-Stem (-ις, -εως · DCC Core)';
      smythRef = 'Smyth §268';
    } else if (dcc.dccClass.includes('σ-stem') || (gender === 'Neut' && bare.endsWith('οσ') && dcc.genitive && stripDiacritics(dcc.genitive).endsWith('ουσ'))) {
      table = buildThirdNeuterSStemTable(hw);
      inflectionClass = '3rd Declension Neuter s-Stem (-ος, -ους · DCC Core)';
      smythRef = 'Smyth §264';
    } else if (dcc.dccClass.includes('-εύς') || bare.endsWith('ευσ')) {
      table = buildThirdEusTable(hw);
      inflectionClass = '3rd Declension -εύς, -έως (DCC Core)';
      smythRef = 'Smyth §275';
    } else if (gender === 'Neut' && bare.endsWith('μα') && dcc.genitive && stripDiacritics(dcc.genitive).endsWith('ματοσ')) {
      table = buildThirdNeuterMaTable(hw);
      inflectionClass = '3rd Declension Neuter -μα, -ματος (DCC Core)';
      smythRef = 'Smyth §258';
    } else if (dcc.genitive && stripDiacritics(dcc.genitive).endsWith('οσ')) {
      table = buildThirdConsonantStemTable(hw, dcc.genitive, gender);
      inflectionClass = '3rd Declension Consonant Stem (DCC Core)';
      smythRef = 'Smyth §255';
    }

    if (table) {
      const lemma: LemmaRecord = {
        id: `dcc-noun-${dcc.rank}-${bare}`,
        headword: hw,
        partOfSpeech: 'noun',
        gloss: dcc.gloss,
        gender: dcc.gender ?? gender,
        genitive: dcc.genitive ?? table.rows[1].singular?.form,
        article: dcc.article ?? (gender === 'Neut' ? 'τό' : gender === 'Fem' ? 'ἡ' : 'ὁ'),
        inflectionClass,
        phenomenaTags: ['DCC Core', 'Accent Rules'],
        isIrregular: dcc.dccClass.includes('irregular'),
        regularitySummary: `Core Classical Greek noun from the DCC 500-word corpus (${dcc.citation}), declined via deterministic Attic morphology.`,
        defaultAccent: makeDefaultAccent(hw, smythRef, `Persistent lexical nominal accent (${smythRef}).`),
        dialectScope: 'Attic / Koine',
        attestation: 'attic-prose',
        sources,
        nuances: [`DCC Greek Core Vocabulary (Rank #${dcc.rank} · ${dcc.semanticGroup}): ${dcc.citation}`],
        provenance,
      };
      return {
        schemaVersion: '1.2.0',
        operation: 'decline',
        query: rawQuery,
        dialectMode,
        quantityMode,
        lemma,
        tables: [adaptTableForDialect(table, dialectMode)],
      };
    }
  }

  return null;
}

const ALL_CURATED_NOMINALS = [...CURATED_NOMINALS, ...CURATED_PRONOUNS];

/**
 * Find a curated nominal or pronominal entry by headword, uncontracted form, Koine form, or alias.
 * Uses 4-tier matching so accent/breathing minimal pairs (e.g., τίς vs. τις, ὁ vs. ὅς, οὗ vs. ὅς,
 * αὐτός vs. αὑτοῦ) resolve deterministically before falling back to diacritic-stripped lookup.
 */
export function findCuratedNominal(query: string) {
  const norm = stripQuantityMarks(normalizeGreekInput(query)).trim().normalize('NFC');
  const lower = norm.toLowerCase();
  const bare = stripDiacritics(norm);
  if (!bare) return null;

  // Tier 1: Exact diacritic match on canonical headword
  for (const entry of ALL_CURATED_NOMINALS) {
    if (entry.lemma.headword.toLowerCase().normalize('NFC') === lower) {
      return entry;
    }
  }

  // Tier 2: Exact diacritic match on uncontracted headword, Koine headword, or alias
  for (const entry of ALL_CURATED_NOMINALS) {
    if (
      (entry.lemma.uncontractedHeadword &&
        entry.lemma.uncontractedHeadword.split(' ')[0].toLowerCase().normalize('NFC') === lower) ||
      (entry.lemma.koineHeadword && entry.lemma.koineHeadword.toLowerCase().normalize('NFC') === lower) ||
      entry.aliases.some((a) => a.toLowerCase().normalize('NFC') === lower)
    ) {
      return entry;
    }
  }

  // Tier 3: Diacritic-stripped match on canonical headword
  for (const entry of ALL_CURATED_NOMINALS) {
    if (stripDiacritics(entry.lemma.headword) === bare) {
      return entry;
    }
  }

  // Tier 4: Diacritic-stripped match on uncontracted headword, Koine headword, or alias
  for (const entry of ALL_CURATED_NOMINALS) {
    if (
      (entry.lemma.uncontractedHeadword && stripDiacritics(entry.lemma.uncontractedHeadword.split(' ')[0]) === bare) ||
      (entry.lemma.koineHeadword && stripDiacritics(entry.lemma.koineHeadword) === bare) ||
      entry.aliases.some((a) => stripDiacritics(a) === bare)
    ) {
      return entry;
    }
  }
  return null;
}

/** Expanded deterministic regular decliner for unlisted regular 1st, 2nd, and productive 3rd-declension nominals. */
function declineByRules(
  normalized: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): DeclensionResponse | null {
  const bare = stripDiacritics(normalized);
  if (bare.length < 3) return null;

  const wrap = (
    idPrefix: string,
    pos: PartOfSpeech,
    gender: string,
    article: string | undefined,
    inflectionClass: string,
    smythRef: string,
    tables: DeclensionTable[],
    comparisonForms?: DeclensionResponse['comparisonForms'],
  ): DeclensionResponse => ({
    schemaVersion: '1.2.0',
    operation: 'decline',
    query: normalized,
    dialectMode,
    quantityMode,
    lemma: {
      id: `rule-${idPrefix}-${bare}`,
      headword: normalized,
      partOfSpeech: pos,
      gloss: `regular ${inflectionClass.toLowerCase()} (algorithmically declined)`,
      gender,
      genitive: tables[0]?.rows[1]?.singular?.form,
      article,
      inflectionClass: `${inflectionClass} (deterministic rule generation)`,
      phenomenaTags: ['Accent Rules'],
      isIrregular: false,
      regularitySummary: `Declined algorithmically via Attic ${inflectionClass} rules; verify lexical gender and nuances against LSJ if rare.`,
      defaultAccent: makeDefaultAccent(normalized, smythRef, `Persistent nominal accent (${smythRef}).`),
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      sources: [{ authority: 'Smyth', citation: smythRef, note: `Regular ${inflectionClass} paradigm.` }],
      nuances: ['Generated by deterministic Attic rule engine; inspect LSJ or enable AI fallback for rare irregular stems.'],
      provenance: 'deterministic-rules',
    },
    tables: tables.map((t) => adaptTableForDialect(t, dialectMode)),
    comparisonForms,
  });

  // 1. Productive 3rd-declension neuter -μα (-ματος): ποίημα, γράμμα, δόγμα, σύστημα
  if (bare.endsWith('μα') && bare.length >= 4) {
    return wrap('3rd-ma', 'noun', 'Neut', 'τό', '3rd Declension Neuter -μα, -ματος', 'Smyth §258', [buildThirdNeuterMaTable(normalized)]);
  }

  // 2. Productive 3rd-declension feminine -σις / -ξις / -ψις (-εως): κρίσις, τάξις, πρᾶξις, ἀνάγνωσις
  if ((bare.endsWith('σισ') || bare.endsWith('ξισ') || bare.endsWith('ψισ')) && bare.length >= 4) {
    return wrap('3rd-sis', 'noun', 'Fem', 'ἡ', '3rd Declension i-Stem (-σις, -σεως)', 'Smyth §268', [buildThirdIStemTable(normalized)]);
  }

  // 3. Productive 3rd-declension masculine -εύς (-έως): ἱερεύς, ἱππεύς, γραμματεύς
  if (bare.endsWith('ευσ') && bare.length >= 4) {
    return wrap('3rd-eus', 'noun', 'Masc', 'ὁ', '3rd Declension -εύς, -έως', 'Smyth §275', [buildThirdEusTable(normalized)]);
  }

  // 4. 3rd-declension -ύς adjective (oxytone -ύς, e.g., γλυκύς, βαθύς, εὐρύς)
  if (bare.endsWith('υσ') && classifyAccentPosition(normalized) === 'oxytone' && bare.length >= 4) {
    const built = buildThirdAdjUsTables(normalized);
    return wrap('adj-us', 'adjective', 'Masc/Fem/Neut', undefined, '3rd-Declension Adjective (-ύς, -εῖα, -ύ)', 'Smyth §297', built.tables, built.comparisonForms);
  }

  // 5. 1st-declension masculine agent/noun -της / -ης / -ας (e.g., πολίτης, μαθητής, στρατιώτης, νεανίας)
  if (bare.endsWith('τησ') && bare.length >= 4) {
    return wrap('1st-masc-tes', 'noun', 'Masc', 'ὁ', '1st Declension Masculine (-της)', 'Smyth §222', [buildFirstDeclTable(normalized, normalized.slice(0, -2), 'masc-es', '1st-Declension Masculine (-ης) Paradigm')]);
  }
  if (bare.endsWith('ιασ') && bare.length >= 4) {
    return wrap('1st-masc-as', 'noun', 'Masc', 'ὁ', '1st Declension Masculine (-ᾱς)', 'Smyth §222', [buildFirstDeclTable(normalized, normalized.slice(0, -2), 'masc-as', '1st-Declension Masculine (-ᾱς) Paradigm')]);
  }

  // 6. 3rd-declension s-stem adjective oxytone -ής (-ές) (e.g., σαφής, εὐγενής, ἀσφαλής)
  if (bare.endsWith('ησ') && classifyAccentPosition(normalized) === 'oxytone' && bare.length >= 4) {
    const built = buildThirdAdjEsTables(normalized);
    return wrap('adj-es', 'adjective', 'Masc/Fem/Neut', undefined, '3rd-Declension s-Stem Adjective (-ής, -ές)', 'Smyth §292', built.tables, built.comparisonForms);
  }

  // 7. Regular 2nd-declension neuter (-ον): δῶρον, βιβλίον, σημεῖον, θέατρον
  if (bare.endsWith('ον') && bare.length >= 4) {
    const stemRaw = normalized.slice(0, -2);
    return wrap('2nd-neut', 'noun', 'Neut', 'τό', '2nd Declension Neuter (-ον)', 'Smyth §231', [buildSecondDeclTable(normalized, stemRaw, 'Neut', '2nd-Declension Neuter Paradigm')]);
  }

  // 8. Regular 2nd-declension masculine (-ος)
  if (bare.endsWith('οσ')) {
    const stemRaw = normalized.slice(0, -2);
    return wrap('2nd-masc', 'noun', 'Masc', 'ὁ', '2nd Declension (o-stem)', 'Smyth §231', [buildSecondDeclTable(normalized, stemRaw, 'Masc', '2nd-Declension Paradigm')]);
  }

  // 9. Regular 1st-declension feminine (-η)
  if (bare.endsWith('η')) {
    const stemRaw = normalized.slice(0, -1);
    return wrap('1st-fem-eta', 'noun', 'Fem', 'ἡ', '1st Declension Feminine (-η)', 'Smyth §216', [buildFirstDeclTable(normalized, stemRaw, 'fem-eta', '1st-Declension Feminine (-η) Paradigm')]);
  }

  // 10. Regular 1st-declension feminine (-α): pure -ᾱ after ε/ι/ρ vs impure short -ᾰ
  if (bare.endsWith('α')) {
    const stemRaw = normalized.slice(0, -1);
    const pure = takesPureAlpha(stemRaw);
    const sub = pure ? 'fem-alpha-pure' : 'fem-alpha-short';
    return wrap(
      pure ? '1st-fem-pure-a' : '1st-fem-short-a',
      'noun',
      'Fem',
      'ἡ',
      pure ? '1st Declension Feminine (Pure -ᾱ after ε/ι/ρ)' : '1st Declension Feminine (Impure Short -ᾰ)',
      pure ? 'Smyth §218' : 'Smyth §219',
      [buildFirstDeclTable(normalized, stemRaw, sub, pure ? '1st-Declension Feminine (Pure -ᾱ) Paradigm' : '1st-Declension Feminine (Short -ᾰ) Paradigm')],
    );
  }

  return null;
}

/** Main deterministic decliner entry point. Returns null if unlisted and not covered by regular rules. */
export function declineDeterministic(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
): DeclensionResponse | null {
  const effectiveQuantity: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const normalized = stripQuantityMarks(normalizeGreekInput(rawQuery));
  if (!normalized) return null;

  // 1. Hand-curated philological lexicon (highest authority)
  const curated = findCuratedNominal(normalized);
  if (curated) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'decline',
      query: rawQuery,
      dialectMode,
      quantityMode: effectiveQuantity,
      lemma: curated.lemma,
      tables: curated.tables.map((t) => adaptTableForDialect(t, dialectMode)),
      comparisonForms: curated.comparisonForms
        ? {
            comparative: curated.comparisonForms.comparative
              ? promoteCellForDialect(curated.comparisonForms.comparative, dialectMode)
              : undefined,
            superlative: curated.comparisonForms.superlative
              ? promoteCellForDialect(curated.comparisonForms.superlative, dialectMode)
              : undefined,
            adverb: curated.comparisonForms.adverb
              ? promoteCellForDialect(curated.comparisonForms.adverb, dialectMode)
              : undefined,
          }
        : undefined,
    });
  }

  // 2. Dickinson College Commentaries (DCC) 517-lemma Greek Core Vocabulary (CC BY-SA 3.0)
  const dcc = findDccNominal(normalized);
  if (dcc) {
    const dccResp = declineDccEntry(dcc, rawQuery, dialectMode, effectiveQuantity);
    if (dccResp) return deepNormalizeCombiningQuantities(dccResp);
  }

  // 3. Expanded deterministic Attic rule engine for unlisted regular nominals
  const ruleResp = declineByRules(normalized, dialectMode, effectiveQuantity);
  return ruleResp ? deepNormalizeCombiningQuantities(ruleResp) : null;
}
