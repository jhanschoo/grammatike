/**
 * Curated authoritative lexicon of Classical Attic (primary) & Broad Hellenistic Koine (secondary)
 * verbs with all 6 principal parts, expected vs. irregular/suppletive root derivations,
 * scholarly vowel quantities (α, ι, υ), poetic/hypothetical markers, default & irregular accents,
 * and register-stratified Koine shifts (Smyth, LSJ, Mastronarde, Veitch, Allen, Probert, BDF).
 */

import type {
  AccentAnalysis,
  AttestationStatus,
  DerivationStatus,
  KoineVariant,
  LemmaRecord,
  PrincipalPartEntry,
  SourceCitation,
} from './types.ts';
import { KOINE_ISOCHRONY_STANDARD_NOTE } from './phonology.ts';

export type VerbConjugationType =
  | 'omega-regular'
  | 'contract-alpha'
  | 'contract-epsilon'
  | 'contract-omicron'
  | 'contract-eta'
  | 'liquid-nasal'
  | 'deponent'
  | 'athematic-eimi'
  | 'athematic-tithemi'
  | 'athematic-numi'
  | 'preterite-present-oida';

export interface CuratedVerbEntry {
  lemma: LemmaRecord;
  aliases: string[];
  conjugationType: VerbConjugationType;
  /** Optional preverb prefix for compound verbs (enforces Smyth §426 accent blocking past augment). */
  preverbPrefix?: string;
  /** Unaccented present stem (e.g. "λυ", "τιμ", "ποι", "δηλ", "κριν", "πραττ", "λεγ") */
  presentStem: string;
  presentStemMacron?: string;
  presentStemFull?: string;
  /** Unaccented imperfect augmented stem (e.g. "ἐλυ", "ἐτιμ", "ἑωρ", "ἠρχ") */
  imperfectStem?: string;
  imperfectStemMacron?: string;
  /** Future stem (without -ω / -ομαι, or contract stem ending in ε for liquid/Attic fut) */
  futureStem?: string;
  futureStemMacron?: string;
  futureIsMiddle?: boolean;
  futureIsContract?: boolean;
  /** Aorist stem + type */
  aoristType?: 'first-sigmatic' | 'first-liquid' | 'second-thematic' | 'athematic-root' | 'k-aorist' | 'defective';
  aoristAugStem?: string;
  aoristUnaugStem?: string;
  aoristStemMacron?: string;
  aoristIsMiddle?: boolean;
  /** Irregular 2nd aorist active oxytone imperative (εἰπέ, ἐλθέ, εὑρέ, ἰδέ, λαβέ) */
  irregularAoristImpv2Sg?: {
    attic: string;
    koineNote?: string;
    koineForm?: string;
    smythRef: string;
  };
  /** Perfect active stem (e.g. "λελυκ", "τετιμηκ", "εἰρηκ") */
  perfectActStem?: string;
  perfectActStemFull?: string;
  /** Aorist passive stem (e.g. "ἐλυθ", "ἐτιμηθ", "ὤφθ") */
  aoristPassAugStem?: string;
  aoristPassUnaugStem?: string;
  /** Principal parts (1..6) */
  principalParts: PrincipalPartEntry[];
}

function pp(
  index: 1 | 2 | 3 | 4 | 5 | 6,
  label: string,
  form: string,
  opts: {
    macronizedForm?: string;
    fullQuantityForm?: string;
    uncontracted?: string;
    derivationStatus: DerivationStatus;
    rootDerivation?: string;
    isIrregular?: boolean;
    irregularityNote?: string;
    accentPos?: AccentAnalysis['positionType'];
    accentRule?: string;
    isIrregularAccent?: boolean;
    smythRef?: string;
    attestation?: AttestationStatus;
    isHypothetical?: boolean;
    isPoeticOnly?: boolean;
    isDefective?: boolean;
    vowelQuantityNotes?: string;
    koineVariants?: KoineVariant[];
    sources?: SourceCitation[];
  },
): PrincipalPartEntry {
  return {
    index,
    label,
    form,
    macronizedForm: opts.macronizedForm,
    fullQuantityForm: opts.fullQuantityForm,
    uncontracted: opts.uncontracted,
    derivationStatus: opts.derivationStatus,
    rootDerivation: opts.rootDerivation,
    isIrregular: opts.isIrregular ?? (opts.derivationStatus === 'irregular' || opts.derivationStatus === 'suppletive'),
    irregularityNote: opts.irregularityNote,
    accentAnalysis: {
      positionType: opts.accentPos ?? (form === '—' ? 'unaccented' : 'paroxytone'),
      status: opts.isIrregularAccent ? 'irregular-exception' : 'default-regular',
      isIrregularAccent: opts.isIrregularAccent ?? false,
      ruleApplied:
        opts.accentRule ??
        (form === '—'
          ? 'Slot unattested / defective in Classical Attic prose.'
          : 'Standard recessive accent of finite verb forms (Smyth §424).'),
      koineIsochronyNote: KOINE_ISOCHRONY_STANDARD_NOTE,
      smythRef: opts.smythRef ?? 'Smyth §424',
    },
    attestation: opts.attestation ?? (form === '—' ? 'unattested-slot' : 'attic-prose'),
    isHypothetical: opts.isHypothetical ?? false,
    isPoeticOnly: opts.isPoeticOnly ?? false,
    isDefective: opts.isDefective ?? form === '—',
    vowelQuantityNotes: opts.vowelQuantityNotes,
    koineVariants: opts.koineVariants,
    sources: opts.sources,
  };
}

const RECESSIVE_VERB_ACCENT = {
  position: 'recessive' as const,
  label: 'Recessive on finite forms (non-recessive rules on select infinitives/participles)',
  ruleSummary:
    'Finite verb forms throw the accent as far back toward the beginning of the word as ultima quantity allows (Smyth §424). Fixed non-recessive rules govern 1st aor. act. inf. (penult), 2nd aor. act. inf. (-εῖν) & ptcp. (-ών), perf. act. inf. (-έναι), and perf. mid./pass. inf. (-σθαι) & ptcp. (-μένος).',
  smythRef: 'Smyth §424–426',
};

export const CURATED_VERBS: CuratedVerbEntry[] = [
  // 1. λύω (canonical thematic -ω + dichronous υ quantity alternation!)
  {
    aliases: ['λύω', 'λυω', 'λῡ́ω', 'ἔλυσα', 'λέλυκα'],
    conjugationType: 'omega-regular',
    presentStem: 'λυ',
    presentStemMacron: 'λῡ',
    presentStemFull: 'λῡ',
    imperfectStem: 'ἐλυ',
    imperfectStemMacron: 'ἐλῡ',
    futureStem: 'λυσ',
    futureStemMacron: 'λῡσ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐλυσ',
    aoristUnaugStem: 'λυσ',
    aoristStemMacron: 'λῡσ',
    perfectActStem: 'λελυκ',
    perfectActStemFull: 'λελῠκ',
    aoristPassAugStem: 'ἐλυθ',
    aoristPassUnaugStem: 'λυθ',
    lemma: {
      id: 'verb-lyo',
      headword: 'λύω',
      macronizedHeadword: 'λῡ́ω',
      fullQuantityHeadword: 'λῡ́ω',
      partOfSpeech: 'verb',
      gloss: 'loose, untie, release, ransom, dissolve',
      inflectionClass: 'Thematic -ω Verb (regular vowel stem with ῡ/ῠ alternation)',
      phenomenaTags: ['Quantity Shifts', 'Accent Rules'],
      isIrregular: false,
      regularitySummary: 'Canonical regular thematic -ω verb; all six principal parts are expected standard derivations from √λυ-, with a celebrated Attic vowel-quantity shift between long ῡ (Pres./Fut./Aor.) and short ῠ (Perf./Aor. Pass.).',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine (Epic present λῠ́ω)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Attic has long ῡ in λῡ́ω, λῡ́σω, ἔλῡσα (metrically short ῠ in Homer present λῠ́ω), and short ῠ in λέλῠκα, λέλῠμαι, ἐλῠ́θην and verbal adj. λῠτός (Smyth §383; Allen Vox Graeca).',
      koineSummary: 'Regularly preserved across Polybius, Epictetus, LXX, and NT; Dual obsolete, Optative rare in LXX/NT, pluperfect often unaugmented (λελύκει).',
      sources: [
        { authority: 'Smyth', citation: '§383', note: 'Paradigm verb of the regular ω-conjugation and υ quantity shift.' },
        { authority: 'Allen Vox Graeca', citation: 'pp. 65–69', note: 'Dichronous ῡ/ῠ alternation in λῡ́ω vs. λέλῠκα.' },
      ],
      nuances: [
        '1st aorist active infinitive λῦσαι takes a fixed penult circumflex (sōtēra law: long ῡ + accentually short -αι), contrasting with 3sg aorist optative λῡ́σαι (where final -αι is LONG for accentuation, forcing acute!) and 2sg middle imperative λῦσαι (Smyth §425).',
      ],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'λύω', { macronizedForm: 'λῡ́ω', fullQuantityForm: 'λῡ́ω', derivationStatus: 'expected-regular', rootDerivation: '√λῡ- + -ω', vowelQuantityNotes: 'Long ῡ in Attic (short ῠ in Homer).', sources: [{ authority: 'Smyth', citation: '§383' }] }),
      pp(2, 'Future', 'λύσω', { macronizedForm: 'λῡ́σω', fullQuantityForm: 'λῡ́σω', derivationStatus: 'expected-regular', rootDerivation: '√λῡ- + -σω (regular sigmatic future)', vowelQuantityNotes: 'Long ῡ retained before -σω.' }),
      pp(3, 'Aorist', 'ἔλυσα', { macronizedForm: 'ἔλῡσα', fullQuantityForm: 'ἔλῡσᾰ', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √λῡ- + -σα (regular 1st sigmatic aorist)', accentPos: 'proparoxytone', vowelQuantityNotes: 'Long stem ῡ; short aorist ending -ᾰ.' }),
      pp(4, 'Perfect Active', 'λέλυκα', { macronizedForm: 'λέλυκα', fullQuantityForm: 'λέλῠκᾰ', derivationStatus: 'expected-regular', rootDerivation: 'λε- + √λῠ- + -κα (regular κ-perfect)', accentPos: 'proparoxytone', vowelQuantityNotes: 'Short stem ῠ in perfect active (Smyth §383).' }),
      pp(5, 'Perfect Mid./Pass.', 'λέλυμαι', { macronizedForm: 'λέλυμαι', fullQuantityForm: 'λέλῠμαι', derivationStatus: 'expected-regular', rootDerivation: 'λε- + √λῠ- + -μαι', accentPos: 'proparoxytone', vowelQuantityNotes: 'Short stem ῠ; final -αι is accentually short.' }),
      pp(6, 'Aorist Passive', 'ἐλύθην', { macronizedForm: 'ἐλύθην', fullQuantityForm: 'ἐλῠ́θην', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √λῠ- + -θην', accentPos: 'paroxytone', vowelQuantityNotes: 'Short stem ῠ in aorist passive.' }),
    ],
  },

  // 2. τιμάω / τιμῶ (Attic α-contract + long ῑ)
  {
    aliases: ['τιμάω', 'τιμαω', 'τιμῶ', 'τιμω', 'τῑμάω', 'τῑμῶ'],
    conjugationType: 'contract-alpha',
    presentStem: 'τιμ',
    presentStemMacron: 'τῑμ',
    presentStemFull: 'τῑμ',
    imperfectStem: 'ἐτιμ',
    imperfectStemMacron: 'ἐτῑμ',
    futureStem: 'τιμησ',
    futureStemMacron: 'τῑμησ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐτιμησ',
    aoristUnaugStem: 'τιμησ',
    aoristStemMacron: 'τῑμησ',
    perfectActStem: 'τετιμηκ',
    perfectActStemFull: 'τετῑμηκ',
    aoristPassAugStem: 'ἐτιμηθ',
    aoristPassUnaugStem: 'τιμηθ',
    lemma: {
      id: 'verb-timao',
      headword: 'τιμῶ',
      macronizedHeadword: 'τῑμῶ',
      fullQuantityHeadword: 'τῑμῶ',
      uncontractedHeadword: 'τῑμάω',
      partOfSpeech: 'verb',
      gloss: 'honor, value, esteem, assess',
      inflectionClass: 'Attic Contract Verb (-άω → -ῶ)',
      phenomenaTags: ['Contract', 'Quantity Shifts', 'Accent Rules'],
      isIrregular: false,
      regularitySummary: 'Canonical Attic α-contract verb (lexicon citation τῑμάω, Attic surface τῑμῶ); all six principal parts follow standard α-stem lengthening (α → η before consonant).',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine (uncontracted τῑμάω in lexica & Epic)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Root vowel ῑ is long throughout (τῑμάω, τῑμῶ, τῑμήσω); contracted α + ε → long ᾱ (τῑμᾶτε, τῑμᾶν).',
      koineSummary: 'Regularly retained in Broad Hellenistic Koine; Attic optative -ῴην yields to -ῷμι in later Koine.',
      sources: [{ authority: 'Smyth', citation: '§385', note: 'Model α-contract verb paradigm.' }],
      nuances: [
        'In α-contract verbs, any o-sound (ο, ω, ου, οι) dominates to ω/ῳ (τῑμάομεν → τῑμῶμεν); any e-sound (ε, η, ει, ῃ) yields ᾱ/ᾳ (τῑμάει → τῑμᾷ, τῑμάετε → τῑμᾶτε).',
        'Present active infinitive τῑμᾶν (< *τῑμά-εν) has NO iota subscript because the ending -ειν contained a spurious diphthong (Smyth §385).',
      ],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'τιμῶ', { macronizedForm: 'τῑμῶ', uncontracted: 'τῑμάω', derivationStatus: 'expected-regular', rootDerivation: '√τῑμα- + -ω → τῑμῶ (α + ω → ῶ)', accentPos: 'perispomenon', accentRule: 'Accented ά + ω contracts with circumflex (Smyth §170, §385).' }),
      pp(2, 'Future', 'τιμήσω', { macronizedForm: 'τῑμήσω', derivationStatus: 'expected-regular', rootDerivation: '√τῑμα- (lengthened to τῑμη-) + -σω', vowelQuantityNotes: 'Stem α lengthens regularly to η before consonant.' }),
      pp(3, 'Aorist', 'ἐτίμησα', { macronizedForm: 'ἐτῑ́μησα', fullQuantityForm: 'ἐτῑ́μησᾰ', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √τῑμη- + -σα', accentPos: 'proparoxytone' }),
      pp(4, 'Perfect Active', 'τετίμηκα', { macronizedForm: 'τετῑ́μηκα', fullQuantityForm: 'τετῑ́μηκᾰ', derivationStatus: 'expected-regular', rootDerivation: 'τε- + √τῑμη- + -κα', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'τετίμημαι', { macronizedForm: 'τετῑ́μημαι', derivationStatus: 'expected-regular', rootDerivation: 'τε- + √τῑμη- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐτιμήθην', { macronizedForm: 'ἐτῑμήθην', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √τῑμη- + -θην', accentPos: 'paroxytone' }),
    ],
  },

  // 3. ποιέω / ποιῶ (Attic ε-contract)
  {
    aliases: ['ποιέω', 'ποιεω', 'ποιῶ', 'ποιω'],
    conjugationType: 'contract-epsilon',
    presentStem: 'ποι',
    imperfectStem: 'ἐποι',
    futureStem: 'ποιησ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐποιησ',
    aoristUnaugStem: 'ποιησ',
    perfectActStem: 'πεποιηκ',
    aoristPassAugStem: 'ἐποιηθ',
    aoristPassUnaugStem: 'ποιηθ',
    lemma: {
      id: 'verb-poieo',
      headword: 'ποιῶ',
      uncontractedHeadword: 'ποιέω',
      partOfSpeech: 'verb',
      gloss: 'make, do, create, compose',
      inflectionClass: 'Attic Contract Verb (-έω → -ῶ)',
      phenomenaTags: ['Contract', 'Accent Rules', 'Koine Shifts'],
      isIrregular: false,
      regularitySummary: 'Canonical Attic ε-contract verb; all six principal parts are standard expected derivations with ε → η lengthening before consonants.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine (Ionic/Epic uncontracted ποιέω)',
      attestation: 'attic-prose',
      koineSummary: 'High-frequency verb across Polybius, Epictetus, LXX, and NT; pluperfect frequently drops syllabic augment in Koine (πεποιήκει vs. Attic ἐπεποιήκει, BDF §66).',
      sources: [{ authority: 'Smyth', citation: '§385', note: 'Model ε-contract verb paradigm.' }],
      nuances: ['ε + ε → ει, ε + ο → ου, and ε disappears before any long vowel or diphthong (ποιέω → ποιῶ, ποιέει → ποιεῖ, ποιέομεν → ποιοῦμεν).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'ποιῶ', { uncontracted: 'ποιέω', derivationStatus: 'expected-regular', rootDerivation: '√ποιε- + -ω → ποιῶ (έ + ω → ῶ)', accentPos: 'perispomenon', accentRule: 'Accented έ + ω yields circumflex.' }),
      pp(2, 'Future', 'ποιήσω', { derivationStatus: 'expected-regular', rootDerivation: '√ποιε- (→ ποιη-) + -σω' }),
      pp(3, 'Aorist', 'ἐποίησα', { fullQuantityForm: 'ἐποίησᾰ', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √ποιη- + -σα', accentPos: 'proparoxytone' }),
      pp(4, 'Perfect Active', 'πεποίηκα', { fullQuantityForm: 'πεποίηκᾰ', derivationStatus: 'expected-regular', rootDerivation: 'πε- + √ποιη- + -κα', accentPos: 'proparoxytone', koineVariants: [{ form: 'πεποιήκει (plup.)', register: 'lxx-nt', shiftType: 'Unaugmented pluperfect', note: 'Koine often omits syllabic augment on pluperfect.', source: 'BDF §66' }] }),
      pp(5, 'Perfect Mid./Pass.', 'πεποίημαι', { derivationStatus: 'expected-regular', rootDerivation: 'πε- + √ποιη- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐποιήθην', { derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √ποιη- + -θην', accentPos: 'paroxytone' }),
    ],
  },

  // 4. δηλόω / δηλῶ (Attic ο-contract)
  {
    aliases: ['δηλόω', 'δηλοω', 'δηλῶ', 'δηλω'],
    conjugationType: 'contract-omicron',
    presentStem: 'δηλ',
    imperfectStem: 'ἐδηλ',
    futureStem: 'δηλωσ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐδηλωσ',
    aoristUnaugStem: 'δηλωσ',
    perfectActStem: 'δεδηλωκ',
    aoristPassAugStem: 'ἐδηλωθ',
    aoristPassUnaugStem: 'δηλωθ',
    lemma: {
      id: 'verb-deloo',
      headword: 'δηλῶ',
      uncontractedHeadword: 'δηλόω',
      partOfSpeech: 'verb',
      gloss: 'make clear, show, reveal, declare',
      inflectionClass: 'Attic Contract Verb (-όω → -ῶ)',
      phenomenaTags: ['Contract', 'Accent Rules'],
      isIrregular: false,
      regularitySummary: 'Canonical Attic ο-contract verb; all six principal parts are standard expected derivations (ο → ω before consonants).',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      sources: [{ authority: 'Smyth', citation: '§385', note: 'Model ο-contract verb; spurious diphthong in δηλοῦν.' }],
      nuances: ['Present active infinitive is δηλοῦν (NOT *δηλοῖν) because uncontracted *δηλό-εν contained no genuine iota (Smyth §385).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'δηλῶ', { uncontracted: 'δηλόω', derivationStatus: 'expected-regular', rootDerivation: '√δηλο- + -ω → δηλῶ (ό + ω → ῶ)', accentPos: 'perispomenon' }),
      pp(2, 'Future', 'δηλώσω', { derivationStatus: 'expected-regular', rootDerivation: '√δηλο- (→ δηλω-) + -σω' }),
      pp(3, 'Aorist', 'ἐδήλωσα', { fullQuantityForm: 'ἐδήλωσᾰ', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √δηλω- + -σα', accentPos: 'proparoxytone' }),
      pp(4, 'Perfect Active', 'δεδήλωκα', { fullQuantityForm: 'δεδήλωκᾰ', derivationStatus: 'expected-regular', rootDerivation: 'δε- + √δηλω- + -κα', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'δεδήλωμαι', { derivationStatus: 'expected-regular', rootDerivation: 'δε- + √δηλω- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐδηλώθην', { derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √δηλω- + -θην', accentPos: 'paroxytone' }),
    ],
  },

  // 5. κρίνω (liquid/nasal + ῑ/ῐ quantity shift + Attic liquid contract future)
  {
    aliases: ['κρίνω', 'κρινω', 'κρῑ́νω', 'κρινῶ', 'ἔκρινα'],
    conjugationType: 'liquid-nasal',
    presentStem: 'κριν',
    presentStemMacron: 'κρῑν',
    presentStemFull: 'κρῑν',
    imperfectStem: 'ἐκριν',
    imperfectStemMacron: 'ἐκρῑν',
    futureStem: 'κριν',
    futureStemMacron: 'κρῐν',
    futureIsContract: true,
    aoristType: 'first-liquid',
    aoristAugStem: 'ἐκριν',
    aoristUnaugStem: 'κριν',
    aoristStemMacron: 'κρῑν',
    perfectActStem: 'κεκρικ',
    perfectActStemFull: 'κεκρῐκ',
    aoristPassAugStem: 'ἐκριθ',
    aoristPassUnaugStem: 'κριθ',
    lemma: {
      id: 'verb-krino',
      headword: 'κρίνω',
      macronizedHeadword: 'κρῑ́νω',
      fullQuantityHeadword: 'κρῑ́νω',
      partOfSpeech: 'verb',
      gloss: 'separate, distinguish, judge, decide',
      inflectionClass: 'Liquid/Nasal Verb (Attic contract future -ῶ < -έω; ῑ/ῐ quantity shift)',
      phenomenaTags: ['Contract', 'Quantity Shifts'],
      isIrregular: false,
      regularitySummary: 'Standard liquid/nasal verb showing compensatory lengthening in Pres. κρῑ́νω (< *κρῐν-yω) and Aor. ἔκρῑνα (< *ἔκρῐν-σα), Attic liquid contract future κρῐνῶ (< κρῐνέω), and loss of ν with short ῐ in Perf./Aor. Pass.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Long ῑ in κρῑ́νω and ἔκρῑνα (compensatory lengthening); SHORT ῐ in liquid future κρῐνῶ (< κρῐνέω) and in κέκρῐκα, κέκρῐμαι, ἐκρῐ́θην (Smyth §535, §542).',
      sources: [{ authority: 'Smyth', citation: '§535, §542', note: 'Liquid/nasal future contraction and ν-drop in perfect/aorist passive.' }],
      nuances: ['Liquid/nasal verbs drop intervocalic -σ- in the future (*κρῐνέσω → κρῐνέω → κρῐνῶ) and in the 1st aorist with compensatory lengthening (*ἔκρῐνσα → ἔκρῑνα).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'κρίνω', { macronizedForm: 'κρῑ́νω', fullQuantityForm: 'κρῑ́νω', derivationStatus: 'regular-phonological', rootDerivation: '√κρῐν- + -yω → κρῑ́νω (compensatory lengthening)', vowelQuantityNotes: 'Long ῑ.' }),
      pp(2, 'Future', 'κρινῶ', { macronizedForm: 'κρινῶ', fullQuantityForm: 'κρῐνῶ', uncontracted: 'κρῐνέω', derivationStatus: 'regular-phonological', rootDerivation: '√κρῐν- + -έω (< *-έσω) → κρῐνῶ (standard liquid future)', accentPos: 'perispomenon', accentRule: 'Attic liquid future contracts accented έ + ω → ῶ (Smyth §535).', vowelQuantityNotes: 'Short root ῐ.' }),
      pp(3, 'Aorist', 'ἔκρινα', { macronizedForm: 'ἔκρῑνα', fullQuantityForm: 'ἔκρῑνᾰ', derivationStatus: 'regular-phonological', rootDerivation: 'ἐ- + √κρῐν- + -σα → ἔκρῑνα (σ-loss + compensatory lengthening)', accentPos: 'proparoxytone', vowelQuantityNotes: 'Compensatory long ῑ.' }),
      pp(4, 'Perfect Active', 'κέκρικα', { fullQuantityForm: 'κέκρῐκᾰ', derivationStatus: 'irregular', rootDerivation: 'κε- + √κρῐ- + -κα (loss of stem ν)', irregularityNote: 'Stem drops nasal -ν- before -κα (parallel to κλῑ́νω, τείνω; Smyth §566).', accentPos: 'proparoxytone', vowelQuantityNotes: 'Short root ῐ.' }),
      pp(5, 'Perfect Mid./Pass.', 'κέκριμαι', { fullQuantityForm: 'κέκρῐμαι', derivationStatus: 'irregular', rootDerivation: 'κε- + √κρῐ- + -μαι (loss of stem ν)', irregularityNote: 'Drops nasal -ν-.', accentPos: 'proparoxytone', vowelQuantityNotes: 'Short ῐ.' }),
      pp(6, 'Aorist Passive', 'ἐκρίθην', { fullQuantityForm: 'ἐκρῐ́θην', derivationStatus: 'irregular', rootDerivation: 'ἐ- + √κρῐ- + -θην (loss of stem ν)', irregularityNote: 'Drops nasal -ν-.', accentPos: 'paroxytone', vowelQuantityNotes: 'Short ῐ.' }),
    ],
  },

  // 6. πράττω / Koine πράσσω (velar stem, long ᾱ, Attic -ττ- vs Koine -σσ-)
  {
    aliases: ['πράττω', 'πραττω', 'πράσσω', 'πρασσω', 'πρᾱ́ττω'],
    conjugationType: 'omega-regular',
    presentStem: 'πραττ',
    presentStemMacron: 'πρᾱττ',
    presentStemFull: 'πρᾱττ',
    imperfectStem: 'ἐπραττ',
    imperfectStemMacron: 'ἐπρᾱττ',
    futureStem: 'πραξ',
    futureStemMacron: 'πρᾱξ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐπραξ',
    aoristUnaugStem: 'πραξ',
    aoristStemMacron: 'πρᾱξ',
    perfectActStem: 'πεπραγ',
    aoristPassAugStem: 'ἐπραχθ',
    aoristPassUnaugStem: 'πραχθ',
    lemma: {
      id: 'verb-pratto',
      headword: 'πράττω',
      macronizedHeadword: 'πρᾱ́ττω',
      fullQuantityHeadword: 'πρᾱ́ττω',
      koineHeadword: 'πράσσω',
      partOfSpeech: 'verb',
      gloss: 'do, accomplish, fare, manage',
      inflectionClass: 'Velar-Stem Thematic Verb (Attic -ττ- / Koine -σσ-; long ᾱ)',
      phenomenaTags: ['Quantity Shifts', 'Koine Shifts'],
      isIrregular: false,
      regularitySummary: 'Regular velar-stem (√πρᾱγ-) phonological derivations (γ + σ → ξ, γ + θ → χθ); preserves long ᾱ throughout and contrasts Attic -ττ- with Koine -σσ-.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic (-ττ-); Koine/Ionic/Tragic (-σσ-)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Root vowel ᾱ is long throughout (πρᾱ́ττω, πρᾱ́ξω, ἔπρᾱξα, πέπρᾱγα; confirmed by circumflex in πρᾶγμα, πρᾶξις, LSJ).',
      koineSummary: 'Pan-Koine (Polybius, Epictetus, LXX, NT) universally writes πράσσω (BDF §34).',
      sources: [
        { authority: 'Smyth', citation: '§517, §562', note: 'Velar stem -ττ- verbs; transitive πέπρᾱχα vs. intransitive πέπρᾱγα.' },
        { authority: 'BDF', citation: '§34', note: 'Koine πράσσω for Attic πράττω.' },
      ],
      nuances: ['Distinguishes 2nd perfect πέπρᾱγα ("have fared well/ill") from 1st aspirated perfect πέπρᾱχα ("have done/accomplished").'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'πράττω', { macronizedForm: 'πρᾱ́ττω', derivationStatus: 'regular-phonological', rootDerivation: '√πρᾱγ- + -yω → Attic πρᾱ́ττω', koineVariants: [{ form: 'πράσσω', register: 'general', shiftType: 'Attic -ττ- → Koine -σσ-', note: 'Universal in Polybius, Epictetus, LXX, NT.', source: 'BDF §34' }] }),
      pp(2, 'Future', 'πράξω', { macronizedForm: 'πρᾱ́ξω', derivationStatus: 'regular-phonological', rootDerivation: '√πρᾱγ- + -σω → πρᾱ́ξω (velar + σ → ξ)' }),
      pp(3, 'Aorist', 'ἔπραξα', { macronizedForm: 'ἔπρᾱξα', fullQuantityForm: 'ἔπρᾱξᾰ', derivationStatus: 'regular-phonological', rootDerivation: 'ἐ- + √πρᾱγ- + -σα → ἔπρᾱξα', accentPos: 'proparoxytone' }),
      pp(4, 'Perfect Active', 'πέπραχα / πέπραγα', { macronizedForm: 'πέπρᾱχα / πέπρᾱγα', derivationStatus: 'regular-phonological', rootDerivation: 'πε- + √πρᾱγ- + -α (2nd perf. intrans. πέπρᾱγα; aspirated trans. πέπρᾱχα)', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'πέπραγμαι', { macronizedForm: 'πέπρᾱγμαι', derivationStatus: 'regular-phonological', rootDerivation: 'πε- + √πρᾱγ- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐπράχθην', { macronizedForm: 'ἐπρᾱ́χθην', derivationStatus: 'regular-phonological', rootDerivation: 'ἐ- + √πρᾱγ- + -θην → ἐπρᾱ́χθην (γ + θ → χθ)', accentPos: 'paroxytone' }),
    ],
  },

  // 7. ὁράω / ὁρῶ (suppletive, irregular oxytone imperative ἰδέ, double augment ἑώρακα, Koine εἶδαν & ἴδε)
  {
    aliases: ['ὁράω', 'οραω', 'ὁρῶ', 'ορω', 'εἶδον', 'ὄψομαι', 'ἑώρακα', 'ἰδέ'],
    conjugationType: 'contract-alpha',
    presentStem: 'ὁρ',
    presentStemMacron: 'ὁρ',
    imperfectStem: 'ἑωρ',
    futureStem: 'ὀψ',
    futureIsMiddle: true,
    aoristType: 'second-thematic',
    aoristAugStem: 'εἰδ',
    aoristUnaugStem: 'ἰδ',
    irregularAoristImpv2Sg: {
      attic: 'ἰδέ',
      koineForm: 'ἴδε',
      koineNote: 'In Koine (NT/LXX), recessive ἴδε is standardized as a demonstrative particle ("behold!"), alongside Attic oxytone imperative ἰδέ (BDF §101; Smyth §424b).',
      smythRef: 'Smyth §424b',
    },
    perfectActStem: 'ἑωρακ',
    aoristPassAugStem: 'ὠφθ',
    aoristPassUnaugStem: 'ὀφθ',
    lemma: {
      id: 'verb-horao',
      headword: 'ὁρῶ',
      uncontractedHeadword: 'ὁράω',
      partOfSpeech: 'verb',
      gloss: 'see, look at, perceive, understand',
      inflectionClass: 'Suppletive Attic α-Contract Verb (roots *ϝορα-, *ὀπ-, *ϝιδ-)',
      phenomenaTags: ['Suppletive', 'Contract', 'Irregular Accent', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Classic suppletive verb combining three unrelated Indo-European roots: *ϝορα- (Pres./Impf./Perf.), *ὀπ- (Fut./Aor. Pass.), and *ϝιδ- (2nd Aor. εἶδον); features double augment in Impf. ἑώρων / Perf. ἑώρακα and irregular oxytone 2nd aor. imperative ἰδέ.',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive on finite forms — EXCEPT irregular oxytone 2nd aor. impv. ἰδέ & perispomenon inf. ἰδεῖν',
        ruleSummary: 'Finite forms take recessive accent except 2sg aor. act. imperative ἰδέ (one of the five oxytone 2nd aor. imperatives: εἰπέ, ἐλθέ, εὑρέ, ἰδέ, λαβέ; Smyth §424b) and middle ἰδοῦ; inf. ἰδεῖν and ptcp. ἰδών are non-recessive.',
        smythRef: 'Smyth §424b, §425',
      },
      dialectScope: 'Attic / Koine (Epic ὄπωπα, ἴδον)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Initial ᾱ in ἑώρᾱκα is long (Attic ἑώρᾱκα / ἑόρᾱκα; LSJ).',
      koineSummary: 'In Broad Hellenistic Koine (LXX/NT), 2nd aorist εἶδον often adopts 1st-aorist -α endings (εἶδαν, εἴδαμεν, BDF §81), and ἴδε (recessive) serves as exclamation "behold!".',
      sources: [
        { authority: 'Smyth', citation: '§424b, §435, App. Verbs', note: 'Suppletive roots, double augment ἑώρων / ἑώρακα, oxytone ἰδέ.' },
        { authority: 'Veitch', citation: 's.v. ὁράω', note: 'Poetic-only perfect ὄπωπα and Attic/poetic distribution.' },
        { authority: 'BDF', citation: '§81', note: 'Koine 1st-aorist endings on εἶδον (εἶδαν).' },
      ],
      nuances: [
        'Double augment in ἑώρων (< *ἠ-ϝόραον via quantitative metathesis) and ἑώρᾱκα preserves the trace of lost initial digamma *ϝ-.',
        'Perfect active ὄπωπα (from *ὀπ-) is attested ONLY in poetry (Homer, Tragedy) and Ionic, never Attic prose (Veitch).',
      ],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'ὁρῶ', { uncontracted: 'ὁράω', derivationStatus: 'expected-regular', rootDerivation: '√*ϝορα- + -ω → ὁρῶ (α + ω → ῶ)', accentPos: 'perispomenon', sources: [{ authority: 'Smyth', citation: '§385' }] }),
      pp(2, 'Future', 'ὄψομαι', { derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ὀπ- + -σομαι (middle future)', irregularityNote: 'Suppletive root *ὀπ- with obligatory middle voice for active meaning.', accentPos: 'proparoxytone', sources: [{ authority: 'LSJ', citation: 's.v. ὁράω' }] }),
      pp(3, 'Aorist', 'εἶδον', { derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ϝιδ- (< *ἔ-ϝιδον → εἶδον, 2nd aorist)', irregularityNote: 'Suppletive root *ϝιδ-; 2sg impv. ἰδέ has irregular oxytone accent (Smyth §424b).', accentPos: 'properispomenon', koineVariants: [{ form: 'εἶδα / εἶδαν', register: 'lxx-nt', shiftType: '1st-aorist -α endings on 2nd aorist', note: 'Common in LXX and NT (e.g. Luke 10:24); Polybius retains εἶδον.', source: 'BDF §81' }], sources: [{ authority: 'Veitch', citation: 's.v. εἶδον' }] }),
      pp(4, 'Perfect Active', 'ἑώρακα / ἑόρακα', { macronizedForm: 'ἑώρᾱκα / ἑόρᾱκα', derivationStatus: 'irregular', rootDerivation: 'double augment/redupl. ἑ-ω- + √ϝορᾱ- + -κα', irregularityNote: 'Irregular double temporal+syllabic marking from lost digamma; poetic-only alternate ὄπωπα.', accentPos: 'proparoxytone', vowelQuantityNotes: 'Long -ᾱ- in ἑώρᾱκα.', sources: [{ authority: 'Smyth', citation: '§435' }, { authority: 'Veitch', citation: 's.v. ὁράω', note: 'ὄπωπα poetic/Ionic only.' }] }),
      pp(5, 'Perfect Mid./Pass.', 'ἑώραμαι / ὦμμαι', { macronizedForm: 'ἑώρᾱμαι / ὦμμαι', derivationStatus: 'suppletive', rootDerivation: '√ϝορᾱ- (ἑώρᾱμαι) or suppletive √*ὀπ- (ὦμμαι < *ὤπ-μαι)', irregularityNote: 'Two competing stems in Attic prose.', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ὤφθην', { derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ὀπ- + -θην → ὤφθην (π + θ → φθ)', irregularityNote: 'Suppletive root *ὀπ-.', accentPos: 'paroxytone' }),
    ],
  },

  // 8. λέγω (suppletive, irregular oxytone imperative εἰπέ, Attic future ἐρῶ, Koine εἶπα)
  {
    aliases: ['λέγω', 'λεγω', 'εἶπον', 'εἰπέ', 'εἶπα', 'ἐρῶ', 'εἴρηκα'],
    conjugationType: 'omega-regular',
    presentStem: 'λεγ',
    imperfectStem: 'ἐλεγ',
    futureStem: 'ἐρ',
    futureIsContract: true,
    aoristType: 'second-thematic',
    aoristAugStem: 'εἰπ',
    aoristUnaugStem: 'εἰπ',
    irregularAoristImpv2Sg: {
      attic: 'εἰπέ',
      koineForm: 'εἰπέ / εἶπον',
      koineNote: 'Koine retains irregular oxytone εἰπέ alongside 1st-aorist leveled εἶπον / εἴπατε (BDF §81).',
      smythRef: 'Smyth §424b',
    },
    perfectActStem: 'εἰρηκ',
    aoristPassAugStem: 'ἐρρηθ',
    aoristPassUnaugStem: 'ῥηθ',
    lemma: {
      id: 'verb-lego',
      headword: 'λέγω',
      partOfSpeech: 'verb',
      gloss: 'say, speak, tell, mean (also gather/count)',
      inflectionClass: 'Suppletive Thematic Verb (roots *λεγ-, *ϝερ-/*ϝρη-, *ϝεκʷ-)',
      phenomenaTags: ['Suppletive', 'Contract', 'Irregular Accent', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Classic suppletive verb for "speak": Present λέγω pairs with Attic contract Future ἐρῶ (< *ϝερέω), 2nd Aorist εἶπον (< *ἐ-ϝε-ϝπ-ον), Perfect εἴρηκα, and Aor. Pass. ἐρρήθην; irregular oxytone imperative εἰπέ.',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive — EXCEPT irregular oxytone 2nd aor. impv. εἰπέ & perispomenon εἰπεῖν',
        ruleSummary: 'Finite forms are recessive, except 2sg 2nd aorist imperative εἰπέ (oxytone, Smyth §424b); inf. εἰπεῖν is perispomenon and ptcp. εἰπών is oxytone.',
        smythRef: 'Smyth §424b',
      },
      dialectScope: 'Attic / Koine (Koine 1st-aorist εἶπα, εἴπατε, ἐρρέθην)',
      attestation: 'attic-prose',
      koineSummary: 'In Broad Hellenistic Koine (especially LXX, NT, Epictetus), 2nd aorist εἶπον is heavily leveled with 1st-aorist endings: εἶπα, εἶπας, εἴπαμεν, εἴπατε, εἶπαν (BDF §81), and Aor. Pass. appears as ἐρρέθην alongside ἐρρήθην.',
      sources: [
        { authority: 'Smyth', citation: '§424b, App. Verbs', note: 'Suppletive principal parts of λέγω and oxytone εἰπέ.' },
        { authority: 'BDF', citation: '§81', note: 'Koine 1st-aorist endings εἶπα / εἴπατε / εἶπαν.' },
      ],
      nuances: ['In the meaning "gather, collect", Attic uses non-suppletive compounds (-λέξω, -έλεξα, -είλοχα, -είλεγμαι, -ελέγην).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'λέγω', { derivationStatus: 'expected-regular', rootDerivation: '√λεγ- + -ω' }),
      pp(2, 'Future', 'ἐρῶ', { uncontracted: '*ἐρέω', derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ϝερ- + -έω → ἐρῶ (Attic liquid contract future)', irregularityNote: 'Suppletive root *ϝερ-; Attic prose prefers ἐρῶ over regular λέξω ("will speak").', accentPos: 'perispomenon', accentRule: 'Contracted liquid future έ + ω → ῶ.' }),
      pp(3, 'Aorist', 'εἶπον', { derivationStatus: 'suppletive', rootDerivation: 'suppletive reduplicated 2nd aor. *ἐ-ϝε-ϝκʷ-ον → εἶπον', irregularityNote: 'Suppletive root; irregular oxytone imperative εἰπέ (Smyth §424b).', accentPos: 'properispomenon', koineVariants: [{ form: 'εἶπα / εἶπαν', register: 'general', shiftType: '1st-aorist -α leveling', note: 'Widespread in LXX, NT, and Epictetus; rare in Attic prose except 2sg εἶπας.', source: 'BDF §81' }] }),
      pp(4, 'Perfect Active', 'εἴρηκα', { fullQuantityForm: 'εἴρηκᾰ', derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ϝρη- (redupl. *ϝε-ϝρη-κα → εἴρηκα)', irregularityNote: 'Suppletive root *ϝρη-.', accentPos: 'proparoxytone', koineVariants: [{ form: 'εἴρηκαν (3pl)', register: 'lxx-nt', shiftType: '3pl perfect -αν ending', note: 'Attested in NT (Rev 19:3) and papyri.', source: 'BDF §83' }] }),
      pp(5, 'Perfect Mid./Pass.', 'εἴρημαι / λέλεγμαι', { derivationStatus: 'suppletive', rootDerivation: 'suppletive √*ϝρη- (Attic prose prefers εἴρημαι)', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐρρήθην / ἐλέχθην', { derivationStatus: 'suppletive', rootDerivation: 'ἐ- + √*ϝρη- + -θην → ἐρρήθην (geminate ρρ from lost *ϝ-)', accentPos: 'paroxytone', koineVariants: [{ form: 'ἐρρέθην', register: 'lxx-nt', shiftType: 'Short-grade passive stem', note: 'Common in NT (Matt 5:21) alongside ἐρρήθην.', source: 'BDF §101' }] }),
    ],
  },

  // 9. ἔρχομαι (suppletive deponent, Attic future εἶμι vs poetic/Koine ἐλεύσομαι, irregular impv. ἐλθέ, Attic redupl. ἐλήλυθα)
  {
    aliases: ['ἔρχομαι', 'ερχομαι', 'ἦλθον', 'ἐλθέ', 'ἐλήλυθα', 'ἐλεύσομαι'],
    conjugationType: 'deponent',
    presentStem: 'ἐρχ',
    imperfectStem: 'ᾐ',
    futureStem: 'ἐλευσ',
    futureIsMiddle: true,
    aoristType: 'second-thematic',
    aoristAugStem: 'ἠλθ',
    aoristUnaugStem: 'ἐλθ',
    irregularAoristImpv2Sg: {
      attic: 'ἐλθέ',
      koineForm: 'ἐλθέ',
      koineNote: 'Irregular oxytone imperative ἐλθέ persists in Koine alongside 1st-aorist plural ἔλθατε (BDF §81).',
      smythRef: 'Smyth §424b',
    },
    perfectActStem: 'ἐληλυθ',
    lemma: {
      id: 'verb-erchomai',
      headword: 'ἔρχομαι',
      partOfSpeech: 'verb',
      gloss: 'come, go',
      inflectionClass: 'Suppletive Deponent Verb (roots *ἐρχ-, *εἰ-/ἰ-, *ἐλυθ-)',
      phenomenaTags: ['Suppletive', 'Irregular Accent', 'Poetic / Epic', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Notorious Attic prose suppletive paradigm: Present ἔρχομαι supplies only Pres. Ind. (other moods & Imperfect ᾖα/ᾔειν & Future εἶμι come from εἶμι "go" in Classical Attic prose!), while Future ἐλεύσομαι is poetic/Ionic/Koine; Aorist ἦλθον and Attic-reduplicated Perfect ἐλήλυθα come from hypothetical root *ἐλυθ-.',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive — EXCEPT irregular oxytone 2nd aor. impv. ἐλθέ & inf. ἐλθεῖν',
        ruleSummary: 'Finite forms are recessive except 2sg 2nd aorist imperative ἐλθέ (oxytone, Smyth §424b); inf. ἐλθεῖν is perispomenon and ptcp. ἐλθών is oxytone.',
        smythRef: 'Smyth §424b',
      },
      dialectScope: 'Attic (prose future εἶμι; poetic/Ionic/Koine future ἐλεύσομαι)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Short ῠ in ἐλήλῠθα (Epic ἤλῠθον).',
      koineSummary: 'Koine abandons the Attic suppletion with εἶμι, reviving ἐλεύσομαι as normal prose future (LXX, NT, Epictetus), using ἠρχόμην for the imperfect, and adding 1st-aorist endings ἦλθαν / ἤλθοσαν (BDF §81, §101).',
      sources: [
        { authority: 'Smyth', citation: '§424b, §773', note: 'Attic prose suppletion of ἔρχομαι with εἶμι; oxytone ἐλθέ.' },
        { authority: 'Mastronarde', citation: 'Unit 35', note: 'ἐλεύσομαι is poetic/Ionic in the 5th–4th c. BCE, standard prose only in Koine.' },
        { authority: 'BDF', citation: '§81, §101', note: 'Koine ἐλεύσομαι, ἦλθαν, ἤλθοσαν.' },
      ],
      nuances: [
        'Root *ἐλεύθω is hypothetical/unattested as a present tense in Greek.',
        'Imperfect ἠρχόμην is rare in Classical Attic prose (which uses ᾖα / ᾔειν from εἶμι) but standard in Koine.',
      ],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'ἔρχομαι', { derivationStatus: 'expected-regular', rootDerivation: '√ἐρχ- + -ομαι (deponent)', accentPos: 'proparoxytone' }),
      pp(2, 'Future', 'εἶμι (poet./Koine ἐλεύσομαι)', { derivationStatus: 'suppletive', rootDerivation: 'Attic prose uses suppletive εἶμι ("will go"); ἐλεύσομαι < hypothetical *ἐλεύθω', irregularityNote: 'In Classical Attic prose, εἶμι supplies the future; ἐλεύσομαι is poetic/Ionic only until Hellenistic Koine!', accentPos: 'properispomenon', koineVariants: [{ form: 'ἐλεύσομαι', register: 'general', shiftType: 'Revival of ἐλεύσομαι over εἶμι', note: 'Standard future in LXX, NT, Epictetus, and late Koine.', source: 'BDF §101' }], sources: [{ authority: 'Smyth', citation: '§773' }, { authority: 'Veitch', citation: 's.v. ἔρχομαι', note: 'ἐλεύσομαι poetic in Attic.' }] }),
      pp(3, 'Aorist', 'ἦλθον', { derivationStatus: 'suppletive', rootDerivation: 'syncopated 2nd aorist < Epic ἤλυθον (√*ἐλυθ-)', irregularityNote: 'Suppletive syncopated 2nd aorist; irregular oxytone imperative ἐλθέ (Smyth §424b).', accentPos: 'properispomenon', koineVariants: [{ form: 'ἦλθαν / ἤλθοσαν', register: 'lxx-nt', shiftType: '1st-aorist -α / -οσαν endings', note: 'Frequent in LXX and NT; Polybius keeps ἦλθον.', source: 'BDF §81, §84' }] }),
      pp(4, 'Perfect Active', 'ἐλήλυθα', { fullQuantityForm: 'ἐλήλῠθᾰ', derivationStatus: 'irregular', rootDerivation: 'Attic reduplication ἐλ-ηλ- + √*λυθ- + -α', irregularityNote: 'Attic reduplication on suppletive root *ἐλυθ-.', accentPos: 'proparoxytone', vowelQuantityNotes: 'Short ῠ in ἐλήλῠθα.' }),
      pp(5, 'Perfect Mid./Pass.', '—', { derivationStatus: 'defective', isDefective: true, irregularityNote: 'Intransitive verb; no passive principal parts.' }),
      pp(6, 'Aorist Passive', '—', { derivationStatus: 'defective', isDefective: true, irregularityNote: 'Intransitive verb; no passive principal parts.' }),
    ],
  },

  // 10. λαμβάνω (nasal-infix, middle future λήψομαι, irregular oxytone imperative λαβέ, Koine λήμψομαι / ἔλαβαν)
  {
    aliases: ['λαμβάνω', 'λαμβανω', 'λήψομαι', 'ἔλαβον', 'λαβέ', 'εἴληφα', 'λήμψομαι'],
    conjugationType: 'omega-regular',
    presentStem: 'λαμβαν',
    presentStemFull: 'λᾰμβᾰ́ν',
    imperfectStem: 'ἐλαμβαν',
    futureStem: 'ληψ',
    futureIsMiddle: true,
    aoristType: 'second-thematic',
    aoristAugStem: 'ἐλαβ',
    aoristUnaugStem: 'λαβ',
    irregularAoristImpv2Sg: {
      attic: 'λαβέ',
      koineForm: 'λαβέ',
      koineNote: 'Retains irregular oxytone imperative λαβέ in Koine (BDF §101).',
      smythRef: 'Smyth §424b',
    },
    perfectActStem: 'εἰληφ',
    aoristPassAugStem: 'ἐληφθ',
    aoristPassUnaugStem: 'ληφθ',
    lemma: {
      id: 'verb-lambano',
      headword: 'λαμβάνω',
      fullQuantityHeadword: 'λᾰμβᾰ́νω',
      partOfSpeech: 'verb',
      gloss: 'take, grasp, seize, receive',
      inflectionClass: 'Nasal-Infix Thematic Verb (√λᾰβ- / λᾱβ- → Attic ληβ-)',
      phenomenaTags: ['Irregular Accent', 'Quantity Shifts', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Double-nasal present stem (λα-μ-β-άν-ω) built on √λᾰβ-; takes middle future λήψομαι, 2nd aorist ἔλαβον with irregular oxytone imperative λαβέ, and εἴ- reduplication in εἴληφα (< *σέ-σληφα).',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive — EXCEPT irregular oxytone 2nd aor. impv. λαβέ & inf. λαβεῖν',
        ruleSummary: 'Finite forms are recessive except 2sg 2nd aorist imperative λαβέ (oxytone, Smyth §424b); middle impv. λαβοῦ and inf. λαβεῖν are perispomenon.',
        smythRef: 'Smyth §424b',
      },
      dialectScope: 'Attic / Koine (Koine λήμψομαι, ἔλαβαν, ἐλάβοσαν)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Short ᾰ in λᾰμβᾰ́νω and ἔλᾰβον; long η (< ᾱ) in λήψομαι, εἴληφα.',
      koineSummary: 'Broad Hellenistic Koine (LXX, NT, papyri) reintroduces nasal -μ- by analogy into future λήμψομαι and passive ἐλήμφθην, and levels 2nd aorist 3pl to ἔλαβαν / ἐλάβοσαν (BDF §36, §81).',
      sources: [
        { authority: 'Smyth', citation: '§424b, §523', note: 'Nasal-infix present, εἴ- reduplication, oxytone λαβέ.' },
        { authority: 'BDF', citation: '§36, §81, §84', note: 'Koine λήμψομαι and ἐλάβοσαν.' },
      ],
      nuances: ['εἴληφα reflects compensatory lengthening from original *σέ-σληφα (root *slagʷ-, Smyth §447).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'λαμβάνω', { fullQuantityForm: 'λᾰμβᾰ́νω', derivationStatus: 'irregular', rootDerivation: 'nasal-infix + -άνω on √λᾰβ- (*λᾰ-ν-β-άνω → λαμβάνω)', irregularityNote: 'Double nasal present expansion.' }),
      pp(2, 'Future', 'λήψομαι', { derivationStatus: 'irregular', rootDerivation: 'long-grade √ληβ- + -σομαι (middle future)', irregularityNote: 'Middle voice required for active future meaning.', accentPos: 'proparoxytone', koineVariants: [{ form: 'λήμψομαι', register: 'lxx-nt', shiftType: 'Analogical nasal insertion', note: 'Standard spelling in NA28 NT, LXX, and Hellenistic papyri.', source: 'BDF §36' }] }),
      pp(3, 'Aorist', 'ἔλαβον', { fullQuantityForm: 'ἔλᾰβον', derivationStatus: 'irregular', rootDerivation: 'ἐ- + zero-grade √λᾰβ- + -ον (2nd aorist)', irregularityNote: '2nd aorist; irregular oxytone imperative λαβέ (Smyth §424b).', accentPos: 'proparoxytone', koineVariants: [{ form: 'ἔλαβαν / ἐλάβοσαν', register: 'lxx-nt', shiftType: '1st-aorist -α / -οσαν endings', note: 'Attested in LXX and NT.', source: 'BDF §81, §84' }] }),
      pp(4, 'Perfect Active', 'εἴληφα', { fullQuantityForm: 'εἴληφᾰ', derivationStatus: 'irregular', rootDerivation: '*σέ-σληφα → εἴληφα (aspirated 2nd perfect)', irregularityNote: 'Compensatory εἴ- reduplication + aspirated φ.', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'εἴλημμαι', { derivationStatus: 'irregular', rootDerivation: '*σέ-σληβ-μαι → εἴλημμαι', irregularityNote: 'εἴ- reduplication.', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐλήφθην', { derivationStatus: 'regular-phonological', rootDerivation: 'ἐ- + √ληβ- + -θην → ἐλήφθην (β + θ → φθ)', accentPos: 'paroxytone', koineVariants: [{ form: 'ἐλήμφθην', register: 'lxx-nt', shiftType: 'Analogical nasal insertion', note: 'Standard in LXX/NT.', source: 'BDF §36' }] }),
    ],
  },

  // 11. εἰμί (athematic enclitic copula + Koine middle imperfect ἤμην)
  {
    aliases: ['εἰμί', 'ειμι', 'ἐστί', 'ἐστίν', 'εἶναι', 'ἦν', 'ἤμην', 'ἔσομαι'],
    conjugationType: 'athematic-eimi',
    presentStem: 'ἐσ',
    futureStem: 'ἐσ',
    futureIsMiddle: true,
    aoristType: 'defective',
    lemma: {
      id: 'verb-eimi',
      headword: 'εἰμί',
      partOfSpeech: 'verb',
      gloss: 'be, exist, happen',
      inflectionClass: 'Athematic -μι Copula (enclitic present indicative, defective)',
      phenomenaTags: ['Athematic -μι', 'Irregular Accent', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Irregular athematic copula (√*ἐσ-): entire Present Indicative is ENCLITIC except 2sg εἶ; defective (lacks aorist and perfect, supplied by γίγνομαι); Attic imperfect 1sg ἦ/ἦν, 2sg ἦσθα gives way to Koine middle ἤμην, ἦς.',
      defaultAccent: {
        position: 'enclitic-default',
        label: 'Enclitic in Present Indicative (except 2sg εἶ and emphatic ἔστι)',
        ruleSummary: 'Present indicative forms εἰμί, ἐστί(ν), ἐσμέν, ἐστέ, εἰσί(ν) are enclitic (oxytone when retaining accent, never turning grave before a following word). 3sg takes paroxytone ἔστι(ν) at sentence start, after οὐκ/μή/εἰ/ὡς/καί, or when meaning "exists" / "is possible" (Smyth §187b, §768).',
        smythRef: 'Smyth §187b, §768',
      },
      dialectScope: 'Attic / Koine (Epic ἔσσομαι, ἔμμεναι; Koine ἤμην, ἦς)',
      attestation: 'attic-prose',
      koineSummary: 'In Broad Hellenistic Koine (Epictetus, LXX, NT), Imperfect 1sg develops middle ἤμην (replacing Attic ἦ / ἦν) and 2sg shifts to ἦς (replacing Attic ἦσθα); 3sg Imperative ἤτω appears beside ἔστω (BDF §98).',
      sources: [
        { authority: 'Smyth', citation: '§187b, §768', note: 'Full paradigm and enclitic accent rules of εἰμί.' },
        { authority: 'BDF', citation: '§98', note: 'Koine ἤμην, ἦς, ἤτω.' },
      ],
      nuances: ['εἰμί ("be") must be distinguished from εἶμι ("shall go", smooth breathing + circumflex on 1sg!).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'εἰμί', { derivationStatus: 'irregular', rootDerivation: '√*ἐσ- + -μι → *ἐσμί → εἰμί (compensatory lengthening)', irregularityNote: 'Athematic enclitic copula (2sg εἶ is orthotone).', accentPos: 'atonal-enclitic', isIrregularAccent: true, accentRule: 'Enclitic in Pres. Ind. (except 2sg εἶ; emphatic 3sg ἔστι; Smyth §187b).', smythRef: 'Smyth §187b, §768' }),
      pp(2, 'Future', 'ἔσομαι', { derivationStatus: 'irregular', rootDerivation: '√*ἐσ- + -σομαι (deponent middle; 3sg syncopated ἔσται)', irregularityNote: 'Middle future with syncopated 3sg ἔσται (< *ἔσεται).', accentPos: 'proparoxytone', koineVariants: [{ form: 'ἔσται (unchanged)', register: 'general', shiftType: 'Retained syncopated 3sg', note: 'Standard across all Koine registers.' }] }),
      pp(3, 'Aorist', '—', { derivationStatus: 'defective', isDefective: true, irregularityNote: 'No aorist; supplied by ἐγενόμην (γίγνομαι).' }),
      pp(4, 'Perfect Active', '—', { derivationStatus: 'defective', isDefective: true, irregularityNote: 'No perfect; supplied by γέγονα.' }),
      pp(5, 'Perfect Mid./Pass.', '—', { derivationStatus: 'defective', isDefective: true }),
      pp(6, 'Aorist Passive', '—', { derivationStatus: 'defective', isDefective: true }),
    ],
  },

  // 12. τίθημι (athematic -μι, Grassmann's Law, irregular k-aorist ἔθηκα, Koine thematicization)
  {
    aliases: ['τίθημι', 'τιθημι', 'τῐ́θημι', 'ἔθηκα', 'θεῖναι'],
    conjugationType: 'athematic-tithemi',
    presentStem: 'τιθη',
    presentStemFull: 'τῐθη',
    futureStem: 'θησ',
    aoristType: 'k-aorist',
    aoristAugStem: 'ἐθηκ',
    aoristUnaugStem: 'θε',
    perfectActStem: 'τεθεικ',
    aoristPassAugStem: 'ἐτεθ',
    aoristPassUnaugStem: 'τεθ',
    lemma: {
      id: 'verb-tithemi',
      headword: 'τίθημι',
      fullQuantityHeadword: 'τῐ́θημι',
      partOfSpeech: 'verb',
      gloss: 'put, place, set, establish, enact (laws)',
      inflectionClass: 'Athematic Reduplicated -μι Verb (√θη-/θε-; Grassmann’s Law)',
      phenomenaTags: ['Athematic -μι', 'Quantity Shifts', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Canonical athematic -μι verb displaying Grassmann’s Law dissimilation (*θί-θη-μι → τίθημι; *ἐ-θέ-θην → ἐτέθην), ablauting stem (sg. θη- / pl. θε-), irregular κ-aorist singular ἔθηκα / plural ἔθεμεν, and Koine thematicization.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Koine (Koine thematicized τιθέω, ἐτίθουν, ἔθηκαν)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Reduplicative ῐ in τῐ́θημι is short; stem η/ε ablauts (sg. τῐ́θημῐ vs. pl. τῐ́θεμεν).',
      koineSummary: 'In Broad Hellenistic Koine (LXX, NT, Epictetus), -μι verbs undergo partial thematicization (impf. ἐτίθουν, 3sg ἐτίθει) and extend the κ-aorist stem into the plural (ἐθήκαμεν, ἔθηκαν vs. Attic ἔθεμεν, ἔθεσαν; BDF §93).',
      sources: [
        { authority: 'Smyth', citation: '§125, §746', note: 'Grassmann’s Law and athematic conjugation of τίθημι.' },
        { authority: 'BDF', citation: '§93', note: 'Koine thematicization and plural κ-aorist ἔθηκαν.' },
      ],
      nuances: ['Grassmann’s Law dissimilates the first of two aspirated stops in adjacent syllables: *θί-θη-μι → τίθημι and *ἐ-θέ-θην → ἐτέθην (Smyth §125).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'τίθημι', { fullQuantityForm: 'τῐ́θημῐ', derivationStatus: 'irregular', rootDerivation: 'i-reduplication + Grassmann’s Law (*θί-θη-μι → τίθημι)', irregularityNote: 'Athematic -μι inflection with sg./pl. vowel ablaut (θη-/θε-).', accentPos: 'proparoxytone', koineVariants: [{ form: 'τιθέω (partial)', register: 'lxx-nt', shiftType: 'Thematicization of -μι verb', note: 'Imperfect ἐτίθουν / ἐτίθει common in Koine.', source: 'BDF §93' }] }),
      pp(2, 'Future', 'θήσω', { derivationStatus: 'expected-regular', rootDerivation: '√θη- + -σω' }),
      pp(3, 'Aorist', 'ἔθηκα', { fullQuantityForm: 'ἔθηκᾰ', derivationStatus: 'irregular', rootDerivation: 'irregular κ-aorist in sg. (ἔθηκα), athematic root aorist in pl. (ἔθεμεν, ἔθεσαν)', irregularityNote: 'Only three Attic verbs (τίθημι, δίδωμι, ἵημι) form a κ-aorist.', accentPos: 'proparoxytone', koineVariants: [{ form: 'ἔθηκαν (3pl)', register: 'general', shiftType: 'κ-stem extended to plural', note: 'Standard in Polybius, LXX, and NT (replacing Attic ἔθεσαν).', source: 'BDF §93' }] }),
      pp(4, 'Perfect Active', 'τέθηκα / τέθεικα', { derivationStatus: 'irregular', rootDerivation: 'Grassmann *θέ-θη-κα → τέθηκα (later Attic/Koine τέθεικα)', irregularityNote: '4th-c. Attic & Koine shift vowel to ει (τέθεικα).', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'τέθειμαι', { derivationStatus: 'irregular', rootDerivation: 'Attic prose prefers κεῖμαι as passive perfect of τίθημι.', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐτέθην', { derivationStatus: 'regular-phonological', rootDerivation: 'ἐ- + √θε- + -θην → ἐτέθην (Grassmann’s Law dissimilation θ...θ → τ...θ)', accentPos: 'paroxytone' }),
    ],
  },

  // 13. οἶδα (irregular preterite-present + dramatic Attic vs Koine regularization οἴδαμεν!)
  {
    aliases: ['οἶδα', 'οιδα', 'οἶσθα', 'ἴσμεν', 'οἴδαμεν', 'οἶδας', 'εἰδέναι', 'ᾔδη'],
    conjugationType: 'preterite-present-oida',
    presentStem: 'οἰδ',
    futureStem: 'εἰσ',
    futureIsMiddle: true,
    aoristType: 'defective',
    lemma: {
      id: 'verb-oida',
      headword: 'οἶδα',
      fullQuantityHeadword: 'οἶδᾰ',
      partOfSpeech: 'verb',
      gloss: 'know (perfect in form, present in meaning: "have seen")',
      inflectionClass: 'Irregular Preterite-Present Perfect (√*ϝοιδ- / *ϝιδ-)',
      phenomenaTags: ['Irregular Accent', 'Koine Shifts', 'Quantity Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Archaic ablauting perfect with present meaning ("I have seen" → "I know"): Attic alternates o-grade singular (οἶδα, οἶσθα, οἶδε) with zero-grade athematic plural (ἴσμεν, ἴστε, ἴσᾱσι(ν)), while Koine completely regularizes the stem to οἶδας, οἴδαμεν, οἴδατε, οἴδασι(ν).',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive on finite forms (non-recessive inf. εἰδέναι & ptcp. εἰδώς)',
        ruleSummary: 'Finite forms are recessive; Attic 3pl ἴσᾱσι(ν) has long compensatory ᾱ blocking circumflex on ῐ, whereas Koine οἴδαμεν / οἴδασι(ν) shifts the accent analogically onto the regularized stem οἰδ- (Smyth §794; BDF §99).',
        smythRef: 'Smyth §794',
      },
      dialectScope: 'Attic (οἶσθα, ἴσμεν, ἴστε, ἴσασι); Koine (οἶδας, οἴδαμεν, οἴδατε, οἴδασι)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Attic 3pl ἴσᾱσῐ(ν) has short ῐ and compensatory long -ᾱ- (< *-αντι); Koine οἴδᾰμεν, οἴδᾰσῐ(ν) have short -ᾰ- (hidden by default in Koine mode due to isochrony).',
      koineSummary: 'One of the most diagnostic Attic-to-Koine shifts: Polybius (partially), Epictetus, LXX, and NT replace ablauting οἶσθα / ἴσμεν / ἴστε / ἴσασι with uniform 1st-perfect οἶδας, οἴδαμεν, οἴδατε, οἴδασι(ν) and pluperfect ᾔδειν (BDF §99; Horrocks §4.5).',
      sources: [
        { authority: 'Smyth', citation: '§794', note: 'Attic ablauting paradigm of οἶδα and pluperfect ᾔδη.' },
        { authority: 'BDF', citation: '§99', note: 'Koine regularization οἶδας, οἴδαμεν, οἴδατε, οἴδασι.' },
      ],
      nuances: ['Etymologically the unreduplicated perfect of *ϝιδ- (εἶδον "saw"): "I have seen" → "I know".'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present (= Perfect)', 'οἶδα', { fullQuantityForm: 'οἶδᾰ', derivationStatus: 'irregular', rootDerivation: 'unreduplicated o-grade perfect of √*ϝιδ- (sg. οἶδα / pl. ἴσμεν)', irregularityNote: 'Preterite-present with stem ablaut in Attic; fully regularized in Koine.', accentPos: 'properispomenon', koineVariants: [{ form: 'οἶδας / οἴδαμεν / οἴδασι(ν)', register: 'general', shiftType: 'Paradigmatic leveling of ablaut', note: 'Standard in Epictetus, LXX, and NT; literary Polybius mixes Attic ἴσμεν with Koine οἴδαμεν.', source: 'BDF §99' }] }),
      pp(2, 'Future', 'εἴσομαι', { derivationStatus: 'irregular', rootDerivation: 'e-grade √*ϝειδ- + -σομαι (middle future)', irregularityNote: 'Middle future on full e-grade stem.', accentPos: 'proparoxytone', koineVariants: [{ form: 'εἰδήσω', register: 'lxx-nt', shiftType: 'Regularized -ήσω future', note: 'Occurs in LXX and Heb 8:11.', source: 'BDF §99' }] }),
      pp(3, 'Aorist', '—', { derivationStatus: 'defective', isDefective: true, irregularityNote: 'No aorist (ἔγνων from γιγνώσκω supplies "came to know").' }),
      pp(4, 'Perfect Active', '(οἶδα)', { derivationStatus: 'irregular', irregularityNote: 'Morphologically already a perfect.' }),
      pp(5, 'Perfect Mid./Pass.', '—', { derivationStatus: 'defective', isDefective: true }),
      pp(6, 'Aorist Passive', '—', { derivationStatus: 'defective', isDefective: true }),
    ],
  },

  // 14. ζάω / ζῶ (eta-contract α+ε→η + Attic suppletive ἐβίων vs Koine ἔζησα!)
  {
    aliases: ['ζάω', 'ζαω', 'ζῶ', 'ζω', 'ζῆν', 'ἔζησα', 'ἐβίων'],
    conjugationType: 'contract-eta',
    presentStem: 'ζ',
    imperfectStem: 'ἐζ',
    futureStem: 'ζησ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐζησ',
    aoristUnaugStem: 'ζησ',
    perfectActStem: 'βεβιωκ',
    lemma: {
      id: 'verb-zao',
      headword: 'ζῶ',
      uncontractedHeadword: 'ζάω',
      partOfSpeech: 'verb',
      gloss: 'live, be alive',
      inflectionClass: 'Irregular Attic η-Contract Verb (-άω contracting α + ε → η; suppletive in Attic)',
      phenomenaTags: ['Contract', 'Suppletive', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'One of four Attic α-contract verbs (ζῶ, πεινῶ, διψῶ, χρῶμαι) that contract α + ε/ει → η/ῃ (ζῇς, ζῇ, ζῆν) instead of ᾱ/ᾳ; Classical Attic uses suppletive βιόω (ἐβίων, βεβίωκα) for aorist and perfect, whereas Koine creates regularized ἔζησα.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic (suppletive aor. ἐβίων); Koine (regularized aor. ἔζησα)',
      attestation: 'attic-prose',
      koineSummary: 'Broad Hellenistic Koine replaces Classical Attic suppletive ἐβίων with newly formed regular 1st aorist ἔζησα and active future ζήσω (LXX, NT, Epictetus; BDF §101).',
      sources: [
        { authority: 'Smyth', citation: '§394', note: 'Four α-contract verbs contracting to η/ῃ instead of ᾱ/ᾳ.' },
        { authority: 'BDF', citation: '§101', note: 'Koine ἔζησα and ζήσω.' },
      ],
      nuances: ['Infinitive ζῆν (< *ζά-εν) has NO iota subscript (spurious diphthong).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'ζῶ', { uncontracted: 'ζάω', derivationStatus: 'irregular', rootDerivation: '√ζη- (< *gʷyē-) + -ω → ζῶ (contracts to η/ῃ: ζῇς, ζῇ, ζῆν)', irregularityNote: 'Contracts α+ε → η instead of normal α-contract ᾱ (Smyth §394).', accentPos: 'perispomenon' }),
      pp(2, 'Future', 'βιώσομαι / ζήσω', { derivationStatus: 'suppletive', rootDerivation: 'Attic prose prefers suppletive βιώσομαι; ζήσω (and Koine ζήσομαι) regular from √ζη-', irregularityNote: 'Attic prose largely prefers βιώσομαι over ζήσω.', koineVariants: [{ form: 'ζήσω / ζήσομαι', register: 'general', shiftType: 'Regularized non-suppletive future', note: 'Standard in LXX, NT, and Epictetus.', source: 'BDF §101' }] }),
      pp(3, 'Aorist', 'ἐβίων', { derivationStatus: 'suppletive', rootDerivation: 'suppletive athematic root aorist from βιόω (Koine ἔζησα)', irregularityNote: 'Classical Attic uses suppletive root aorist ἐβίων; ἔζησα is Hellenistic/Koine!', koineVariants: [{ form: 'ἔζησα', register: 'general', shiftType: 'Regularized 1st aorist replacing suppletive ἐβίων', note: 'Standard in LXX, NT (Rom 14:9), and later Greek.', source: 'BDF §101' }] }),
      pp(4, 'Perfect Active', 'βεβίωκα', { derivationStatus: 'suppletive', rootDerivation: 'suppletive √βιο- → βεβίωκα', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'βεβίωται (impers.)', { derivationStatus: 'suppletive', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', '—', { derivationStatus: 'defective', isDefective: true }),
    ],
  },

  // 15. γίγνομαι / Koine γίνομαι (deponent + Koine phonology & aorist passive ἐγενήθην)
  {
    aliases: ['γίγνομαι', 'γιγνομαι', 'γίνομαι', 'γινομαι', 'ἐγενόμην', 'γέγονα', 'ἐγενήθην'],
    conjugationType: 'deponent',
    presentStem: 'γιγν',
    presentStemFull: 'γῐ́γν',
    imperfectStem: 'ἐγιγν',
    futureStem: 'γενησ',
    futureIsMiddle: true,
    aoristType: 'second-thematic',
    aoristAugStem: 'ἐγεν',
    aoristUnaugStem: 'γεν',
    aoristIsMiddle: true,
    perfectActStem: 'γεγον',
    aoristPassAugStem: 'ἐγενηθ',
    aoristPassUnaugStem: 'γενηθ',
    lemma: {
      id: 'verb-gignomai',
      headword: 'γίγνομαι',
      fullQuantityHeadword: 'γῐ́γνομαι',
      koineHeadword: 'γίνομαι',
      partOfSpeech: 'verb',
      gloss: 'become, come into being, happen, be born',
      inflectionClass: 'Reduplicated Thematic Deponent Verb (Attic γίγν- / Koine γῑ́ν-)',
      phenomenaTags: ['Koine Shifts', 'Quantity Shifts'],
      isIrregular: true,
      regularitySummary: 'Reduplicated syncopated present (*γῐ-γν-ομαι on √γεν-); supplies aorist and perfect for εἰμί; Koine simplifies γιγν- → γῑν- and adds passive-deponent aorist ἐγενήθην.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic (γίγνομαι); Koine/Ionic (γίνομαι, ἐγενήθην)',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Attic γῐ́γνομαι has short ῐ (long by position before γν); when γ drops in Koine γῑ́νομαι, compensatory lengthening originally produced long ῑ before Hellenistic isochrony (Smyth §45; BDF §34.3).',
      koineSummary: 'Broad Hellenistic Koine universally simplifies γίγνομαι → γίνομαι, introduces passive-deponent aorist ἐγενήθην alongside ἐγενόμην (esp. LXX/NT), and retains fossilized optative μὴ γένοιτο ("may it never be!").',
      sources: [
        { authority: 'Smyth', citation: '§45, §521', note: 'Reduplicated present γίγνομαι and compensatory lengthening in γίνομαι.' },
        { authority: 'BDF', citation: '§34.3, §78, §101', note: 'Koine γίνομαι, ἐγενήθην, and fossilized optative μὴ γένοιτο.' },
      ],
      nuances: ['2nd aorist middle imperative γενοῦ takes irregular perispomenon accent (Smyth §424b).'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'γίγνομαι', { fullQuantityForm: 'γῐ́γνομαι', derivationStatus: 'irregular', rootDerivation: 'i-reduplication + zero-grade √γν- (< √γεν-) + -ομαι', accentPos: 'proparoxytone', koineVariants: [{ form: 'γίνομαι', register: 'general', shiftType: 'Cluster simplification γιγν- → γιν-', note: 'Universal in Polybius, Epictetus, LXX, and NT.', source: 'BDF §34.3' }] }),
      pp(2, 'Future', 'γενήσομαι', { derivationStatus: 'irregular', rootDerivation: '√γεν- + -η-σομαι (deponent middle)', accentPos: 'proparoxytone' }),
      pp(3, 'Aorist', 'ἐγενόμην', { derivationStatus: 'irregular', rootDerivation: 'ἐ- + √γεν- + -όμην (2nd aorist middle)', accentPos: 'paroxytone', koineVariants: [{ form: 'ἐγενήθην', register: 'lxx-nt', shiftType: 'Passive-deponent aorist replacing middle', note: 'Frequent in LXX and NT (e.g. Matt 6:10, 1 Thess 1:5).', source: 'BDF §78' }] }),
      pp(4, 'Perfect Active', 'γέγονα', { fullQuantityForm: 'γέγονᾰ', derivationStatus: 'irregular', rootDerivation: 'γε- + o-grade √γον- + -α (2nd perfect active)', accentPos: 'proparoxytone', koineVariants: [{ form: 'γέγοναν (3pl)', register: 'lxx-nt', shiftType: '3pl perfect -αν ending', note: 'Attested in Rom 16:7 and papyri.', source: 'BDF §83' }] }),
      pp(5, 'Perfect Mid./Pass.', 'γεγένημαι', { derivationStatus: 'irregular', rootDerivation: 'γε- + √γενη- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', '— (Koine ἐγενήθην)', { derivationStatus: 'defective', isDefective: true, attestation: 'koine-only', irregularityNote: 'Unattested in Classical Attic prose; common as passive-deponent aorist in Koine (BDF §78).', koineVariants: [{ form: 'ἐγενήθην', register: 'general', shiftType: 'Hellenistic passive-deponent creation', note: 'Standard across Polybius, LXX, and NT.', source: 'BDF §78' }] }),
    ],
  },

  // 16. βουλεύω (regular diphthong-stem verb, classic exemplar for ἐβουλεύσαντο)
  {
    aliases: ['βουλεύω', 'βουλευω', 'ἐβουλεύσαντο', 'βουλεύσω'],
    conjugationType: 'omega-regular',
    presentStem: 'βουλευ',
    imperfectStem: 'ἐβουλευ',
    futureStem: 'βουλευσ',
    aoristType: 'first-sigmatic',
    aoristAugStem: 'ἐβουλευσ',
    aoristUnaugStem: 'βουλευσ',
    perfectActStem: 'βεβουλευκ',
    aoristPassAugStem: 'ἐβουλευθ',
    aoristPassUnaugStem: 'βουλευθ',
    lemma: {
      id: 'verb-bouleuo',
      headword: 'βουλεύω',
      partOfSpeech: 'verb',
      gloss: 'take counsel, deliberate, plan, resolve (mid. deliberate with oneself)',
      inflectionClass: 'Thematic -ω Verb (regular diphthong stem)',
      phenomenaTags: ['Accent Rules'],
      isIrregular: false,
      regularitySummary: 'Fully regular thematic -ω verb with invariable diphthong stem βουλευ-; all six principal parts are standard expected derivations.',
      defaultAccent: RECESSIVE_VERB_ACCENT,
      dialectScope: 'Attic / Pan-Greek',
      attestation: 'attic-prose',
      sources: [{ authority: 'Smyth', citation: '§383', note: 'Regular diphthong-stem ω-verb.' }],
      nuances: ['Active βουλεύω ("plan/advise") contrasts idiomatically with middle βουλεύομαι ("deliberate").'],
      provenance: 'curated-lexicon',
    },
    principalParts: [
      pp(1, 'Present', 'βουλεύω', { derivationStatus: 'expected-regular', rootDerivation: '√βουλευ- + -ω' }),
      pp(2, 'Future', 'βουλεύσω', { derivationStatus: 'expected-regular', rootDerivation: '√βουλευ- + -σω' }),
      pp(3, 'Aorist', 'ἐβούλευσα', { fullQuantityForm: 'ἐβούλευσᾰ', derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √βουλευ- + -σα', accentPos: 'proparoxytone' }),
      pp(4, 'Perfect Active', 'βεβούλευκα', { fullQuantityForm: 'βεβούλευκᾰ', derivationStatus: 'expected-regular', rootDerivation: 'βε- + √βουλευ- + -κα', accentPos: 'proparoxytone' }),
      pp(5, 'Perfect Mid./Pass.', 'βεβούλευμαι', { derivationStatus: 'expected-regular', rootDerivation: 'βε- + √βουλευ- + -μαι', accentPos: 'proparoxytone' }),
      pp(6, 'Aorist Passive', 'ἐβουλεύθην', { derivationStatus: 'expected-regular', rootDerivation: 'ἐ- + √βουλευ- + -θην', accentPos: 'paroxytone' }),
    ],
  },
];
