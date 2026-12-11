/**
 * Grammatikē Server-Side Open-Corpus Paradigm Synthesizer & Lightweight Stem Lemmatizer.
 *
 * Resolution precedence:
 *  1. Hand-Curated Lexicon + Approved Firestore Curator Overrides (`curated-lexicon`)
 *  2. Server-Only SQLite Open-Corpus Lexicon (`open-corpus`: full/partial/indeclinable/gloss-only)
 *     - Forward: 39-template nominal decliner + stem/compound-aware verbal conjugator
 *     - Reverse (Option 1): Morpheus `irregular_forms` + stem-class-validated ending/augment/preverb analyzer
 *  3. Deterministic Algorithmic Fallback (`deterministic-rules`)
 *  4. Opt-In Gemini AI Fallback (`ai-assisted`, strictly off by default in server.ts)
 */

import type {
  ConjugationResponse,
  DeclensionResponse,
  DeclensionTable,
  DefaultAccentProfile,
  DialectMode,
  ExcerptAnalysisResponse,
  InflectedFormCell,
  LemmaRecord,
  LemmatizationCandidate,
  LemmatizationResponse,
  LexiconCompleteness,
  LexiconIndexItem,
  LookupEntry,
  LookupResponse,
  PartOfSpeech,
  PrincipalPartEntry,
  ProvenanceSource,
  QuantityMode,
  SourceCitation,
} from '../src/engine/types.ts';
import { declineDeterministic } from '../src/engine/decliner.ts';
import { conjugateDeterministic, conjugateFromCuratedEntry } from '../src/engine/conjugator.ts';
import { lemmatizeDeterministic } from '../src/engine/lemmatizer.ts';
import { analyzeExcerptDeterministic } from '../src/engine/excerptAnalyzer.ts';
import { getLexiconIndex } from '../src/engine/lexiconIndex.ts';
import { CURATED_VERBS, type CuratedVerbEntry, type VerbConjugationType } from '../src/engine/lexiconVerbs.ts';
import {
  ATTIC_PREVERB_SPECS,
  applyCompoundSafeRecessiveAccent,
  composeCompoundVerbEntry,
  deriveRegularVerbStems,
  findPreverbSplits,
} from '../src/engine/verbRules.ts';
import {
  applyAccentToSyllable,
  applyRecessiveAccent,
  classifyAccentPosition,
  deepNormalizeCombiningQuantities,
  extractSyllables,
  isUltimaLongForAccent,
  normalizeGreekInput,
  stripDiacritics,
  stripQuantityMarks,
  toCombiningVowelLengths,
} from '../src/engine/greekUnicode.ts';
import { applyPanKoineOrthography, KOINE_ISOCHRONY_STANDARD_NOTE } from '../src/engine/phonology.ts';
import {
  sqliteLexicon,
  type SqliteLemmaRow,
  type SqliteNominalSpecRow,
  type SqliteVerbStemRow,
} from './lexiconStore.ts';
import { overrideCache, type CachedLexiconOverride } from './overrideCache.ts';

// ============================================================================
// Shared Source Attribution & Helpers
// ============================================================================

function formatCorpusSources(sourceFlags: string): { labels: string[]; citations: SourceCitation[] } {
  const flags = new Set(sourceFlags.split(',').map((s) => s.trim()).filter(Boolean));
  const labels: string[] = [];
  const citations: SourceCitation[] = [];

  if (flags.has('lsj-morpheus')) {
    labels.push('LSJ (via Morpheus)');
    citations.push({
      authority: 'LSJ (via Morpheus)',
      citation: 'Liddell, Scott & Jones headword & stem class via Perseus Morpheus (CC BY-SA 3.0 US)',
      note: 'Headword and paradigm stem attested in LSJ stemlib; English gloss not separately imported.',
    });
  }
  if (flags.has('morpheus')) {
    labels.push('Perseus Morpheus');
    citations.push({
      authority: 'Perseus Morpheus',
      citation: 'Greek stemlib / irreg (PerseusDL, CC BY-SA 3.0 US)',
      note: 'Morphological stem classification & attested tense/irregular stems.',
    });
  }
  if (flags.has('ml')) {
    labels.push('Middle Liddell');
    citations.push({
      authority: 'Middle Liddell',
      citation: 'Liddell & Scott, Intermediate Greek-English Lexicon (PerseusDL, CC BY-SA 3.0 US)',
      note: 'Classical Greek headword and English gloss.',
    });
  }
  if (flags.has('morphgnt')) {
    labels.push('MorphGNT');
    citations.push({
      authority: 'MorphGNT',
      citation: 'morphological-lexicon (CC BY-SA / MIT)',
      note: 'Koine / New Testament lexical classification & citation metadata.',
    });
  }
  if (flags.has('abbott-smith')) {
    labels.push('Abbott-Smith');
    citations.push({
      authority: 'Abbott-Smith',
      citation: 'Manual Greek Lexicon of the New Testament (Public Domain / CC0)',
      note: 'Hellenistic / Koine English gloss and NT attestation.',
    });
  }

  if (citations.length === 0) {
    labels.push('Open Corpus');
    citations.push({ authority: 'Open Corpus', citation: 'Grammatikē SQLite open-corpus lexicon' });
  }
  return { labels, citations };
}

function selectGlossForDialect(row: SqliteLemmaRow, dialectMode: DialectMode): string {
  const direct =
    dialectMode === 'koine'
      ? row.gloss_koine || row.gloss_classical
      : row.gloss_classical || row.gloss_koine;
  if (direct) return direct;
  const meta = parseMeta(row);
  const tag =
    typeof meta.semanticTag === 'string'
      ? meta.semanticTag
      : typeof meta.subPosLabel === 'string'
        ? meta.subPosLabel
        : null;
  if (tag) {
    return `${tag} — attested in LSJ via Perseus Morpheus (English gloss not imported)`;
  }
  return `Attested in LSJ via Perseus Morpheus (${row.inflection_class}; English gloss not imported)`;
}

function stripAccentOnly(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0342]/g, '').normalize('NFC');
}

function parseMeta(row: SqliteLemmaRow): Record<string, unknown> {
  if (!row.metadata_json) return {};
  try {
    return JSON.parse(row.metadata_json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

// ============================================================================
// Expanded 39-Template Nominal Paradigm Synthesizer
// ============================================================================

function placeNominalAccent(
  unaccWord: string,
  accentProfile: string,
  opts?: {
    forceUltimaLong?: boolean;
    forceUltimaShort?: boolean;
    forceCircumflexUltima?: boolean;
    forceQuantitativeMetathesis?: boolean;
    isGenOrDat?: boolean;
  },
): { form: string; rule: string; smythRef: string; isIrregularAccent: boolean } {
  const syls = extractSyllables(unaccWord);
  if (syls.length === 0) {
    return { form: unaccWord, rule: 'Unaccented', smythRef: 'Smyth §205', isIrregularAccent: false };
  }

  if (opts?.forceCircumflexUltima) {
    return {
      form: applyAccentToSyllable(unaccWord, 0, 'circumflex'),
      rule: 'Perispomenon ultima required by contraction or 1st-declension genitive plural (-ῶν).',
      smythRef: 'Smyth §214, §206',
      isIrregularAccent: false,
    };
  }

  if (opts?.forceQuantitativeMetathesis && syls.length >= 3) {
    return {
      form: applyAccentToSyllable(unaccWord, 2, 'acute'),
      rule: 'Proparoxytone retained before -εως/-εων despite long ω (Attic quantitative metathesis exception).',
      smythRef: 'Smyth §163a, §268',
      isIrregularAccent: true,
    };
  }

  const ultimaLong = isUltimaLongForAccent(unaccWord, {
    forceUltimaLong: opts?.forceUltimaLong,
    forceUltimaShort: opts?.forceUltimaShort,
  });

  if (accentProfile === 'persistent-ultima') {
    if (opts?.isGenOrDat && ultimaLong) {
      return {
        form: applyAccentToSyllable(unaccWord, 0, 'circumflex'),
        rule: 'Oxytone stem takes circumflex on long ultima in Genitive and Dative (Smyth §206).',
        smythRef: 'Smyth §206',
        isIrregularAccent: false,
      };
    }
    return {
      form: applyAccentToSyllable(unaccWord, 0, 'acute'),
      rule: 'Persistent accent on the ultima (oxytone).',
      smythRef: 'Smyth §205',
      isIrregularAccent: false,
    };
  }

  if (accentProfile === 'persistent-antepenult' && syls.length >= 3) {
    if (ultimaLong) {
      return {
        form: applyAccentToSyllable(unaccWord, 1, 'acute'),
        rule: 'Persistent antepenult accent shifts to penult because the ultima is long (three-syllable law).',
        smythRef: 'Smyth §163, §205',
        isIrregularAccent: false,
      };
    }
    return {
      form: applyAccentToSyllable(unaccWord, 2, 'acute'),
      rule: 'Persistent accent stays on the antepenult because the ultima is short.',
      smythRef: 'Smyth §205',
      isIrregularAccent: false,
    };
  }

  // Persistent penult (or disyllabic word)
  if (syls.length >= 2) {
    const penult = syls[syls.length - 2];
    const penultLong = penult.isLongByNature || penult.isDiphthong;
    if (penultLong && !ultimaLong) {
      return {
        form: applyAccentToSyllable(unaccWord, 1, 'circumflex'),
        rule: 'Persistent penult accent takes circumflex when long penult precedes short ultima (sōtēra law).',
        smythRef: 'Smyth §167, §205',
        isIrregularAccent: false,
      };
    }
    return {
      form: applyAccentToSyllable(unaccWord, 1, 'acute'),
      rule: 'Persistent accent remains acute on the penult.',
      smythRef: 'Smyth §205',
      isIrregularAccent: false,
    };
  }

  return {
    form: applyAccentToSyllable(unaccWord, 0, 'acute'),
    rule: 'Monosyllabic nominal form.',
    smythRef: 'Smyth §205',
    isIrregularAccent: false,
  };
}

function makeNomCell(
  unaccStem: string,
  ending: string,
  accentProfile: string,
  features: { case: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc'; number: 'Sg' | 'Du' | 'Pl'; gender: 'Masc' | 'Fem' | 'Neut' },
  dialectMode: DialectMode,
  opts?: {
    overrideForm?: string;
    forceUltimaLong?: boolean;
    forceUltimaShort?: boolean;
    forceCircumflexUltima?: boolean;
    forceQuantitativeMetathesis?: boolean;
  },
): InflectedFormCell {
  const isGenOrDat = features.case === 'Gen' || features.case === 'Dat';
  const rawJoined = (opts?.overrideForm ? stripAccentOnly(opts.overrideForm) : `${unaccStem}${ending}`)
    .replace(/ς(?=[\u0370-\u03ff\u1f00-\u1fff])/g, 'σ');
  const placed = placeNominalAccent(rawJoined, accentProfile, {
    ...opts,
    isGenOrDat,
  });

  let surface = placed.form;
  const notes: string[] = [];
  if (dialectMode === 'koine') {
    const pan = applyPanKoineOrthography(surface);
    surface = pan.form;
    notes.push(...pan.shifts);
  }

  return {
    form: surface,
    isIrregular: false,
    accentAnalysis: {
      positionType: classifyAccentPosition(surface),
      status: placed.isIrregularAccent ? 'irregular-exception' : 'default-regular',
      isIrregularAccent: placed.isIrregularAccent,
      ruleApplied: placed.rule,
      koineIsochronyNote: dialectMode === 'koine' ? KOINE_ISOCHRONY_STANDARD_NOTE : undefined,
      smythRef: placed.smythRef,
    },
    features,
    attestation: dialectMode === 'koine' ? 'attic-prose' : 'attic-prose',
    isHypothetical: false,
    isPoeticOnly: false,
    dialect: dialectMode === 'koine' ? 'Koine' : 'Attic',
    notes: notes.length > 0 ? notes : undefined,
  };
}

interface CaseEndingsSpec {
  sg: [string, string, string, string, string]; // Nom, Gen, Dat, Acc, Voc
  du: [string, string]; // NAV, GD
  pl: [string, string, string, string, string];
  flags?: {
    nomSgShort?: boolean;
    accSgShort?: boolean;
    vocSgShort?: boolean;
    nomPlShort?: boolean;
    genPlCircumflex?: boolean;
    allGenDatCircumflex?: boolean;
    metathesisGen?: boolean;
    nomSgOverride?: string;
    vocSgOverride?: string;
    datPlOverride?: string;
  };
}

function buildSingleGenderTable(
  label: string,
  gender: 'Masc' | 'Fem' | 'Neut',
  stem: string,
  accentProfile: string,
  endings: CaseEndingsSpec,
  dialectMode: DialectMode,
): DeclensionTable {
  const cases: ('Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc')[] = ['Nom', 'Gen', 'Dat', 'Acc', 'Voc'];
  const f = endings.flags ?? {};

  const rows = cases.map((c, idx) => {
    const sgOverride = idx === 0 ? f.nomSgOverride : idx === 4 ? f.vocSgOverride : undefined;
    const plOverride = idx === 2 ? f.datPlOverride : undefined;

    const sgForceShort =
      (idx === 0 && f.nomSgShort) || (idx === 3 && f.accSgShort) || (idx === 4 && f.vocSgShort);
    const sgMetathesis = idx === 1 && f.metathesisGen;
    const plMetathesis = idx === 1 && f.metathesisGen;

    const singular = makeNomCell(
      stem,
      endings.sg[idx],
      accentProfile,
      { case: c, number: 'Sg', gender },
      dialectMode,
      {
        overrideForm: sgOverride,
        forceUltimaShort: sgForceShort,
        forceQuantitativeMetathesis: sgMetathesis,
        forceCircumflexUltima: f.allGenDatCircumflex && (idx === 1 || idx === 2),
      },
    );

    const dual =
      dialectMode === 'attic'
        ? makeNomCell(
            stem,
            idx === 1 || idx === 2 ? endings.du[1] : endings.du[0],
            accentProfile,
            { case: c, number: 'Du', gender },
            dialectMode,
            { forceCircumflexUltima: f.allGenDatCircumflex && (idx === 1 || idx === 2) },
          )
        : undefined;

    const plural = makeNomCell(
      stem,
      endings.pl[idx],
      accentProfile,
      { case: c, number: 'Pl', gender },
      dialectMode,
      {
        overrideForm: plOverride,
        forceUltimaShort: (idx === 0 || idx === 4) && f.nomPlShort,
        forceCircumflexUltima: (idx === 1 && f.genPlCircumflex) || (f.allGenDatCircumflex && (idx === 1 || idx === 2)),
        forceQuantitativeMetathesis: plMetathesis,
      },
    );

    return { case: c, singular, dual, plural };
  });

  return {
    label,
    gender,
    koineCategoryNote:
      dialectMode === 'koine'
        ? 'Broad Hellenistic Koine mode: Dual number omitted as obsolete in living Koine prose; vowel-quantity marks hidden by default.'
        : undefined,
    rows,
  };
}

function getNominalEndingsForTemplate(
  template: string,
  headword: string,
  stem: string,
): { gender: 'Masc' | 'Fem' | 'Neut'; endings: CaseEndingsSpec }[] | null {
  const unaccHead = stripAccentOnly(headword);
  switch (template) {
    case 'decl1_eta':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['η', 'ης', 'ῃ', 'ην', 'η'],
          du: ['α', 'αιν'],
          pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
          flags: { genPlCircumflex: true },
        },
      }];
    case 'decl1_alpha_pure':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['α', 'ας', 'ᾳ', 'αν', 'α'],
          du: ['α', 'αιν'],
          pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
          flags: { genPlCircumflex: true },
        },
      }];
    case 'decl1_alpha_impure':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['α', 'ης', 'ῃ', 'αν', 'α'],
          du: ['α', 'αιν'],
          pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, genPlCircumflex: true },
        },
      }];
    case 'decl1_masc_hs':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ης', 'ου', 'ῃ', 'ην', 'α'],
          du: ['α', 'αιν'],
          pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
          flags: { vocSgShort: true, genPlCircumflex: true },
        },
      }];
    case 'decl1_masc_as':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ας', 'ου', 'ᾳ', 'αν', 'α'],
          du: ['α', 'αιν'],
          pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
          flags: { genPlCircumflex: true },
        },
      }];
    case 'decl2_os':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ος', 'ου', 'ῳ', 'ον', 'ε'],
          du: ['ω', 'οιν'],
          pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true },
        },
      }];
    case 'decl2_on':
      return [{
        gender: 'Neut',
        endings: {
          sg: ['ον', 'ου', 'ῳ', 'ον', 'ον'],
          du: ['ω', 'οιν'],
          pl: ['α', 'ων', 'οις', 'α', 'α'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
        },
      }];
    case 'decl2_attic':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ως', 'ω', 'ῳ', 'ων', 'ως'],
          du: ['ω', 'ῳν'],
          pl: ['ῳ', 'ων', 'ῳς', 'ως', 'ῳ'],
        },
      }];
    case 'decl2_contract_ous':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ους', 'ου', 'ῳ', 'ουν', 'ου'],
          du: ['ω', 'οιν'],
          pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
          flags: { allGenDatCircumflex: true, genPlCircumflex: true },
        },
      }];
    case 'decl3_is_ews':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['ις', 'εως', 'ει', 'ιν', 'ι'],
          du: ['ει', 'εοιν'],
          pl: ['εις', 'εων', 'εσι(ν)', 'εις', 'εις'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, metathesisGen: true },
        },
      }];
    case 'decl3_eus_ews':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ευς', 'εως', 'ει', 'εα', 'ευ'],
          du: ['η', 'εοιν'],
          pl: ['εις', 'εων', 'ευσι(ν)', 'εας', 'εις'],
          flags: { allGenDatCircumflex: false },
        },
      }];
    case 'decl3_ma_matos':
      return [{
        gender: 'Neut',
        endings: {
          sg: ['μα', 'ματος', 'ματι', 'μα', 'μα'],
          du: ['ματε', 'ματοιν'],
          pl: ['ματα', 'ματων', 'μασι(ν)', 'ματα', 'ματα'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
        },
      }];
    case 'decl3_os_eos':
      return [{
        gender: 'Neut',
        endings: {
          sg: ['ος', 'ους', 'ει', 'ος', 'ος'],
          du: ['ει', 'οιν'],
          pl: ['η', 'ων', 'εσι(ν)', 'η', 'η'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, genPlCircumflex: true },
        },
      }];
    case 'decl3_hs_eos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ης', 'ους', 'ει', 'η', 'ες'],
          du: ['ει', 'οιν'],
          pl: ['εις', 'ων', 'εσι(ν)', 'εις', 'εις'],
          flags: { vocSgShort: true, genPlCircumflex: true },
        },
      }];
    case 'decl3_is_idos':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['ις', 'ιδος', 'ιδι', 'ιδα', 'ι'],
          du: ['ιδε', 'ιδοιν'],
          pl: ['ιδες', 'ιδων', 'ισι(ν)', 'ιδας', 'ιδες'],
          flags: { nomSgShort: true, vocSgShort: true },
        },
      }];
    case 'decl3_wn_onos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ων', 'ονος', 'ονι', 'ονα', 'ον'],
          du: ['ονε', 'ονοιν'],
          pl: ['ονες', 'ονων', 'οσι(ν)', 'ονας', 'ονες'],
          flags: { vocSgShort: true },
        },
      }];
    case 'decl3_wn_ontos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ων', 'οντος', 'οντι', 'οντα', 'ον'],
          du: ['οντε', 'οντοιν'],
          pl: ['οντες', 'οντων', 'ουσι(ν)', 'οντας', 'οντες'],
          flags: { vocSgShort: true },
        },
      }];
    case 'decl3_wr_oros':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ωρ', 'ορος', 'ορι', 'ορα', 'ορ'],
          du: ['ορε', 'οροιν'],
          pl: ['ορες', 'ορων', 'ορσι(ν)', 'ορας', 'ορες'],
          flags: { vocSgShort: true },
        },
      }];
    case 'decl3_hr_eros':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ηρ', 'ερος', 'ερι', 'ερα', 'ερ'],
          du: ['ερε', 'εροιν'],
          pl: ['ερες', 'ερων', 'ερσι(ν)', 'ερας', 'ερες'],
          flags: { vocSgShort: true },
        },
      }];
    case 'decl3_us_uos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['υς', 'υος', 'υι', 'υν', 'υ'],
          du: ['υε', 'υοιν'],
          pl: ['υες', 'υων', 'υσι(ν)', 'υας', 'υες'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true },
        },
      }];
    case 'decl3_c_kos':
    case 'decl3_c_gos':
    case 'decl3_c_xos':
    case 'decl3_c_ktos': {
      const ob = template === 'decl3_c_kos' ? 'κ' : template === 'decl3_c_gos' ? 'γ' : template === 'decl3_c_xos' ? 'χ' : 'κτ';
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ξ', `${ob}ος`, `${ob}ι`, `${ob}α`, 'ξ'],
          du: [`${ob}ε`, `${ob}οιν`],
          pl: [`${ob}ες`, `${ob}ων`, 'ξι(ν)', `${ob}ας`, `${ob}ες`],
        },
      }];
    }
    case 'decl3_y_pos':
    case 'decl3_y_bos': {
      const ob = template === 'decl3_y_pos' ? 'π' : 'β';
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ψ', `${ob}ος`, `${ob}ι`, `${ob}α`, 'ψ'],
          du: [`${ob}ε`, `${ob}οιν`],
          pl: [`${ob}ες`, `${ob}ων`, 'ψι(ν)', `${ob}ας`, `${ob}ες`],
        },
      }];
    }
    case 'decl3_s_tos':
    case 'decl3_s_dos': {
      const ob = template === 'decl3_s_tos' ? 'τ' : 'δ';
      return [{
        gender: 'Fem',
        endings: {
          sg: ['ς', `${ob}ος`, `${ob}ι`, `${ob}α`, 'ς'],
          du: [`${ob}ε`, `${ob}οιν`],
          pl: [`${ob}ες`, `${ob}ων`, 'σι(ν)', `${ob}ας`, `${ob}ες`],
          flags: { nomSgOverride: unaccHead, vocSgOverride: unaccHead },
        },
      }];
    }
    case 'decl3_n_nos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ν', 'νος', 'νι', 'να', 'ν'],
          du: ['νε', 'νοιν'],
          pl: ['νες', 'νων', 'σι(ν)', 'νας', 'νες'],
          flags: { nomSgOverride: unaccHead, vocSgOverride: unaccHead },
        },
      }];
    case 'decl3_r_ros':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ρ', 'ρος', 'ρι', 'ρα', 'ρ'],
          du: ['ρε', 'ροιν'],
          pl: ['ρες', 'ρων', 'ρσι(ν)', 'ρας', 'ρες'],
          flags: { nomSgOverride: unaccHead, vocSgOverride: unaccHead },
        },
      }];
    case 'decl3_w_oos':
      return [{
        gender: 'Fem',
        endings: {
          sg: ['ω', 'ους', 'οι', 'ω', 'οι'],
          du: ['ω', 'οιν'],
          pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
          flags: { allGenDatCircumflex: true },
        },
      }];
    case 'decl3_as_antos':
      return [{
        gender: 'Masc',
        endings: {
          sg: ['ας', 'αντος', 'αντι', 'αντα', 'αν'],
          du: ['αντε', 'αντοιν'],
          pl: ['αντες', 'αντων', 'ασι(ν)', 'αντας', 'αντες'],
        },
      }];
    case 'decl3_as_atos':
      return [{
        gender: 'Neut',
        endings: {
          sg: ['ας', 'ατος', 'ατι', 'ας', 'ας'],
          du: ['ατε', 'ατοιν'],
          pl: ['ατα', 'ατων', 'ασι(ν)', 'ατα', 'ατα'],
          flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
        },
      }];
    // Adjectives
    case 'adj_os_h_on':
    case 'adj_os_a_on': {
      const pure = template === 'adj_os_a_on';
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['ος', 'ου', 'ῳ', 'ον', 'ε'],
            du: ['ω', 'οιν'],
            pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true },
          },
        },
        {
          gender: 'Fem',
          endings: {
            sg: pure ? ['α', 'ας', 'ᾳ', 'αν', 'α'] : ['η', 'ης', 'ῃ', 'ην', 'η'],
            du: ['α', 'αιν'],
            pl: ['αι', 'ων', 'αις', 'ας', 'αι'],
            flags: { genPlCircumflex: false }, // 1st/2nd-decl adj Fem Gen Pl follows Masc accent (Smyth §288)
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['ον', 'ου', 'ῳ', 'ον', 'ον'],
            du: ['ω', 'οιν'],
            pl: ['α', 'ων', 'οις', 'α', 'α'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
          },
        },
      ];
    }
    case 'adj_os_on':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['ος', 'ου', 'ῳ', 'ον', 'ε'],
            du: ['ω', 'οιν'],
            pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['ον', 'ου', 'ῳ', 'ον', 'ον'],
            du: ['ω', 'οιν'],
            pl: ['α', 'ων', 'οις', 'α', 'α'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
          },
        },
      ];
    case 'adj_hs_es':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['ης', 'ους', 'ει', 'η', 'ες'],
            du: ['ει', 'οιν'],
            pl: ['εις', 'ων', 'εσι(ν)', 'εις', 'εις'],
            flags: { vocSgShort: true, genPlCircumflex: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['ες', 'ους', 'ει', 'ες', 'ες'],
            du: ['ει', 'οιν'],
            pl: ['η', 'ων', 'εσι(ν)', 'η', 'η'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, genPlCircumflex: true },
          },
        },
      ];
    case 'adj_us_eia_u':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['υς', 'εος', 'ει', 'υν', 'υ'],
            du: ['εε', 'εοιν'],
            pl: ['εις', 'εων', 'εσι(ν)', 'εις', 'εις'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true },
          },
        },
        {
          gender: 'Fem',
          endings: {
            sg: ['εια', 'ειας', 'ειᾳ', 'ειαν', 'εια'],
            du: ['εια', 'ειαιν'],
            pl: ['ειαι', 'ειων', 'ειαις', 'ειας', 'ειαι'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, genPlCircumflex: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['υ', 'εος', 'ει', 'υ', 'υ'],
            du: ['εε', 'εοιν'],
            pl: ['εα', 'εων', 'εσι(ν)', 'εα', 'εα'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
          },
        },
      ];
    case 'adj_wn_on':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['ων', 'ονος', 'ονι', 'ονα', 'ον'],
            du: ['ονε', 'ονοιν'],
            pl: ['ονες', 'ονων', 'οσι(ν)', 'ονας', 'ονες'],
            flags: { vocSgShort: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['ον', 'ονος', 'ονι', 'ον', 'ον'],
            du: ['ονε', 'ονοιν'],
            pl: ['ονα', 'ονων', 'οσι(ν)', 'ονα', 'ονα'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
          },
        },
      ];
    case 'adj_eis_essa':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['εις', 'εντος', 'εντι', 'εντα', 'εν'],
            du: ['εντε', 'εντοιν'],
            pl: ['εντες', 'εντων', 'εσι(ν)', 'εντας', 'εντες'],
          },
        },
        {
          gender: 'Fem',
          endings: {
            sg: ['εσσα', 'εσσης', 'εσσῃ', 'εσσαν', 'εσσα'],
            du: ['εσσα', 'εσσαιν'],
            pl: ['εσσαι', 'εσσων', 'εσσαις', 'εσσας', 'εσσαι'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, genPlCircumflex: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['εν', 'εντος', 'εντι', 'εν', 'εν'],
            du: ['εντε', 'εντοιν'],
            pl: ['εντα', 'εντων', 'εσι(ν)', 'εντα', 'εντα'],
            flags: { nomSgShort: true, accSgShort: true, vocSgShort: true, nomPlShort: true },
          },
        },
      ];
    case 'adj_oos_oon':
      return [
        {
          gender: 'Masc',
          endings: {
            sg: ['ους', 'ου', 'ῳ', 'ουν', 'ου'],
            du: ['ω', 'οιν'],
            pl: ['οι', 'ων', 'οις', 'ους', 'οι'],
            flags: { allGenDatCircumflex: true, genPlCircumflex: true },
          },
        },
        {
          gender: 'Neut',
          endings: {
            sg: ['ουν', 'ου', 'ῳ', 'ουν', 'ουν'],
            du: ['ω', 'οιν'],
            pl: ['α', 'ων', 'οις', 'α', 'α'],
            flags: { allGenDatCircumflex: true, genPlCircumflex: true },
          },
        },
      ];
    default:
      void stem;
      return null;
  }
}

function buildNominalComparison(stem: string, template: string, dialectMode: DialectMode): DeclensionResponse['comparisonForms'] | undefined {
  if (!['adj_os_h_on', 'adj_os_a_on', 'adj_os_on'].includes(template)) return undefined;
  const syls = extractSyllables(stem);
  const last = syls[syls.length - 1];
  const bareLast = last ? stripDiacritics(last.text) : '';
  const trailingCons = bareLast.match(/[βγδζθκλμνξπρστφχψ]+$/)?.[0] ?? '';
  const heavy = !last || last.isLongByNature || last.isDiphthong || /[ζξψ]/.test(trailingCons) || trailingCons.length >= 2;
  const link = heavy ? 'ο' : 'ω';

  return {
    comparative: makeNomCell(stem, `${link}τερος`, 'persistent-antepenult', { case: 'Nom', number: 'Sg', gender: 'Masc' }, dialectMode, { forceUltimaShort: true }),
    superlative: makeNomCell(stem, `${link}τατος`, 'persistent-antepenult', { case: 'Nom', number: 'Sg', gender: 'Masc' }, dialectMode, { forceUltimaShort: true }),
    adverb: makeNomCell(stem, 'ως', 'persistent-ultima', { case: 'Nom', number: 'Sg', gender: 'Neut' }, dialectMode),
  };
}

function defaultAccentObj(profile: string): DefaultAccentProfile {
  const pos: DefaultAccentProfile['position'] =
    profile === 'persistent-ultima'
      ? 'persistent-ultima'
      : profile === 'persistent-antepenult'
        ? 'persistent-antepenult'
        : 'persistent-penult';
  const label =
    pos === 'persistent-ultima'
      ? 'Persistent on ultima (oxytone)'
      : pos === 'persistent-antepenult'
        ? 'Persistent on antepenult'
        : 'Persistent on penult';
  return {
    position: pos,
    label,
    ruleSummary: `${label}; shifts only as required by the three-syllable law, final-trochee law, or Attic contraction (Smyth §205).`,
    smythRef: 'Smyth §205–207',
  };
}

function selectPreferredNominalSpec(
  row: SqliteLemmaRow,
  specs: SqliteNominalSpecRow[],
): SqliteNominalSpecRow | undefined {
  if (specs.length <= 1) return specs[0];
  const dialectPenaltyRe = /\b(doric|aeolic|ionic|epic|homeric|poetic|boeotian|laconian)\b/i;
  const scored = specs.map((sp) => {
    let score = 0;
    const isDialectal = Boolean(sp.dialect_notes && dialectPenaltyRe.test(sp.dialect_notes));
    if (!isDialectal) score += 100;
    if (sp.bare_stem && row.bare_headword.startsWith(sp.bare_stem)) score += 60;
    score += Math.min(sp.bare_stem.length, 20);
    return { sp, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.sp;
}

function buildDeclensionFromSqlite(
  row: SqliteLemmaRow,
  specs: SqliteNominalSpecRow[],
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): DeclensionResponse {
  const { labels, citations } = formatCorpusSources(row.source_flags);
  const meta = parseMeta(row);
  const gloss = selectGlossForDialect(row, dialectMode);
  const spec = selectPreferredNominalSpec(row, specs);

  const baseLemma: LemmaRecord = {
    id: row.id,
    headword: row.headword,
    macronizedHeadword: typeof meta.macronizedHeadword === 'string' ? meta.macronizedHeadword : undefined,
    partOfSpeech: row.part_of_speech,
    gloss,
    gender: spec?.gender ?? undefined,
    genitive: spec?.genitive ?? undefined,
    inflectionClass: row.inflection_class,
    phenomenaTags: [
      'Open Corpus',
      ...(row.dialect_scope.includes('Koine') ? ['Koine'] : []),
      ...(spec?.is_contract ? ['Contract'] : []),
      ...(row.completeness === 'gloss-only' ? ['Gloss-Only'] : []),
    ],
    isIrregular: false,
    regularitySummary:
      row.completeness === 'indeclinable'
        ? `Indeclinable entry (${labels.join(' · ')}): carries no case/number inflection table.`
        : row.completeness === 'gloss-only' || !spec
          ? `Gloss-only open-corpus entry (${labels.join(' · ')}): English gloss and corpus citation are provided, while full paradigm generation is withheld because unambiguous stem-class metadata is absent. Signed-in curators can promote this lemma into a full paradigm via Firestore override.`
          : `Synthesized deterministically from ${labels.join(' · ')} stem class (${row.inflection_class}).`,
    defaultAccent: defaultAccentObj(spec?.accent_profile ?? 'persistent-penult'),
    dialectScope: row.dialect_scope,
    attestation: row.attestation,
    koineSummary: row.gloss_koine ? `Koine / NT gloss (${labels.filter((l) => l === 'Abbott-Smith' || l === 'MorphGNT').join(' · ') || 'Koine'}): ${row.gloss_koine}` : undefined,
    sources: citations,
    nuances: [
      ...(row.gloss_classical && row.gloss_koine && row.gloss_classical !== row.gloss_koine
        ? [`Classical (Middle Liddell): ${row.gloss_classical}`, `Koine / NT (Abbott-Smith / MorphGNT): ${row.gloss_koine}`]
        : []),
      ...(typeof meta.fullCitation === 'string' ? [`Lexical citation: ${meta.fullCitation}`] : []),
    ],
    provenance: 'open-corpus',
    completeness: row.completeness,
    corpusSources: labels,
  };

  if (!spec || row.completeness === 'gloss-only' || row.completeness === 'indeclinable') {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'decline',
      query: rawQuery,
      dialectMode,
      quantityMode,
      lemma: baseLemma,
      tables: [],
    });
  }

  const genderEndings = getNominalEndingsForTemplate(spec.declension_template, row.headword, spec.stem);
  if (!genderEndings) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'decline',
      query: rawQuery,
      dialectMode,
      quantityMode,
      lemma: { ...baseLemma, completeness: 'gloss-only' },
      tables: [],
    });
  }

  const accentProfile = spec.accent_profile ?? 'persistent-penult';
  const tables: DeclensionTable[] = genderEndings.map((gSpec) => {
    const resolvedGender: 'Masc' | 'Fem' | 'Neut' =
      genderEndings.length === 1 && (spec.gender === 'Masc' || spec.gender === 'Fem' || spec.gender === 'Neut')
        ? spec.gender
        : gSpec.gender;
    const tblLabel =
      genderEndings.length === 1
        ? `${row.inflection_class} (${resolvedGender})`
        : spec.is_two_ending && gSpec.gender === 'Masc'
          ? 'Masculine / Feminine (2-Ending)'
          : gSpec.gender === 'Masc'
            ? 'Masculine'
            : gSpec.gender === 'Fem'
              ? 'Feminine'
              : 'Neuter';
    return buildSingleGenderTable(tblLabel, resolvedGender, spec.stem, accentProfile, gSpec.endings, dialectMode);
  });

  // Update exact accented genitive from generated Gen Sg cell
  const genSgForm = tables[0]?.rows.find((r) => r.case === 'Gen')?.singular?.form;
  if (genSgForm) {
    baseLemma.genitive = genSgForm;
  }

  const comparisonForms =
    row.part_of_speech === 'adjective'
      ? buildNominalComparison(spec.stem, spec.declension_template, dialectMode)
      : undefined;

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'decline',
    query: rawQuery,
    dialectMode,
    quantityMode,
    lemma: baseLemma,
    tables,
    comparisonForms,
  });
}

function buildDeclensionFromOverride(
  ov: CachedLexiconOverride,
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): DeclensionResponse {
  // Try deterministic decliner or SQLite base first, then layer curator override fields on top
  const sqliteHit = sqliteLexicon.findNominalByHeadword(ov.headword);
  let base: DeclensionResponse | null =
    declineDeterministic(ov.headword, dialectMode, quantityMode) ??
    (sqliteHit ? buildDeclensionFromSqlite(sqliteHit.lemma, sqliteHit.specs, rawQuery, dialectMode, quantityMode) : null);

  if (!base) {
    // Infer template from curator's supplied genitive + gender + headword
    const bare = ov.bareHeadword;
    const unacc = stripAccentOnly(ov.headword);
    const fakeRow: SqliteLemmaRow = {
      id: ov.id,
      headword: ov.headword,
      bare_headword: bare,
      betacode_key: '',
      part_of_speech: ov.partOfSpeech,
      completeness: ov.partOfSpeech === 'indeclinable' ? 'indeclinable' : 'gloss-only',
      gloss_classical: ov.gloss,
      gloss_koine: ov.glossKoine ?? null,
      inflection_class: ov.inflectionClass,
      dialect_scope: dialectMode === 'koine' ? 'Koine' : 'Attic / Koine',
      attestation: 'attic-prose',
      source_flags: '',
      frequency_rank: 1,
      metadata_json: null,
    };
    const inferredSpecs: SqliteNominalSpecRow[] = [];
    if (ov.partOfSpeech !== 'indeclinable') {
      const genBare = ov.genitive ? stripDiacritics(ov.genitive) : '';
      let template = '';
      let stem = unacc;
      if (bare.endsWith('οσ') && (!genBare || genBare.endsWith('ου'))) {
        template = ov.partOfSpeech === 'adjective' ? 'adj_os_h_on' : 'decl2_os';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('ον') && (!genBare || genBare.endsWith('ου'))) {
        template = 'decl2_on';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('η')) {
        template = 'decl1_eta';
        stem = unacc.slice(0, -1);
      } else if (bare.endsWith('α')) {
        template = genBare.endsWith('ασ') ? 'decl1_alpha_pure' : 'decl1_alpha_impure';
        stem = unacc.slice(0, -1);
      } else if (bare.endsWith('ησ') && genBare.endsWith('ου')) {
        template = 'decl1_masc_hs';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('μα')) {
        template = 'decl3_ma_matos';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('ισ') && genBare.endsWith('εωσ')) {
        template = 'decl3_is_ews';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('ισ') && genBare.endsWith('ιδοσ')) {
        template = 'decl3_is_idos';
        stem = unacc.slice(0, -2);
      } else if (bare.endsWith('ευσ')) {
        template = 'decl3_eus_ews';
        stem = unacc.slice(0, -3);
      }
      if (template) {
        fakeRow.completeness = 'full-paradigm';
        inferredSpecs.push({
          id: 0,
          lemma_id: ov.id,
          stem,
          bare_stem: stripDiacritics(stem),
          declension_template: template,
          gender: ov.gender ?? null,
          genitive: ov.genitive ?? null,
          accent_profile: 'persistent-penult',
          is_two_ending: 0,
          is_contract: 0,
          dialect_notes: 'Curator override',
        });
      }
    }
    base = buildDeclensionFromSqlite(fakeRow, inferredSpecs, rawQuery, dialectMode, quantityMode);
  }

  return deepNormalizeCombiningQuantities({
    ...base,
    query: rawQuery,
    lemma: {
      ...base.lemma,
      headword: ov.headword,
      partOfSpeech: ov.partOfSpeech,
      gloss: dialectMode === 'koine' && ov.glossKoine ? ov.glossKoine : ov.gloss,
      inflectionClass: ov.inflectionClass,
      genitive: ov.genitive || base.lemma.genitive,
      gender: ov.gender || base.lemma.gender,
      provenance: 'curated-lexicon',
      completeness: base.tables.length > 0 ? 'full-paradigm' : ov.partOfSpeech === 'indeclinable' ? 'indeclinable' : 'gloss-only',
      isCuratorOverride: true,
      regularitySummary: ov.notes
        ? `Curator-approved override: ${ov.notes}`
        : `Curator-approved authoritative override layered above the open-corpus lexicon.`,
      sources: [
        { authority: 'Curator Override', citation: `Firestore lexicon_overrides/${ov.id}`, note: 'Verified philological override' },
        ...base.lemma.sources.filter((s) => s.authority !== 'Curator Override'),
      ],
    },
  });
}

/** Unified Server Decliner: Firestore Overrides → Hand-Curated → SQLite Open-Corpus → Deterministic Rules. */
export function declineWithOpenCorpus(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
): DeclensionResponse | null {
  const effectiveQty: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const norm = stripQuantityMarks(normalizeGreekInput(rawQuery));
  const bare = stripDiacritics(norm);
  if (!bare) return null;

  // 1. Live Firestore Curator Override takes highest authority
  const ov = overrideCache.findNominalOverride(bare, dialectMode);
  if (ov) {
    return buildDeclensionFromOverride(ov, rawQuery, dialectMode, effectiveQty);
  }

  // 2. Hand-curated & DCC core nominals (highest built-in authority)
  const det = declineDeterministic(rawQuery, dialectMode, effectiveQty);
  if (det && det.lemma.provenance === 'curated-lexicon') {
    return {
      ...det,
      lemma: { ...det.lemma, completeness: det.tables.length > 0 ? 'full-paradigm' : 'indeclinable' },
    };
  }

  // 3. Server-only SQLite Open-Corpus Lexicon (`open-corpus`)
  const sqliteHit = sqliteLexicon.findNominalByHeadword(rawQuery);
  if (sqliteHit) {
    return buildDeclensionFromSqlite(sqliteHit.lemma, sqliteHit.specs, rawQuery, dialectMode, effectiveQty);
  }

  // 4. Deterministic regular algorithmic fallback (`deterministic-rules`)
  if (det) {
    return {
      ...det,
      lemma: { ...det.lemma, completeness: 'full-paradigm' },
    };
  }
  return null;
}

// ============================================================================
// Expanded Stem-Guided & Compound-Aware Open-Corpus Verb Synthesizer
// ============================================================================

function makePrincipalPart(
  index: 1 | 2 | 3 | 4 | 5 | 6,
  label: string,
  form: string,
  isDefective: boolean,
  note: string,
  citations: SourceCitation[],
): PrincipalPartEntry {
  return {
    index,
    label,
    form: isDefective ? '—' : form,
    derivationStatus: isDefective ? 'defective' : 'regular-phonological',
    isIrregular: false,
    irregularityNote: isDefective ? note : undefined,
    accentAnalysis: {
      positionType: isDefective ? 'unaccented' : classifyAccentPosition(form),
      status: 'default-regular',
      isIrregularAccent: false,
      ruleApplied: isDefective
        ? 'Unattested in open corpus; withheld rather than fabricated.'
        : 'Recessive finite verb accent (Smyth §424).',
      smythRef: 'Smyth §424',
    },
    attestation: isDefective ? 'unattested-slot' : 'attic-prose',
    isHypothetical: false,
    isPoeticOnly: false,
    isDefective,
    sources: citations,
  };
}

function accentFiniteForm(unacc: string, preverbPrefix?: string): string {
  return preverbPrefix
    ? applyCompoundSafeRecessiveAccent(unacc, preverbPrefix).accented
    : applyRecessiveAccent(unacc).accented;
}

function buildCuratedVerbEntryFromSqlite(
  row: SqliteLemmaRow,
  stems: SqliteVerbStemRow[],
  dialectMode: DialectMode,
  depth = 0,
): { entry: CuratedVerbEntry; verbalAdjStem?: string } | null {
  if (stems.length === 0) return null;
  const { labels, citations } = formatCorpusSources(row.source_flags);
  const gloss = selectGlossForDialect(row, dialectMode);
  const primary = stems.find((s) => s.slot === 1) ?? stems[0];

  // Compound link resolution (e.g. from Morpheus vbs.cmp.ml / vbs.cmp.lsj)
  if (primary.stem_class === 'compound_link' && primary.simplex_bare && depth < 2) {
    // 1. Check hand-curated simplex verb first
    const curatedSimplex = CURATED_VERBS.find(
      (v) =>
        stripDiacritics(v.lemma.headword) === primary.simplex_bare ||
        (v.lemma.uncontractedHeadword && stripDiacritics(v.lemma.uncontractedHeadword) === primary.simplex_bare),
    );
    // 2. Or check SQLite simplex verb
    let simplexEntry: CuratedVerbEntry | null = curatedSimplex ?? null;
    if (!simplexEntry) {
      const sqlSimplex = sqliteLexicon.findVerbByHeadword(primary.simplex_bare);
      if (sqlSimplex && sqlSimplex.stems.length > 0) {
        simplexEntry = buildCuratedVerbEntryFromSqlite(sqlSimplex.lemma, sqlSimplex.stems, dialectMode, depth + 1)?.entry ?? null;
      }
    }
    if (simplexEntry) {
      const splits = findPreverbSplits(row.headword);
      const matchedSplit = splits.find((sp) => sp.bareRemainder === primary.simplex_bare) ?? splits[0];
      if (matchedSplit) {
        const composed = composeCompoundVerbEntry(matchedSplit.spec, simplexEntry);
        return {
          entry: {
            ...composed,
            lemma: {
              ...composed.lemma,
              id: row.id,
              headword: row.headword,
              gloss,
              dialectScope: row.dialect_scope,
              attestation: row.attestation,
              provenance: 'open-corpus',
              completeness: 'full-paradigm',
              corpusSources: labels,
              sources: citations,
              regularitySummary: `Compound verb synthesized from ${labels.join(' · ')} (${primary.preverb}- + ${simplexEntry.lemma.headword}).`,
            },
          },
          verbalAdjStem: undefined,
        };
      }
    }
  }

  // Derive regular baseline stems using Grammatikē's Attic verb rules, then override with explicit Morpheus tense stems
  const unaccHead = stripAccentOnly(row.headword);
  const derived = deriveRegularVerbStems(row.headword);

  const slot2 = stems.find((s) => s.slot === 2);
  const slot3 = stems.find((s) => s.slot === 3);
  const slot4 = stems.find((s) => s.slot === 4);
  const slot5 = stems.find((s) => s.slot === 5);
  const slot6 = stems.find((s) => s.slot === 6);

  const isPresOnly = primary.stem_class === 'w_pres_only' && !slot2 && !slot3 && !slot4 && !slot5 && !slot6;

  // Determine conjugationType
  let conjugationType: VerbConjugationType = derived?.conjType ?? 'omega-regular';
  let isContractVerb = conjugationType.startsWith('contract-');
  if (primary.stem_class === 'contract_aw') {
    conjugationType = 'contract-alpha';
    isContractVerb = true;
  } else if (primary.stem_class === 'contract_ew') {
    conjugationType = 'contract-epsilon';
    isContractVerb = true;
  } else if (primary.stem_class === 'contract_ow') {
    conjugationType = 'contract-omicron';
    isContractVerb = true;
  } else if (primary.stem_class === 'numi') {
    conjugationType = 'athematic-numi';
    isContractVerb = false;
  }

  const presStem = derived?.presentStem ?? (primary.stem_form || unaccHead.replace(/(ω|ομαι|μαι|μι)$/, ''));
  const impfStem = derived?.imperfectStem ?? `ἐ${presStem}`;
  const isDeponent = Boolean(primary.is_deponent || row.bare_headword.endsWith('μαι'));
  if (isDeponent && conjugationType === 'omega-regular') {
    conjugationType = 'deponent';
  }
  const preverbPrefix = derived?.preverbPrefix;

  // Future (slot 2)
  const futActiveStem = slot2 ? slot2.stem_form : derived?.futureStem;
  const isLiquidFut = slot2?.stem_class === 'fut_liquid' || derived?.futureIsContract;
  const futUnacc = futActiveStem
    ? isLiquidFut
      ? `${futActiveStem}${isDeponent ? 'οῦμαι' : 'ῶ'}`
      : `${futActiveStem}${isDeponent ? 'ομαι' : 'ω'}`
    : '';
  const pp2Form = !isPresOnly && futUnacc ? accentFiniteForm(futUnacc, preverbPrefix) : '';

  // Aorist (slot 3)
  const isSecondAor = slot3?.stem_class === 'aor2';
  const aorUnaugStemRaw = slot3 ? slot3.stem_form : derived?.aoristUnaugStem;
  const aorAugStemRaw = slot3 ? `ἐ${slot3.stem_form}` : derived?.aoristAugStem ?? (aorUnaugStemRaw ? `ἐ${aorUnaugStemRaw}` : undefined);
  const aorUnacc = aorAugStemRaw
    ? isSecondAor
      ? `${aorAugStemRaw}${isDeponent ? 'ομην' : 'ον'}`
      : `${aorAugStemRaw}${isDeponent ? 'αμην' : 'α'}`
    : '';
  const pp3Form = !isPresOnly && aorUnacc ? accentFiniteForm(aorUnacc, preverbPrefix) : '';

  // Perfect Active (slot 4)
  const perfActStemRaw = slot4 ? slot4.stem_form : isDeponent ? undefined : derived?.perfectActStem;
  const pp4Form = !isPresOnly && perfActStemRaw ? accentFiniteForm(`${perfActStemRaw}α`, preverbPrefix) : '';

  // Perfect Mid/Pass (slot 5)
  const perfMpStemRaw = slot5 ? slot5.stem_form : derived?.perfectMidPassStem;
  const pp5Form = !isPresOnly && perfMpStemRaw ? accentFiniteForm(`${perfMpStemRaw}μαι`, preverbPrefix) : '';

  // Aorist Passive (slot 6)
  const aorPassUnaugRaw = slot6 ? slot6.stem_form : derived?.aoristPassStem;
  const aorPassAugRaw = aorPassUnaugRaw ? `ἐ${aorPassUnaugRaw}` : undefined;
  const pp6Form = !isPresOnly && aorPassAugRaw ? accentFiniteForm(`${aorPassAugRaw}ην`, preverbPrefix) : '';

  const completeness: LexiconCompleteness = isPresOnly ? 'partial-paradigm' : 'full-paradigm';

  const ppEntries: PrincipalPartEntry[] = [
    makePrincipalPart(1, 'Present', row.headword, false, '', citations),
    makePrincipalPart(2, 'Future', pp2Form, !pp2Form, 'Future stem not attested in open corpus.', citations),
    makePrincipalPart(3, 'Aorist', pp3Form, !pp3Form, 'Aorist stem not attested in open corpus.', citations),
    makePrincipalPart(4, 'Perfect Active', pp4Form, !pp4Form, isDeponent ? 'Deponent verb (no active perfect).' : 'Perfect active not attested in open corpus.', citations),
    makePrincipalPart(5, 'Perfect Mid./Pass.', pp5Form, !pp5Form, 'Perfect middle/passive not attested in open corpus.', citations),
    makePrincipalPart(6, 'Aorist Passive', pp6Form, !pp6Form, 'Aorist passive not attested in open corpus.', citations),
  ];

  const entry: CuratedVerbEntry = {
    aliases: [row.headword, row.bare_headword],
    conjugationType,
    presentStem: presStem,
    imperfectStem: impfStem,
    preverbPrefix,
    futureStem: !isPresOnly ? futActiveStem : undefined,
    futureIsMiddle: isDeponent,
    futureIsContract: Boolean(isLiquidFut),
    aoristType: !isPresOnly && aorUnaugStemRaw ? (isSecondAor ? 'second-thematic' : derived?.aoristType ?? 'first-sigmatic') : 'defective',
    aoristUnaugStem: !isPresOnly ? aorUnaugStemRaw : undefined,
    aoristAugStem: !isPresOnly ? aorAugStemRaw : undefined,
    aoristIsMiddle: isDeponent,
    perfectActStem: !isPresOnly ? perfActStemRaw : undefined,
    aoristPassUnaugStem: !isPresOnly ? aorPassUnaugRaw : undefined,
    aoristPassAugStem: !isPresOnly ? aorPassAugRaw : undefined,
    lemma: {
      id: row.id,
      headword: row.headword,
      uncontractedHeadword: isContractVerb ? row.headword : undefined,
      partOfSpeech: 'verb',
      gloss,
      inflectionClass: row.inflection_class,
      phenomenaTags: [
        'Open Corpus',
        ...(isContractVerb ? ['Contract'] : []),
        ...(primary.is_athematic ? ['Athematic'] : []),
        ...(row.dialect_scope.includes('Koine') ? ['Koine'] : []),
        ...(completeness === 'partial-paradigm' ? ['Partial Paradigm'] : []),
      ],
      isIrregular: false,
      regularitySummary:
        completeness === 'partial-paradigm'
          ? `Open-corpus verb (${labels.join(' · ')}): Present/Imperfect system synthesized from stem metadata; unattested non-present principal parts are withheld rather than fabricated.`
          : `Synthesized deterministically from ${labels.join(' · ')} (${row.inflection_class}).`,
      defaultAccent: {
        position: 'recessive',
        label: preverbPrefix ? 'Recessive (compound augment-blocked)' : 'Recessive on finite forms',
        ruleSummary: 'Finite verb forms take recessive accent (Smyth §424).',
        smythRef: 'Smyth §424',
      },
      dialectScope: row.dialect_scope,
      attestation: row.attestation,
      koineSummary: row.gloss_koine ? `Koine / NT gloss: ${row.gloss_koine}` : undefined,
      sources: citations,
      nuances: [
        ...(row.gloss_classical && row.gloss_koine && row.gloss_classical !== row.gloss_koine
          ? [`Classical (Middle Liddell): ${row.gloss_classical}`, `Koine / NT (Abbott-Smith / MorphGNT): ${row.gloss_koine}`]
          : []),
      ],
      provenance: 'open-corpus',
      completeness,
      corpusSources: labels,
    },
    principalParts: ppEntries,
  };

  return { entry, verbalAdjStem: derived?.verbalAdjStem };
}

function buildGlossOnlyConjugation(
  row: SqliteLemmaRow,
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): ConjugationResponse {
  const { labels, citations } = formatCorpusSources(row.source_flags);
  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'conjugate',
    query: rawQuery,
    dialectMode,
    quantityMode,
    lemma: {
      id: row.id,
      headword: row.headword,
      partOfSpeech: 'verb',
      gloss: selectGlossForDialect(row, dialectMode),
      inflectionClass: row.inflection_class,
      phenomenaTags: ['Open Corpus', 'Gloss-Only'],
      isIrregular: false,
      regularitySummary: `Gloss-only open-corpus verb (${labels.join(' · ')}): full conjugation tables are withheld because unambiguous tense-stem metadata is absent. Signed-in curators can supply principal parts via Firestore override to promote this verb.`,
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive on finite forms',
        ruleSummary: 'Standard finite verb accentuation (Smyth §424).',
        smythRef: 'Smyth §424',
      },
      dialectScope: row.dialect_scope,
      attestation: row.attestation,
      sources: citations,
      nuances: [],
      provenance: 'open-corpus',
      completeness: 'gloss-only',
      corpusSources: labels,
    },
    principalParts: [],
    matrices: [],
    nonFinite: [],
  });
}

function buildVerbFromOverride(
  ov: CachedLexiconOverride,
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): ConjugationResponse {
  const det = conjugateDeterministic(ov.headword, dialectMode, quantityMode);
  const sqlHit = sqliteLexicon.findVerbByHeadword(ov.headword);
  let base: ConjugationResponse | null =
    det ??
    (sqlHit && sqlHit.stems.length > 0
      ? (() => {
          const built = buildCuratedVerbEntryFromSqlite(sqlHit.lemma, sqlHit.stems, dialectMode);
          return built ? conjugateFromCuratedEntry(built.entry, rawQuery, dialectMode, quantityMode, built.verbalAdjStem) : null;
        })()
      : null);

  if (!base) {
    // Build minimal gloss-only or PP-seeded verb response
    const pps = (ov.principalParts ?? []).slice(0, 6);
    const labels = ['Present', 'Future', 'Aorist', 'Perfect Active', 'Perfect Mid./Pass.', 'Aorist Passive'] as const;
    const citations: SourceCitation[] = [
      { authority: 'Curator Override', citation: `Firestore lexicon_overrides/${ov.id}` },
    ];
    base = deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'conjugate',
      query: rawQuery,
      dialectMode,
      quantityMode,
      lemma: {
        id: ov.id,
        headword: ov.headword,
        partOfSpeech: 'verb',
        gloss: dialectMode === 'koine' && ov.glossKoine ? ov.glossKoine : ov.gloss,
        inflectionClass: ov.inflectionClass,
        phenomenaTags: ['Curator Override'],
        isIrregular: false,
        regularitySummary: ov.notes || 'Curator-approved authoritative verb override.',
        defaultAccent: {
          position: 'recessive',
          label: 'Recessive on finite forms',
          ruleSummary: 'Finite verb forms take recessive accent (Smyth §424).',
          smythRef: 'Smyth §424',
        },
        dialectScope: dialectMode === 'koine' ? 'Koine' : 'Attic / Koine',
        attestation: 'attic-prose',
        sources: citations,
        nuances: [],
        provenance: 'curated-lexicon',
        completeness: pps.length > 0 ? 'partial-paradigm' : 'gloss-only',
        isCuratorOverride: true,
      },
      principalParts: pps.map((p, idx) =>
        makePrincipalPart((idx + 1) as 1 | 2 | 3 | 4 | 5 | 6, labels[idx], p, p === '—' || !p, 'Marked defective by curator.', citations),
      ),
      matrices: [],
      nonFinite: [],
    });
  }

  // Layer curator gloss, notes, and any custom principal parts on top
  const customPps = ov.principalParts;
  const mergedPps = base.principalParts.map((pp, idx) => {
    const ovForm = customPps?.[idx];
    if (!ovForm) return pp;
    const defective = ovForm === '—' || ovForm === '-';
    return {
      ...pp,
      form: defective ? '—' : ovForm,
      isDefective: defective,
      attestation: defective ? ('unattested-slot' as const) : ('attic-prose' as const),
    };
  });

  return deepNormalizeCombiningQuantities({
    ...base,
    query: rawQuery,
    principalParts: mergedPps,
    lemma: {
      ...base.lemma,
      headword: ov.headword,
      gloss: dialectMode === 'koine' && ov.glossKoine ? ov.glossKoine : ov.gloss,
      inflectionClass: ov.inflectionClass,
      provenance: 'curated-lexicon',
      isCuratorOverride: true,
      completeness: base.matrices.length > 0 ? 'full-paradigm' : mergedPps.length > 0 ? 'partial-paradigm' : 'gloss-only',
      regularitySummary: ov.notes
        ? `Curator-approved override: ${ov.notes}`
        : `Curator-approved authoritative override layered above the open-corpus lexicon.`,
      sources: [
        { authority: 'Curator Override', citation: `Firestore lexicon_overrides/${ov.id}`, note: 'Verified philological override' },
        ...base.lemma.sources.filter((s) => s.authority !== 'Curator Override'),
      ],
    },
  });
}

/** Unified Server Conjugator: Firestore Overrides → Hand-Curated → SQLite Open-Corpus → Deterministic Rules. */
export function conjugateWithOpenCorpus(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
): ConjugationResponse | null {
  const effectiveQty: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const norm = stripQuantityMarks(normalizeGreekInput(rawQuery));
  const bare = stripDiacritics(norm);
  if (!bare) return null;

  // 1. Live Firestore Curator Override
  const ov = overrideCache.findVerbOverride(bare, dialectMode);
  if (ov) {
    return buildVerbFromOverride(ov, rawQuery, dialectMode, effectiveQty);
  }

  // 2. Hand-curated & DCC verbs (highest built-in authority)
  const det = conjugateDeterministic(rawQuery, dialectMode, effectiveQty);
  if (det && det.lemma.provenance === 'curated-lexicon') {
    return {
      ...det,
      lemma: { ...det.lemma, completeness: 'full-paradigm' },
    };
  }

  // 3. Server-only SQLite Open-Corpus Lexicon (`open-corpus`)
  const sqliteHit = sqliteLexicon.findVerbByHeadword(rawQuery);
  if (sqliteHit) {
    if (sqliteHit.stems.length > 0) {
      const built = buildCuratedVerbEntryFromSqlite(sqliteHit.lemma, sqliteHit.stems, dialectMode);
      if (built) {
        return conjugateFromCuratedEntry(built.entry, rawQuery, dialectMode, effectiveQty, built.verbalAdjStem);
      }
    }
    return buildGlossOnlyConjugation(sqliteHit.lemma, rawQuery, dialectMode, effectiveQty);
  }

  // 4. Deterministic regular algorithmic fallback (`deterministic-rules`)
  if (det) {
    return {
      ...det,
      lemma: { ...det.lemma, completeness: 'full-paradigm' },
    };
  }
  return null;
}

// ============================================================================
// Unified Lexical Lookup (Nominals, Pronouns, Verbs, Indeclinables, Homographs)
// ============================================================================

function toNominalLookupEntry(resp: DeclensionResponse): LookupEntry {
  return {
    kind: 'nominal',
    lemma: resp.lemma,
    tables: resp.tables,
    ...(resp.comparisonForms ? { comparisonForms: resp.comparisonForms } : {}),
    ...(resp.aiMetadata ? { aiMetadata: resp.aiMetadata } : {}),
  };
}

function toVerbalLookupEntry(resp: ConjugationResponse): LookupEntry {
  return {
    kind: 'verbal',
    lemma: resp.lemma,
    principalParts: resp.principalParts,
    matrices: resp.matrices,
    nonFinite: resp.nonFinite,
    ...(resp.verbalAdjectives ? { verbalAdjectives: resp.verbalAdjectives } : {}),
    ...(resp.aiMetadata ? { aiMetadata: resp.aiMetadata } : {}),
  };
}

function primaryHeadwordToken(headword: string): string {
  return stripQuantityMarks(headword).split(/[,\s/]/)[0].trim();
}

function hasGreekAccentsOrHyphen(text: string): boolean {
  const clean = stripQuantityMarks(text).trim();
  if (clean.startsWith('-')) return true;
  return clean !== stripDiacritics(clean);
}

interface RankedLookupCandidate {
  entry: LookupEntry;
  tier: 3 | 2 | 1; // 3 = curated-lexicon, 2 = open-corpus, 1 = deterministic-rules
  frequencyRank: number;
  exactSpellMatch: boolean;
}

/**
 * Unified Server Lemma Lookup:
 * Resolves any Greek lemma (verb, noun, adjective, pronoun, participle, indeclinable, or gloss-only entry)
 * across Firestore overrides, hand-curated/DCC lexica, the 103k+ SQLite open-corpus lexicon, and deterministic rules.
 * Returns the primary ranked entry plus any attested homographs (e.g., noun vs. particle or verb).
 */
export function lookupWithOpenCorpus(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
  preferredPos?: PartOfSpeech,
): LookupResponse | null {
  const effectiveQty: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const norm = stripQuantityMarks(normalizeGreekInput(rawQuery)).trim();
  const bare = stripDiacritics(norm === 'οὕτω(ς)' ? 'οὕτως' : norm.replace(/\([νς]\)/g, '')).replace(/[^α-ω]/g, '');
  if (!bare) return null;

  const queryHasAccentHint = hasGreekAccentsOrHyphen(norm);
  const candidates: RankedLookupCandidate[] = [];
  const seenKeys = new Set<string>();

  const addCandidate = (candidate: RankedLookupCandidate) => {
    const primaryToken = primaryHeadwordToken(candidate.entry.lemma.headword);
    const key = `${candidate.entry.lemma.partOfSpeech}:${primaryToken}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    candidates.push(candidate);
  };

  let detNominalFallback: DeclensionResponse | null = null;
  let detVerbFallback: ConjugationResponse | null = null;

  // 1. Live Firestore Curator Overrides (highest precedence)
  const nomOv = overrideCache.findNominalOverride(bare, dialectMode);
  if (nomOv) {
    const resp = buildDeclensionFromOverride(nomOv, rawQuery, dialectMode, effectiveQty);
    addCandidate({
      entry: toNominalLookupEntry(resp),
      tier: 3,
      frequencyRank: 1,
      exactSpellMatch: primaryHeadwordToken(resp.lemma.headword) === norm,
    });
  }
  const verbOv = overrideCache.findVerbOverride(bare, dialectMode);
  if (verbOv) {
    const resp = buildVerbFromOverride(verbOv, rawQuery, dialectMode, effectiveQty);
    addCandidate({
      entry: toVerbalLookupEntry(resp),
      tier: 3,
      frequencyRank: 1,
      exactSpellMatch: primaryHeadwordToken(resp.lemma.headword) === norm,
    });
  }

  // 2. Hand-curated & DCC core nominals / pronouns / verbs
  const detNom = declineDeterministic(rawQuery, dialectMode, effectiveQty);
  if (detNom) {
    if (detNom.lemma.provenance === 'curated-lexicon') {
      const resp: DeclensionResponse = {
        ...detNom,
        lemma: { ...detNom.lemma, completeness: detNom.tables.length > 0 ? 'full-paradigm' : 'indeclinable' },
      };
      addCandidate({
        entry: toNominalLookupEntry(resp),
        tier: 3,
        frequencyRank: 10,
        exactSpellMatch:
          primaryHeadwordToken(resp.lemma.headword) === norm ||
          (resp.lemma.uncontractedHeadword ? primaryHeadwordToken(resp.lemma.uncontractedHeadword) === norm : false),
      });
    } else {
      detNominalFallback = {
        ...detNom,
        lemma: { ...detNom.lemma, completeness: 'full-paradigm' },
      };
    }
  }

  const detVerb = conjugateDeterministic(rawQuery, dialectMode, effectiveQty);
  if (detVerb) {
    if (detVerb.lemma.provenance === 'curated-lexicon') {
      const resp: ConjugationResponse = {
        ...detVerb,
        lemma: { ...detVerb.lemma, completeness: 'full-paradigm' },
      };
      addCandidate({
        entry: toVerbalLookupEntry(resp),
        tier: 3,
        frequencyRank: 10,
        exactSpellMatch:
          primaryHeadwordToken(resp.lemma.headword) === norm ||
          (resp.lemma.uncontractedHeadword ? primaryHeadwordToken(resp.lemma.uncontractedHeadword) === norm : false),
      });
    } else {
      detVerbFallback = {
        ...detVerb,
        lemma: { ...detVerb.lemma, completeness: 'full-paradigm' },
      };
    }
  }

  // 3. Server-only SQLite Open-Corpus Lexicon (collect ALL distinct homographs for this headword)
  const sqlRows = sqliteLexicon.findAnyByHeadword(rawQuery);
  const hasRealIndeclinableForToken = new Set(
    sqlRows
      .filter((r) => r.part_of_speech === 'indeclinable')
      .map((r) => primaryHeadwordToken(r.headword)),
  );
  for (const row of sqlRows) {
    const rowPrimary = primaryHeadwordToken(row.headword);
    if (seenKeys.has(`${row.part_of_speech}:${rowPrimary}`)) continue;

    // Skip if a curated-lexicon entry already covers this headword (including contracted/uncontracted/Koine forms)
    const alreadyCoveredByCurated = candidates.some((c) => {
      if (c.tier !== 3) return false;
      const curatedForms = [
        primaryHeadwordToken(c.entry.lemma.headword),
        c.entry.lemma.uncontractedHeadword ? primaryHeadwordToken(c.entry.lemma.uncontractedHeadword) : '',
        c.entry.lemma.koineHeadword ? primaryHeadwordToken(c.entry.lemma.koineHeadword) : '',
      ].filter(Boolean);
      const exactFormMatch = curatedForms.some(
        (f) => f === rowPrimary || stripDiacritics(f) === row.bare_headword,
      );
      if (!exactFormMatch) return false;
      if (c.entry.lemma.partOfSpeech === row.part_of_speech) {
        const sameAccentOrUnaccented =
          curatedForms.some((f) => f === rowPrimary) || !hasGreekAccentsOrHyphen(rowPrimary);
        if (sameAccentOrUnaccented) return true;
      }
      // Curated pronouns (e.g., ἐγώ, οὗτος, τίς) supersede untyped SQLite gloss-only/indeclinable duplicates of the same accented form
      if (
        c.entry.lemma.partOfSpeech === 'pronoun' &&
        curatedForms.includes(rowPrimary) &&
        (row.completeness === 'gloss-only' || row.completeness === 'indeclinable')
      ) {
        return true;
      }
      return false;
    });
    if (alreadyCoveredByCurated) continue;

    // Skip spurious Middle Liddell gloss-only fallback rows when an explicit indeclinable entry exists for the exact same accented headword
    if (
      row.completeness === 'gloss-only' &&
      row.part_of_speech !== 'indeclinable' &&
      hasRealIndeclinableForToken.has(rowPrimary)
    ) {
      continue;
    }

    if (row.part_of_speech === 'verb') {
      const stems = sqliteLexicon.getVerbStems(row.id);
      let resp: ConjugationResponse;
      if (stems.length > 0) {
        const built = buildCuratedVerbEntryFromSqlite(row, stems, dialectMode);
        resp = built
          ? conjugateFromCuratedEntry(built.entry, rawQuery, dialectMode, effectiveQty, built.verbalAdjStem)
          : buildGlossOnlyConjugation(row, rawQuery, dialectMode, effectiveQty);
      } else {
        resp = buildGlossOnlyConjugation(row, rawQuery, dialectMode, effectiveQty);
      }
      addCandidate({
        entry: toVerbalLookupEntry(resp),
        tier: 2,
        frequencyRank: row.frequency_rank,
        exactSpellMatch: rowPrimary === norm,
      });
    } else {
      const specs = sqliteLexicon.getNominalSpecs(row.id);
      const resp = buildDeclensionFromSqlite(row, specs, rawQuery, dialectMode, effectiveQty);
      addCandidate({
        entry: toNominalLookupEntry(resp),
        tier: 2,
        frequencyRank: row.frequency_rank,
        exactSpellMatch: rowPrimary === norm,
      });
    }
  }

  // 4. Deterministic algorithmic fallbacks (only when no real lexicon match exists, or explicitly hinted by preferredPos)
  const hasRealMatch = candidates.length > 0;
  const hasRealVerb = candidates.some((c) => c.entry.kind === 'verbal');
  const hasRealNominal = candidates.some((c) => c.entry.kind === 'nominal');

  if (detVerbFallback && (!hasRealMatch || (preferredPos === 'verb' && !hasRealVerb))) {
    addCandidate({
      entry: toVerbalLookupEntry(detVerbFallback),
      tier: 1,
      frequencyRank: 999999,
      exactSpellMatch: primaryHeadwordToken(detVerbFallback.lemma.headword) === norm,
    });
  }
  if (detNominalFallback && (!hasRealMatch || (preferredPos && preferredPos !== 'verb' && !hasRealNominal))) {
    addCandidate({
      entry: toNominalLookupEntry(detNominalFallback),
      tier: 1,
      frequencyRank: 999999,
      exactSpellMatch: primaryHeadwordToken(detNominalFallback.lemma.headword) === norm,
    });
  }

  if (candidates.length === 0) return null;

  const posMatchScore = (c: RankedLookupCandidate): number => {
    if (!preferredPos) return 0;
    if (c.entry.lemma.partOfSpeech === preferredPos) return 2;
    if (preferredPos === 'verb' && c.entry.kind === 'verbal') return 1;
    if (preferredPos !== 'verb' && c.entry.kind === 'nominal') return 1;
    return 0;
  };

  const completenessScore = (c: RankedLookupCandidate): number => {
    const comp = c.entry.lemma.completeness;
    if (comp === 'gloss-only') return 0;
    return 1;
  };

  candidates.sort((a, b) => {
    const posDiff = posMatchScore(b) - posMatchScore(a);
    if (posDiff !== 0) return posDiff;

    if (queryHasAccentHint && a.exactSpellMatch !== b.exactSpellMatch) {
      return a.exactSpellMatch ? -1 : 1;
    }

    if (b.tier !== a.tier) return b.tier - a.tier;

    const compDiff = completenessScore(b) - completenessScore(a);
    if (compDiff !== 0) return compDiff;

    return a.frequencyRank - b.frequencyRank;
  });

  const primary = candidates[0].entry;
  const homographs = candidates.slice(1).map((c) => c.entry);

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'lookup',
    query: rawQuery,
    dialectMode,
    quantityMode: effectiveQty,
    entry: primary,
    ...(homographs.length > 0 ? { homographs } : {}),
  });
}

// ============================================================================
// Option 1: Lightweight Stem-Driven Reverse Lemmatizer + Morpheus Irregulars
// ============================================================================

interface NominalEndingPattern {
  ending: string;
  label: string;
  features: InflectedFormCell['features'];
  allowedTemplates: Set<string>;
}

const NOMINAL_ENDINGS: NominalEndingPattern[] = [
  // 1st declension
  { ending: 'ης', label: 'Gen. Sg. Fem. / Nom. Sg. Masc.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl1_eta', 'decl1_alpha_impure', 'decl1_masc_hs', 'adj_os_h_on', 'decl3_hs_eos', 'adj_hs_es']) },
  { ending: 'ας', label: 'Gen. Sg. / Acc. Pl. Fem.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl1_alpha_pure', 'decl1_eta', 'decl1_alpha_impure', 'decl1_masc_hs', 'decl1_masc_as', 'adj_os_a_on', 'adj_os_h_on', 'decl3_as_antos', 'decl3_as_atos']) },
  { ending: 'ην', label: 'Acc. Sg. Fem./Masc.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl1_eta', 'decl1_masc_hs', 'adj_os_h_on']) },
  { ending: 'αν', label: 'Acc. Sg. Fem./Masc.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl1_alpha_pure', 'decl1_alpha_impure', 'decl1_masc_as', 'adj_os_a_on']) },
  { ending: 'αις', label: 'Dat. Pl. Fem.', features: { case: 'Dat', number: 'Pl' }, allowedTemplates: new Set(['decl1_eta', 'decl1_alpha_pure', 'decl1_alpha_impure', 'decl1_masc_hs', 'decl1_masc_as', 'adj_os_h_on', 'adj_os_a_on']) },
  { ending: 'αι', label: 'Nom./Voc. Pl. Fem.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl1_eta', 'decl1_alpha_pure', 'decl1_alpha_impure', 'decl1_masc_hs', 'decl1_masc_as', 'adj_os_h_on', 'adj_os_a_on']) },
  // 2nd declension
  { ending: 'ος', label: 'Nom. Sg. Masc./Fem.', features: { case: 'Nom', number: 'Sg' }, allowedTemplates: new Set(['decl2_os', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'decl3_os_eos']) },
  { ending: 'ου', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl2_os', 'decl2_on', 'decl2_contract_ous', 'decl1_masc_hs', 'decl1_masc_as', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_oos_oon']) },
  { ending: 'ον', label: 'Acc. Sg. Masc. / Nom.-Acc. Sg. Neut.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl2_os', 'decl2_on', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_wn_on']) },
  { ending: 'οι', label: 'Nom./Voc. Pl. Masc.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl2_os', 'decl2_contract_ous', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_oos_oon']) },
  { ending: 'οις', label: 'Dat. Pl. Masc./Neut.', features: { case: 'Dat', number: 'Pl' }, allowedTemplates: new Set(['decl2_os', 'decl2_on', 'decl2_contract_ous', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_oos_oon']) },
  { ending: 'ους', label: 'Acc. Pl. Masc. / Gen. Sg. σ-stem', features: { case: 'Acc', number: 'Pl' }, allowedTemplates: new Set(['decl2_os', 'decl2_contract_ous', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'decl3_os_eos', 'decl3_hs_eos', 'adj_hs_es', 'decl3_w_oos']) },
  { ending: 'ων', label: 'Gen. Pl.', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl1_eta', 'decl1_alpha_pure', 'decl1_alpha_impure', 'decl1_masc_hs', 'decl1_masc_as', 'decl2_os', 'decl2_on', 'decl2_attic', 'decl2_contract_ous', 'decl3_os_eos', 'decl3_hs_eos', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_hs_es', 'adj_oos_oon']) },
  { ending: 'ω', label: 'Dat. Sg. Masc./Neut.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl2_os', 'decl2_on', 'decl2_attic', 'decl2_contract_ous', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_oos_oon']) },
  { ending: 'η', label: 'Nom./Dat. Sg. Fem. / Nom.-Acc. Pl. Neut. σ-stem', features: { case: 'Nom', number: 'Sg' }, allowedTemplates: new Set(['decl1_eta', 'decl1_alpha_impure', 'decl1_masc_hs', 'adj_os_h_on', 'decl3_os_eos', 'decl3_hs_eos', 'adj_hs_es']) },
  { ending: 'α', label: 'Nom./Dat. Sg. Fem. / Nom.-Acc. Pl. Neut.', features: { case: 'Nom', number: 'Sg' }, allowedTemplates: new Set(['decl1_alpha_pure', 'decl1_alpha_impure', 'decl2_on', 'adj_os_h_on', 'adj_os_a_on', 'adj_os_on', 'adj_oos_oon']) },
  // 3rd declension
  { ending: 'ματος', label: 'Gen. Sg. Neut.', features: { case: 'Gen', number: 'Sg', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'ματι', label: 'Dat. Sg. Neut.', features: { case: 'Dat', number: 'Sg', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'ματα', label: 'Nom./Acc. Pl. Neut.', features: { case: 'Nom', number: 'Pl', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'ματων', label: 'Gen. Pl. Neut.', features: { case: 'Gen', number: 'Pl', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'μασι', label: 'Dat. Pl. Neut.', features: { case: 'Dat', number: 'Pl', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'μασιν', label: 'Dat. Pl. Neut.', features: { case: 'Dat', number: 'Pl', gender: 'Neut' }, allowedTemplates: new Set(['decl3_ma_matos']) },
  { ending: 'εως', label: 'Gen. Sg. (ι-/ευ-stem)', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_eus_ews']) },
  { ending: 'εων', label: 'Gen. Pl. (ι-/ευ-/υ-stem)', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_eus_ews', 'adj_us_eia_u']) },
  { ending: 'εις', label: 'Nom./Acc. Pl.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_eus_ews', 'decl3_hs_eos', 'adj_hs_es', 'adj_us_eia_u', 'adj_eis_essa']) },
  { ending: 'εσι', label: 'Dat. Pl.', features: { case: 'Dat', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_os_eos', 'decl3_hs_eos', 'adj_hs_es', 'adj_us_eia_u']) },
  { ending: 'εσιν', label: 'Dat. Pl.', features: { case: 'Dat', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_os_eos', 'decl3_hs_eos', 'adj_hs_es', 'adj_us_eia_u']) },
  { ending: 'ευσι', label: 'Dat. Pl. Masc.', features: { case: 'Dat', number: 'Pl', gender: 'Masc' }, allowedTemplates: new Set(['decl3_eus_ews']) },
  { ending: 'ευσιν', label: 'Dat. Pl. Masc.', features: { case: 'Dat', number: 'Pl', gender: 'Masc' }, allowedTemplates: new Set(['decl3_eus_ews']) },
  { ending: 'εα', label: 'Acc. Sg. Masc. / Nom.-Acc. Pl. Neut.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_eus_ews', 'adj_us_eia_u']) },
  { ending: 'εας', label: 'Acc. Pl. Masc.', features: { case: 'Acc', number: 'Pl' }, allowedTemplates: new Set(['decl3_eus_ews']) },
  { ending: 'ει', label: 'Dat. Sg.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_ews', 'decl3_eus_ews', 'decl3_os_eos', 'decl3_hs_eos', 'adj_hs_es', 'adj_us_eia_u']) },
  { ending: 'ιν', label: 'Acc. Sg.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_ews']) },
  { ending: 'ιδος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ιδι', label: 'Dat. Sg.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ιδα', label: 'Acc. Sg.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ιδες', label: 'Nom. Pl.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ιδων', label: 'Gen. Pl.', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ιδας', label: 'Acc. Pl.', features: { case: 'Acc', number: 'Pl' }, allowedTemplates: new Set(['decl3_is_idos']) },
  { ending: 'ονος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'ονι', label: 'Dat. Sg.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'ονα', label: 'Acc. Sg. / Nom.-Acc. Pl. Neut.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'ονες', label: 'Nom. Pl.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'ονων', label: 'Gen. Pl.', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'ονας', label: 'Acc. Pl.', features: { case: 'Acc', number: 'Pl' }, allowedTemplates: new Set(['decl3_wn_onos', 'adj_wn_on']) },
  { ending: 'οντος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_ontos']) },
  { ending: 'οντι', label: 'Dat. Sg.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_ontos']) },
  { ending: 'οντα', label: 'Acc. Sg.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_wn_ontos']) },
  { ending: 'οντες', label: 'Nom. Pl.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl3_wn_ontos']) },
  { ending: 'οντων', label: 'Gen. Pl.', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl3_wn_ontos']) },
  { ending: 'κος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_c_kos']) },
  { ending: 'κι', label: 'Dat. Sg.', features: { case: 'Dat', number: 'Sg' }, allowedTemplates: new Set(['decl3_c_kos']) },
  { ending: 'κα', label: 'Acc. Sg.', features: { case: 'Acc', number: 'Sg' }, allowedTemplates: new Set(['decl3_c_kos']) },
  { ending: 'κες', label: 'Nom. Pl.', features: { case: 'Nom', number: 'Pl' }, allowedTemplates: new Set(['decl3_c_kos']) },
  { ending: 'κων', label: 'Gen. Pl.', features: { case: 'Gen', number: 'Pl' }, allowedTemplates: new Set(['decl3_c_kos']) },
  { ending: 'γος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_c_gos']) },
  { ending: 'τος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_s_tos']) },
  { ending: 'δος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_s_dos']) },
  { ending: 'νος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_n_nos']) },
  { ending: 'ρος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_r_ros']) },
  { ending: 'ορος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_wr_oros']) },
  { ending: 'ερος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_hr_eros']) },
  { ending: 'υος', label: 'Gen. Sg.', features: { case: 'Gen', number: 'Sg' }, allowedTemplates: new Set(['decl3_us_uos']) },
  { ending: 'εια', label: 'Nom. Sg. Fem.', features: { case: 'Nom', number: 'Sg', gender: 'Fem' }, allowedTemplates: new Set(['adj_us_eia_u']) },
  { ending: 'ειας', label: 'Gen. Sg. / Acc. Pl. Fem.', features: { case: 'Gen', number: 'Sg', gender: 'Fem' }, allowedTemplates: new Set(['adj_us_eia_u']) },
];

interface VerbEndingPattern {
  ending: string;
  label: string;
  features: InflectedFormCell['features'];
  /** Which stem group this ending attaches to: 'pres' | 'aor1' | 'aor2' | 'aor_pass' | 'fut' | 'perf' */
  group: 'pres' | 'aor1' | 'aor2' | 'aor_pass' | 'fut' | 'perf';
  needsPastAugment?: boolean;
  needsRedup?: boolean;
}

const VERB_ENDINGS: VerbEndingPattern[] = [
  // Aorist Passive (longer suffixes first!)
  { ending: 'θησαν', label: 'Aor. Pass. Ind. 3rd Pl.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '3', number: 'Pl' }, group: 'aor_pass', needsPastAugment: true },
  { ending: 'θημεν', label: 'Aor. Pass. Ind. 1st Pl.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '1', number: 'Pl' }, group: 'aor_pass', needsPastAugment: true },
  { ending: 'θητε', label: 'Aor. Pass. Ind. 2nd Pl.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '2', number: 'Pl' }, group: 'aor_pass', needsPastAugment: true },
  { ending: 'θηναι', label: 'Aor. Pass. Inf.', features: { tense: 'Aor', voice: 'Pass', mood: 'Inf' }, group: 'aor_pass' },
  { ending: 'θεντες', label: 'Aor. Pass. Ptcp. Nom. Pl. Masc.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', case: 'Nom', number: 'Pl', gender: 'Masc' }, group: 'aor_pass' },
  { ending: 'θεντος', label: 'Aor. Pass. Ptcp. Gen. Sg.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', case: 'Gen', number: 'Sg' }, group: 'aor_pass' },
  { ending: 'θεις', label: 'Aor. Pass. Ptcp. Nom. Sg. Masc.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', case: 'Nom', number: 'Sg', gender: 'Masc' }, group: 'aor_pass' },
  { ending: 'θην', label: 'Aor. Pass. Ind. 1st Sg.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '1', number: 'Sg' }, group: 'aor_pass', needsPastAugment: true },
  { ending: 'θης', label: 'Aor. Pass. Ind. 2nd Sg.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '2', number: 'Sg' }, group: 'aor_pass', needsPastAugment: true },
  { ending: 'θη', label: 'Aor. Pass. Ind. 3rd Sg.', features: { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor_pass', needsPastAugment: true },
  // 1st Aorist Act / Mid
  { ending: 'σαμεθα', label: 'Aor. Mid. Ind. 1st Pl.', features: { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σασθαι', label: 'Aor. Mid. Inf.', features: { tense: 'Aor', voice: 'Mid', mood: 'Inf' }, group: 'aor1' },
  { ending: 'σαμην', label: 'Aor. Mid. Ind. 1st Sg.', features: { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σαντο', label: 'Aor. Mid. Ind. 3rd Pl.', features: { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σασθε', label: 'Aor. Mid. Ind./Impv. 2nd Pl.', features: { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σατο', label: 'Aor. Mid. Ind. 3rd Sg.', features: { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σαμεν', label: 'Aor. Act. Ind. 1st Pl.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σατε', label: 'Aor. Act. Ind./Impv. 2nd Pl.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σαντες', label: 'Aor. Act. Ptcp. Nom. Pl. Masc.', features: { tense: 'Aor', voice: 'Act', mood: 'Ptcp', case: 'Nom', number: 'Pl', gender: 'Masc' }, group: 'aor1' },
  { ending: 'σαντος', label: 'Aor. Act. Ptcp. Gen. Sg.', features: { tense: 'Aor', voice: 'Act', mood: 'Ptcp', case: 'Gen', number: 'Sg' }, group: 'aor1' },
  { ending: 'σαν', label: 'Aor. Act. Ind. 3rd Pl.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σεν', label: 'Aor. Act. Ind. 3rd Sg.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σας', label: 'Aor. Act. Ind. 2nd Sg. / Ptcp. Nom. Sg. Masc.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σαι', label: 'Aor. Act. Inf.', features: { tense: 'Aor', voice: 'Act', mood: 'Inf' }, group: 'aor1' },
  { ending: 'σα', label: 'Aor. Act. Ind. 1st Sg.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  { ending: 'σε', label: 'Aor. Act. Ind. 3rd Sg.', features: { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor1', needsPastAugment: true },
  // Perfect Active
  { ending: 'καμεν', label: 'Perf. Act. Ind. 1st Pl.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, group: 'perf', needsRedup: true },
  { ending: 'κατε', label: 'Perf. Act. Ind. 2nd Pl.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, group: 'perf', needsRedup: true },
  { ending: 'κασιν', label: 'Perf. Act. Ind. 3rd Pl.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'perf', needsRedup: true },
  { ending: 'κασι', label: 'Perf. Act. Ind. 3rd Pl.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'perf', needsRedup: true },
  { ending: 'κεναι', label: 'Perf. Act. Inf.', features: { tense: 'Perf', voice: 'Act', mood: 'Inf' }, group: 'perf', needsRedup: true },
  { ending: 'κως', label: 'Perf. Act. Ptcp. Nom. Sg. Masc.', features: { tense: 'Perf', voice: 'Act', mood: 'Ptcp', case: 'Nom', number: 'Sg', gender: 'Masc' }, group: 'perf', needsRedup: true },
  { ending: 'κεν', label: 'Perf. Act. Ind. 3rd Sg.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'perf', needsRedup: true },
  { ending: 'κας', label: 'Perf. Act. Ind. 2nd Sg.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, group: 'perf', needsRedup: true },
  { ending: 'κα', label: 'Perf. Act. Ind. 1st Sg.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, group: 'perf', needsRedup: true },
  { ending: 'κε', label: 'Perf. Act. Ind. 3rd Sg.', features: { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'perf', needsRedup: true },
  // Future Active
  { ending: 'σομεν', label: 'Fut. Act. Ind. 1st Pl.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, group: 'fut' },
  { ending: 'σετε', label: 'Fut. Act. Ind. 2nd Pl.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, group: 'fut' },
  { ending: 'σουσιν', label: 'Fut. Act. Ind. 3rd Pl.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'fut' },
  { ending: 'σουσι', label: 'Fut. Act. Ind. 3rd Pl.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'fut' },
  { ending: 'σειν', label: 'Fut. Act. Inf.', features: { tense: 'Fut', voice: 'Act', mood: 'Inf' }, group: 'fut' },
  { ending: 'σεις', label: 'Fut. Act. Ind. 2nd Sg.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, group: 'fut' },
  { ending: 'σει', label: 'Fut. Act. Ind. 3rd Sg.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'fut' },
  { ending: 'σω', label: 'Fut. Act. Ind. 1st Sg.', features: { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, group: 'fut' },
  // Present / Imperfect (thematic & contract)
  { ending: 'ομεθα', label: 'Pres./Impf. Mid./Pass. Ind. 1st Pl.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Pl' }, group: 'pres' },
  { ending: 'εσθαι', label: 'Pres. Mid./Pass. Inf.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Inf' }, group: 'pres' },
  { ending: 'ομενος', label: 'Pres. Mid./Pass. Ptcp. Nom. Sg. Masc.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ptcp', case: 'Nom', number: 'Sg', gender: 'Masc' }, group: 'pres' },
  { ending: 'ομαι', label: 'Pres. Mid./Pass. Ind. 1st Sg.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Sg' }, group: 'pres' },
  { ending: 'ονται', label: 'Pres. Mid./Pass. Ind. 3rd Pl.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Pl' }, group: 'pres' },
  { ending: 'εται', label: 'Pres. Mid./Pass. Ind. 3rd Sg.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Sg' }, group: 'pres' },
  { ending: 'εσθε', label: 'Pres. Mid./Pass. Ind./Impv. 2nd Pl.', features: { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Pl' }, group: 'pres' },
  { ending: 'ομην', label: 'Impf. Mid./Pass. Ind. 1st Sg.', features: { tense: 'Impf', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Sg' }, group: 'pres', needsPastAugment: true },
  { ending: 'οντο', label: 'Impf. Mid./Pass. Ind. 3rd Pl.', features: { tense: 'Impf', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Pl' }, group: 'pres', needsPastAugment: true },
  { ending: 'ετο', label: 'Impf. Mid./Pass. Ind. 3rd Sg.', features: { tense: 'Impf', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Sg' }, group: 'pres', needsPastAugment: true },
  { ending: 'ουσιν', label: 'Pres. Act. Ind. 3rd Pl.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'pres' },
  { ending: 'ουσι', label: 'Pres. Act. Ind. 3rd Pl.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, group: 'pres' },
  { ending: 'ομεν', label: 'Pres. Act. Ind. 1st Pl.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, group: 'pres' },
  { ending: 'ουμεν', label: 'Pres. Act. Ind. 1st Pl. (contract)', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, group: 'pres' },
  { ending: 'ετε', label: 'Pres. Act. Ind./Impv. 2nd Pl.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, group: 'pres' },
  { ending: 'ειτε', label: 'Pres. Act. Ind./Impv. 2nd Pl. (contract)', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, group: 'pres' },
  { ending: 'οντες', label: 'Pres. Act. Ptcp. Nom. Pl. Masc.', features: { tense: 'Pres', voice: 'Act', mood: 'Ptcp', case: 'Nom', number: 'Pl', gender: 'Masc' }, group: 'pres' },
  { ending: 'οντος', label: 'Pres. Act. Ptcp. Gen. Sg.', features: { tense: 'Pres', voice: 'Act', mood: 'Ptcp', case: 'Gen', number: 'Sg' }, group: 'pres' },
  { ending: 'ειν', label: 'Pres. Act. Inf.', features: { tense: 'Pres', voice: 'Act', mood: 'Inf' }, group: 'pres' },
  { ending: 'εις', label: 'Pres. Act. Ind. 2nd Sg.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, group: 'pres' },
  { ending: 'ει', label: 'Pres. Act. Ind. 3rd Sg.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'pres' },
  { ending: 'ων', label: 'Pres. Act. Ptcp. Nom. Sg. Masc.', features: { tense: 'Pres', voice: 'Act', mood: 'Ptcp', case: 'Nom', number: 'Sg', gender: 'Masc' }, group: 'pres' },
  { ending: 'ον', label: 'Impf./2nd Aor. Act. Ind. 1st Sg. / 3rd Pl.', features: { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, group: 'aor2', needsPastAugment: true },
  { ending: 'ες', label: 'Impf./2nd Aor. Act. Ind. 2nd Sg.', features: { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, group: 'aor2', needsPastAugment: true },
  { ending: 'εν', label: 'Impf./2nd Aor. Act. Ind. 3rd Sg.', features: { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor2', needsPastAugment: true },
  { ending: 'ε', label: 'Impf./2nd Aor. Act. Ind. 3rd Sg.', features: { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, group: 'aor2', needsPastAugment: true },
  { ending: 'ω', label: 'Pres. Act. Ind. 1st Sg.', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, group: 'pres' },
];

/** Strip Attic syllabic/temporal augment or consonant reduplication, returning candidate bare stems. */
function unaugmentOrUnredup(rawBare: string, mode: 'augment' | 'redup'): { stem: string; trace: string }[] {
  const out: { stem: string; trace: string }[] = [];
  if (mode === 'augment') {
    if (rawBare.startsWith('ε') && rawBare.length >= 3) {
      out.push({ stem: rawBare.slice(1), trace: 'syllabic augment ἐ-' });
    }
    if (rawBare.startsWith('η') && rawBare.length >= 3) {
      out.push({ stem: 'α' + rawBare.slice(1), trace: 'temporal augment ἀ- → ἠ-' });
      out.push({ stem: 'ε' + rawBare.slice(1), trace: 'temporal augment ἐ- → ἠ-' });
    }
    if (rawBare.startsWith('ω') && rawBare.length >= 3) {
      out.push({ stem: 'ο' + rawBare.slice(1), trace: 'temporal augment ὀ- → ὠ-' });
    }
    if (rawBare.startsWith('ει') && rawBare.length >= 4) {
      out.push({ stem: 'ε' + rawBare.slice(2), trace: 'augment ἐ- → εἰ-' });
    }
    if (rawBare.startsWith('ηυ') && rawBare.length >= 4) {
      out.push({ stem: 'αυ' + rawBare.slice(2), trace: 'temporal augment αὐ- → ηὐ-' });
      out.push({ stem: 'ευ' + rawBare.slice(2), trace: 'temporal augment εὐ- → ηὐ-' });
    }
  } else {
    // Consonant reduplication Cε-
    if (rawBare.length >= 4 && rawBare[1] === 'ε' && /[βγδζθκλμνξπρστφχψ]/.test(rawBare[0])) {
      out.push({ stem: rawBare.slice(2), trace: `reduplication ${rawBare.slice(0, 2)}-` });
      // Grassmann's Law deaspiration (πε-φ... / τε-θ... / κε-χ...)
      const deasp: Record<string, string> = { π: 'φ', τ: 'θ', κ: 'χ' };
      if (deasp[rawBare[0]]) {
        out.push({ stem: deasp[rawBare[0]] + rawBare.slice(3), trace: `Grassmann reduplication ${rawBare.slice(0, 2)}-` });
      }
    }
    // Temporal reduplication / syllabic ε-
    if (rawBare.startsWith('ε') && rawBare.length >= 3) {
      out.push({ stem: rawBare.slice(1), trace: 'syllabic reduplication ἐ-' });
    }
    if (rawBare.startsWith('η') && rawBare.length >= 3) {
      out.push({ stem: 'α' + rawBare.slice(1), trace: 'temporal reduplication ἠ-' });
      out.push({ stem: 'ε' + rawBare.slice(1), trace: 'temporal reduplication ἠ-' });
    }
  }
  return out;
}

/** Generate stem-vowel variants for contract/dental/denominative verb stems before -σ-/-θ-/-κ-. */
function expandVerbStemLookupVariants(bareStem: string, group: VerbEndingPattern['group']): string[] {
  const set = new Set<string>([bareStem]);
  if (group === 'aor1' || group === 'fut' || group === 'perf' || group === 'aor_pass') {
    // Contract lengthening: -ησ- < -εω/-αω, -ωσ- < -οω, -ασ- < -αω/-αζω, -ισ- < -ιζω
    if (bareStem.endsWith('η') && bareStem.length >= 3) {
      set.add(bareStem.slice(0, -1));
    }
    if (bareStem.endsWith('ω') && bareStem.length >= 3) {
      set.add(bareStem.slice(0, -1));
    }
    if ((bareStem.endsWith('α') || bareStem.endsWith('ι')) && bareStem.length >= 3) {
      set.add(bareStem.slice(0, -1));
    }
    // -ευσ- / -ευκ- / -ευθ- < -ευω (stem in Morpheus `euw` omits `ευ`!)
    if (bareStem.endsWith('ευ') && bareStem.length >= 4) {
      set.add(bareStem.slice(0, -2));
    }
    // Aor pass dental sigma insertion: -ισθ- < -ιζω, -ασθ- < -αζω
    if (group === 'aor_pass' && bareStem.endsWith('σ') && bareStem.length >= 3) {
      const noS = bareStem.slice(0, -1);
      set.add(noS);
      if ((noS.endsWith('ι') || noS.endsWith('α')) && noS.length >= 3) {
        set.add(noS.slice(0, -1));
      }
    }
  } else if (group === 'pres') {
    // Strip -ιζ / -αζ / -ευ / -αιν / -υν when Morpheus stores base root before suffix
    for (const suf of ['ιζ', 'αζ', 'ευ', 'αιν', 'υν', 'υζ']) {
      if (bareStem.endsWith(suf) && bareStem.length > suf.length + 1) {
        set.add(bareStem.slice(0, -suf.length));
      }
    }
  }
  return [...set];
}

function makeOpenCorpusCandidate(
  rawQuery: string,
  citation: string,
  row: SqliteLemmaRow,
  dialectMode: DialectMode,
  parseLabel: string,
  features: InflectedFormCell['features'],
  trace: LemmatizationCandidate['morphologyTrace'],
  confidence: number,
  isIrregular = false,
): LemmatizationCandidate {
  const { citations } = formatCorpusSources(row.source_flags);
  return {
    token: rawQuery,
    normalizedToken: citation,
    lemma: {
      id: row.id,
      headword: row.headword,
      defaultAccent:
        row.part_of_speech === 'verb'
          ? { position: 'recessive', label: 'Recessive on finite forms', ruleSummary: 'Smyth §424', smythRef: 'Smyth §424' }
          : defaultAccentObj('persistent-penult'),
    },
    partOfSpeech: row.part_of_speech,
    gloss: selectGlossForDialect(row, dialectMode),
    parses: [{ label: parseLabel, features }],
    dialect: dialectMode === 'koine' ? 'Koine / Classical' : row.dialect_scope,
    isIrregular,
    accentAnalysis: {
      positionType: classifyAccentPosition(citation),
      status: 'default-regular',
      isIrregularAccent: false,
      ruleApplied: 'Analyzed via open-corpus stem & irregular morphology index.',
      smythRef: row.part_of_speech === 'verb' ? 'Smyth §424' : 'Smyth §205',
    },
    morphologyTrace: trace,
    attestation: row.attestation,
    isPoeticOnly: row.attestation === 'poetic-only' || row.attestation === 'epic-only',
    isHypothetical: false,
    confidence,
    sources: citations,
    provenance: 'open-corpus',
  };
}

function analyzeTokenWithSqlite(
  rawQuery: string,
  citation: string,
  dialectMode: DialectMode,
): LemmatizationCandidate[] {
  const bare = stripDiacritics(citation);
  if (!bare || bare.length < 1) return [];

  const candidates: LemmatizationCandidate[] = [];
  const seenKey = new Set<string>();

  const pushUnique = (c: LemmatizationCandidate) => {
    const k = `${c.lemma.headword}|${c.partOfSpeech}|${c.parses[0]?.label ?? ''}`;
    if (!seenKey.has(k)) {
      seenKey.add(k);
      candidates.push(c);
    }
  };

  // 1. Compact Morpheus irregular_forms lookup (< 0.5 ms)
  const irregHits = sqliteLexicon.findIrregularForms(bare);
  for (const ir of irregHits) {
    const row = (ir.lemma_id ? sqliteLexicon.findLemmaById(ir.lemma_id) : undefined) ?? sqliteLexicon.findAnyByHeadword(ir.lemma_bare)[0];
    if (!row) continue;
    let features: InflectedFormCell['features'] = {};
    try {
      features = JSON.parse(ir.morph_features_json);
    } catch {
      features = {};
    }
    pushUnique(
      makeOpenCorpusCandidate(
        rawQuery,
        citation,
        row,
        dialectMode,
        ir.morph_label,
        features,
        { rootOrStem: ir.accented_form },
        0.92,
        true,
      ),
    );
  }

  // 2. Exact SQLite headword match (citation nominatives, 1sg presents, indeclinables/adverbs)
  const exactRows = sqliteLexicon.findAnyByHeadword(citation);
  for (const row of exactRows.slice(0, 4)) {
    const label =
      row.part_of_speech === 'indeclinable'
        ? row.inflection_class || 'Indeclinable / adverb / particle'
        : row.part_of_speech === 'verb'
          ? 'Pres. Act./Mid. Ind. 1st Sg. (citation headword)'
          : 'Nom. Sg. (citation headword)';
    pushUnique(
      makeOpenCorpusCandidate(
        rawQuery,
        citation,
        row,
        dialectMode,
        label,
        row.part_of_speech === 'verb'
          ? { tense: 'Pres', mood: 'Ind', person: '1', number: 'Sg' }
          : row.part_of_speech === 'indeclinable'
            ? {}
            : { case: 'Nom', number: 'Sg' },
        { rootOrStem: row.headword },
        0.9,
      ),
    );
  }

  // 3. Stem-class-validated Nominal Ending Stripper
  for (const pat of NOMINAL_ENDINGS) {
    const bareEnding = stripDiacritics(pat.ending);
    if (bare.length <= bareEnding.length + 1) continue;
    if (!bare.endsWith(bareEnding)) continue;
    const stemCand = bare.slice(0, -bareEnding.length);
    const hits = sqliteLexicon.findNominalsByBareStem(stemCand);
    for (const h of hits) {
      if (!pat.allowedTemplates.has(h.spec.declension_template)) continue;
      pushUnique(
        makeOpenCorpusCandidate(
          rawQuery,
          citation,
          h.lemma,
          dialectMode,
          pat.label,
          pat.features,
          { rootOrStem: `${h.spec.stem}-`, ending: `-${pat.ending}` },
          0.86,
        ),
      );
      if (candidates.length >= 12) break;
    }
    if (candidates.length >= 12) break;
  }

  // 4. Lightweight Verbal Ending + Augment + Reduplication + Preverb Stripper
  for (const pat of VERB_ENDINGS) {
    const bareEnding = stripDiacritics(pat.ending);
    if (bare.length <= bareEnding.length + 1) continue;
    if (!bare.endsWith(bareEnding)) continue;
    const body = bare.slice(0, -bareEnding.length);

    const stemAttempts: { stem: string; preverb?: string; aug?: string }[] = [];

    if (!pat.needsPastAugment && !pat.needsRedup) {
      stemAttempts.push({ stem: body });
    }
    if (pat.needsPastAugment) {
      for (const u of unaugmentOrUnredup(body, 'augment')) {
        stemAttempts.push({ stem: u.stem, aug: u.trace });
      }
    }
    if (pat.needsRedup) {
      for (const u of unaugmentOrUnredup(body, 'redup')) {
        stemAttempts.push({ stem: u.stem, aug: u.trace });
      }
    }

    // Also try single Attic preverb strip (handles internal augment like κατε-, απε-, συνε-, εξε-, διε-, προσε-)
    for (const pSpec of ATTIC_PREVERB_SPECS) {
      for (const surf of pSpec.surfacePrefixes) {
        if (body.startsWith(surf.bare) && body.length > surf.bare.length + 2) {
          const rest = body.slice(surf.bare.length);
          if (!pat.needsPastAugment && !pat.needsRedup) {
            stemAttempts.push({ stem: rest, preverb: pSpec.displayPreverb });
          }
          if (pat.needsPastAugment) {
            for (const u of unaugmentOrUnredup(rest, 'augment')) {
              stemAttempts.push({ stem: u.stem, preverb: pSpec.displayPreverb, aug: u.trace });
            }
          }
          if (pat.needsRedup) {
            for (const u of unaugmentOrUnredup(rest, 'redup')) {
              stemAttempts.push({ stem: u.stem, preverb: pSpec.displayPreverb, aug: u.trace });
            }
          }
        }
      }
    }

    for (const att of stemAttempts) {
      const variants = expandVerbStemLookupVariants(att.stem, pat.group);
      for (const vStem of variants) {
        if (vStem.length < 2) continue;
        const hits = sqliteLexicon.findVerbsByBareStem(vStem);
        for (const h of hits) {
          // Verify preverb compatibility if preverb was stripped (compound verb vs simplex)
          if (att.preverb) {
            const pBare = stripDiacritics(att.preverb.replace(/-$/, ''));
            // Either look up the compound lemma directly or accept simplex match annotated with preverb
            const compoundGuess = `${pBare}${h.lemma.bare_headword}`;
            const compoundRow = sqliteLexicon.findVerbByHeadword(compoundGuess)?.lemma;
            const targetRow = compoundRow ?? h.lemma;
            pushUnique(
              makeOpenCorpusCandidate(
                rawQuery,
                citation,
                targetRow,
                dialectMode,
                pat.label,
                pat.features,
                {
                  preverb: att.preverb,
                  augmentOrReduplication: att.aug,
                  rootOrStem: `${h.stem.stem_form}-`,
                  ending: `-${pat.ending}`,
                },
                compoundRow ? 0.87 : 0.81,
              ),
            );
          } else {
            pushUnique(
              makeOpenCorpusCandidate(
                rawQuery,
                citation,
                h.lemma,
                dialectMode,
                pat.label,
                pat.features,
                {
                  augmentOrReduplication: att.aug,
                  rootOrStem: `${h.stem.stem_form}-`,
                  ending: `-${pat.ending}`,
                },
                0.85,
              ),
            );
          }
          if (candidates.length >= 14) break;
        }
        if (candidates.length >= 14) break;
      }
      if (candidates.length >= 14) break;
    }
    if (candidates.length >= 14) break;
  }

  return candidates.sort((a, b) => b.confidence - a.confidence).slice(0, 8);
}

/** Unified Server Lemmatizer combining curated/crasis + Firestore overrides + Option 1 SQLite stem/irreg analyzer. */
export function lemmatizeWithOpenCorpus(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
): LemmatizationResponse {
  const det = lemmatizeDeterministic(rawQuery, dialectMode);

  // If crasis, enrich any unresolved crasis constituent with SQLite stem/irreg analyzer
  if (det.tokenKind === 'crasis' && det.crasisAnalyses?.length) {
    const enrichedAnalyses = det.crasisAnalyses.map((analysis) => ({
      ...analysis,
      constituents: analysis.constituents.map((c) => {
        if (c.candidates.some((cand) => cand.provenance === 'curated-lexicon')) return c;
        const sqlCands = analyzeTokenWithSqlite(c.underlyingWord, c.underlyingWord, dialectMode);
        if (sqlCands.length === 0) return c;
        return {
          ...c,
          candidates: [...sqlCands, ...c.candidates.filter((x) => x.provenance === 'deterministic-rules')].slice(0, 6),
        };
      }),
    }));
    return deepNormalizeCombiningQuantities({ ...det, crasisAnalyses: enrichedAnalyses });
  }

  const hasCurated = det.candidates.some((c) => c.provenance === 'curated-lexicon');
  if (hasCurated) {
    return det;
  }

  const sqlCands = analyzeTokenWithSqlite(rawQuery, det.normalizedQuery || rawQuery, dialectMode);
  if (sqlCands.length === 0) {
    return det;
  }

  // Merge: open-corpus hits first, then any non-duplicate deterministic-rules heuristics
  const merged = [...sqlCands];
  for (const h of det.candidates) {
    if (!merged.some((m) => stripDiacritics(m.lemma.headword) === stripDiacritics(h.lemma.headword))) {
      merged.push(h);
    }
  }

  return deepNormalizeCombiningQuantities({
    ...det,
    candidates: merged.slice(0, 8),
  });
}

/** Unified Server Excerpt Analyzer enriching every unrecognized token & crasis constituent via Option 1 SQLite analyzer. */
export function analyzeExcerptWithOpenCorpus(
  text: string,
  dialectMode: DialectMode = 'attic',
): ExcerptAnalysisResponse {
  const det = analyzeExcerptDeterministic(text, dialectMode);
  const enrichedTokens = det.tokens.map((tok) => {
    if (tok.tokenKind === 'crasis' && tok.crasisAnalyses?.length) {
      return {
        ...tok,
        crasisAnalyses: tok.crasisAnalyses.map((analysis) => ({
          ...analysis,
          constituents: analysis.constituents.map((c) => {
            if (c.candidates.some((x) => x.provenance === 'curated-lexicon')) return c;
            const sqlCands = analyzeTokenWithSqlite(c.underlyingWord, c.underlyingWord, dialectMode);
            if (sqlCands.length === 0) return c;
            return {
              ...c,
              candidates: [...sqlCands, ...c.candidates].slice(0, 6),
            };
          }),
        })),
      };
    }

    if (tok.candidates.some((x) => x.provenance === 'curated-lexicon')) {
      return tok;
    }

    const sqlCands = analyzeTokenWithSqlite(tok.surface, tok.citationSurface, dialectMode);
    if (sqlCands.length === 0) return tok;

    const merged = [...sqlCands];
    for (const h of tok.candidates) {
      if (!merged.some((m) => stripDiacritics(m.lemma.headword) === stripDiacritics(h.lemma.headword))) {
        merged.push(h);
      }
    }
    return { ...tok, candidates: merged.slice(0, 6) };
  });

  return deepNormalizeCombiningQuantities({
    ...det,
    tokens: enrichedTokens,
  });
}

// ============================================================================
// Unified Paginated Lexicon Index (Curated + Overrides + Open-Corpus SQLite)
// ============================================================================

export function queryUnifiedLexicon(opts: {
  pos?: PartOfSpeech | 'all';
  phenomenon?: string;
  q?: string;
  source?: 'all' | 'curated' | 'open-corpus' | 'koine';
  offset?: number;
  limit?: number;
}): {
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  curatedCount: number;
  openCorpusCount: number;
  overrideCount: number;
  items: LexiconIndexItem[];
} {
  const source = opts.source ?? 'all';
  const offset = Math.max(opts.offset ?? 0, 0);
  const limit = Math.min(Math.max(opts.limit ?? 60, 1), 150);

  // 1. Hand-curated + DCC + live Firestore overrides
  const curatedBase = getLexiconIndex({
    pos: opts.pos,
    phenomenon: opts.phenomenon,
    q: opts.q,
  }).map((item) => ({
    ...item,
    provenance: 'curated-lexicon' as ProvenanceSource,
    completeness: 'full-paradigm' as LexiconCompleteness,
  }));

  const overrides = overrideCache.listAll();
  const overrideItems: LexiconIndexItem[] = [];
  const rawQLower = (opts.q ?? '').trim().toLowerCase();
  const bareQ = opts.q ? stripDiacritics(normalizeGreekInput(opts.q)) : '';
  for (const ov of overrides) {
    if (opts.pos && opts.pos !== 'all' && ov.partOfSpeech !== opts.pos) continue;
    if (source === 'koine' && ov.dialectMode !== 'koine') continue;
    if (rawQLower) {
      const match =
        ov.bareHeadword.includes(bareQ) ||
        ov.gloss.toLowerCase().includes(rawQLower) ||
        (ov.glossKoine?.toLowerCase().includes(rawQLower) ?? false);
      if (!match) continue;
    }
    overrideItems.push({
      id: ov.id,
      headword: ov.headword,
      partOfSpeech: ov.partOfSpeech,
      gloss: ov.gloss,
      glossKoine: ov.glossKoine,
      inflectionClass: ov.inflectionClass,
      phenomenaTags: ['Curator Override', ...(ov.dialectMode === 'koine' ? ['Koine'] : [])],
      isIrregular: false,
      hasIrregularAccent: false,
      hasKoineShifts: ov.dialectMode === 'koine',
      hasPoeticOrHypothetical: false,
      provenance: 'curated-lexicon',
      completeness: 'full-paradigm',
      isCuratorOverride: true,
    });
  }

  // Deduplicate curated + overrides (overrides win)
  const overrideBares = new Set(overrideItems.map((o) => `${o.partOfSpeech}:${stripDiacritics(o.headword)}`));
  const mergedCurated = [
    ...overrideItems,
    ...curatedBase.filter((c) => !overrideBares.has(`${c.partOfSpeech}:${stripDiacritics(c.headword)}`)),
  ];

  const stats = sqliteLexicon.getStats();

  if (source === 'curated') {
    const slice = mergedCurated.slice(offset, offset + limit);
    return {
      total: mergedCurated.length,
      offset,
      limit,
      hasMore: offset + slice.length < mergedCurated.length,
      curatedCount: mergedCurated.length,
      openCorpusCount: stats.totalLemmas,
      overrideCount: overrides.length,
      items: slice,
    };
  }

  // Include SQLite open-corpus results
  const sqlScope = source === 'koine' ? 'koine' : 'open-corpus';
  const curatedPool = source === 'open-corpus' ? [] : source === 'koine' ? mergedCurated.filter((c) => c.hasKoineShifts) : mergedCurated;

  const curatedSlice = offset < curatedPool.length ? curatedPool.slice(offset, offset + limit) : [];
  const remainingLimit = limit - curatedSlice.length;
  const sqlOffset = Math.max(0, offset - curatedPool.length);

  const sqlResult = sqliteLexicon.searchLexicon({
    q: opts.q,
    pos: opts.pos,
    sourceScope: sqlScope,
    phenomenon: opts.phenomenon,
    offset: sqlOffset,
    limit: remainingLimit > 0 ? remainingLimit : 1,
  });

  const curatedKeys = new Set(curatedPool.map((c) => `${c.partOfSpeech}:${stripDiacritics(c.headword)}`));
  const sqlItems: LexiconIndexItem[] =
    remainingLimit > 0
      ? sqlResult.rows
          .filter((r) => !curatedKeys.has(`${r.part_of_speech}:${r.bare_headword}`))
          .map((r) => {
            const meta = parseMeta(r);
            const { labels } = formatCorpusSources(r.source_flags);
            return {
              id: r.id,
              headword: r.headword,
              macronizedHeadword: typeof meta.macronizedHeadword === 'string' ? meta.macronizedHeadword : undefined,
              partOfSpeech: r.part_of_speech,
              gloss: selectGlossForDialect(r, 'attic'),
              glossKoine: r.gloss_koine || undefined,
              inflectionClass: r.inflection_class,
              phenomenaTags: [
                'Open Corpus',
                ...(r.completeness === 'gloss-only' ? ['Gloss-Only'] : []),
                ...(r.dialect_scope.includes('Koine') ? ['Koine'] : []),
              ],
              isIrregular: false,
              hasIrregularAccent: false,
              hasKoineShifts: r.source_flags.includes('morphgnt') || r.source_flags.includes('abbott-smith'),
              hasPoeticOrHypothetical: r.attestation === 'poetic-only' || r.attestation === 'epic-only',
              provenance: 'open-corpus',
              completeness: r.completeness,
              corpusSources: labels,
            };
          })
      : [];

  const total = curatedPool.length + sqlResult.total;
  const items = deepNormalizeCombiningQuantities([...curatedSlice, ...sqlItems]);

  return {
    total,
    offset,
    limit,
    hasMore: offset + items.length < total,
    curatedCount: mergedCurated.length,
    openCorpusCount: stats.totalLemmas,
    overrideCount: overrides.length,
    items,
  };
}
