/**
 * Classical Attic & Broad Hellenistic Koine Conjugator Engine.
 * Generates full finite & non-finite paradigms with Attic contraction + uncontracted proto-forms,
 * dichronous vowel quantities, recessive & irregular accent rules, and Koine register shifts.
 */

import type {
  ConjugationMatrix,
  ConjugationResponse,
  DialectMode,
  InflectedFormCell,
  LemmaRecord,
  NonFiniteVerbForms,
  PrincipalPartEntry,
  QuantityMode,
} from './types.ts';
import { CURATED_VERBS, type CuratedVerbEntry } from './lexiconVerbs.ts';
import { findDccVerb } from './dccCorpus.ts';
import {
  applyCompoundSafeRecessiveAccent,
  attachPreverbToGreekForm,
  buildVerbalAdjectives,
  classifyGreekOnset,
  composeCompoundVerbEntry,
  dccVerbToCuratedEntry,
  deriveRegularVerbStems,
  findPreverbSplits,
  onsetMatchesPreverbRequirement,
} from './verbRules.ts';
import {
  applyAccentToSyllable,
  applyRecessiveAccent,
  classifyAccentPosition,
  deepNormalizeCombiningQuantities,
  normalizeGreekInput,
  stripDiacritics,
  stripQuantityMarks,
} from './greekUnicode.ts';
import { applyPanKoineOrthography, KOINE_ISOCHRONY_STANDARD_NOTE } from './phonology.ts';

function vCell(
  form: string,
  features: InflectedFormCell['features'],
  opts: Partial<Omit<InflectedFormCell, 'form' | 'features'>> & {
    accentRule: string;
    accentPos?: InflectedFormCell['accentAnalysis']['positionType'];
    accentStatus?: InflectedFormCell['accentAnalysis']['status'];
    isIrregularAccent?: boolean;
    historicalQuantityBasis?: string;
    smythRef?: string;
  },
): InflectedFormCell {
  return {
    form,
    macronizedForm: opts.macronizedForm,
    fullQuantityForm: opts.fullQuantityForm,
    uncontracted: opts.uncontracted,
    contractionApplied: opts.contractionApplied,
    isIrregular: opts.isIrregular ?? false,
    irregularityType: opts.irregularityType,
    regularityNote: opts.regularityNote,
    accentAnalysis: {
      positionType: opts.accentPos ?? classifyAccentPosition(form),
      status: opts.accentStatus ?? 'default-regular',
      isIrregularAccent: opts.isIrregularAccent ?? false,
      ruleApplied: opts.accentRule,
      historicalQuantityBasis: opts.historicalQuantityBasis,
      koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
      smythRef: opts.smythRef ?? 'Smyth §424',
    },
    vowelQuantityNotes: opts.vowelQuantityNotes,
    features,
    attestation: opts.attestation ?? 'attic-prose',
    isHypothetical: opts.isHypothetical ?? false,
    isPoeticOnly: opts.isPoeticOnly ?? false,
    dialect: opts.dialect ?? 'Attic',
    koineVariants: opts.koineVariants,
    alternates: opts.alternates,
    notes: opts.notes,
  };
}

function makeRecessiveCell(
  unaccStem: string,
  ending: string,
  features: InflectedFormCell['features'],
  opts?: {
    macronStem?: string;
    fullStem?: string;
    isOptative?: boolean;
    forceUltimaLong?: boolean;
    forceUltimaShort?: boolean;
    vowelQuantityNotes?: string;
    isIrregular?: boolean;
    regularityNote?: string;
    koineVariants?: InflectedFormCell['koineVariants'];
    preverbPrefix?: string;
  },
): InflectedFormCell {
  const { accented, analysis } = opts?.preverbPrefix
    ? applyCompoundSafeRecessiveAccent(unaccStem + ending, opts.preverbPrefix, {
        isOptative: opts?.isOptative,
        forceUltimaLong: opts?.forceUltimaLong,
        forceUltimaShort: opts?.forceUltimaShort,
      })
    : applyRecessiveAccent(unaccStem + ending, {
        isOptative: opts?.isOptative,
        forceUltimaLong: opts?.forceUltimaLong,
        forceUltimaShort: opts?.forceUltimaShort,
        koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
      });

  const macForm = opts?.macronStem
    ? applyRecessiveAccent(opts.macronStem + ending, {
        isOptative: opts?.isOptative,
        forceUltimaLong: opts?.forceUltimaLong,
        forceUltimaShort: opts?.forceUltimaShort,
      }).accented
    : undefined;

  const fullForm = opts?.fullStem
    ? applyRecessiveAccent(opts.fullStem + ending, {
        isOptative: opts?.isOptative,
        forceUltimaLong: opts?.forceUltimaLong,
        forceUltimaShort: opts?.forceUltimaShort,
      }).accented
    : undefined;

  return {
    form: accented,
    macronizedForm: macForm && macForm !== accented ? macForm : undefined,
    fullQuantityForm: fullForm && fullForm !== accented ? fullForm : undefined,
    isIrregular: opts?.isIrregular ?? false,
    regularityNote: opts?.regularityNote,
    accentAnalysis: analysis,
    vowelQuantityNotes: opts?.vowelQuantityNotes,
    features,
    attestation: 'attic-prose',
    isHypothetical: false,
    isPoeticOnly: false,
    dialect: 'Attic',
    koineVariants: opts?.koineVariants,
  };
}

/** Generate Present Active & Mid/Pass tables for thematic regular, α/ε/ο/η contract, or irregular verbs. */
function buildPresentMatrices(entry: CuratedVerbEntry): { matrices: ConjugationMatrix[]; nonFinite: NonFiniteVerbForms[] } {
  const matrices: ConjugationMatrix[] = [];
  const nonFinite: NonFiniteVerbForms[] = [];

  // Special Case 1: εἰμί (athematic enclitic copula)
  if (entry.conjugationType === 'athematic-eimi') {
    matrices.push(
      {
        tense: 'Pres',
        tenseLabel: 'Present',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          {
            person: '1',
            singular: vCell('εἰμί', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, {
              isIrregular: true,
              irregularityType: 'athematic-enclitic',
              regularityNote: 'Athematic copula (< *ἐσ-μί); enclitic.',
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              isIrregularAccent: true,
              accentRule: 'Enclitic in Present Indicative (oxytone when retaining accent; throws accent onto preceding proparoxytone/properispomenon; Smyth §187b).',
              smythRef: 'Smyth §187b, §768',
            }),
            plural: vCell('ἐσμέν', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, {
              isIrregular: true,
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              isIrregularAccent: true,
              accentRule: 'Disyllabic enclitic (oxytone when retaining accent after paroxytone; Smyth §183d, §768).',
              smythRef: 'Smyth §768',
            }),
          },
          {
            person: '2',
            singular: vCell('εἶ', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, {
              isIrregular: true,
              regularityNote: 'From *ἐσ-σί > *ἐσί > εἶ; the ONLY orthotone (non-enclitic) form of Pres. Ind. εἰμί.',
              accentPos: 'perispomenon',
              accentRule: 'Orthotone circumflex (NOT enclitic, unlike all other Pres. Ind. forms of εἰμί; Smyth §187b).',
              smythRef: 'Smyth §187b, §768',
              alternates: [{ form: 'ἐσσί', dialect: 'Epic', attestation: 'epic-only' }],
            }),
            dual: vCell('ἐστόν', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, {
              isIrregular: true,
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              accentRule: 'Enclitic dual.',
              smythRef: 'Smyth §768',
            }),
            plural: vCell('ἐστέ', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, {
              isIrregular: true,
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              isIrregularAccent: true,
              accentRule: 'Disyllabic enclitic.',
              smythRef: 'Smyth §768',
            }),
          },
          {
            person: '3',
            singular: vCell('ἐστί(ν)', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, {
              isIrregular: true,
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              isIrregularAccent: true,
              accentRule: 'Enclitic as copula (ἐστί(ν)), but shifts to paroxytone ἔστι(ν) at sentence start, after οὐκ/μή/εἰ/ὡς/καί, or when meaning "exists" / "is possible" (Smyth §187b).',
              smythRef: 'Smyth §187b, §768',
            }),
            dual: vCell('ἐστόν', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, {
              isIrregular: true,
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              accentRule: 'Enclitic dual.',
              smythRef: 'Smyth §768',
            }),
            plural: vCell('εἰσί(ν)', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, {
              isIrregular: true,
              regularityNote: 'From *σ-εντι > *ἑντι > εἰσί(ν) with compensatory lengthening.',
              accentPos: 'atonal-enclitic',
              accentStatus: 'enclitic',
              isIrregularAccent: true,
              accentRule: 'Disyllabic enclitic with movable -ν (Smyth §768).',
              smythRef: 'Smyth §768',
              alternates: [{ form: 'ἔασι(ν)', dialect: 'Epic', attestation: 'epic-only' }],
            }),
          },
        ],
      },
      {
        tense: 'Impf',
        tenseLabel: 'Imperfect',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          {
            person: '1',
            singular: vCell('ἦ / ἦν', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, {
              isIrregular: true,
              regularityNote: 'Old Attic ἦ (< *ἦα), 4th-c. Attic ἦν; Koine innovates middle ἤμην.',
              accentPos: 'perispomenon',
              accentRule: 'Monosyllabic long-vowel circumflex.',
              smythRef: 'Smyth §768',
              koineVariants: [{ form: 'ἤμην', register: 'general', shiftType: 'Middle imperfect creation', note: 'Standard in Epictetus, LXX, and NT (replacing Attic ἦ / ἦν).', source: 'BDF §98' }],
            }),
            plural: vCell('ἦμεν', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, {
              isIrregular: true,
              accentPos: 'properispomenon',
              accentRule: 'Sōtēra law: long η + short -μεν.',
              smythRef: 'Smyth §768',
              koineVariants: [{ form: 'ἤμεθα', register: 'lxx-nt', shiftType: 'Middle imperfect leveling', note: 'Frequent in NT (Matt 23:30, Gal 4:3) alongside ἦμεν.', source: 'BDF §98' }],
            }),
          },
          {
            person: '2',
            singular: vCell('ἦσθα', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, {
              isIrregular: true,
              regularityNote: 'Archaic perfect-style ending -σθα in Attic.',
              accentPos: 'properispomenon',
              accentRule: 'Sōtēra law on long η + short -σθᾰ.',
              smythRef: 'Smyth §768',
              koineVariants: [{ form: 'ἦς', register: 'general', shiftType: 'Regularized 2sg imperfect', note: 'Replaces Attic ἦσθα in Polybius, Epictetus, LXX, and NT.', source: 'BDF §98' }],
            }),
            dual: vCell('ἦστον', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { isIrregular: true, accentRule: 'Attic dual.', smythRef: 'Smyth §768' }),
            plural: vCell('ἦτε', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { isIrregular: true, accentRule: 'Sōtēra circumflex.', smythRef: 'Smyth §768' }),
          },
          {
            person: '3',
            singular: vCell('ἦν', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { isIrregular: true, accentRule: 'Monosyllabic circumflex.', smythRef: 'Smyth §768' }),
            dual: vCell('ἤστην', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { isIrregular: true, accentRule: 'Long -την requires acute.', smythRef: 'Smyth §768' }),
            plural: vCell('ἦσαν', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { isIrregular: true, accentRule: 'Sōtēra circumflex on long η + short -σᾰν.', smythRef: 'Smyth §768' }),
          },
        ],
      },
      {
        tense: 'Pres',
        tenseLabel: 'Present',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Subj',
        moodLabel: 'Subjunctive',
        forms: [
          { person: '1', singular: vCell('ὦ', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '1', number: 'Sg' }, { uncontracted: 'ἔω', contractionApplied: 'έ + ω → ῶ', accentPos: 'perispomenon', accentRule: 'Contracted from Epic/Ionic ἔω.', smythRef: 'Smyth §768' }), plural: vCell('ὦμεν', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '1', number: 'Pl' }, { uncontracted: 'ἔωμεν', accentPos: 'properispomenon', accentRule: 'Contracted circumflex.', smythRef: 'Smyth §768' }) },
          { person: '2', singular: vCell('ᾖς', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Sg' }, { uncontracted: 'ἔῃς', accentPos: 'perispomenon', accentRule: 'Contracted circumflex.', smythRef: 'Smyth §768' }), dual: vCell('ἦτον', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Du' }, { accentRule: 'Contracted dual.' }), plural: vCell('ἦτε', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Pl' }, { uncontracted: 'ἔητε', accentPos: 'properispomenon', accentRule: 'Contracted circumflex.' }) },
          { person: '3', singular: vCell('ᾖ', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Sg' }, { uncontracted: 'ἔῃ', accentPos: 'perispomenon', accentRule: 'Contracted circumflex.', smythRef: 'Smyth §768' }), dual: vCell('ἦτον', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Du' }, { accentRule: 'Contracted dual.' }), plural: vCell('ὦσι(ν)', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Pl' }, { uncontracted: 'ἔωσι(ν)', accentPos: 'properispomenon', accentRule: 'Contracted circumflex.' }) },
        ],
      },
      {
        tense: 'Pres',
        tenseLabel: 'Present',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Opt',
        moodLabel: 'Optative',
        forms: [
          { person: '1', singular: vCell('εἴην', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '1', number: 'Sg' }, { isIrregular: true, accentRule: 'Athematic optative suffix -ιη- + recessive acute before long -ην.', smythRef: 'Smyth §768' }), plural: vCell('εἶμεν / εἴημεν', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '1', number: 'Pl' }, { isIrregular: true, accentRule: 'Short plural εἶμεν preferred in Attic prose.' }) },
          { person: '2', singular: vCell('εἴης', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Sg' }, { isIrregular: true, accentRule: 'Recessive acute before long -ης.' }), dual: vCell('εἶτον', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Du' }, { accentRule: 'Attic dual.' }), plural: vCell('εἶτε / εἴητε', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Pl' }, { isIrregular: true, accentRule: 'Short plural preferred in Attic.' }) },
          { person: '3', singular: vCell('εἴη', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Sg' }, { isIrregular: true, accentRule: 'Recessive acute before long -η.' }), dual: vCell('εἴτην', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Du' }, { accentRule: 'Attic dual.' }), plural: vCell('εἶεν / εἴησαν', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Pl' }, { isIrregular: true, accentRule: 'Short Attic 3pl εἶεν (also exclamation "well then!").' }) },
        ],
      },
      {
        tense: 'Pres',
        tenseLabel: 'Present',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Impv',
        moodLabel: 'Imperative',
        forms: [
          { person: '2', singular: vCell('ἴσθι', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Sg' }, { isIrregular: true, irregularityType: 'athematic-impv', regularityNote: 'Zero-grade athematic imperative -θι.', accentRule: 'Recessive paroxytone.', smythRef: 'Smyth §768' }), dual: vCell('ἔστον', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Du' }, { accentRule: 'Attic dual.' }), plural: vCell('ἔστε', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Pl' }, { isIrregular: true, accentRule: 'Recessive paroxytone (orthotone, unlike enclitic Ind. ἐστέ!).', smythRef: 'Smyth §768' }) },
          { person: '3', singular: vCell('ἔστω', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Sg' }, { isIrregular: true, accentRule: 'Recessive paroxytone.', koineVariants: [{ form: 'ἤτω', register: 'lxx-nt', shiftType: 'Koine 3sg imperative analogical creation', note: 'Attested in LXX (Ps 103:31) and NT (1 Cor 16:22, Jas 5:12).', source: 'BDF §98' }] }), dual: vCell('ἔστων', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Du' }, { accentRule: 'Attic dual.' }), plural: vCell('ἔστων / ἔστωσαν', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Pl' }, { isIrregular: true, accentRule: 'Attic ἔστων; Koine prefers ἔστωσαν.', koineVariants: [{ form: 'ἔστωσαν', register: 'general', shiftType: '-τωσαν 3pl imperative', note: 'Standard in Polybius, LXX, and NT.', source: 'BDF §84' }] }) },
        ],
      },
    );

    nonFinite.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell('εἶναι', { tense: 'Pres', voice: 'Act', mood: 'Inf' }, {
        isIrregular: true,
        accentPos: 'properispomenon',
        accentStatus: 'rule-shifted',
        accentRule: 'Athematic infinitive in -ναι takes fixed accent on penult (long ει + short -ναι → circumflex; Smyth §425a).',
        smythRef: 'Smyth §425a, §768',
        alternates: [{ form: 'ἔμμεναι / ἔμεναι', dialect: 'Epic', attestation: 'epic-only' }],
      }),
      participle: {
        masculine: vCell('ὤν', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { uncontracted: 'ἐών', accentPos: 'oxytone', accentRule: 'Monosyllabic oxytone participle (gen. ὄντος).', alternates: [{ form: 'ἐών', dialect: 'Epic / Ionic', attestation: 'ionic' }] }),
        feminine: vCell('οὖσα', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { fullQuantityForm: 'οὖσᾰ', uncontracted: 'ἐοῦσα', accentPos: 'properispomenon', accentRule: 'Sōtēra law: long ου + short -σᾰ.' }),
        neuter: vCell('ὄν', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { uncontracted: 'ἐόν', accentPos: 'oxytone', accentRule: 'Monosyllabic neuter participle.' }),
        genitiveMasc: 'ὄντος',
      },
    });
    return { matrices, nonFinite };
  }

  // Special Case 2: οἶδα (preterite-present Attic ablaut vs Koine regularization!)
  if (entry.conjugationType === 'preterite-present-oida') {
    matrices.push(
      {
        tense: 'Perf',
        tenseLabel: 'Present (= Perfect)',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          {
            person: '1',
            singular: vCell('οἶδα', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, {
              fullQuantityForm: 'οἶδᾰ',
              isIrregular: true,
              regularityNote: 'Unreduplicated o-grade perfect with present meaning.',
              accentPos: 'properispomenon',
              accentRule: 'Sōtēra law: long diphthong οι + short -ᾰ.',
              smythRef: 'Smyth §794',
            }),
            plural: vCell('ἴσμεν', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, {
              fullQuantityForm: 'ῐ̓́σμεν',
              isIrregular: true,
              irregularityType: 'ablaut-stem',
              regularityNote: 'Zero-grade athematic stem *ϝιδ-μεν → Attic ἴσμεν.',
              accentRule: 'Recessive acute on short ῐ.',
              smythRef: 'Smyth §794',
              koineVariants: [{ form: 'οἴδαμεν', register: 'general', shiftType: 'Paradigmatic leveling + analogical stem accent', note: 'Replaces Attic ἴσμεν across Epictetus, LXX, and NT (and increasingly in Polybius).', source: 'BDF §99' }],
              alternates: [{ form: 'ἴδμεν', dialect: 'Epic / Ionic', attestation: 'epic-only' }],
            }),
          },
          {
            person: '2',
            singular: vCell('οἶσθα', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, {
              fullQuantityForm: 'οἶσθᾰ',
              isIrregular: true,
              irregularityType: 'archaic-ending',
              regularityNote: 'Archaic Indo-European 2sg perfect ending -θα (*οἶδ-θα → οἶσθα).',
              accentPos: 'properispomenon',
              accentRule: 'Sōtēra circumflex before short -θᾰ.',
              smythRef: 'Smyth §794',
              koineVariants: [{ form: 'οἶδας', register: 'general', shiftType: 'Regularized 1st-perfect ending', note: 'Standard in Epictetus, LXX, and NT.', source: 'BDF §99' }],
            }),
            dual: vCell('ἴστον', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { isIrregular: true, accentRule: 'Zero-grade Attic dual.' }),
            plural: vCell('ἴστε', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, {
              fullQuantityForm: 'ῐ̓́στε',
              isIrregular: true,
              irregularityType: 'ablaut-stem',
              regularityNote: 'Zero-grade *ϝιδ-τε → ἴστε.',
              accentRule: 'Recessive acute on short ῐ.',
              smythRef: 'Smyth §794',
              koineVariants: [{ form: 'οἴδατε', register: 'general', shiftType: 'Paradigmatic leveling', note: 'Standard in Epictetus, LXX, and NT.', source: 'BDF §99' }],
            }),
          },
          {
            person: '3',
            singular: vCell('οἶδε(ν)', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { isIrregular: true, accentPos: 'properispomenon', accentRule: 'Sōtēra circumflex before short -ε(ν).', smythRef: 'Smyth §794' }),
            dual: vCell('ἴστον', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { isIrregular: true, accentRule: 'Zero-grade dual.' }),
            plural: vCell('ἴσασι(ν)', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, {
              macronizedForm: 'ἴσᾱσι(ν)',
              fullQuantityForm: 'ῐ̓́σᾱσῐ(ν)',
              isIrregular: true,
              irregularityType: 'ablaut-stem',
              regularityNote: 'Zero-grade stem + compensatory long -ᾱσι(ν).',
              accentPos: 'proparoxytone',
              accentRule: 'Short ultima -σῐ(ν) permits antepenult acute on short ῐ; compensatory -ᾱ- in penult.',
              historicalQuantityBasis: 'Short ῐ, long -ᾱ- (< *-αντι), short -ῐ(ν).',
              smythRef: 'Smyth §794',
              koineVariants: [{ form: 'οἴδασι(ν)', register: 'general', shiftType: 'Paradigmatic leveling', note: 'Standard in Epictetus, LXX, and NT.', source: 'BDF §99' }],
            }),
          },
        ],
      },
      {
        tense: 'Plup',
        tenseLabel: 'Imperfect (= Pluperfect)',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: vCell('ᾔδη / ᾔδειν', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { isIrregular: true, accentRule: 'Old Attic ᾔδη; later Attic & Koine ᾔδειν.', koineVariants: [{ form: 'ᾔδειν', register: 'general', shiftType: 'Late Attic/Koine -ειν pluperfect', note: 'Universal in Koine.', source: 'BDF §99' }] }), plural: vCell('ᾖσμεν / ᾔδεμεν', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { isIrregular: true, accentRule: 'Attic ᾖσμεν; Koine ᾔδειμεν.', koineVariants: [{ form: 'ᾔδειμεν', register: 'general', shiftType: 'Uniform -ει- pluperfect stem', note: 'Standard in Koine.', source: 'BDF §99' }] }) },
          { person: '2', singular: vCell('ᾔδησθα / ᾔδεις', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { isIrregular: true, accentRule: 'Attic ᾔδησθα; Koine ᾔδεις.', koineVariants: [{ form: 'ᾔδεις', register: 'general', shiftType: 'Uniform -ει- pluperfect', note: 'Standard in Koine.', source: 'BDF §99' }] }), plural: vCell('ᾖστε / ᾔδετε', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { isIrregular: true, accentRule: 'Koine ᾔδειτε.', koineVariants: [{ form: 'ᾔδειτε', register: 'general', shiftType: 'Uniform -ει- pluperfect', note: 'Standard in Koine.', source: 'BDF §99' }] }) },
          { person: '3', singular: vCell('ᾔδει(ν)', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { isIrregular: true, accentRule: 'Recessive acute before diphthong -ει.' }), plural: vCell('ᾖσαν / ᾔδεσαν', { tense: 'Plup', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { isIrregular: true, accentRule: 'Koine ᾔδεισαν.', koineVariants: [{ form: 'ᾔδεισαν', register: 'general', shiftType: 'Uniform -ει- pluperfect', note: 'Standard in Koine.', source: 'BDF §99' }] }) },
        ],
      },
    );
    nonFinite.push({
      tense: 'Perf',
      tenseLabel: 'Present (= Perfect)',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell('εἰδέναι', { tense: 'Perf', voice: 'Act', mood: 'Inf' }, {
        isIrregular: true,
        accentPos: 'paroxytone',
        accentStatus: 'rule-shifted',
        accentRule: 'Non-recessive infinitive rule: all perfect active infinitives in -έναι accent the penult (Smyth §425a).',
        smythRef: 'Smyth §425a, §794',
      }),
      participle: {
        masculine: vCell('εἰδώς', { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { accentPos: 'oxytone', accentStatus: 'rule-shifted', accentRule: 'Perfect active participles in -ώς are ALWAYS oxytone (non-recessive; Smyth §425b).' }),
        feminine: vCell('εἰδυῖα', { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { fullQuantityForm: 'εἰδυῖᾰ', accentPos: 'properispomenon', accentRule: 'Fixed penult circumflex on diphthong -υι- before short -ᾰ.' }),
        neuter: vCell('εἰδός', { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone perfect active participle.' }),
        genitiveMasc: 'εἰδότος',
      },
    });
    return { matrices, nonFinite };
  }

  // Special Case 3: τίθημι (athematic -μι)
  if (entry.conjugationType === 'athematic-tithemi') {
    matrices.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: vCell('τίθημι', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { fullQuantityForm: 'τῐ́θημῐ', isIrregular: true, regularityNote: 'Grassmann’s Law (*θί-θη-μι → τίθημι); full-grade sg. stem θη-.', accentRule: 'Recessive antepenult acute.', smythRef: 'Smyth §746' }), plural: vCell('τίθεμεν', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { fullQuantityForm: 'τῐ́θεμεν', isIrregular: true, regularityNote: 'Zero-grade plural stem θε-.', accentRule: 'Recessive antepenult acute.' }) },
        { person: '2', singular: vCell('τίθης', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { fullQuantityForm: 'τῐ́θης', isIrregular: true, accentRule: 'Recessive acute before long -ης.', koineVariants: [{ form: 'τιθεῖς', register: 'lxx-nt', shiftType: 'Thematic ε-contract shift', note: 'Appears in Koine alongside τίθης.', source: 'BDF §93' }] }), dual: vCell('τίθετον', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { isIrregular: true, accentRule: 'Zero-grade dual.' }), plural: vCell('τίθετε', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { fullQuantityForm: 'τῐ́θετε', isIrregular: true, accentRule: 'Zero-grade stem θε-.' }) },
        { person: '3', singular: vCell('τίθησι(ν)', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { fullQuantityForm: 'τῐ́θησῐ(ν)', isIrregular: true, accentRule: 'Recessive antepenult acute before short -σῐ(ν).' }), dual: vCell('τίθετον', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { isIrregular: true, accentRule: 'Zero-grade dual.' }), plural: vCell('τιθέασι(ν)', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { macronizedForm: 'τιθέᾱσι(ν)', fullQuantityForm: 'τῐθέᾱσῐ(ν)', isIrregular: true, regularityNote: 'Attic -ᾱσι(ν) with compensatory long ᾱ.', accentRule: 'Recessive antepenult acute on -θέ- before short -σῐ(ν).', koineVariants: [{ form: 'τιθοῦσι(ν)', register: 'lxx-nt', shiftType: 'Thematicization', note: 'Thematicized 3pl in Koine.', source: 'BDF §93' }] }) },
      ],
    });
    nonFinite.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell('τιθέναι', { tense: 'Pres', voice: 'Act', mood: 'Inf' }, { fullQuantityForm: 'τῐθέναι', isIrregular: true, accentPos: 'paroxytone', accentStatus: 'rule-shifted', accentRule: 'Athematic -ναι infinitives accent the penult (non-recessive; Smyth §425a).', smythRef: 'Smyth §425a' }),
      participle: {
        masculine: vCell('τιθείς', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { accentPos: 'oxytone', accentStatus: 'rule-shifted', accentRule: 'Athematic active participles are oxytone (Smyth §425b).' }),
        feminine: vCell('τιθεῖσα', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { fullQuantityForm: 'τῐθεῖσᾰ', accentPos: 'properispomenon', accentRule: 'Sōtēra law: long ει + short -σᾰ.' }),
        neuter: vCell('τιθέν', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone neuter participle.' }),
        genitiveMasc: 'τιθέντος',
      },
    });
    return { matrices, nonFinite };
  }

  // Special Case 4: Regular athematic -νυμι verbs (δείκνυμι, μείγνυμι, ζεύγνυμι)
  if (entry.conjugationType === 'athematic-numi') {
    const s = entry.presentStem; // e.g. δεικνυ
    const imp = entry.imperfectStem ?? `ἐ${s}`;
    const mkNu = (
      stemBase: string,
      ending: string,
      tense: 'Pres' | 'Impf',
      person: '1' | '2' | '3',
      number: 'Sg' | 'Du' | 'Pl',
      longNu: boolean,
      forceUltLong?: boolean,
      forceUltShort?: boolean,
    ) => {
      const macStem = longNu ? stemBase.replace(/υ$/, 'ῡ') : stemBase;
      const fullStem = longNu ? stemBase.replace(/υ$/, 'ῡ') : stemBase.replace(/υ$/, 'ῠ');
      return makeRecessiveCell(stemBase, ending, { tense, voice: 'Act', mood: 'Ind', person, number }, {
        macronStem: macStem,
        fullStem,
        forceUltimaLong: forceUltLong,
        forceUltimaShort: forceUltShort,
        preverbPrefix: tense === 'Impf' ? entry.preverbPrefix : undefined,
        vowelQuantityNotes: longNu ? 'Singular active stem carries long -νῡ- (Smyth §754).' : 'Plural/dual stem carries short -νῠ- (Smyth §754).',
      });
    };

    matrices.push(
      {
        tense: 'Pres',
        tenseLabel: 'Present',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: mkNu(s, 'μι', 'Pres', '1', 'Sg', true, false, true), plural: mkNu(s, 'μεν', 'Pres', '1', 'Pl', false) },
          { person: '2', singular: mkNu(s, 'ς', 'Pres', '2', 'Sg', true, true, false), dual: mkNu(s, 'τον', 'Pres', '2', 'Du', false), plural: mkNu(s, 'τε', 'Pres', '2', 'Pl', false) },
          { person: '3', singular: mkNu(s, 'σι(ν)', 'Pres', '3', 'Sg', true, false, true), dual: mkNu(s, 'τον', 'Pres', '3', 'Du', false), plural: mkNu(s, 'ασι(ν)', 'Pres', '3', 'Pl', false, false, true) },
        ],
      },
      {
        tense: 'Impf',
        tenseLabel: 'Imperfect',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: mkNu(imp, 'ν', 'Impf', '1', 'Sg', true, true, false), plural: mkNu(imp, 'μεν', 'Impf', '1', 'Pl', false) },
          { person: '2', singular: mkNu(imp, 'ς', 'Impf', '2', 'Sg', true, true, false), dual: mkNu(imp, 'τον', 'Impf', '2', 'Du', false), plural: mkNu(imp, 'τε', 'Impf', '2', 'Pl', false) },
          { person: '3', singular: mkNu(imp, '', 'Impf', '3', 'Sg', true, true, false), dual: mkNu(imp, 'την', 'Impf', '3', 'Du', false, true, false), plural: mkNu(imp, 'σαν', 'Impf', '3', 'Pl', false, false, true) },
        ],
      },
    );

    const infForm = applyAccentToSyllable(s + 'ναι', 1, 'acute');
    const ptcpM = applyAccentToSyllable(s + 'ς', 0, 'acute');
    const ptcpF = applyAccentToSyllable(s + 'σα', 1, 'circumflex');
    const ptcpN = applyAccentToSyllable(s + 'ν', 0, 'acute');
    nonFinite.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell(infForm, { tense: 'Pres', voice: 'Act', mood: 'Inf' }, {
        accentPos: 'paroxytone',
        accentStatus: 'rule-shifted',
        accentRule: 'Athematic -ναι infinitives accent the penult (Smyth §425a, §754).',
        smythRef: 'Smyth §425a, §754',
      }),
      participle: {
        masculine: vCell(ptcpM, { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { accentPos: 'oxytone', accentStatus: 'rule-shifted', accentRule: 'Athematic active participle in -νύς is oxytone (Smyth §425b).' }),
        feminine: vCell(ptcpF, { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { accentPos: 'properispomenon', accentRule: 'Properispomenon feminine -νῦσα (< *-νυ-ντ-ια).' }),
        neuter: vCell(ptcpN, { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone neuter participle.' }),
        genitiveMasc: applyAccentToSyllable(s + 'ντος', 1, 'acute'),
      },
    });
    return { matrices, nonFinite };
  }

  // Contract verbs (-άω, -έω, -όω, -άω→η)
  if (
    entry.conjugationType === 'contract-alpha' ||
    entry.conjugationType === 'contract-epsilon' ||
    entry.conjugationType === 'contract-omicron' ||
    entry.conjugationType === 'contract-eta'
  ) {
    const s = entry.presentStem;
    const sm = entry.presentStemMacron ?? s;
    const imp = entry.imperfectStem ?? `ἐ${s}`;
    const impm = entry.imperfectStemMacron ?? imp;
    const cv = entry.conjugationType === 'contract-alpha' || entry.conjugationType === 'contract-eta' ? 'α' : entry.conjugationType === 'contract-epsilon' ? 'ε' : 'ο';

    const presActMap: Record<string, [string, string, string, string]> =
      entry.conjugationType === 'contract-alpha'
        ? {
            '1s': ['ῶ', 'άω', 'ά + ω → ῶ', 'Accented ά + ω contracts with circumflex (Smyth §170, §385).'],
            '2s': ['ᾷς', 'άεις', 'ά + ει → ᾷ', 'Accented ά + ει contracts to ᾷ with iota subscript (Smyth §385).'],
            '3s': ['ᾷ', 'άει', 'ά + ει → ᾷ', 'Accented ά + ει contracts to ᾷ.'],
            '2d': ['ᾶτον', 'άετον', 'ά + ε → ᾶ', 'Accented ά + ε contracts to long ᾶ.'],
            '3d': ['ᾶτον', 'άετον', 'ά + ε → ᾶ', 'Accented ά + ε contracts to long ᾶ.'],
            '1p': ['ῶμεν', 'άομεν', 'ά + ο → ῶ', 'o-color dominates: accented ά + ο → ῶ.'],
            '2p': ['ᾶτε', 'άετε', 'ά + ε → ᾶ', 'e-color yields long α: accented ά + ε → ᾶ.'],
            '3p': ['ῶσι(ν)', 'άουσι(ν)', 'ά + ου → ῶ', 'o-color dominates: accented ά + ου → ῶ.'],
          }
        : entry.conjugationType === 'contract-eta'
          ? {
              '1s': ['ῶ', 'άω', 'ά + ω → ῶ', 'Irregular η-contract verb: contracts to ω before o-sounds, η/ῃ before e-sounds (Smyth §394).'],
              '2s': ['ῇς', 'άεις', 'ά + ει → ῇ (irreg. η-contract)', 'Irregular η-contract: α + ει → ῇ instead of normal α-contract ᾷ (Smyth §394).'],
              '3s': ['ῇ', 'άει', 'ά + ει → ῇ (irreg. η-contract)', 'Irregular η-contract: α + ει → ῇ (Smyth §394).'],
              '2d': ['ῆτον', 'άετον', 'ά + ε → ῆ', 'Irregular η-contract: α + ε → ῆ.'],
              '3d': ['ῆτον', 'άετον', 'ά + ε → ῆ', 'Irregular η-contract.'],
              '1p': ['ῶμεν', 'άομεν', 'ά + ο → ῶ', 'o-color dominates: α + ο → ῶ.'],
              '2p': ['ῆτε', 'άετε', 'ά + ε → ῆ (irreg. η-contract)', 'Irregular η-contract: α + ε → ῆ instead of ᾶ (Smyth §394).'],
              '3p': ['ῶσι(ν)', 'άουσι(ν)', 'ά + ου → ῶ', 'o-color dominates: α + ου → ῶ.'],
            }
          : entry.conjugationType === 'contract-epsilon'
            ? {
                '1s': ['ῶ', 'έω', 'έ + ω → ῶ', 'Accented έ + ω contracts to circumflex ῶ (Smyth §385).'],
                '2s': ['εῖς', 'έεις', 'έ + ει → εῖ', 'Accented έ + ει contracts to circumflex εῖ.'],
                '3s': ['εῖ', 'έει', 'έ + ει → εῖ', 'Accented έ + ει contracts to circumflex εῖ.'],
                '2d': ['εῖτον', 'έετον', 'έ + ε → εῖ', 'ε + ε yields spurious diphthong ει with circumflex.'],
                '3d': ['εῖτον', 'έετον', 'έ + ε → εῖ', 'ε + ε → εῖ.'],
                '1p': ['οῦμεν', 'έομεν', 'έ + ο → οῦ', 'ε + ο yields spurious diphthong ου with circumflex.'],
                '2p': ['εῖτε', 'έετε', 'έ + ε → εῖ', 'ε + ε yields spurious diphthong ει with circumflex.'],
                '3p': ['οῦσι(ν)', 'έουσι(ν)', 'έ + ου → οῦ', 'ε + ου contracts to circumflex οῦ.'],
              }
            : {
                '1s': ['ῶ', 'όω', 'ό + ω → ῶ', 'Accented ό + ω contracts to circumflex ῶ (Smyth §385).'],
                '2s': ['οῖς', 'όεις', 'ό + ει → οῖ', 'ο + genuine diphthong ει contracts to οῖ.'],
                '3s': ['οῖ', 'όει', 'ό + ει → οῖ', 'ο + ει contracts to οῖ.'],
                '2d': ['οῦτον', 'όετον', 'ό + ε → οῦ', 'ο + ε yields spurious diphthong ου with circumflex.'],
                '3d': ['οῦτον', 'όετον', 'ό + ε → οῦ', 'ο + ε → οῦ.'],
                '1p': ['οῦμεν', 'όομεν', 'ό + ο → οῦ', 'ο + ο yields spurious diphthong ου with circumflex.'],
                '2p': ['οῦτε', 'όετε', 'ό + ε → οῦ', 'ο + ε yields spurious diphthong ου with circumflex.'],
                '3p': ['οῦσι(ν)', 'όουσι(ν)', 'ό + ου → οῦ', 'ο + ου contracts to circumflex οῦ.'],
              };

    const mkContract = (key: string, person: '1' | '2' | '3', number: 'Sg' | 'Du' | 'Pl') => {
      const [end, uncontrEnd, rule, accRule] = presActMap[key];
      const f = (s + end).normalize('NFC');
      const mf = sm !== s ? (sm + end).normalize('NFC') : undefined;
      return vCell(f, { tense: 'Pres', voice: 'Act', mood: 'Ind', person, number }, {
        macronizedForm: mf,
        uncontracted: (sm + uncontrEnd).normalize('NFC'),
        contractionApplied: rule,
        isIrregular: entry.conjugationType === 'contract-eta',
        irregularityType: entry.conjugationType === 'contract-eta' ? 'eta-contract' : undefined,
        accentRule: accRule,
        smythRef: entry.conjugationType === 'contract-eta' ? 'Smyth §394' : 'Smyth §170, §385',
      });
    };

    matrices.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: mkContract('1s', '1', 'Sg'), plural: mkContract('1p', '1', 'Pl') },
        { person: '2', singular: mkContract('2s', '2', 'Sg'), dual: mkContract('2d', '2', 'Du'), plural: mkContract('2p', '2', 'Pl') },
        { person: '3', singular: mkContract('3s', '3', 'Sg'), dual: mkContract('3d', '3', 'Du'), plural: mkContract('3p', '3', 'Pl') },
      ],
    });

    // Imperfect Active of contract verb
    const impfActMap: Record<string, [string, string, string]> =
      entry.conjugationType === 'contract-alpha'
        ? {
            '1s': ['ων', 'αον', 'α + ο → ω'],
            '2s': ['ας', 'αες', 'α + ε → ᾱ'],
            '3s': ['α', 'αε', 'α + ε → ᾱ'],
            '1p': ['ῶμεν', 'άομεν', 'ά + ο → ῶ'],
            '2p': ['ᾶτε', 'άετε', 'ά + ε → ᾶ'],
            '3p': ['ων', 'αον', 'α + ο → ω'],
          }
        : entry.conjugationType === 'contract-eta'
          ? {
              '1s': ['ων', 'αον', 'α + ο → ω'],
              '2s': ['ης', 'αες', 'α + ε → η (irreg.)'],
              '3s': ['η', 'αε', 'α + ε → η (irreg.)'],
              '1p': ['ῶμεν', 'άομεν', 'ά + ο → ῶ'],
              '2p': ['ῆτε', 'άετε', 'ά + ε → ῆ (irreg.)'],
              '3p': ['ων', 'αον', 'α + ο → ω'],
            }
          : entry.conjugationType === 'contract-epsilon'
            ? {
                '1s': ['ουν', 'εον', 'ε + ο → ου'],
                '2s': ['εις', 'εες', 'ε + ε → ει'],
                '3s': ['ει', 'εε', 'ε + ε → ει'],
                '1p': ['οῦμεν', 'έομεν', 'έ + ο → οῦ'],
                '2p': ['εῖτε', 'έετε', 'έ + ε → εῖ'],
                '3p': ['ουν', 'εον', 'ε + ο → ου'],
              }
            : {
                '1s': ['ουν', 'οον', 'ο + ο → ου'],
                '2s': ['ους', 'οες', 'ο + ε → ου'],
                '3s': ['ου', 'οε', 'ο + ε → ου'],
                '1p': ['οῦμεν', 'όομεν', 'ό + ο → οῦ'],
                '2p': ['οῦτε', 'όετε', 'ό + ε → οῦ'],
                '3p': ['ουν', 'οον', 'ο + ο → ου'],
              };

    const mkImpf = (key: string, person: '1' | '2' | '3', number: 'Sg' | 'Pl') => {
      const [end, unEnd, rule] = impfActMap[key];
      const alreadyAcc = /[\u0301\u0342]/.test(end.normalize('NFD'));
      const f = alreadyAcc
        ? (imp + end).normalize('NFC')
        : applyRecessiveAccent(imp + end, { forceUltimaLong: true }).accented;
      const mf = impm !== imp
        ? (alreadyAcc ? (impm + end).normalize('NFC') : applyRecessiveAccent(impm + end, { forceUltimaLong: true }).accented)
        : undefined;
      const un = applyRecessiveAccent(impm + unEnd).accented;
      return vCell(f, { tense: 'Impf', voice: 'Act', mood: 'Ind', person, number }, {
        macronizedForm: mf,
        uncontracted: un,
        contractionApplied: rule,
        accentRule: alreadyAcc
          ? 'Accented stem vowel + ending contracts with circumflex (Smyth §170).'
          : 'Uncontracted accent lay before the contracting vowels; accent remains recessive outside contraction (Smyth §170).',
        smythRef: 'Smyth §170, §385',
      });
    };

    matrices.push({
      tense: 'Impf',
      tenseLabel: 'Imperfect',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: mkImpf('1s', '1', 'Sg'), plural: mkImpf('1p', '1', 'Pl') },
        { person: '2', singular: mkImpf('2s', '2', 'Sg'), plural: mkImpf('2p', '2', 'Pl') },
        { person: '3', singular: mkImpf('3s', '3', 'Sg'), plural: mkImpf('3p', '3', 'Pl') },
      ],
    });

    // Present Infinitive & Participle
    const infEnd =
      entry.conjugationType === 'contract-alpha'
        ? ['ᾶν', 'άειν', 'α + spurious ει (< *-εν) → ᾶν (NO iota subscript!)']
        : entry.conjugationType === 'contract-eta'
          ? ['ῆν', 'άειν', 'Irregular η-contract: α + spurious ει → ῆν (NO iota subscript!)']
          : entry.conjugationType === 'contract-epsilon'
            ? ['εῖν', 'έειν', 'ε + spurious ει → εῖν']
            : ['οῦν', 'όειν', 'ο + spurious ει (< *-εν) → οῦν (NOT *οῖν!)'];

    const ptcpEnds =
      entry.conjugationType === 'contract-alpha' || entry.conjugationType === 'contract-eta'
        ? ['ῶν', 'ῶσα', 'ῶν', 'ῶντος', 'άων']
        : ['ῶν', 'οῦσα', 'οῦν', 'οῦντος', `${cv}ων`];

    nonFinite.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell((s + infEnd[0]).normalize('NFC'), { tense: 'Pres', voice: 'Act', mood: 'Inf' }, {
        macronizedForm: sm !== s ? (sm + infEnd[0]).normalize('NFC') : undefined,
        uncontracted: (sm + infEnd[1]).normalize('NFC'),
        contractionApplied: infEnd[2],
        accentPos: 'perispomenon',
        accentRule: `Contracted active infinitive: ${infEnd[2]} (Smyth §385).`,
        smythRef: 'Smyth §385',
      }),
      participle: {
        masculine: vCell((s + ptcpEnds[0]).normalize('NFC'), { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, {
          macronizedForm: sm !== s ? (sm + ptcpEnds[0]).normalize('NFC') : undefined,
          uncontracted: (sm + ptcpEnds[4]).normalize('NFC'),
          accentPos: 'perispomenon',
          accentRule: 'Contracted present active participle takes circumflex.',
        }),
        feminine: vCell((s + ptcpEnds[1]).normalize('NFC'), { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, {
          macronizedForm: sm !== s ? (sm + ptcpEnds[1]).normalize('NFC') : undefined,
          accentPos: 'properispomenon',
          accentRule: 'Contracted feminine participle.',
        }),
        neuter: vCell((s + ptcpEnds[2]).normalize('NFC'), { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, {
          macronizedForm: sm !== s ? (sm + ptcpEnds[2]).normalize('NFC') : undefined,
          accentPos: 'perispomenon',
          accentRule: 'Contracted neuter participle.',
        }),
        genitiveMasc: (s + ptcpEnds[3]).normalize('NFC'),
      },
    });
    return { matrices, nonFinite };
  }

  // Deponent verbs (ἔρχομαι, γίγνομαι)
  if (entry.conjugationType === 'deponent') {
    const s = entry.presentStem;
    const sf = entry.presentStemFull;
    matrices.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'MidPass',
      voiceLabel: 'Middle / Deponent',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(s, 'ομαι', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Sg' }, { fullStem: sf, forceUltimaShort: true }), plural: makeRecessiveCell(s, 'ομεθα', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Pl' }, { fullStem: sf, forceUltimaShort: true }) },
        { person: '2', singular: makeRecessiveCell(s, 'ῃ', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Sg' }, { fullStem: sf, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'εσθον', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Du' }, { fullStem: sf }), plural: makeRecessiveCell(s, 'εσθε', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Pl' }, { fullStem: sf }) },
        { person: '3', singular: makeRecessiveCell(s, 'εται', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Sg' }, { fullStem: sf, forceUltimaShort: true }), dual: makeRecessiveCell(s, 'εσθον', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Du' }, { fullStem: sf }), plural: makeRecessiveCell(s, 'ονται', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Pl' }, { fullStem: sf, forceUltimaShort: true }) },
      ],
    });
    nonFinite.push({
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'MidPass',
      voiceLabel: 'Middle / Deponent',
      infinitive: makeRecessiveCell(s, 'εσθαι', { tense: 'Pres', voice: 'MidPass', mood: 'Inf' }, { fullStem: sf, forceUltimaShort: true }),
      participle: {
        masculine: makeRecessiveCell(s, 'ομενος', { tense: 'Pres', voice: 'MidPass', mood: 'Ptcp', gender: 'Masc' }, { fullStem: sf }),
        feminine: makeRecessiveCell(s, 'ομενη', { tense: 'Pres', voice: 'MidPass', mood: 'Ptcp', gender: 'Fem' }, { fullStem: sf, forceUltimaLong: true }),
        neuter: makeRecessiveCell(s, 'ομενον', { tense: 'Pres', voice: 'MidPass', mood: 'Ptcp', gender: 'Neut' }, { fullStem: sf }),
        genitiveMasc: makeRecessiveCell(s, 'ομενου', { tense: 'Pres', voice: 'MidPass', mood: 'Ptcp', gender: 'Masc' }, { forceUltimaLong: true }).form,
      },
    });
    return { matrices, nonFinite };
  }

  // Standard Thematic -ω & Liquid/Nasal verbs (λύω, κρίνω, πράττω, λέγω, λαμβάνω, βουλεύω)
  const s = entry.presentStem;
  const sm = entry.presentStemMacron;
  const sf = entry.presentStemFull;
  const imp = entry.imperfectStem ?? `ἐ${s}`;
  const impm = entry.imperfectStemMacron;

  matrices.push(
    {
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(s, 'ω', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaLong: true }), plural: makeRecessiveCell(s, 'ομεν', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: sm, fullStem: sf }) },
        { person: '2', singular: makeRecessiveCell(s, 'εις', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'ετον', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: sm, fullStem: sf }), plural: makeRecessiveCell(s, 'ετε', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: sm, fullStem: sf }) },
        { person: '3', singular: makeRecessiveCell(s, 'ει', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'ετον', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: sm, fullStem: sf }), plural: makeRecessiveCell(s, 'ουσι(ν)', { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: sm, fullStem: sf, forceUltimaShort: true }) },
      ],
    },
    {
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'MidPass',
      voiceLabel: 'Middle / Passive',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(s, 'ομαι', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaShort: true }), plural: makeRecessiveCell(s, 'ομεθα', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: sm, fullStem: sf, forceUltimaShort: true }) },
        { person: '2', singular: makeRecessiveCell(s, 'ῃ', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'εσθον', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: sm, fullStem: sf }), plural: makeRecessiveCell(s, 'εσθε', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: sm, fullStem: sf }) },
        { person: '3', singular: makeRecessiveCell(s, 'εται', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: sm, fullStem: sf, forceUltimaShort: true }), dual: makeRecessiveCell(s, 'εσθον', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: sm, fullStem: sf }), plural: makeRecessiveCell(s, 'ονται', { tense: 'Pres', voice: 'MidPass', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: sm, fullStem: sf, forceUltimaShort: true }) },
      ],
    },
    {
      tense: 'Impf',
      tenseLabel: 'Imperfect',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(imp, 'ον', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: impm }), plural: makeRecessiveCell(imp, 'ομεν', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: impm }) },
        { person: '2', singular: makeRecessiveCell(imp, 'ες', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: impm }), dual: makeRecessiveCell(imp, 'ετον', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: impm }), plural: makeRecessiveCell(imp, 'ετε', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: impm }) },
        { person: '3', singular: makeRecessiveCell(imp, 'ε(ν)', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: impm }), dual: makeRecessiveCell(imp, 'ετην', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: impm, forceUltimaLong: true }), plural: makeRecessiveCell(imp, 'ον', { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: impm }) },
      ],
    },
    {
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Subj',
      moodLabel: 'Subjunctive',
      forms: [
        { person: '1', singular: makeRecessiveCell(s, 'ω', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '1', number: 'Sg' }, { macronStem: sm, forceUltimaLong: true }), plural: makeRecessiveCell(s, 'ωμεν', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '1', number: 'Pl' }, { macronStem: sm }) },
        { person: '2', singular: makeRecessiveCell(s, 'ῃς', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Sg' }, { macronStem: sm, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'ητον', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Du' }, { macronStem: sm }), plural: makeRecessiveCell(s, 'ητε', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '2', number: 'Pl' }, { macronStem: sm }) },
        { person: '3', singular: makeRecessiveCell(s, 'ῃ', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Sg' }, { macronStem: sm, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'ητον', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Du' }, { macronStem: sm }), plural: makeRecessiveCell(s, 'ωσι(ν)', { tense: 'Pres', voice: 'Act', mood: 'Subj', person: '3', number: 'Pl' }, { macronStem: sm, forceUltimaShort: true }) },
      ],
    },
    {
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Opt',
      moodLabel: 'Optative',
      forms: [
        { person: '1', singular: makeRecessiveCell(s, 'οιμι', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '1', number: 'Sg' }, { macronStem: sm, isOptative: true }), plural: makeRecessiveCell(s, 'οιμεν', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '1', number: 'Pl' }, { macronStem: sm, isOptative: true }) },
        { person: '2', singular: makeRecessiveCell(s, 'οις', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Sg' }, { macronStem: sm, isOptative: true, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'οιτον', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Du' }, { macronStem: sm, isOptative: true }), plural: makeRecessiveCell(s, 'οιτε', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '2', number: 'Pl' }, { macronStem: sm, isOptative: true }) },
        { person: '3', singular: makeRecessiveCell(s, 'οι', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Sg' }, { macronStem: sm, isOptative: true, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'οιτην', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Du' }, { macronStem: sm, isOptative: true, forceUltimaLong: true }), plural: makeRecessiveCell(s, 'οιεν', { tense: 'Pres', voice: 'Act', mood: 'Opt', person: '3', number: 'Pl' }, { macronStem: sm, isOptative: true }) },
      ],
    },
    {
      tense: 'Pres',
      tenseLabel: 'Present',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Impv',
      moodLabel: 'Imperative',
      forms: [
        { person: '2', singular: makeRecessiveCell(s, 'ε', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Sg' }, { macronStem: sm }), dual: makeRecessiveCell(s, 'ετον', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Du' }, { macronStem: sm }), plural: makeRecessiveCell(s, 'ετε', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '2', number: 'Pl' }, { macronStem: sm }) },
        { person: '3', singular: makeRecessiveCell(s, 'ετω', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Sg' }, { macronStem: sm, forceUltimaLong: true }), dual: makeRecessiveCell(s, 'ετων', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Du' }, { macronStem: sm, forceUltimaLong: true }), plural: makeRecessiveCell(s, 'οντων', { tense: 'Pres', voice: 'Act', mood: 'Impv', person: '3', number: 'Pl' }, { macronStem: sm, forceUltimaLong: true, koineVariants: [{ form: applyRecessiveAccent(s + 'ετωσαν').accented, register: 'general', shiftType: '-έτωσαν 3pl imperative', note: 'Replaces Attic -όντων in Polybius, LXX, and NT.', source: 'BDF §84' }] }) },
      ],
    },
  );

  nonFinite.push({
    tense: 'Pres',
    tenseLabel: 'Present',
    voice: 'Act',
    voiceLabel: 'Active',
    infinitive: makeRecessiveCell(s, 'ειν', { tense: 'Pres', voice: 'Act', mood: 'Inf' }, { macronStem: sm, forceUltimaLong: true }),
    participle: {
      masculine: makeRecessiveCell(s, 'ων', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: sm, forceUltimaLong: true }),
      feminine: makeRecessiveCell(s, 'ουσα', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { macronStem: sm, forceUltimaShort: true }),
      neuter: makeRecessiveCell(s, 'ον', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { macronStem: sm }),
      genitiveMasc: makeRecessiveCell(s, 'οντος', { tense: 'Pres', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: sm }).form,
    },
  });

  return { matrices, nonFinite };
}

/** Generate Future, Aorist, and Perfect matrices from stem specs. */
function buildSecondaryTenseMatrices(entry: CuratedVerbEntry): { matrices: ConjugationMatrix[]; nonFinite: NonFiniteVerbForms[] } {
  const matrices: ConjugationMatrix[] = [];
  const nonFinite: NonFiniteVerbForms[] = [];

  // FUTURE
  if (entry.futureStem) {
    const fs = entry.futureStem;
    const fsm = entry.futureStemMacron;
    if (entry.futureIsContract) {
      matrices.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Act',
        voiceLabel: 'Active (Contract / Liquid)',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: vCell(fs + 'ῶ', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { uncontracted: (fsm ?? fs) + 'έω', contractionApplied: 'έ + ω → ῶ', accentPos: 'perispomenon', accentRule: 'Attic liquid/contract future: accented έ + ω → ῶ (Smyth §535).', smythRef: 'Smyth §535' }), plural: vCell(fs + 'οῦμεν', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { uncontracted: (fsm ?? fs) + 'έομεν', contractionApplied: 'έ + ο → οῦ', accentPos: 'properispomenon', accentRule: 'Contracted future circumflex.' }) },
          { person: '2', singular: vCell(fs + 'εῖς', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { uncontracted: (fsm ?? fs) + 'έεις', contractionApplied: 'έ + ει → εῖ', accentPos: 'perispomenon', accentRule: 'Contracted future circumflex.' }), dual: vCell(fs + 'εῖτον', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { uncontracted: (fsm ?? fs) + 'έετον', accentRule: 'Contracted dual.' }), plural: vCell(fs + 'εῖτε', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { uncontracted: (fsm ?? fs) + 'έετε', contractionApplied: 'έ + ε → εῖ', accentPos: 'properispomenon', accentRule: 'Contracted future circumflex.' }) },
          { person: '3', singular: vCell(fs + 'εῖ', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { uncontracted: (fsm ?? fs) + 'έει', contractionApplied: 'έ + ει → εῖ', accentPos: 'perispomenon', accentRule: 'Contracted future circumflex.' }), dual: vCell(fs + 'εῖτον', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { uncontracted: (fsm ?? fs) + 'έετον', accentRule: 'Contracted dual.' }), plural: vCell(fs + 'οῦσι(ν)', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { uncontracted: (fsm ?? fs) + 'έουσι(ν)', contractionApplied: 'έ + ου → οῦ', accentPos: 'properispomenon', accentRule: 'Contracted future circumflex.' }) },
        ],
      });
      nonFinite.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Act',
        voiceLabel: 'Active (Contract / Liquid)',
        infinitive: vCell((fs + 'εῖν').normalize('NFC'), { tense: 'Fut', voice: 'Act', mood: 'Inf' }, {
          uncontracted: (fsm ?? fs) + 'έειν',
          contractionApplied: 'έ + ειν → εῖν',
          accentPos: 'perispomenon',
          accentRule: 'Contracted Attic/liquid future active infinitive (-εῖν < -έειν; Smyth §535).',
          smythRef: 'Smyth §535',
        }),
        participle: {
          masculine: vCell((fs + 'ῶν').normalize('NFC'), { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { uncontracted: (fsm ?? fs) + 'έων', accentPos: 'perispomenon', accentRule: 'Contracted future participle.' }),
          feminine: vCell((fs + 'οῦσα').normalize('NFC'), { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { uncontracted: (fsm ?? fs) + 'έουσα', accentPos: 'properispomenon', accentRule: 'Contracted future participle.' }),
          neuter: vCell((fs + 'οῦν').normalize('NFC'), { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { uncontracted: (fsm ?? fs) + 'έον', accentPos: 'perispomenon', accentRule: 'Contracted future participle.' }),
          genitiveMasc: (fs + 'οῦντος').normalize('NFC'),
        },
      });
    } else if (entry.futureIsMiddle) {
      const isEimi = entry.conjugationType === 'athematic-eimi';
      matrices.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Mid',
        voiceLabel: 'Middle (Active Sense)',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: makeRecessiveCell(fs, 'ομαι', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: fsm, forceUltimaShort: true }), plural: makeRecessiveCell(fs, 'ομεθα', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: fsm, forceUltimaShort: true }) },
          { person: '2', singular: makeRecessiveCell(fs, 'ῃ', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: fsm, forceUltimaLong: true }), dual: makeRecessiveCell(fs, 'εσθον', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: fsm }), plural: makeRecessiveCell(fs, 'εσθε', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: fsm }) },
          {
            person: '3',
            singular: isEimi
              ? vCell('ἔσται', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '3', number: 'Sg' }, { isIrregular: true, regularityNote: 'Syncopated 3sg future (< *ἔσεται).', accentRule: 'Recessive acute on ἔσ-.', smythRef: 'Smyth §768', alternates: [{ form: 'ἔσσεται', dialect: 'Epic', attestation: 'epic-only' }] })
              : makeRecessiveCell(fs, 'εται', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: fsm, forceUltimaShort: true }),
            dual: makeRecessiveCell(fs, 'εσθον', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: fsm }),
            plural: makeRecessiveCell(fs, 'ονται', { tense: 'Fut', voice: 'Mid', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: fsm, forceUltimaShort: true }),
          },
        ],
      });
      nonFinite.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Mid',
        voiceLabel: 'Middle (Active Sense)',
        infinitive: makeRecessiveCell(fs, 'εσθαι', { tense: 'Fut', voice: 'Mid', mood: 'Inf' }, { macronStem: fsm, forceUltimaShort: true }),
        participle: {
          masculine: makeRecessiveCell(fs, 'ομενος', { tense: 'Fut', voice: 'Mid', mood: 'Ptcp', gender: 'Masc' }, { macronStem: fsm, forceUltimaShort: true }),
          feminine: makeRecessiveCell(fs, 'ομενη', { tense: 'Fut', voice: 'Mid', mood: 'Ptcp', gender: 'Fem' }, { macronStem: fsm, forceUltimaLong: true }),
          neuter: makeRecessiveCell(fs, 'ομενον', { tense: 'Fut', voice: 'Mid', mood: 'Ptcp', gender: 'Neut' }, { macronStem: fsm, forceUltimaShort: true }),
          genitiveMasc: makeRecessiveCell(fs, 'ομενου', { tense: 'Fut', voice: 'Mid', mood: 'Ptcp', gender: 'Masc' }, { macronStem: fsm, forceUltimaLong: true }).form,
        },
      });
    } else {
      matrices.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: makeRecessiveCell(fs, 'ω', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: fsm, forceUltimaLong: true }), plural: makeRecessiveCell(fs, 'ομεν', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: fsm }) },
          { person: '2', singular: makeRecessiveCell(fs, 'εις', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: fsm, forceUltimaLong: true }), dual: makeRecessiveCell(fs, 'ετον', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: fsm }), plural: makeRecessiveCell(fs, 'ετε', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: fsm }) },
          { person: '3', singular: makeRecessiveCell(fs, 'ει', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: fsm, forceUltimaLong: true }), dual: makeRecessiveCell(fs, 'ετον', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: fsm }), plural: makeRecessiveCell(fs, 'ουσι(ν)', { tense: 'Fut', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: fsm, forceUltimaShort: true }) },
        ],
      });
      nonFinite.push({
        tense: 'Fut',
        tenseLabel: 'Future',
        voice: 'Act',
        voiceLabel: 'Active',
        infinitive: makeRecessiveCell(fs, 'ειν', { tense: 'Fut', voice: 'Act', mood: 'Inf' }, { macronStem: fsm, forceUltimaLong: true }),
        participle: {
          masculine: makeRecessiveCell(fs, 'ων', { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: fsm, forceUltimaLong: true }),
          feminine: makeRecessiveCell(fs, 'ουσα', { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { macronStem: fsm, forceUltimaShort: true }),
          neuter: makeRecessiveCell(fs, 'ον', { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { macronStem: fsm, forceUltimaShort: true }),
          genitiveMasc: makeRecessiveCell(fs, 'οντος', { tense: 'Fut', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: fsm }).form,
        },
      });
    }
  }

  // AORIST
  if (entry.aoristType === 'first-sigmatic' || entry.aoristType === 'first-liquid') {
    const as = entry.aoristAugStem!;
    const us = entry.aoristUnaugStem!;
    const am = entry.aoristStemMacron;
    const augMac = am ? (as.startsWith('ἐ') ? 'ἐ' + am : am) : undefined;

    matrices.push(
      {
        tense: 'Aor',
        tenseLabel: 'Aorist (1st)',
        voice: 'Act',
        voiceLabel: 'Active',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: makeRecessiveCell(as, 'α', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: augMac, forceUltimaShort: true }), plural: makeRecessiveCell(as, 'αμεν', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: augMac }) },
          { person: '2', singular: makeRecessiveCell(as, 'ας', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: augMac, forceUltimaShort: true }), dual: makeRecessiveCell(as, 'ατον', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: augMac }), plural: makeRecessiveCell(as, 'ατε', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: augMac }) },
          { person: '3', singular: makeRecessiveCell(as, 'ε(ν)', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: augMac }), dual: makeRecessiveCell(as, 'ατην', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: augMac, forceUltimaLong: true }), plural: makeRecessiveCell(as, 'αν', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: augMac, forceUltimaShort: true }) },
        ],
      },
      {
        tense: 'Aor',
        tenseLabel: 'Aorist (1st)',
        voice: 'Mid',
        voiceLabel: 'Middle',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: makeRecessiveCell(as, 'αμην', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Sg' }, { macronStem: augMac, forceUltimaLong: true }), plural: makeRecessiveCell(as, 'αμεθα', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Pl' }, { macronStem: augMac, forceUltimaShort: true }) },
          { person: '2', singular: makeRecessiveCell(as, 'ω', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Sg' }, { macronStem: augMac, forceUltimaLong: true }), dual: makeRecessiveCell(as, 'ασθον', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Du' }, { macronStem: augMac }), plural: makeRecessiveCell(as, 'ασθε', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Pl' }, { macronStem: augMac }) },
          { person: '3', singular: makeRecessiveCell(as, 'ατο', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Sg' }, { macronStem: augMac }), dual: makeRecessiveCell(as, 'ασθην', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Du' }, { macronStem: augMac, forceUltimaLong: true }), plural: makeRecessiveCell(as, 'αντο', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Pl' }, { macronStem: augMac }) },
        ],
      },
    );

    // 1st aorist active infinitive — FIXED NON-RECESSIVE PENULT ACCENT! (Smyth §425a)
    const infBase = us + 'αι';
    const isLongPenult = entry.lemma.id === 'verb-lyo' || entry.lemma.id === 'verb-krino' || entry.lemma.id === 'verb-pratto' || entry.lemma.id === 'verb-bouleuo' || entry.lemma.id === 'verb-timao' || entry.lemma.id === 'verb-poieo' || entry.lemma.id === 'verb-deloo';
    const aorInfForm = applyAccentToSyllable(infBase, 1, isLongPenult ? 'circumflex' : 'acute');
    nonFinite.push({
      tense: 'Aor',
      tenseLabel: 'Aorist (1st)',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell(aorInfForm, { tense: 'Aor', voice: 'Act', mood: 'Inf' }, {
        accentPos: isLongPenult ? 'properispomenon' : 'paroxytone',
        accentStatus: 'rule-shifted',
        accentRule: 'Non-recessive infinitive rule: 1st aorist active infinitive ALWAYS accents the penult (circumflex if penult is long by nature, acute if short; Smyth §425a).',
        smythRef: 'Smyth §425a',
      }),
      participle: {
        masculine: makeRecessiveCell(us, 'ας', { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: am, forceUltimaLong: true }),
        feminine: makeRecessiveCell(us, 'ασα', { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { macronStem: am, forceUltimaShort: true }),
        neuter: makeRecessiveCell(us, 'αν', { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { macronStem: am, forceUltimaShort: true }),
        genitiveMasc: makeRecessiveCell(us, 'αντος', { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { macronStem: am }).form,
      },
    });
  } else if (entry.aoristType === 'second-thematic' && entry.aoristAugStem && entry.aoristUnaugStem) {
    const as = entry.aoristAugStem;
    const us = entry.aoristUnaugStem;

    if (entry.aoristIsMiddle) {
      matrices.push({
        tense: 'Aor',
        tenseLabel: 'Aorist (2nd)',
        voice: 'Mid',
        voiceLabel: 'Middle',
        mood: 'Ind',
        moodLabel: 'Indicative',
        forms: [
          { person: '1', singular: makeRecessiveCell(as, 'ομην', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Sg' }, { forceUltimaLong: true }), plural: makeRecessiveCell(as, 'ομεθα', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '1', number: 'Pl' }, { forceUltimaShort: true }) },
          { person: '2', singular: makeRecessiveCell(as, 'ου', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Sg' }, { forceUltimaLong: true }), plural: makeRecessiveCell(as, 'εσθε', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '2', number: 'Pl' }) },
          { person: '3', singular: makeRecessiveCell(as, 'ετο', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Sg' }), plural: makeRecessiveCell(as, 'οντο', { tense: 'Aor', voice: 'Mid', mood: 'Ind', person: '3', number: 'Pl' }) },
        ],
      });
    } else {
      const k1s = applyRecessiveAccent(as + 'α', { forceUltimaShort: true }).accented;
      const k3p = applyRecessiveAccent(as + 'αν', { forceUltimaShort: true }).accented;
      const k3pOsan = applyRecessiveAccent(as + 'οσαν', { forceUltimaShort: true }).accented;
      matrices.push(
        {
          tense: 'Aor',
          tenseLabel: 'Aorist (2nd)',
          voice: 'Act',
          voiceLabel: 'Active',
          mood: 'Ind',
          moodLabel: 'Indicative',
          forms: [
            {
              person: '1',
              singular: makeRecessiveCell(as, 'ον', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, {
                isIrregular: true,
                regularityNote: '2nd thematic aorist.',
                koineVariants: [{ form: k1s, register: 'lxx-nt', shiftType: '1st-aorist -α ending on 2nd aorist', note: 'Common in LXX and NT; Polybius preserves -ον.', source: 'BDF §81' }],
              }),
              plural: makeRecessiveCell(as, 'ομεν', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, {
                isIrregular: true,
                koineVariants: [{ form: applyRecessiveAccent(as + 'αμεν').accented, register: 'lxx-nt', shiftType: '1st-aorist -α- leveling', note: 'Frequent in LXX and NT.', source: 'BDF §81' }],
              }),
            },
            {
              person: '2',
              singular: makeRecessiveCell(as, 'ες', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { isIrregular: true }),
              dual: makeRecessiveCell(as, 'ετον', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { isIrregular: true }),
              plural: makeRecessiveCell(as, 'ετε', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, {
                isIrregular: true,
                koineVariants: [{ form: applyRecessiveAccent(as + 'ατε').accented, register: 'lxx-nt', shiftType: '1st-aorist -α- leveling', note: 'Frequent in LXX and NT.', source: 'BDF §81' }],
              }),
            },
            {
              person: '3',
              singular: makeRecessiveCell(as, 'ε(ν)', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { isIrregular: true }),
              dual: makeRecessiveCell(as, 'ετην', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { isIrregular: true, forceUltimaLong: true }),
              plural: makeRecessiveCell(as, 'ον', { tense: 'Aor', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, {
                isIrregular: true,
                koineVariants: [
                  { form: k3p, register: 'general', shiftType: '1st-aorist -αν ending on 2nd aorist', note: 'Widespread in LXX, NT, and Epictetus.', source: 'BDF §81' },
                  { form: k3pOsan, register: 'lxx-nt', shiftType: 'Koine -οσαν 3pl ending', note: 'Distinctive LXX/NT vernacular 3pl.', source: 'BDF §84' },
                ],
              }),
            },
          ],
        },
        {
          tense: 'Aor',
          tenseLabel: 'Aorist (2nd)',
          voice: 'Act',
          voiceLabel: 'Active',
          mood: 'Impv',
          moodLabel: 'Imperative',
          forms: [
            {
              person: '2',
              singular: entry.irregularAoristImpv2Sg
                ? vCell(entry.irregularAoristImpv2Sg.attic, { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '2', number: 'Sg' }, {
                    isIrregular: true,
                    irregularityType: 'irregular-accent',
                    regularityNote: 'One of the 5 Attic 2nd-aorist active imperatives accented on the ultima (εἰπέ, ἐλθέ, εὑρέ, ἰδέ, λαβέ).',
                    accentPos: 'oxytone',
                    accentStatus: 'irregular-exception',
                    isIrregularAccent: true,
                    accentRule: `Irregular accent exception: oxytone ${entry.irregularAoristImpv2Sg.attic} breaks finite verb recessive accentuation (${entry.irregularAoristImpv2Sg.smythRef}).`,
                    smythRef: entry.irregularAoristImpv2Sg.smythRef,
                    koineVariants: entry.irregularAoristImpv2Sg.koineForm
                      ? [{ form: entry.irregularAoristImpv2Sg.koineForm, register: 'lxx-nt', shiftType: 'Koine imperative / particle accent', note: entry.irregularAoristImpv2Sg.koineNote ?? '', source: 'BDF §101' }]
                      : undefined,
                  })
                : makeRecessiveCell(us, 'ε', { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '2', number: 'Sg' }),
              dual: makeRecessiveCell(us, 'ετον', { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '2', number: 'Du' }),
              plural: makeRecessiveCell(us, 'ετε', { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '2', number: 'Pl' }),
            },
            {
              person: '3',
              singular: makeRecessiveCell(us, 'ετω', { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '3', number: 'Sg' }, { forceUltimaLong: true }),
              plural: makeRecessiveCell(us, 'οντων', { tense: 'Aor', voice: 'Act', mood: 'Impv', person: '3', number: 'Pl' }, { forceUltimaLong: true }),
            },
          ],
        },
      );

      // Non-recessive 2nd Aorist Active Infinitive (-εῖν) & Participle (-ών)
      nonFinite.push({
        tense: 'Aor',
        tenseLabel: 'Aorist (2nd)',
        voice: 'Act',
        voiceLabel: 'Active',
        infinitive: vCell((us + 'εῖν').normalize('NFC'), { tense: 'Aor', voice: 'Act', mood: 'Inf' }, {
          isIrregular: true,
          accentPos: 'perispomenon',
          accentStatus: 'irregular-exception',
          isIrregularAccent: true,
          accentRule: 'Non-recessive 2nd aorist active infinitive ALWAYS takes a circumflex on the ultima (-εῖν; Smyth §425a).',
          smythRef: 'Smyth §425a',
        }),
        participle: {
          masculine: vCell((us + 'ών').normalize('NFC'), { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, {
            accentPos: 'oxytone',
            accentStatus: 'rule-shifted',
            accentRule: '2nd aorist active participle is ALWAYS oxytone (-ών, -οῦσα, -όν; Smyth §425b).',
            smythRef: 'Smyth §425b',
          }),
          feminine: vCell((us + 'οῦσα').normalize('NFC'), { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { accentPos: 'properispomenon', accentRule: 'Fixed penult circumflex (-οῦσᾰ).' }),
          neuter: vCell((us + 'όν').normalize('NFC'), { tense: 'Aor', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone neuter participle.' }),
          genitiveMasc: (us + 'όντος').normalize('NFC'),
        },
      });
    }
  }

  // PERFECT ACTIVE
  if (entry.perfectActStem && entry.conjugationType !== 'preterite-present-oida') {
    const ps = entry.perfectActStem;
    const pf = entry.perfectActStemFull;
    matrices.push({
      tense: 'Perf',
      tenseLabel: 'Perfect',
      voice: 'Act',
      voiceLabel: 'Active',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(ps, 'α', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' }, { fullStem: pf, forceUltimaShort: true }), plural: makeRecessiveCell(ps, 'αμεν', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Pl' }, { fullStem: pf }) },
        { person: '2', singular: makeRecessiveCell(ps, 'ας', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Sg' }, { fullStem: pf, forceUltimaShort: true }), dual: makeRecessiveCell(ps, 'ατον', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Du' }, { fullStem: pf }), plural: makeRecessiveCell(ps, 'ατε', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '2', number: 'Pl' }, { fullStem: pf }) },
        { person: '3', singular: makeRecessiveCell(ps, 'ε(ν)', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, { fullStem: pf }), dual: makeRecessiveCell(ps, 'ατον', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Du' }, { fullStem: pf }), plural: makeRecessiveCell(ps, 'ασι(ν)', { tense: 'Perf', voice: 'Act', mood: 'Ind', person: '3', number: 'Pl' }, { fullStem: pf, forceUltimaShort: true, koineVariants: [{ form: applyRecessiveAccent(ps + 'αν', { forceUltimaShort: true }).accented, register: 'lxx-nt', shiftType: 'Koine 3pl perfect -αν', note: '3pl perfect ending -αν attested in NT/LXX and papyri.', source: 'BDF §83' }] }) },
      ],
    });
    nonFinite.push({
      tense: 'Perf',
      tenseLabel: 'Perfect',
      voice: 'Act',
      voiceLabel: 'Active',
      infinitive: vCell(applyAccentToSyllable(ps + 'εναι', 1, 'acute'), { tense: 'Perf', voice: 'Act', mood: 'Inf' }, {
        accentPos: 'paroxytone',
        accentStatus: 'rule-shifted',
        accentRule: 'Non-recessive rule: perfect active infinitive in -έναι ALWAYS accents the penult (Smyth §425a).',
        smythRef: 'Smyth §425a',
      }),
      participle: {
        masculine: vCell(applyAccentToSyllable(ps + 'ως', 0, 'acute'), { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Masc' }, { accentPos: 'oxytone', accentStatus: 'rule-shifted', accentRule: 'Perfect active participles in -ώς are ALWAYS oxytone (Smyth §425b).' }),
        feminine: vCell(applyAccentToSyllable(ps + 'υια', 1, 'circumflex'), { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Fem' }, { accentPos: 'properispomenon', accentRule: 'Fixed penult circumflex on -υῖᾰ.' }),
        neuter: vCell(applyAccentToSyllable(ps + 'ος', 0, 'acute'), { tense: 'Perf', voice: 'Act', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone neuter perfect participle.' }),
        genitiveMasc: applyAccentToSyllable(ps + 'οτος', 1, 'acute'),
      },
    });
  }

  // AORIST PASSIVE (when stem is available, e.g. ὤφθην / ὀφθῆναι, ἐλύθην / λυθῆναι)
  if (entry.aoristPassAugStem && entry.aoristPassUnaugStem) {
    const pas = entry.aoristPassAugStem;
    const pus = entry.aoristPassUnaugStem;
    const ppOpts = { preverbPrefix: entry.preverbPrefix };
    matrices.push({
      tense: 'Aor',
      tenseLabel: 'Aorist',
      voice: 'Pass',
      voiceLabel: 'Passive',
      mood: 'Ind',
      moodLabel: 'Indicative',
      forms: [
        { person: '1', singular: makeRecessiveCell(pas, 'ην', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '1', number: 'Sg' }, { ...ppOpts, forceUltimaLong: true }), plural: makeRecessiveCell(pas, 'ημεν', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '1', number: 'Pl' }, ppOpts) },
        { person: '2', singular: makeRecessiveCell(pas, 'ης', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '2', number: 'Sg' }, { ...ppOpts, forceUltimaLong: true }), dual: makeRecessiveCell(pas, 'ητον', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '2', number: 'Du' }, ppOpts), plural: makeRecessiveCell(pas, 'ητε', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '2', number: 'Pl' }, ppOpts) },
        { person: '3', singular: makeRecessiveCell(pas, 'η', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '3', number: 'Sg' }, { ...ppOpts, forceUltimaLong: true }), dual: makeRecessiveCell(pas, 'ητην', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '3', number: 'Du' }, { ...ppOpts, forceUltimaLong: true }), plural: makeRecessiveCell(pas, 'ησαν', { tense: 'Aor', voice: 'Pass', mood: 'Ind', person: '3', number: 'Pl' }, ppOpts) },
      ],
    });
    nonFinite.push({
      tense: 'Aor',
      tenseLabel: 'Aorist',
      voice: 'Pass',
      voiceLabel: 'Passive',
      infinitive: vCell((pus + 'ῆναι').normalize('NFC'), { tense: 'Aor', voice: 'Pass', mood: 'Inf' }, {
        accentPos: 'properispomenon',
        accentStatus: 'rule-shifted',
        accentRule: 'Non-recessive rule: aorist passive infinitive in -ῆναι ALWAYS takes a circumflex on the penult -ῆ- (Smyth §425a).',
        smythRef: 'Smyth §425a',
      }),
      participle: {
        masculine: vCell((pus + 'είς').normalize('NFC'), { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', gender: 'Masc' }, { accentPos: 'oxytone', accentStatus: 'rule-shifted', accentRule: 'Aorist passive participle in -είς is ALWAYS oxytone (Smyth §425b).' }),
        feminine: vCell((pus + 'εῖσα').normalize('NFC'), { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', gender: 'Fem' }, { accentPos: 'properispomenon', accentRule: 'Fixed penult circumflex on -εῖσᾰ.' }),
        neuter: vCell((pus + 'έν').normalize('NFC'), { tense: 'Aor', voice: 'Pass', mood: 'Ptcp', gender: 'Neut' }, { accentPos: 'oxytone', accentRule: 'Oxytone neuter aorist passive participle.' }),
        genitiveMasc: (pus + 'έντος').normalize('NFC'),
      },
    });
  }

  return { matrices, nonFinite };
}

function adaptVerbCellForDialect(cell: InflectedFormCell, dialectMode: DialectMode): InflectedFormCell {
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

function adaptMatrixForDialect(matrix: ConjugationMatrix, dialectMode: DialectMode): ConjugationMatrix {
  if (dialectMode === 'attic') return matrix;
  const optNote =
    matrix.mood === 'Opt'
      ? matrix.tense === 'Fut'
        ? 'Future Optative is extinct in Hellenistic Koine (BDF §65).'
        : 'Optative mood recedes sharply in vernacular Koine (LXX/NT preserve mainly fossilized wishes like μὴ γένοιτο), though literary Hellenistic prose (Polybius, Plutarch) retains active optatives (BDF §65, §384).'
      : 'Broad Hellenistic Koine mode: Dual number is obsolete in living Koine prose; vowel quantities hidden by default due to isochrony.';

  return {
    ...matrix,
    koineCategoryNote: optNote,
    forms: matrix.forms.map((row) => ({
      person: row.person,
      singular: row.singular ? adaptVerbCellForDialect(row.singular, dialectMode) : undefined,
      dual: undefined,
      plural: row.plural ? adaptVerbCellForDialect(row.plural, dialectMode) : undefined,
    })),
  };
}

function adaptPPForDialect(p: PrincipalPartEntry, dialectMode: DialectMode): PrincipalPartEntry {
  if (dialectMode === 'attic') return p;
  const primaryKoine =
    p.koineVariants?.find((v) => v.register === 'general') ??
    p.koineVariants?.find((v) => v.register === 'lxx-nt');
  const pan = applyPanKoineOrthography(p.form);
  if (!primaryKoine && pan.shifts.length === 0) return p;
  return {
    ...p,
    form: primaryKoine ? primaryKoine.form : pan.form,
  };
}

export function findCuratedVerb(query: string): CuratedVerbEntry | null {
  const norm = stripQuantityMarks(normalizeGreekInput(query));
  const bare = stripDiacritics(norm);
  if (!bare) return null;

  for (const entry of CURATED_VERBS) {
    if (
      stripDiacritics(entry.lemma.headword) === bare ||
      (entry.lemma.uncontractedHeadword && stripDiacritics(entry.lemma.uncontractedHeadword) === bare) ||
      (entry.lemma.koineHeadword && stripDiacritics(entry.lemma.koineHeadword) === bare) ||
      entry.aliases.some((a) => stripDiacritics(a) === bare)
    ) {
      return entry;
    }
  }
  return null;
}

/**
 * Resolve a preverb-compound verb (e.g. καθοράω, καθορῶ, κατόψομαι, κατεῖδον, ἀποδίδωμι,
 * παραλαμβάνω, ἐξέρχομαι, ὑφίστημι) against curated and DCC simplex verbs with exact
 * Attic rough/smooth breathing elision and aspiration sandhi.
 */
function findCompoundVerb(normalized: string): { entry: CuratedVerbEntry; verbalAdjStem?: string } | null {
  const splits = findPreverbSplits(normalized);
  for (const split of splits) {
    // 1. Try curated simplex verbs (checking headword, uncontracted headword, Koine headword, aliases, and principal parts)
    for (const simplex of CURATED_VERBS) {
      const candidateForms = [
        simplex.lemma.headword,
        simplex.lemma.uncontractedHeadword,
        simplex.lemma.koineHeadword,
        ...simplex.aliases,
        ...simplex.principalParts.flatMap((pp) => (pp.form ? pp.form.split('/').map((s) => s.trim()) : [])),
      ].filter((f): f is string => Boolean(f && f !== '—'));

      const matchedForm = candidateForms.find((f) => {
        if (stripDiacritics(f) !== split.bareRemainder) return false;
        // Skip diacritic-free aliases when checking breathing if a real accented form exists
        const hasBreathingOrCons =
          classifyGreekOnset(f) === 'cons' || /[\u0313\u0314]/.test(f.normalize('NFD'));
        if (!hasBreathingOrCons) return false;
        return onsetMatchesPreverbRequirement(classifyGreekOnset(f), split.requires);
      });

      if (matchedForm) {
        const composed = composeCompoundVerbEntry(split.spec, simplex);
        const derivedSimplex = deriveRegularVerbStems(simplex.lemma.uncontractedHeadword ?? simplex.lemma.headword);
        const verbalAdjStem = derivedSimplex
          ? attachPreverbToGreekForm(split.spec, derivedSimplex.verbalAdjStem)
          : undefined;
        return { entry: composed, verbalAdjStem };
      }
    }

    // 2. Try DCC 517-lemma core simplex verbs
    const dccSimplex = findDccVerb(split.remainder);
    if (dccSimplex) {
      const onset = classifyGreekOnset(dccSimplex.headword);
      const ppMatch = (dccSimplex.principalParts ?? []).find(
        (pp) => stripDiacritics(pp) === split.bareRemainder && onsetMatchesPreverbRequirement(classifyGreekOnset(pp), split.requires),
      );
      if (onsetMatchesPreverbRequirement(onset, split.requires) || ppMatch) {
        const adapted = dccVerbToCuratedEntry(dccSimplex);
        if (adapted) {
          const composed = composeCompoundVerbEntry(split.spec, adapted.entry);
          return {
            entry: composed,
            verbalAdjStem: attachPreverbToGreekForm(split.spec, adapted.verbalAdjStem),
          };
        }
      }
    }
  }
  return null;
}

/** Expanded deterministic rule-based conjugator for unlisted regular -ω, contract, stop-stem, liquid/nasal, -νυμι, vowel-augmented, and preverb-compound verbs. */
function conjugateByRules(
  normalized: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): ConjugationResponse | null {
  const derived = deriveRegularVerbStems(normalized);
  if (!derived) return null;

  const futForm = derived.futureIsContract
    ? (derived.futureStem + 'ῶ').normalize('NFC')
    : derived.conjType === 'deponent'
      ? applyRecessiveAccent(derived.futureStem + 'ομαι', { forceUltimaShort: true }).accented
      : applyRecessiveAccent(derived.futureStem + 'ω', { forceUltimaLong: true }).accented;

  const aorForm = derived.conjType === 'deponent'
    ? applyCompoundSafeRecessiveAccent(derived.aoristAugStem + 'αμην', derived.preverbPrefix, { forceUltimaLong: true }).accented
    : applyCompoundSafeRecessiveAccent(derived.aoristAugStem + 'α', derived.preverbPrefix, { forceUltimaShort: true }).accented;

  const ppEntries: PrincipalPartEntry[] = [
    {
      index: 1,
      label: 'Present',
      form: derived.headword,
      uncontracted: derived.uncontractedHeadword,
      derivationStatus: 'expected-regular',
      rootDerivation: `Present stem: ${derived.presentStem}-`,
      isIrregular: false,
      accentAnalysis: { positionType: classifyAccentPosition(derived.headword), status: 'default-regular', isIrregularAccent: false, ruleApplied: 'Standard present accent.' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      isDefective: false,
    },
    {
      index: 2,
      label: 'Future',
      form: futForm,
      uncontracted: derived.futureIsContract ? (derived.futureStem + 'έω').normalize('NFC') : undefined,
      derivationStatus: derived.futureIsContract || derived.classLabel.includes('Stop-Stem') ? 'regular-phonological' : 'expected-regular',
      rootDerivation: derived.stemNote,
      isIrregular: false,
      accentAnalysis: { positionType: classifyAccentPosition(futForm), status: 'default-regular', isIrregularAccent: false, ruleApplied: derived.futureIsContract ? 'Contracted liquid/Attic future circumflex (Smyth §535, §538).' : 'Recessive finite accent.' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      isDefective: false,
    },
    {
      index: 3,
      label: 'Aorist',
      form: aorForm,
      derivationStatus: derived.aoristType === 'first-liquid' || derived.classLabel.includes('Stop-Stem') || Boolean(derived.preverbPrefix) ? 'regular-phonological' : 'expected-regular',
      rootDerivation: derived.preverbPrefix
        ? `Preverb ${derived.preverbPrefix}- + internal augment + stem (${derived.stemNote})`
        : derived.stemNote,
      isIrregular: false,
      accentAnalysis: { positionType: classifyAccentPosition(aorForm), status: derived.preverbPrefix ? 'rule-shifted' : 'default-regular', isIrregularAccent: false, ruleApplied: derived.preverbPrefix ? 'Compound recessive accent cannot recede past augment (Smyth §426).' : 'Recessive finite accent.' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      isDefective: false,
    },
  ];

  if (derived.perfectActStem) {
    const perfForm = applyRecessiveAccent(derived.perfectActStem + 'α', { forceUltimaShort: true }).accented;
    ppEntries.push({
      index: 4,
      label: 'Perfect Active',
      form: perfForm,
      derivationStatus: 'expected-regular',
      rootDerivation: `Reduplicated stem ${derived.perfectActStem}- + -α`,
      isIrregular: false,
      accentAnalysis: { positionType: classifyAccentPosition(perfForm), status: 'default-regular', isIrregularAccent: false, ruleApplied: 'Recessive finite accent.' },
      attestation: 'attic-prose',
      isHypothetical: false,
      isPoeticOnly: false,
      isDefective: false,
    });
  }

  const syntheticEntry: CuratedVerbEntry = {
    aliases: [normalized, derived.headword],
    conjugationType: derived.conjType,
    preverbPrefix: derived.preverbPrefix,
    presentStem: derived.presentStem,
    imperfectStem: derived.imperfectStem,
    futureStem: derived.futureStem,
    futureIsMiddle: derived.conjType === 'deponent',
    futureIsContract: derived.futureIsContract,
    aoristType: derived.aoristType,
    aoristAugStem: derived.aoristAugStem,
    aoristUnaugStem: derived.aoristUnaugStem,
    aoristIsMiddle: derived.conjType === 'deponent',
    perfectActStem: derived.perfectActStem,
    lemma: {
      id: `rule-verb-${stripDiacritics(normalized)}`,
      headword: derived.headword,
      uncontractedHeadword: derived.uncontractedHeadword,
      partOfSpeech: 'verb',
      gloss: `${derived.classLabel.toLowerCase()} (algorithmically conjugated)`,
      inflectionClass: `${derived.classLabel} (deterministic rule generation)`,
      phenomenaTags: [
        ...(derived.conjType.startsWith('contract') ? ['Contract'] : []),
        ...(derived.preverbPrefix ? ['Compound'] : []),
        'Accent Rules',
      ],
      isIrregular: false,
      regularitySummary: `${derived.stemNote} Consult LSJ or enable AI fallback for irregular principal parts.`,
      defaultAccent: {
        position: 'recessive',
        label: derived.preverbPrefix ? 'Recessive (compound augment-blocked)' : 'Recessive on finite forms',
        ruleSummary: derived.preverbPrefix
          ? 'Finite compound forms take recessive accent blocked from receding past the augment (Smyth §424, §426).'
          : 'Finite forms take recessive accent (Smyth §424).',
        smythRef: derived.preverbPrefix ? 'Smyth §424, §426' : 'Smyth §424',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      sources: [{ authority: 'Smyth', citation: derived.smythRef, note: derived.classLabel }],
      nuances: [derived.stemNote, 'Generated by deterministic Attic rule engine; principal parts reflect regular phonological derivations.'],
      provenance: 'deterministic-rules',
    },
    principalParts: ppEntries,
  };

  const pres = buildPresentMatrices(syntheticEntry);
  const sec = buildSecondaryTenseMatrices(syntheticEntry);
  const va = buildVerbalAdjectives(derived.verbalAdjStem);

  return {
    schemaVersion: '1.2.0',
    operation: 'conjugate',
    query: normalized,
    dialectMode,
    quantityMode,
    lemma: syntheticEntry.lemma,
    principalParts: syntheticEntry.principalParts.map((p) => adaptPPForDialect(p, dialectMode)),
    matrices: [...pres.matrices, ...sec.matrices].map((m) => adaptMatrixForDialect(m, dialectMode)),
    nonFinite: [...pres.nonFinite, ...sec.nonFinite],
    verbalAdjectives: {
      passivePossible: adaptVerbCellForDialect(va.passivePossible, dialectMode),
      obligation: adaptVerbCellForDialect(va.obligation, dialectMode),
    },
  };
}

/** Generate a full ConjugationResponse directly from any CuratedVerbEntry (used by curated, open-corpus, and Firestore overrides). */
export function conjugateFromCuratedEntry(
  entry: CuratedVerbEntry,
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
  verbalAdjStemOverride?: string,
): ConjugationResponse {
  const effectiveQuantity: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const pres = buildPresentMatrices(entry);
  const sec = buildSecondaryTenseMatrices(entry);
  const vaStem =
    verbalAdjStemOverride ??
    deriveRegularVerbStems(entry.lemma.uncontractedHeadword ?? entry.lemma.headword)?.verbalAdjStem;
  const va = vaStem ? buildVerbalAdjectives(vaStem) : undefined;

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'conjugate',
    query: rawQuery,
    dialectMode,
    quantityMode: effectiveQuantity,
    lemma: entry.lemma,
    principalParts: entry.principalParts.map((p) => adaptPPForDialect(p, dialectMode)),
    matrices: [...pres.matrices, ...sec.matrices].map((m) => adaptMatrixForDialect(m, dialectMode)),
    nonFinite: [...pres.nonFinite, ...sec.nonFinite],
    verbalAdjectives: va
      ? {
          passivePossible: adaptVerbCellForDialect(va.passivePossible, dialectMode),
          obligation: adaptVerbCellForDialect(va.obligation, dialectMode),
        }
      : undefined,
  });
}

/** Main deterministic conjugator entry point. */
export function conjugateDeterministic(
  rawQuery: string,
  dialectMode: DialectMode = 'attic',
  quantityMode?: QuantityMode,
): ConjugationResponse | null {
  const effectiveQuantity: QuantityMode = quantityMode ?? (dialectMode === 'koine' ? 'standard' : 'macrons');
  const normalized = stripQuantityMarks(normalizeGreekInput(rawQuery));
  if (!normalized) return null;

  // 1. Hand-curated philological verbs (highest authority)
  const curated = findCuratedVerb(normalized);
  if (curated) {
    return conjugateFromCuratedEntry(curated, rawQuery, dialectMode, effectiveQuantity);
  }

  // 2. Dickinson College Commentaries (DCC) 517-lemma Greek Core Vocabulary (CC BY-SA 3.0)
  const dcc = findDccVerb(normalized);
  if (dcc) {
    const adapted = dccVerbToCuratedEntry(dcc);
    if (adapted) {
      return conjugateFromCuratedEntry(adapted.entry, rawQuery, dialectMode, effectiveQuantity, adapted.verbalAdjStem);
    }
  }

  // 2.5. Deterministic Preverb Compound Resolution over Curated & DCC Simplex Verbs
  // (e.g., καθοράω → κατά + ὁράω with exact per-stem rough/smooth breathing sandhi!)
  const compound = findCompoundVerb(normalized);
  if (compound) {
    return conjugateFromCuratedEntry(compound.entry, rawQuery, dialectMode, effectiveQuantity, compound.verbalAdjStem);
  }

  // 3. Expanded deterministic Attic rule engine for unlisted regular verbs
  const ruleResp = conjugateByRules(normalized, dialectMode, effectiveQuantity);
  return ruleResp ? deepNormalizeCombiningQuantities(ruleResp) : null;
}
