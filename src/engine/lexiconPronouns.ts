/**
 * Curated authoritative paradigms for Classical Attic (primary) and Broad Hellenistic Koine (secondary)
 * pronouns and the definite article (Smyth §§325–349; Probert; BDF §§62–64; Horrocks).
 *
 * Covers:
 * - Definite article: ὁ, ἡ, τό
 * - Personal pronouns: ἐγώ, σύ, οὗ / σφεῖς
 * - Intensive / anaphoric: αὐτός
 * - Reflexive pronouns: ἐμαυτοῦ, σεαυτοῦ / σαυτοῦ, ἑαυτοῦ / αὑτοῦ
 * - Reciprocal pronoun: ἀλλήλων
 * - Demonstratives: οὗτος, ὅδε, ἐκεῖνος
 * - Relatives: ὅς, ὅστις
 * - Interrogative & indefinite: τίς, τις
 * - Negative pronouns: οὐδείς, μηδείς
 * - Pronominal adjective: ἄλλος
 */

import type { DeclensionTable, InflectedFormCell } from './types.ts';
import type { CuratedNominalEntry } from './lexiconNominals.ts';
import { mkCell } from './lexiconNominals.ts';

type PronCellSpec = [string, Partial<Parameters<typeof mkCell>[2]>] | null;

type PronRowSpec = [
  'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
  PronCellSpec,
  PronCellSpec,
  PronCellSpec,
];

function buildPronTable(
  label: string,
  gender: 'Masc' | 'Fem' | 'Neut' | undefined,
  person: '1' | '2' | '3' | undefined,
  specs: PronRowSpec[],
): DeclensionTable {
  const mk = (
    spec: PronCellSpec,
    kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
    num: 'Sg' | 'Du' | 'Pl',
  ): InflectedFormCell | undefined => {
    if (!spec) return undefined;
    const features: InflectedFormCell['features'] = {
      case: kase,
      number: num,
      ...(gender ? { gender } : {}),
      ...(person ? { person } : {}),
    };
    return mkCell(spec[0], features, {
      accentPos: 'paroxytone',
      accentRule: 'Standard Attic pronominal accent.',
      ...spec[1],
    });
  };

  return {
    label,
    gender,
    rows: specs.map(([kase, sg, du, pl]) => ({
      case: kase,
      singular: mk(sg, kase, 'Sg'),
      dual: mk(du, kase, 'Du'),
      plural: mk(pl, kase, 'Pl'),
    })),
  };
}

export const CURATED_PRONOUNS: CuratedNominalEntry[] = [
  // 1. ὁ, ἡ, τό — Definite Article (Smyth §332)
  {
    aliases: ['ὁ', 'ἡ', 'τό', 'το', 'ὁ, ἡ, τό', 'ο', 'η', 'οἱ', 'αἱ', 'τά', 'τοῦ', 'τῆς', 'τῷ', 'τῇ', 'τόν', 'τήν', 'τῶν', 'τοῖς', 'ταῖς', 'τούς', 'τάς'],
    lemma: {
      id: 'pron-ho-article',
      headword: 'ὁ',
      partOfSpeech: 'pronoun',
      gloss: 'the (definite article; historically demonstrative pronoun)',
      gender: 'Masc/Fem/Neut',
      genitive: 'τοῦ, τῆς, τοῦ',
      inflectionClass: 'Definite Article (ὁ, ἡ, τό · Smyth §332)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Suppletive s-/t- stem: rough-breathing proclitics in Masc./Fem. Nom. (ὁ, ἡ, οἱ, αἱ) and τ-stem in all other forms. Attic dual τώ, τοῖν serves all genders (fem. τά, ταῖν are rare in Attic prose).',
      defaultAccent: {
        position: 'proclitic-default',
        label: 'Proclitic in Nom. Masc./Fem.; oxytone/perispomenon elsewhere',
        ruleSummary: 'Masc. and Fem. Nominative ὁ, ἡ, οἱ, αἱ are atonal proclitics (Smyth §179). All other forms are oxytone (Nom./Acc.) or perispomenon (Gen./Dat., Smyth §332).',
        smythRef: 'Smyth §179, §332',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Acc. Pl. Fem. τά̄ς has long ᾱ; Nom./Acc. Pl. Neut. τά̆ has short ᾰ.',
      koineSummary: 'Dual τώ, τοῖν is obsolete in Broad Hellenistic Koine; otherwise the article remains stable across Polybius, Epictetus, LXX, and NT.',
      sources: [
        { authority: 'Smyth', citation: '§179, §332' },
        { authority: 'Probert', citation: '§267–269' },
        { authority: 'BDF', citation: '§62' },
      ],
      nuances: [
        'Proclitic ὁ, ἡ, οἱ, αἱ take an acute accent before an enclitic (e.g., ὅ γε, ἥ τις; Smyth §183e).',
        'Combines frequently in Attic crasis with following vowels (e.g., τἀγαθά < τὰ ἀγαθά, θὤπλα < τὰ ὅπλα, ἅτερος < ὁ ἕτερος; Smyth §68).',
        'In Homer and occasionally in Attic idioms (ὁ μέν … ὁ δέ), retains its older demonstrative force.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ὁ)', 'Masc', undefined, [
        ['Nom', ['ὁ', { accentPos: 'atonal-proclitic', accentStatus: 'proclitic', accentRule: 'Proclitic (atonal before following word; takes acute before enclitic; Smyth §179).', smythRef: 'Smyth §179, §332' }], ['τώ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §332' }], ['οἱ', { accentPos: 'atonal-proclitic', accentStatus: 'proclitic', accentRule: 'Proclitic Nom. Pl. Masc. (Smyth §179).', alternates: [{ form: 'τοί', dialect: 'Epic / Doric', attestation: 'epic-only' }], smythRef: 'Smyth §179, §332' }]],
        ['Gen', ['τοῦ', { accentPos: 'perispomenon', accentRule: 'Oxytone article takes circumflex in Gen./Dat. (Smyth §332).', alternates: [{ form: 'τοῖο', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §332' }], ['τοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen./Dat. dual.', smythRef: 'Smyth §332' }], ['τῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §332' }]],
        ['Dat', ['τῷ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §332' }], ['τοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen./Dat. dual.', smythRef: 'Smyth §332' }], ['τοῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', alternates: [{ form: 'τοῖσι(ν)', dialect: 'Ionic / Poetic', attestation: 'poetic-only' }], smythRef: 'Smyth §332' }]],
        ['Acc', ['τόν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. (turns grave τόν → τὸν in connected text).', smythRef: 'Smyth §332' }], ['τώ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §332' }], ['τούς', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. (compensatory spurious diphthong -ου- < *-ονς).', smythRef: 'Smyth §332' }]],
      ]),
      buildPronTable('Feminine (ἡ)', 'Fem', undefined, [
        ['Nom', ['ἡ', { accentPos: 'atonal-proclitic', accentStatus: 'proclitic', accentRule: 'Proclitic Nom. Sg. Fem. (Smyth §179).', smythRef: 'Smyth §179, §332' }], ['τώ / τά', { macronizedForm: 'τώ / τά\u0304', accentPos: 'oxytone', accentRule: 'Attic prose normally uses masc. τώ for feminine dual; τά̄ is rare (Smyth §332a).', smythRef: 'Smyth §332a' }], ['αἱ', { accentPos: 'atonal-proclitic', accentStatus: 'proclitic', accentRule: 'Proclitic Nom. Pl. Fem. (Smyth §179).', alternates: [{ form: 'ταί', dialect: 'Epic / Doric', attestation: 'epic-only' }], smythRef: 'Smyth §179, §332' }]],
        ['Gen', ['τῆς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', smythRef: 'Smyth §332' }], ['τοῖν / ταῖν', { accentPos: 'perispomenon', accentRule: 'Attic prose usually uses τοῖν for feminine dual; ταῖν is less common (Smyth §332a).', smythRef: 'Smyth §332a' }], ['τῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §332' }]],
        ['Dat', ['τῇ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', smythRef: 'Smyth §332' }], ['τοῖν / ταῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen./Dat. dual.', smythRef: 'Smyth §332a' }], ['ταῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Fem.', alternates: [{ form: 'τῇσι(ν)', dialect: 'Ionic / Epic', attestation: 'epic-only' }], smythRef: 'Smyth §332' }]],
        ['Acc', ['τήν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', smythRef: 'Smyth §332' }], ['τώ / τά', { macronizedForm: 'τώ / τά\u0304', accentPos: 'oxytone', accentRule: 'Attic dual Acc. Fem. (usually τώ).', smythRef: 'Smyth §332a' }], ['τάς', { macronizedForm: 'τά\u0304ς', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Fem. with compensatory long ᾱ (< *-ανς).', vowelQuantityNotes: 'Long ᾱ from compensatory lengthening.', smythRef: 'Smyth §332' }]],
      ]),
      buildPronTable('Neuter (τό)', 'Neut', undefined, [
        ['Nom', ['τό', { accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Sg. Neut. (never proclitic; turns grave τὸ in connected text).', smythRef: 'Smyth §332' }], ['τώ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §332' }], ['τά', { fullQuantityForm: 'τά\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut. (short ᾰ).', smythRef: 'Smyth §332' }]],
        ['Gen', ['τοῦ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg.', smythRef: 'Smyth §332' }], ['τοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §332' }], ['τῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §332' }]],
        ['Dat', ['τῷ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §332' }], ['τοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §332' }], ['τοῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', smythRef: 'Smyth §332' }]],
        ['Acc', ['τό', { accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Sg. Neut.', smythRef: 'Smyth §332' }], ['τώ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §332' }], ['τά', { fullQuantityForm: 'τά\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut. (short ᾰ).', smythRef: 'Smyth §332' }]],
      ]),
    ],
  },

  // 2. ἐγώ — 1st-Person Personal Pronoun (Smyth §325)
  {
    aliases: ['ἐγώ', 'εγω', 'ἐμοῦ', 'μου', 'ἐμοί', 'μοι', 'ἐμέ', 'με', 'νώ', 'νῷν', 'ἡμεῖς', 'ἡμῶν', 'ἡμῖν', 'ἡμᾶς'],
    lemma: {
      id: 'pron-ego',
      headword: 'ἐγώ',
      partOfSpeech: 'pronoun',
      gloss: 'I; (pl.) we',
      inflectionClass: '1st-Person Personal Pronoun (Smyth §325)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Quantity Shifts', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Suppletive stems across number and case: ἐγώ (Nom. Sg.), ἐμ-/μ- (oblique Sg.), νω- (Attic dual), ἡμ- (Pl., contracted from *ἀσμε-). Oblique singulars distinguish emphatic orthotone (ἐμοῦ, ἐμοί, ἐμέ) from unemphatic enclitic (μου, μοι, με).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone/perispomenon orthotone; enclitic oblique singulars',
        ruleSummary: 'Emphatic singulars ἐμοῦ, ἐμοί, ἐμέ are accented on the ultima (required after prepositions except πρός με); unemphatic μου, μοι, με are monosyllabic enclitics (Smyth §181a, §325). Plural forms are perispomenon from contraction.',
        smythRef: 'Smyth §181a, §325',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Dat. Pl. ἡμῖν has long ῑ (sometimes shortened to ἡμῐν / ἥμῐν in tragedy/poetry); Acc. Pl. ἡμᾶς has long ᾱ from contraction (*ἡμέας > ἡμᾶς).',
      koineSummary: 'Dual νώ, νῷν disappears completely in Koine. Emphatic ἐμοῦ/ἐμοί/ἐμέ vs. enclitic μου/μοι/με persists across Polybius, Epictetus, LXX, and NT.',
      sources: [
        { authority: 'Smyth', citation: '§181a, §325' },
        { authority: 'Probert', citation: '§272–274' },
        { authority: 'BDF', citation: '§63' },
      ],
      nuances: [
        'After prepositions, Attic prose requires the emphatic orthotone forms (πρὸς ἐμέ, παρ’ ἐμοῦ, ἐπ’ ἐμοί), though πρός με is an attested exception (Smyth §187a).',
        'Combines with -γε to form ἔγωγε (with irregular recessive accent retraction!) and ἔμοιγε (Smyth §325b).',
        'Frequent in Attic crasis: κἀγώ (< καὶ ἐγώ), κἀμοῦ (< καὶ ἐμοῦ), κἀμοί (< καὶ ἐμοί), κἀμέ (< καὶ ἐμέ).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('1st-Person Personal Pronoun (ἐγώ / ἡμεῖς)', undefined, '1', [
        [
          'Nom',
          ['ἐγώ', { accentPos: 'oxytone', accentRule: 'Oxytone 1st-person nominative (emphatic ἔγωγε retracts accent; Smyth §325b).', alternates: [{ form: 'ἐγών', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['νώ', { accentPos: 'oxytone', accentRule: 'Attic dual Nom./Acc. (< Homeric νῶϊ; Smyth §325).', alternates: [{ form: 'νῶϊ', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['ἡμεῖς', { uncontracted: 'ἡμέες', contractionApplied: 'ε + ε → ει', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< *ἡμέες; Smyth §325).', alternates: [{ form: 'ἡμέες / ἄμμες', dialect: 'Ionic / Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Gen',
          ['ἐμοῦ / μου', { accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Emphatic perispomenon ἐμοῦ (< *ἐμέο) vs. unemphatic enclitic μου (Smyth §181a, §325).', alternates: [{ form: 'ἐμεῖο / ἐμέο / ἐμεῦ', dialect: 'Epic / Ionic', attestation: 'epic-only' }], smythRef: 'Smyth §181a, §325' }],
          ['νῷν', { accentPos: 'perispomenon', accentRule: 'Contracted Attic dual Gen./Dat. (< νῶϊν; Smyth §325).', alternates: [{ form: 'νῶϊν', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['ἡμῶν', { uncontracted: 'ἡμέων', contractionApplied: 'ε + ω → ω', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< ἡμέων; Smyth §325).', alternates: [{ form: 'ἡμέων', dialect: 'Ionic / Epic', attestation: 'ionic' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Dat',
          ['ἐμοί / μοι', { accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Emphatic oxytone ἐμοί vs. unemphatic enclitic μοι (Smyth §181a, §325).', smythRef: 'Smyth §181a, §325' }],
          ['νῷν', { accentPos: 'perispomenon', accentRule: 'Attic dual Gen./Dat. (Smyth §325).', smythRef: 'Smyth §325' }],
          ['ἡμῖν', { accentPos: 'perispomenon', accentRule: 'Attic perispomenon ἡμῖν (long ῖ; poetic unemphatic ἥμῐν/ἡμῐ́ν exists in tragedy; Smyth §325c).', alternates: [{ form: 'ἥμιν / ἄμμι(ν)', dialect: 'Poetic / Epic', attestation: 'poetic-only' }], vowelQuantityNotes: 'Circumflex marks long ī in prose Attic ἡμῖν.', smythRef: 'Smyth §325c' }],
        ],
        [
          'Acc',
          ['ἐμέ / με', { accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Emphatic oxytone ἐμέ vs. unemphatic enclitic με (Smyth §181a, §325).', smythRef: 'Smyth §181a, §325' }],
          ['νώ', { accentPos: 'oxytone', accentRule: 'Attic dual Nom./Acc. (Smyth §325).', smythRef: 'Smyth §325' }],
          ['ἡμᾶς', { uncontracted: 'ἡμέας', contractionApplied: 'ε + α → ᾱ', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< ἡμέας; poetic unemphatic ἥμας in tragedy; Smyth §325c).', alternates: [{ form: 'ἡμέας / ἄμμας', dialect: 'Ionic / Epic', attestation: 'ionic' }], smythRef: 'Smyth §325' }],
        ],
      ]),
    ],
  },

  // 3. σύ — 2nd-Person Personal Pronoun (Smyth §325)
  {
    aliases: ['σύ', 'συ', 'σοῦ', 'σου', 'σοί', 'σοι', 'σέ', 'σε', 'σφώ', 'σφῷν', 'ὑμεῖς', 'ὑμῶν', 'ὑμῖν', 'ὑμᾶς'],
    lemma: {
      id: 'pron-sy',
      headword: 'σύ',
      fullQuantityHeadword: 'σύ\u0306',
      partOfSpeech: 'pronoun',
      gloss: 'you (singular); (pl.) you (plural)',
      inflectionClass: '2nd-Person Personal Pronoun (Smyth §325)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Quantity Shifts', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Suppletive stems: σ- (< *τϝ-) in singular, σφω- in Attic dual, and ὑ̄μ- (< *ὐσμε-) in plural. Singular oblique cases pair orthotone emphatic (σοῦ, σοί, σέ) with enclitic unemphatic (σου, σοι, σε).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone/perispomenon orthotone; enclitic oblique singulars',
        ruleSummary: 'Emphatic σοῦ, σοί, σέ take ultima accent; unemphatic σου, σοι, σε are monosyllabic enclitics (Smyth §181a, §325). Plural forms are perispomenon from contraction.',
        smythRef: 'Smyth §181a, §325',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Singular σύ̆ has short ῠ; plural ὑ̄μεῖς, ὑ̄μῶν, ὑ̄μῖν, ὑ̄μᾶς have inherently long initial ὑ̄ throughout (Mastronarde; Smyth §325).',
      koineSummary: 'Dual σφώ, σφῷν is extinct in Koine. In later Hellenistic/Roman pronunciation (itacism), ὑμεῖς and ἡμεῖς began to converge phonetically (Horrocks).',
      sources: [
        { authority: 'Smyth', citation: '§181a, §325' },
        { authority: 'Mastronarde', citation: 'Unit 16' },
        { authority: 'Horrocks', citation: 'ch. 4' },
      ],
      nuances: [
        'Unlike other personal pronouns, σύ has an attested Vocative (ὦ σύ).',
        'All plural forms (ὑμεῖς, ὑμῶν, ὑμῖν, ὑμᾶς) have a long initial ῡ with rough breathing.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('2nd-Person Personal Pronoun (σύ / ὑμεῖς)', undefined, '2', [
        [
          'Nom',
          ['σύ', { fullQuantityForm: 'σύ\u0306', accentPos: 'oxytone', accentRule: 'Oxytone 2nd-person nominative (short ῠ).', alternates: [{ form: 'τύνη', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['σφώ', { accentPos: 'oxytone', accentRule: 'Attic dual Nom./Acc. (< Homeric σφῶϊ; Smyth §325).', alternates: [{ form: 'σφῶϊ', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['ὑμεῖς', { macronizedForm: 'ὑ\u0304μεῖς', uncontracted: 'ὑμέες', contractionApplied: 'ε + ε → ει', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< ὑμέες) with long initial ῡ (Smyth §325).', alternates: [{ form: 'ὑμέες / ὔμμες', dialect: 'Ionic / Epic', attestation: 'epic-only' }], vowelQuantityNotes: 'Initial ῡ is always long in 2nd-person plural.', smythRef: 'Smyth §325' }],
        ],
        [
          'Gen',
          ['σοῦ / σου', { accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Emphatic perispomenon σοῦ vs. unemphatic enclitic σου (Smyth §181a, §325).', alternates: [{ form: 'σεῖο / σέο / σεῦ', dialect: 'Epic / Ionic', attestation: 'epic-only' }], smythRef: 'Smyth §181a, §325' }],
          ['σφῷν', { accentPos: 'perispomenon', accentRule: 'Contracted Attic dual Gen./Dat. (< σφῶϊν; Smyth §325).', alternates: [{ form: 'σφῶϊν', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['ὑμῶν', { macronizedForm: 'ὑ\u0304μῶν', uncontracted: 'ὑμέων', contractionApplied: 'ε + ω → ω', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< ὑμέων; Smyth §325).', alternates: [{ form: 'ὑμέων', dialect: 'Ionic / Epic', attestation: 'ionic' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Dat',
          ['σοί / σοι', { accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Emphatic oxytone σοί vs. unemphatic enclitic σοι (Smyth §181a, §325).', alternates: [{ form: 'τοι', dialect: 'Ionic / Epic (enclitic)', attestation: 'epic-only' }], smythRef: 'Smyth §181a, §325' }],
          ['σφῷν', { accentPos: 'perispomenon', accentRule: 'Attic dual Gen./Dat. (Smyth §325).', smythRef: 'Smyth §325' }],
          ['ὑμῖν', { macronizedForm: 'ὑ\u0304μῖν', accentPos: 'perispomenon', accentRule: 'Attic perispomenon ὑμῖν (long ῡ and ī; Smyth §325).', alternates: [{ form: 'ὕμιν / ὔμμι(ν)', dialect: 'Poetic / Epic', attestation: 'poetic-only' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Acc',
          ['σέ / σε', { accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Emphatic oxytone σέ vs. unemphatic enclitic σε (Smyth §181a, §325).', smythRef: 'Smyth §181a, §325' }],
          ['σφώ', { accentPos: 'oxytone', accentRule: 'Attic dual Nom./Acc. (Smyth §325).', smythRef: 'Smyth §325' }],
          ['ὑμᾶς', { macronizedForm: 'ὑ\u0304μᾶς', uncontracted: 'ὑμέας', contractionApplied: 'ε + α → ᾱ', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon (< ὑμέας; Smyth §325).', alternates: [{ form: 'ὑμέας / ὔμμας', dialect: 'Ionic / Epic', attestation: 'ionic' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Voc',
          ['σύ', { fullQuantityForm: 'σύ\u0306', accentPos: 'oxytone', accentRule: 'Vocative identical to nominative (e.g., ὦ σύ).', smythRef: 'Smyth §325' }],
          ['σφώ', { accentPos: 'oxytone', accentRule: 'Dual vocative.', smythRef: 'Smyth §325' }],
          ['ὑμεῖς', { macronizedForm: 'ὑ\u0304μεῖς', accentPos: 'perispomenon', accentRule: 'Plural vocative identical to nominative.', smythRef: 'Smyth §325' }],
        ],
      ]),
    ],
  },

  // 4. οὗ / σφεῖς — 3rd-Person Personal / Indirect Reflexive Pronoun (Smyth §325)
  {
    aliases: ['οὗ', 'σφεῖς', 'σφεων', 'σφῶν', 'σφίσι', 'σφίσιν', 'σφᾶς', 'οἷ', 'ἕ'],
    lemma: {
      id: 'pron-hou-spheis',
      headword: 'οὗ',
      partOfSpeech: 'pronoun',
      gloss: 'of him, of her; (indirect reflexive) of himself/herself; (pl. σφεῖς) they, themselves',
      inflectionClass: '3rd-Person Personal / Indirect Reflexive Pronoun (Smyth §325)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: true,
      regularitySummary: 'Defective in Nominative Singular (replaced by αὐτός / οὗτος). In Classical Attic prose, mainly used as an indirect reflexive (referring to the subject of the main clause): singular οἷ is frequent, οὗ/ἕ are rare, while plural σφεῖς, σφῶν, σφίσι(ν), σφᾶς are common in Thucydides, Plato, and the orators.',
      defaultAccent: {
        position: 'enclitic-default',
        label: 'Enclitic when unemphatic; orthotone when reflexive/emphatic',
        ruleSummary: 'Enclitic οὑ, οἱ, ἑ and σφίσι(ν) (when unemphatic/anaphoric) contrast with orthotone emphatic/reflexive οὗ, οἷ, ἕ, σφῶν, σφᾶς (Smyth §181a, §325).',
        smythRef: 'Smyth §181a, §325',
      },
      dialectScope: 'Attic (indirect reflexive) / Ionic / Poetic',
      attestation: 'attic-prose',
      koineSummary: 'Virtually extinct in vernacular Koine (LXX/NT replace with αὐτός and ἑαυτοῦ); survives only as an Atticizing/literary feature in Polybius and later classicists (BDF §64).',
      sources: [
        { authority: 'Smyth', citation: '§325, §1228' },
        { authority: 'LSJ', citation: 's.v. οὗ' },
        { authority: 'BDF', citation: '§64' },
      ],
      nuances: [
        'In Attic prose, Dat. Sg. οἷ and the plural σφεῖς, σφῶν, σφίσι(ν), σφᾶς are regular indirect reflexives; Gen. Sg. οὗ and Acc. Sg. ἕ are rare in prose (mainly Plato) and common in tragedy/Ionic.',
        'Neuter plural σφέα is Ionic/poetic, not Attic prose.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('3rd-Person Personal / Indirect Reflexive (οὗ / σφεῖς)', undefined, '3', [
        [
          'Nom',
          null,
          null,
          ['σφεῖς', { uncontracted: 'σφέες', contractionApplied: 'ε + ε → ει', accentPos: 'perispomenon', accentRule: 'Contracted Attic Nom. Pl. indirect reflexive (Smyth §325).', koineVariants: [{ form: 'αὐτοί', register: 'general', shiftType: 'Replacement by αὐτός', note: 'σφεῖς disappears in vernacular Koine, replaced by αὐτοί.', source: 'BDF §64' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Gen',
          ['οὗ / οὑ', { accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Orthotone reflexive οὗ vs. enclitic οὑ (rare in Attic prose; common in Ionic/tragedy; Smyth §325).', alternates: [{ form: 'εἷο / ἕο / εὖ', dialect: 'Epic / Ionic', attestation: 'epic-only' }], smythRef: 'Smyth §325' }],
          ['σφωΐν', { accentPos: 'oxytone', accentRule: 'Epic/poetic 3rd-person dual (unattested in Attic prose).', attestation: 'epic-only', isPoeticOnly: true, dialect: 'Epic', smythRef: 'Smyth §325' }],
          ['σφῶν', { uncontracted: 'σφέων', contractionApplied: 'ε + ω → ω', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon Gen. Pl. (Smyth §325).', alternates: [{ form: 'σφέων', dialect: 'Ionic / Epic', attestation: 'ionic' }], smythRef: 'Smyth §325' }],
        ],
        [
          'Dat',
          ['οἷ / οἱ', { accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Orthotone indirect reflexive οἷ vs. enclitic anaphoric οἱ (Smyth §181a, §325).', smythRef: 'Smyth §181a, §325' }],
          ['σφωΐν', { accentPos: 'oxytone', accentRule: 'Epic/poetic 3rd-person dual.', attestation: 'epic-only', isPoeticOnly: true, dialect: 'Epic', smythRef: 'Smyth §325' }],
          ['σφίσι(ν)', { fullQuantityForm: 'σφί\u0306σῐ(ν)', accentPos: 'paroxytone', accentStatus: 'enclitic', accentRule: 'Indirect reflexive σφίσι(ν) (enclitic when non-reflexive; Smyth §181a, §325).', alternates: [{ form: 'σφι(ν)', dialect: 'Epic / Poetic (enclitic)', attestation: 'poetic-only' }], smythRef: 'Smyth §181a, §325' }],
        ],
        [
          'Acc',
          ['ἕ / ἑ', { accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Orthotone reflexive ἕ vs. enclitic ἑ (rare in Attic prose; Smyth §325).', alternates: [{ form: 'μιν / νιν', dialect: 'Ionic-Epic / Tragic', attestation: 'poetic-only' }], smythRef: 'Smyth §325' }],
          ['σφωέ', { accentPos: 'oxytone', accentRule: 'Epic dual accusative (enclitic).', attestation: 'epic-only', isPoeticOnly: true, dialect: 'Epic', smythRef: 'Smyth §325' }],
          ['σφᾶς', { uncontracted: 'σφέας', contractionApplied: 'ε + α → ᾱ', accentPos: 'perispomenon', accentRule: 'Contracted perispomenon Acc. Pl. (Smyth §325).', alternates: [{ form: 'σφέας / σφε', dialect: 'Ionic / Poetic', attestation: 'poetic-only' }], smythRef: 'Smyth §325' }],
        ],
      ]),
    ],
  },

  // 5. αὐτός, αὐτή, αὐτό — Intensive / Anaphoric Pronoun (Smyth §328)
  {
    aliases: ['αὐτός', 'αυτος', 'αὐτή', 'αὐτό', 'αὐτοῦ', 'αὐτῆς', 'αὐτῷ', 'αὐτῇ', 'αὐτόν', 'αὐτήν', 'αὐτοί', 'αὐταί', 'αὐτά', 'αὐτῶν', 'αὐτοῖς', 'αὐταῖς', 'αὐτούς', 'αὐτάς'],
    lemma: {
      id: 'pron-autos',
      headword: 'αὐτός',
      partOfSpeech: 'pronoun',
      gloss: 'self (intensive); the same (with article); (oblique) him, her, it, them',
      gender: 'Masc/Fem/Neut',
      genitive: 'αὐτοῦ, αὐτῆς, αὐτοῦ',
      inflectionClass: 'Intensive & Anaphoric Pronoun (αὐτός, -ή, -ό · Smyth §328)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: false,
      regularitySummary: 'Declines like an oxytone 1st/2nd-declension adjective (-ός, -ή, -ό) except for pronominal neuter Nom./Acc. Sg. αὐτό (no final -ν; Smyth §328).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Persistent oxytone / perispomenon in Gen. & Dat.',
        ruleSummary: 'Oxytone in Nom./Acc.; circumflex in all Gen./Dat. forms (Smyth §213, §328). Note that fem. Nom. Sg. αὐτή (smooth breathing, oxytone) contrasts with demonstrative αὕτη (rough breathing, paroxytone).',
        smythRef: 'Smyth §213, §328',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'In Broad Hellenistic Koine (especially LXX/NT), oblique αὐτός serves as the universal unemphatic 3rd-person pronoun, and even Nom. αὐτός increasingly weakens from intensive "himself" toward simple "he" (BDF §277; Horrocks).',
      sources: [
        { authority: 'Smyth', citation: '§328, §1204–1215' },
        { authority: 'BDF', citation: '§277–282' },
      ],
      nuances: [
        'Three syntactic functions: (1) predicate position = intensive ("himself"); (2) attributive position with article (ὁ αὐτός, crasis αὑτός / ταὐτό / ταὐτόν) = "the same"; (3) oblique cases alone = 3rd-person personal ("him, her, it").',
        'Crasis with the article produces αὑτός (< ὁ αὐτός), αὑτή (< ἡ αὐτή), ταὐτό or ταὐτόν (< τὸ αὐτό), ταὐτά (< τὰ αὐτά; Smyth §68).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (αὐτός)', 'Masc', undefined, [
        ['Nom', ['αὐτός', { accentPos: 'oxytone', accentRule: 'Oxytone Nom. Sg. Masc.', smythRef: 'Smyth §328' }], ['αὐτώ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['αὐτοί', { accentPos: 'oxytone', accentRule: 'Oxytone Nom. Pl. Masc.', smythRef: 'Smyth §328' }]],
        ['Gen', ['αὐτοῦ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. (Smyth §213).', smythRef: 'Smyth §328' }], ['αὐτοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐτῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §328' }]],
        ['Dat', ['αὐτῷ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §328' }], ['αὐτοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐτοῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', smythRef: 'Smyth §328' }]],
        ['Acc', ['αὐτόν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg.', smythRef: 'Smyth §328' }], ['αὐτώ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['αὐτούς', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl.', smythRef: 'Smyth §328' }]],
      ]),
      buildPronTable('Feminine (αὐτή)', 'Fem', undefined, [
        ['Nom', ['αὐτή', { accentPos: 'oxytone', accentRule: 'Oxytone Nom. Sg. Fem. (distinguished from demonstrative αὕτη by smooth breathing and ultima accent).', smythRef: 'Smyth §328' }], ['αὐτά', { macronizedForm: 'αὐτά\u0304', accentPos: 'oxytone', accentRule: 'Attic feminine dual (long ᾱ).', smythRef: 'Smyth §328' }], ['αὐταί', { accentPos: 'oxytone', accentRule: 'Oxytone Nom. Pl. Fem.', smythRef: 'Smyth §328' }]],
        ['Gen', ['αὐτῆς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', smythRef: 'Smyth §328' }], ['αὐταῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐτῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §328' }]],
        ['Dat', ['αὐτῇ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', smythRef: 'Smyth §328' }], ['αὐταῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐταῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Fem.', smythRef: 'Smyth §328' }]],
        ['Acc', ['αὐτήν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', smythRef: 'Smyth §328' }], ['αὐτά', { macronizedForm: 'αὐτά\u0304', accentPos: 'oxytone', accentRule: 'Attic feminine dual.', smythRef: 'Smyth §328' }], ['αὐτάς', { macronizedForm: 'αὐτά\u0304ς', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Fem. (long ᾱ).', smythRef: 'Smyth §328' }]],
      ]),
      buildPronTable('Neuter (αὐτό)', 'Neut', undefined, [
        ['Nom', ['αὐτό', { isIrregular: true, regularityNote: 'Pronominal neuter ending -ο (no final -ν; Smyth §328).', accentPos: 'oxytone', accentRule: 'Oxytone pronominal neuter (note crasis ταὐτό / ταὐτόν for τὸ αὐτό).', smythRef: 'Smyth §328' }], ['αὐτώ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['αὐτά', { fullQuantityForm: 'αὐτά\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut. (short ᾰ).', smythRef: 'Smyth §328' }]],
        ['Gen', ['αὐτοῦ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg.', smythRef: 'Smyth §328' }], ['αὐτοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐτῶν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §328' }]],
        ['Dat', ['αὐτῷ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §328' }], ['αὐτοῖν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §328' }], ['αὐτοῖς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', smythRef: 'Smyth §328' }]],
        ['Acc', ['αὐτό', { isIrregular: true, regularityNote: 'Pronominal neuter ending -ο (no final -ν; Smyth §328).', accentPos: 'oxytone', accentRule: 'Oxytone pronominal neuter.', smythRef: 'Smyth §328' }], ['αὐτώ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['αὐτά', { fullQuantityForm: 'αὐτά\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut.', smythRef: 'Smyth §328' }]],
      ]),
    ],
  },

  // 6. ἐμαυτοῦ, ἐμαυτῆς — 1st-Person Reflexive Pronoun (Smyth §329)
  {
    aliases: ['ἐμαυτοῦ', 'εμαυτου', 'ἐμαυτῆς', 'ἐμαυτῷ', 'ἐμαυτῇ', 'ἐμαυτόν', 'ἐμαυτήν'],
    lemma: {
      id: 'pron-emautou',
      headword: 'ἐμαυτοῦ',
      partOfSpeech: 'pronoun',
      gloss: 'of myself; (pl.) of ourselves',
      gender: 'Masc/Fem',
      genitive: 'ἐμαυτοῦ, ἐμαυτῆς',
      inflectionClass: '1st-Person Reflexive Pronoun (Smyth §329)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Defective in Nominative and Neuter (a 1st-person speaker is animate). Compounded in singular from ἐμ- + αὐτοῦ; plural in Classical Attic is declined separately as two words (ἡμῶν αὐτῶν, ἡμῖν αὐτοῖς, ἡμᾶς αὐτούς).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone/perispomenon on -αυτ- component',
        ruleSummary: 'Follows the accent of αὐτός: perispomenon in Gen./Dat., oxytone in Acc. (Smyth §329).',
        smythRef: 'Smyth §329',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'In Broad Hellenistic Koine (Polybius, Epictetus, LXX, NT), plural 1st-person reflexive is routinely replaced by 3rd-person ἑαυτῶν, ἑαυτοῖς, ἑαυτούς (BDF §64, §283).',
      sources: [
        { authority: 'Smyth', citation: '§329' },
        { authority: 'BDF', citation: '§64, §283' },
      ],
      nuances: [
        'No Nominative case exists by definition (for emphatic nominative "I myself", Greek uses ἐγὼ αὐτός).',
        'Plural forms in Classical Attic remain two separate inflected words (ἡμῶν αὐτῶν, not *ἐμαυτῶν).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ἐμαυτοῦ)', 'Masc', '1', [
        ['Gen', ['ἐμαυτοῦ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Masc. (< ἐμ- + αὐτοῦ; Smyth §329).', smythRef: 'Smyth §329' }], null, ['ἡμῶν αὐτῶν', { accentPos: 'perispomenon', accentRule: 'Analytical two-word Attic plural reflexive (Smyth §329).', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine generalizes ἑαυτῶν to 1st and 2nd person plural.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['ἐμαυτῷ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Masc.', smythRef: 'Smyth §329' }], null, ['ἡμῖν αὐτοῖς', { accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτοῖς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Standard in Hellenistic Koine for 1st pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['ἐμαυτόν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Masc.', smythRef: 'Smyth §329' }], null, ['ἡμᾶς αὐτούς', { accentPos: 'oxytone', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτούς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Standard in Hellenistic Koine for 1st pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
      buildPronTable('Feminine (ἐμαυτῆς)', 'Fem', '1', [
        ['Gen', ['ἐμαυτῆς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', smythRef: 'Smyth §329' }], null, ['ἡμῶν αὐτῶν', { accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine generalizes ἑαυτῶν across all persons in plural.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['ἐμαυτῇ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', smythRef: 'Smyth §329' }], null, ['ἡμῖν αὐταῖς', { accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυταῖς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine generalizes 3rd-person reflexive in plural.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['ἐμαυτήν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', smythRef: 'Smyth §329' }], null, ['ἡμᾶς αὐτάς', { macronizedForm: 'ἡμᾶς αὐτά\u0304ς', accentPos: 'oxytone', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτάς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine generalizes 3rd-person reflexive in plural.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
    ],
  },

  // 7. σεαυτοῦ / σαυτοῦ — 2nd-Person Reflexive Pronoun (Smyth §329)
  {
    aliases: ['σεαυτοῦ', 'σεαυτου', 'σαυτοῦ', 'σαυτου', 'σεαυτῆς', 'σαυτῆς', 'σεαυτῷ', 'σαυτῷ', 'σεαυτῇ', 'σαυτῇ', 'σεαυτόν', 'σαυτόν', 'σεαυτήν', 'σαυτήν'],
    lemma: {
      id: 'pron-seautou',
      headword: 'σεαυτοῦ',
      partOfSpeech: 'pronoun',
      gloss: 'of yourself; (pl.) of yourselves',
      gender: 'Masc/Fem',
      genitive: 'σεαυτοῦ / σαυτοῦ, σεαυτῆς / σαυτῆς',
      inflectionClass: '2nd-Person Reflexive Pronoun (Smyth §329)',
      phenomenaTags: ['Pronouns', 'Contract', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Defective in Nominative and Neuter. Classical Attic freely uses both full σεαυτοῦ and contracted σαυτοῦ in the singular; plural is analytical (ὑμῶν αὐτῶν).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone/perispomenon on -αυτ- component',
        ruleSummary: 'Follows αὐτός: perispomenon in Gen./Dat., oxytone in Acc. (Smyth §329).',
        smythRef: 'Smyth §329',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Koine strongly prefers full σεαυτοῦ over Attic contracted σαυτοῦ in the singular, and generalizes ἑαυτῶν/ἑαυτοῖς/ἑαυτούς for the 2nd-person plural (BDF §64).',
      sources: [
        { authority: 'Smyth', citation: '§329' },
        { authority: 'BDF', citation: '§64, §283' },
      ],
      nuances: [
        'Contracted σαυτοῦ, σαυτῷ, σαυτόν are especially common in Attic comedy, Plato, and the orators.',
        'Plural forms in Classical Attic remain two words (ὑμῶν αὐτῶν, with long initial ῡ).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (σεαυτοῦ / σαυτοῦ)', 'Masc', '2', [
        ['Gen', ['σεαυτοῦ / σαυτοῦ', { uncontracted: 'σεαυτοῦ', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Masc.; Attic contracts σεαυ- → σαυ- (Smyth §329).', koineVariants: [{ form: 'σεαυτοῦ', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Koine favors full σεαυτοῦ over Attic σαυτοῦ.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμῶν αὐτῶν', { macronizedForm: 'ὑ\u0304μῶν αὐτῶν', accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυτῶν for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['σεαυτῷ / σαυτῷ', { uncontracted: 'σεαυτῷ', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Masc.', koineVariants: [{ form: 'σεαυτῷ', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Full σεαυτῷ standard in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμῖν αὐτοῖς', { macronizedForm: 'ὑ\u0304μῖν αὐτοῖς', accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτοῖς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυτοῖς for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['σεαυτόν / σαυτόν', { uncontracted: 'σεαυτόν', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Masc.', koineVariants: [{ form: 'σεαυτόν', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Full σεαυτόν standard in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμᾶς αὐτούς', { macronizedForm: 'ὑ\u0304μᾶς αὐτούς', accentPos: 'oxytone', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτούς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυτούς for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
      buildPronTable('Feminine (σεαυτῆς / σαυτῆς)', 'Fem', '2', [
        ['Gen', ['σεαυτῆς / σαυτῆς', { uncontracted: 'σεαυτῆς', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', koineVariants: [{ form: 'σεαυτῆς', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Full σεαυτῆς standard in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμῶν αὐτῶν', { macronizedForm: 'ὑ\u0304μῶν αὐτῶν', accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυτῶν for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['σεαυτῇ / σαυτῇ', { uncontracted: 'σεαυτῇ', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', koineVariants: [{ form: 'σεαυτῇ', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Full σεαυτῇ standard in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμῖν αὐταῖς', { macronizedForm: 'ὑ\u0304μῖν αὐταῖς', accentPos: 'perispomenon', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυταῖς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυταῖς for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['σεαυτήν / σαυτήν', { uncontracted: 'σεαυτήν', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', koineVariants: [{ form: 'σεαυτήν', register: 'general', shiftType: 'Preference for uncontracted form', note: 'Full σεαυτήν standard in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ὑμᾶς αὐτάς', { macronizedForm: 'ὑ\u0304μᾶς αὐτά\u0304ς', accentPos: 'oxytone', accentRule: 'Analytical Attic plural reflexive.', koineVariants: [{ form: 'ἑαυτάς', register: 'general', shiftType: '3rd-person plural reflexive leveling', note: 'Koine uses ἑαυτάς for 2nd pl. reflexive.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
    ],
  },

  // 8. ἑαυτοῦ / αὑτοῦ — 3rd-Person Reflexive Pronoun (Smyth §329)
  {
    aliases: ['ἑαυτοῦ', 'εαυτου', 'αὑτοῦ', 'ἑαυτῆς', 'αὑτῆς', 'ἑαυτῷ', 'αὑτῷ', 'ἑαυτῇ', 'αὑτῇ', 'ἑαυτόν', 'αὑτόν', 'ἑαυτήν', 'αὑτήν', 'ἑαυτό', 'αὑτό', 'ἑαυτῶν', 'αὑτῶν', 'ἑαυτοῖς', 'αὑτοῖς', 'ἑαυταῖς', 'αὑταῖς', 'ἑαυτούς', 'αὑτούς', 'ἑαυτάς', 'αὑτάς', 'ἑαυτά', 'αὑτά'],
    lemma: {
      id: 'pron-heautou',
      headword: 'ἑαυτοῦ',
      partOfSpeech: 'pronoun',
      gloss: 'of himself, herself, itself; (pl.) of themselves (in Koine also of ourselves, yourselves)',
      gender: 'Masc/Fem/Neut',
      genitive: 'ἑαυτοῦ / αὑτοῦ, ἑαυτῆς / αὑτῆς, ἑαυτοῦ / αὑτοῦ',
      inflectionClass: '3rd-Person Reflexive Pronoun (Smyth §329)',
      phenomenaTags: ['Pronouns', 'Contract', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Defective in Nominative; has all three genders in both singular and plural (unlike 1st/2nd reflexives, 3rd person forms a synthetic plural ἑαυτῶν alongside analytical σφῶν αὐτῶν). Attic prose frequently contracts ἑαυ- → αὑ- (rough breathing distinguishing αὑτοῦ "himself" from αὐτοῦ "him").',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone/perispomenon on -αυτ- component',
        ruleSummary: 'Follows αὐτός: perispomenon in Gen./Dat., oxytone in Acc. (Smyth §329). Rough breathing on αὑτοῦ is critical to distinguish it from non-reflexive αὐτοῦ.',
        smythRef: 'Smyth §329',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Koine replaces Attic contracted αὑτοῦ with full ἑαυτοῦ and expands plural ἑαυτῶν/ἑαυτοῖς/ἑαυτούς to serve all three persons (ourselves, yourselves, themselves; BDF §64, §283).',
      sources: [
        { authority: 'Smyth', citation: '§329' },
        { authority: 'BDF', citation: '§64, §283' },
        { authority: 'Horrocks', citation: 'ch. 4' },
      ],
      nuances: [
        'In Classical Attic, αὑτοῦ (rough breathing) is the contracted 3rd-person reflexive, whereas αὐτοῦ (smooth breathing) is the non-reflexive anaphoric pronoun ("of him/it").',
        'Classical Attic also attests analytical plural σφῶν αὐτῶν, σφίσιν αὐτοῖς, σφᾶς αὐτούς alongside synthetic ἑαυτῶν / αὑτῶν.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ἑαυτοῦ / αὑτοῦ)', 'Masc', '3', [
        ['Gen', ['ἑαυτοῦ / αὑτοῦ', { uncontracted: 'ἑαυτοῦ', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Masc.; rough breathing distinguishes αὑτοῦ from αὐτοῦ (Smyth §329).', koineVariants: [{ form: 'ἑαυτοῦ', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Koine prefers full ἑαυτοῦ over contracted αὑτοῦ.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτῶν / αὑτῶν', { uncontracted: 'ἑαυτῶν', accentPos: 'perispomenon', accentRule: 'Synthetic 3rd-person plural reflexive (Attic also σφῶν αὐτῶν).', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: 'All-person plural reflexive', note: 'Used for 1st, 2nd, and 3rd person plural in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['ἑαυτῷ / αὑτῷ', { uncontracted: 'ἑαυτῷ', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Masc.', koineVariants: [{ form: 'ἑαυτῷ', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτῷ preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτοῖς / αὑτοῖς', { uncontracted: 'ἑαυτοῖς', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Masc.', koineVariants: [{ form: 'ἑαυτοῖς', register: 'general', shiftType: 'All-person plural reflexive', note: 'Used for 1st, 2nd, and 3rd person plural in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['ἑαυτόν / αὑτόν', { uncontracted: 'ἑαυτόν', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Masc.', koineVariants: [{ form: 'ἑαυτόν', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτόν preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτούς / αὑτούς', { uncontracted: 'ἑαυτούς', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Masc.', koineVariants: [{ form: 'ἑαυτούς', register: 'general', shiftType: 'All-person plural reflexive', note: 'Used for 1st, 2nd, and 3rd person plural in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
      buildPronTable('Feminine (ἑαυτῆς / αὑτῆς)', 'Fem', '3', [
        ['Gen', ['ἑαυτῆς / αὑτῆς', { uncontracted: 'ἑαυτῆς', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', koineVariants: [{ form: 'ἑαυτῆς', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτῆς preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτῶν / αὑτῶν', { uncontracted: 'ἑαυτῶν', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: 'All-person plural reflexive', note: 'Generalized in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['ἑαυτῇ / αὑτῇ', { uncontracted: 'ἑαυτῇ', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', koineVariants: [{ form: 'ἑαυτῇ', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτῇ preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυταῖς / αὑταῖς', { uncontracted: 'ἑαυταῖς', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Fem.', koineVariants: [{ form: 'ἑαυταῖς', register: 'general', shiftType: 'All-person plural reflexive', note: 'Generalized in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['ἑαυτήν / αὑτήν', { uncontracted: 'ἑαυτήν', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', koineVariants: [{ form: 'ἑαυτήν', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτήν preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτάς / αὑτάς', { macronizedForm: 'ἑαυτά\u0304ς / αὑτά\u0304ς', uncontracted: 'ἑαυτάς', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Fem.', koineVariants: [{ form: 'ἑαυτάς', register: 'general', shiftType: 'All-person plural reflexive', note: 'Generalized in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
      buildPronTable('Neuter (ἑαυτοῦ / αὑτοῦ)', 'Neut', '3', [
        ['Gen', ['ἑαυτοῦ / αὑτοῦ', { uncontracted: 'ἑαυτοῦ', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Neut.', koineVariants: [{ form: 'ἑαυτοῦ', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτοῦ preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτῶν / αὑτῶν', { uncontracted: 'ἑαυτῶν', accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', koineVariants: [{ form: 'ἑαυτῶν', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτῶν preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Dat', ['ἑαυτῷ / αὑτῷ', { uncontracted: 'ἑαυτῷ', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Neut.', koineVariants: [{ form: 'ἑαυτῷ', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτῷ preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτοῖς / αὑτοῖς', { uncontracted: 'ἑαυτοῖς', accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Neut.', koineVariants: [{ form: 'ἑαυτοῖς', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτοῖς preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
        ['Acc', ['ἑαυτό / αὑτό', { uncontracted: 'ἑαυτό', isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §329).', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Neut.', koineVariants: [{ form: 'ἑαυτό', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτό preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }], null, ['ἑαυτά / αὑτά', { fullQuantityForm: 'ἑαυτά\u0306 / αὑτά\u0306', uncontracted: 'ἑαυτά', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Neut.', koineVariants: [{ form: 'ἑαυτά', register: 'general', shiftType: 'Uncontracted reflexive', note: 'Full ἑαυτά preferred in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §329' }]],
      ]),
    ],
  },

  // 9. ἀλλήλων — Reciprocal Pronoun (Smyth §331)
  {
    aliases: ['ἀλλήλων', 'αλληλων', 'ἀλλήλοις', 'ἀλλήλαις', 'ἀλλήλους', 'ἀλλήλας', 'ἄλληλα', 'ἀλλήλοιν', 'ἀλλήλαιν', 'ἀλλήλω'],
    lemma: {
      id: 'pron-allelon',
      headword: 'ἀλλήλων',
      partOfSpeech: 'pronoun',
      gloss: 'of one another, each other (reciprocal)',
      gender: 'Masc/Fem/Neut',
      inflectionClass: 'Reciprocal Pronoun (Plural & Dual Only · Smyth §331)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Formed by reduplication of ἄλλος (*ἄλλ-αλλος > ἀλληλ-). By sense, defective in Singular and Nominative; occurs only in Gen., Dat., and Acc. of the Dual and Plural.',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Persistent penult (proparoxytone in Neut. Pl. ἄλληλα)',
        ruleSummary: 'Persistent acute on -ηλ- (paroxytone before long ultima); retracts to antepenult in Neut. Pl. Acc. ἄλληλα because final -ᾰ is short (Smyth §331).',
        smythRef: 'Smyth §331',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Dual forms ἀλλήλοιν/ἀλλήλω disappear in Koine; plural ἀλλήλων, ἀλλήλοις, ἀλλήλους remains extremely common in Polybius, Epictetus, LXX, and NT (sometimes interchanging with ἑαυτῶν; BDF §287).',
      sources: [
        { authority: 'Smyth', citation: '§331' },
        { authority: 'BDF', citation: '§287' },
      ],
      nuances: [
        'Neither Singular nor Nominative exists because reciprocal action requires at least two participants in an oblique syntactic relation.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ἀλλήλων)', 'Masc', undefined, [
        ['Gen', null, ['ἀλλήλοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual Gen./Dat. (long -οιν).', smythRef: 'Smyth §331' }], ['ἀλλήλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. (Smyth §331).', smythRef: 'Smyth §331' }]],
        ['Dat', null, ['ἀλλήλοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual Gen./Dat.', smythRef: 'Smyth §331' }], ['ἀλλήλοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl. Masc.', smythRef: 'Smyth §331' }]],
        ['Acc', null, ['ἀλλήλω', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual Acc. Masc.', smythRef: 'Smyth §331' }], ['ἀλλήλους', { accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Pl. Masc.', smythRef: 'Smyth §331' }]],
      ]),
      buildPronTable('Feminine (ἀλλήλων)', 'Fem', undefined, [
        ['Gen', null, ['ἀλλήλαιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual Gen./Dat. Fem.', smythRef: 'Smyth §331' }], ['ἀλλήλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. (does not take perispomenon -ῶν; Smyth §331).', smythRef: 'Smyth §331' }]],
        ['Dat', null, ['ἀλλήλαιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual Gen./Dat. Fem.', smythRef: 'Smyth §331' }], ['ἀλλήλαις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl. Fem.', smythRef: 'Smyth §331' }]],
        ['Acc', null, ['ἀλλήλα', { macronizedForm: 'ἀλλήλα\u0304', accentPos: 'paroxytone', accentRule: 'Paroxytone dual Acc. Fem. (long ᾱ).', smythRef: 'Smyth §331' }], ['ἀλλήλας', { macronizedForm: 'ἀλλήλα\u0304ς', accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Pl. Fem. (long ᾱ).', smythRef: 'Smyth §331' }]],
      ]),
      buildPronTable('Neuter (ἀλλήλων)', 'Neut', undefined, [
        ['Gen', null, ['ἀλλήλοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §331' }], ['ἀλλήλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §331' }]],
        ['Dat', null, ['ἀλλήλοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §331' }], ['ἀλλήλοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl. Neut.', smythRef: 'Smyth §331' }]],
        ['Acc', null, ['ἀλλήλω', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §331' }], ['ἄλληλα', { fullQuantityForm: 'ἄλληλα\u0306', accentPos: 'proparoxytone', accentRule: 'Proparoxytone before short final -ᾰ (Smyth §331).', smythRef: 'Smyth §331' }]],
      ]),
    ],
  },

  // 10. οὗτος, αὕτη, τοῦτο — Demonstrative Pronoun (Smyth §333)
  {
    aliases: ['οὗτος', 'ουτος', 'αὕτη', 'τοῦτο', 'τούτου', 'ταύτης', 'τούτῳ', 'ταύτῃ', 'τοῦτον', 'ταύτην', 'οὗτοι', 'αὗται', 'ταῦτα', 'τούτων', 'τούτοις', 'ταύταις', 'τούτους', 'ταύτας', 'τούτω', 'τούτοιν', 'οὑτοσί', 'τουτί'],
    lemma: {
      id: 'pron-houtos',
      headword: 'οὗτος',
      partOfSpeech: 'pronoun',
      gloss: 'this, that (near the hearer / already mentioned)',
      gender: 'Masc/Fem/Neut',
      genitive: 'τούτου, ταύτης, τούτου',
      inflectionClass: 'Demonstrative Pronoun (οὗτος, αὕτη, τοῦτο · Smyth §333)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Combines article-like initial alternation (rough breathing in Masc./Fem. Nom. οὗτος, αὕτη, οὗτοι, αὗται vs. τ- elsewhere) with internal vowel harmony (ου where the ending has an o-vowel; αυ where the ending has an a/e-vowel—except Gen. Pl. Fem. τούτων!). Neuter Nom./Acc. Sg. is τοῦτο (no -ν).',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Persistent penult (properispomenon before short ultima)',
        ruleSummary: 'Persistent accent on the stem syllable (οὑτ-/αὑτ-/τουτ-/ταυτ-): circumflex before short ultima (οὗτος, τοῦτο, οὗτοι, αὗται, ταῦτα), acute before long ultima (αὕτη, τούτου, ταύτης, τούτων; Smyth §333).',
        smythRef: 'Smyth §333',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Dual τούτω, τούτοιν is obsolete in Koine. οὗτος expands at the expense of ὅδε to cover both retrospective and forward-pointing reference (BDF §290).',
      sources: [
        { authority: 'Smyth', citation: '§333' },
        { authority: 'Probert', citation: '§270' },
        { authority: 'BDF', citation: '§290' },
      ],
      nuances: [
        'Gen. Pl. Fem. is τούτων (identical to Masc./Neut., never *ταύτων; Smyth §333).',
        'Attic prose and comedy frequently attach the deictic oxytone iota (-ί̄, replacing short final vowels): οὑτοσί, αὑτηί, τουτί, ταυτί (Smyth §333g).',
        'Neuter τοῦτο and ταῦτα regularly elide before vowels (τοῦτ’, ταῦτ’).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (οὗτος)', 'Masc', undefined, [
        ['Nom', ['οὗτος', { accentPos: 'properispomenon', accentRule: 'Properispomenon (sōtēra law: long penult -ου- before short -ος; Smyth §333).', alternates: [{ form: 'οὑτοσί', dialect: 'Attic deictic (-ί̄)', attestation: 'attic-prose', note: 'Deictic iota draws acute to ultima (Smyth §333g).' }], smythRef: 'Smyth §333' }], ['τούτω', { accentPos: 'paroxytone', accentRule: 'Attic dual (τ-stem with long -ω).', smythRef: 'Smyth §333' }], ['οὗτοι', { accentPos: 'properispomenon', accentRule: 'Properispomenon (final -οι counts as short for accentuation; Smyth §169).', alternates: [{ form: 'οὑτοιί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }]],
        ['Gen', ['τούτου', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ου (Smyth §333).', alternates: [{ form: 'τουτουί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }], ['τούτοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['τούτων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. (shared across all three genders).', smythRef: 'Smyth §333' }]],
        ['Dat', ['τούτῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ῳ.', smythRef: 'Smyth §333' }], ['τούτοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['τούτοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -οις.', smythRef: 'Smyth §333' }]],
        ['Acc', ['τοῦτον', { accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ον.', alternates: [{ form: 'τουτονί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }], ['τούτω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['τούτους', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ους.', smythRef: 'Smyth §333' }]],
      ]),
      buildPronTable('Feminine (αὕτη)', 'Fem', undefined, [
        ['Nom', ['αὕτη', { accentPos: 'paroxytone', accentRule: 'Rough breathing + paroxytone before long -η (contrasts with αὐτή "herself" and αὑτή "the same"; Smyth §333).', alternates: [{ form: 'αὑτηί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }], ['τούτω / ταύτα', { macronizedForm: 'τούτω / ταύτα\u0304', accentPos: 'paroxytone', accentRule: 'Attic prose normally uses masc. τούτω for feminine dual (Smyth §333c).', smythRef: 'Smyth §333c' }], ['αὗται', { accentPos: 'properispomenon', accentRule: 'Properispomenon (final -αι counts as short for accentuation; Smyth §169).', smythRef: 'Smyth §333' }]],
        ['Gen', ['ταύτης', { accentPos: 'paroxytone', accentRule: 'Paroxytone with αυ-stem before long -ης.', smythRef: 'Smyth §333' }], ['τούτοιν / ταύταιν', { accentPos: 'paroxytone', accentRule: 'Attic prose normally uses τούτοιν for feminine dual (Smyth §333c).', smythRef: 'Smyth §333c' }], ['τούτων', { isIrregular: true, regularityNote: 'Takes ου-stem τούτων matching Masc./Neut. (never *ταύτων; Smyth §333).', accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. (does not shift to perispomenon -ῶν; Smyth §333).', smythRef: 'Smyth §333' }]],
        ['Dat', ['ταύτῃ', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ῃ.', smythRef: 'Smyth §333' }], ['τούτοιν / ταύταιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333c' }], ['ταύταις', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -αις.', smythRef: 'Smyth §333' }]],
        ['Acc', ['ταύτην', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ην.', smythRef: 'Smyth §333' }], ['τούτω / ταύτα', { macronizedForm: 'τούτω / ταύτα\u0304', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333c' }], ['ταύτας', { macronizedForm: 'ταύτα\u0304ς', accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ᾱς.', smythRef: 'Smyth §333' }]],
      ]),
      buildPronTable('Neuter (τοῦτο)', 'Neut', undefined, [
        ['Nom', ['τοῦτο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §333).', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ο.', alternates: [{ form: 'τουτί', dialect: 'Attic deictic (-ί̄)', attestation: 'attic-prose', note: 'Deictic iota elides final -ο (Smyth §333g).' }], smythRef: 'Smyth §333' }], ['τούτω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ταῦτα', { fullQuantityForm: 'ταῦτα\u0306', accentPos: 'properispomenon', accentRule: 'Properispomenon with αυ-stem before short -ᾰ (Smyth §333).', alternates: [{ form: 'ταυτί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }]],
        ['Gen', ['τούτου', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Sg.', smythRef: 'Smyth §333' }], ['τούτοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['τούτων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §333' }]],
        ['Dat', ['τούτῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Sg.', smythRef: 'Smyth §333' }], ['τούτοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['τούτοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl.', smythRef: 'Smyth §333' }]],
        ['Acc', ['τοῦτο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §333).', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ο.', alternates: [{ form: 'τουτί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }], ['τούτω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ταῦτα', { fullQuantityForm: 'ταῦτα\u0306', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ᾰ.', alternates: [{ form: 'ταυτί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }]],
      ]),
    ],
  },

  // 11. ὅδε, ἥδε, τόδε — Demonstrative Pronoun (Smyth §333)
  {
    aliases: ['ὅδε', 'οδε', 'ἥδε', 'τόδε', 'τοῦδε', 'τῆσδε', 'τῷδε', 'τῇδε', 'τόνδε', 'τήνδε', 'οἵδε', 'αἵδε', 'τάδε', 'τῶνδε', 'τοῖσδε', 'ταῖσδε', 'τούσδε', 'τάσδε'],
    lemma: {
      id: 'pron-hode',
      headword: 'ὅδε',
      partOfSpeech: 'pronoun',
      gloss: 'this (here, near the speaker / about to be mentioned)',
      gender: 'Masc/Fem/Neut',
      genitive: 'τοῦδε, τῆσδε, τοῦδε',
      inflectionClass: 'Demonstrative Pronoun (Article + Enclitic -δε · Smyth §333)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: false,
      regularitySummary: 'Formed by attaching the inseparable enclitic suffix -δε to the definite article ὁ, ἡ, τό. Inflects internally before -δε.',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Article accented before enclitic -δε (Smyth §186, §333)',
        ruleSummary: 'Because -δε is enclitic, proclitic ὁ, ἡ, οἱ, αἱ gain an acute (ὅδε, ἥδε, οἵδε, αἵδε), and Gen./Dat. forms keep the circumflex even before short -δε (τοῦδε, τῷδε, τοῖσδε; Smyth §186).',
        smythRef: 'Smyth §186, §333',
      },
      dialectScope: 'Attic / Literary Koine',
      attestation: 'attic-prose',
      koineSummary: 'Declines sharply in vernacular Koine (rare in NT, where it is mostly confined to formulaic τάδε λέγει), while remaining current in literary Hellenistic prose (Polybius; BDF §289).',
      sources: [
        { authority: 'Smyth', citation: '§186, §333' },
        { authority: 'Probert', citation: '§271' },
        { authority: 'BDF', citation: '§289' },
      ],
      nuances: [
        'Because -δε counts as an enclitic rather than an ordinary syllable, τούσδε, τάσδε, and τήνδε retain acute on a long penult before short -δε (violating the surface sōtēra law; Smyth §186).',
        'Poetic/Epic Dat. Pl. τοῖσδεσσι(ν) / τοῖσδεσι(ν) shows double inflection.',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ὅδε)', 'Masc', undefined, [
        ['Nom', ['ὅδε', { accentPos: 'paroxytone', accentRule: 'Proclitic ὁ receives acute from enclitic -δε (Smyth §186).', smythRef: 'Smyth §186, §333' }], ['τώδε', { accentPos: 'paroxytone', accentRule: 'Oxytone dual τώ + enclitic -δε.', smythRef: 'Smyth §333' }], ['οἵδε', { accentPos: 'paroxytone', accentRule: 'Proclitic οἱ receives acute from enclitic -δε (Smyth §186).', smythRef: 'Smyth §186, §333' }]],
        ['Gen', ['τοῦδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τοῦ + enclitic -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['τῶνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῶν + enclitic -δε.', smythRef: 'Smyth §333' }]],
        ['Dat', ['τῷδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῷ + enclitic -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['τοῖσδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τοῖς + enclitic -δε.', alternates: [{ form: 'τοῖσδεσσι(ν) / τοισίδε', dialect: 'Epic / Poetic', attestation: 'poetic-only' }], smythRef: 'Smyth §333' }]],
        ['Acc', ['τόνδε', { accentPos: 'paroxytone', accentRule: 'Oxytone τόν + enclitic -δε.', smythRef: 'Smyth §333' }], ['τώδε', { accentPos: 'paroxytone', accentRule: 'Attic dual + -δε.', smythRef: 'Smyth §333' }], ['τούσδε', { accentPos: 'paroxytone', accentStatus: 'rule-shifted', accentRule: 'Retains acute on long penult before short -δε because -δε is enclitic (apparent exception to sōtēra law; Smyth §186).', smythRef: 'Smyth §186' }]],
      ]),
      buildPronTable('Feminine (ἥδε)', 'Fem', undefined, [
        ['Nom', ['ἥδε', { accentPos: 'paroxytone', accentRule: 'Proclitic ἡ receives acute from enclitic -δε (Smyth §186).', smythRef: 'Smyth §186, §333' }], ['τώδε / τάδε', { macronizedForm: 'τώδε / τά\u0304δε', accentPos: 'paroxytone', accentRule: 'Attic dual (usually masc. τώδε).', smythRef: 'Smyth §333' }], ['αἵδε', { accentPos: 'paroxytone', accentRule: 'Proclitic αἱ receives acute from enclitic -δε.', smythRef: 'Smyth §186, §333' }]],
        ['Gen', ['τῆσδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῆς + -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε / ταῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['τῶνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῶν + -δε.', smythRef: 'Smyth §333' }]],
        ['Dat', ['τῇδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῇ + -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε / ταῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['ταῖσδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon ταῖς + -δε.', smythRef: 'Smyth §333' }]],
        ['Acc', ['τήνδε', { accentPos: 'paroxytone', accentStatus: 'rule-shifted', accentRule: 'Retains acute on long penult before enclitic -δε (Smyth §186).', smythRef: 'Smyth §186' }], ['τώδε / τάδε', { macronizedForm: 'τώδε / τά\u0304δε', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['τάσδε', { macronizedForm: 'τά\u0304σδε', accentPos: 'paroxytone', accentStatus: 'rule-shifted', accentRule: 'Retains acute on long ᾱ before enclitic -δε (Smyth §186).', smythRef: 'Smyth §186' }]],
      ]),
      buildPronTable('Neuter (τόδε)', 'Neut', undefined, [
        ['Nom', ['τόδε', { accentPos: 'paroxytone', accentRule: 'Oxytone τό + enclitic -δε.', smythRef: 'Smyth §333' }], ['τώδε', { accentPos: 'paroxytone', accentRule: 'Attic dual + -δε.', smythRef: 'Smyth §333' }], ['τάδε', { fullQuantityForm: 'τά\u0306δε', accentPos: 'paroxytone', accentRule: 'Oxytone τά̆ + enclitic -δε.', smythRef: 'Smyth §333' }]],
        ['Gen', ['τοῦδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τοῦ + -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['τῶνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῶν + -δε.', smythRef: 'Smyth §333' }]],
        ['Dat', ['τῷδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τῷ + -δε.', smythRef: 'Smyth §333' }], ['τοῖνδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon dual + -δε.', smythRef: 'Smyth §333' }], ['τοῖσδε', { accentPos: 'properispomenon', accentRule: 'Perispomenon τοῖς + -δε.', smythRef: 'Smyth §333' }]],
        ['Acc', ['τόδε', { accentPos: 'paroxytone', accentRule: 'Oxytone τό + -δε.', smythRef: 'Smyth §333' }], ['τώδε', { accentPos: 'paroxytone', accentRule: 'Attic dual + -δε.', smythRef: 'Smyth §333' }], ['τάδε', { fullQuantityForm: 'τά\u0306δε', accentPos: 'paroxytone', accentRule: 'Oxytone τά̆ + -δε.', smythRef: 'Smyth §333' }]],
      ]),
    ],
  },

  // 12. ἐκεῖνος, ἐκείνη, ἐκεῖνο — Remote Demonstrative Pronoun (Smyth §333)
  {
    aliases: ['ἐκεῖνος', 'εκεινος', 'ἐκείνη', 'ἐκεῖνο', 'ἐκείνου', 'ἐκείνης', 'ἐκείνῳ', 'ἐκείνῃ', 'ἐκεῖνον', 'ἐκείνην', 'ἐκεῖνοι', 'ἐκεῖναι', 'ἐκεῖνα', 'ἐκείνων', 'ἐκείνοις', 'ἐκείναις', 'ἐκείνους', 'ἐκείνας', 'κεῖνος'],
    lemma: {
      id: 'pron-ekeinos',
      headword: 'ἐκεῖνος',
      partOfSpeech: 'pronoun',
      gloss: 'that (yonder, remote in space, time, or discourse)',
      gender: 'Masc/Fem/Neut',
      genitive: 'ἐκείνου, ἐκείνης, ἐκείνου',
      inflectionClass: 'Demonstrative Pronoun (ἐκεῖνος, -η, -ο · Smyth §333)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts', 'Poetic / Epic'],
      isIrregular: false,
      regularitySummary: 'Declines like a regular 1st/2nd-declension adjective (-ος, -η, -ο) except for pronominal neuter Nom./Acc. Sg. ἐκεῖνο (no final -ν; Smyth §333).',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Persistent penult (properispomenon before short ultima)',
        ruleSummary: 'Long penult -ει- takes circumflex before short ultima (ἐκεῖνος, ἐκεῖνον, ἐκεῖνο, ἐκεῖνοι, ἐκεῖναι, ἐκεῖνα) and acute before long ultima (ἐκείνη, ἐκείνου, ἐκείνων; Smyth §333).',
        smythRef: 'Smyth §333',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Dual forms disappear in Koine; ἐκεῖνος remains fully productive across Polybius, Epictetus, LXX, and NT (often serving as an emphatic 3rd-person pronoun; BDF §291).',
      sources: [
        { authority: 'Smyth', citation: '§333' },
        { authority: 'BDF', citation: '§291' },
      ],
      nuances: [
        'Poetic, Ionic, and tragic variant κεῖνος, κείνη, κεῖνο lacks the initial prothetic ἐ- (also found in Attic crasis κἀκεῖνος < καὶ ἐκεῖνος).',
        'Attic deictic iota yields ἐκεινοσί, ἐκεινηί, ἐκεινί (Smyth §333g).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ἐκεῖνος)', 'Masc', undefined, [
        ['Nom', ['ἐκεῖνος', { accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ος.', alternates: [{ form: 'κεῖνος', dialect: 'Ionic / Poetic', attestation: 'poetic-only' }, { form: 'ἐκεινοσί', dialect: 'Attic deictic', attestation: 'attic-prose' }], smythRef: 'Smyth §333' }], ['ἐκείνω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκεῖνοι', { accentPos: 'properispomenon', accentRule: 'Properispomenon (final -οι short for accent).', smythRef: 'Smyth §333' }]],
        ['Gen', ['ἐκείνου', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ου.', smythRef: 'Smyth §333' }], ['ἐκείνοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείνων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §333' }]],
        ['Dat', ['ἐκείνῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ῳ.', smythRef: 'Smyth §333' }], ['ἐκείνοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείνοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -οις.', smythRef: 'Smyth §333' }]],
        ['Acc', ['ἐκεῖνον', { accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ον.', smythRef: 'Smyth §333' }], ['ἐκείνω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκείνους', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ους.', smythRef: 'Smyth §333' }]],
      ]),
      buildPronTable('Feminine (ἐκείνη)', 'Fem', undefined, [
        ['Nom', ['ἐκείνη', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -η.', alternates: [{ form: 'κείνη', dialect: 'Ionic / Poetic', attestation: 'poetic-only' }], smythRef: 'Smyth §333' }], ['ἐκείνω / ἐκείνα', { macronizedForm: 'ἐκείνω / ἐκείνα\u0304', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκεῖναι', { accentPos: 'properispomenon', accentRule: 'Properispomenon (final -αι short for accent).', smythRef: 'Smyth §333' }]],
        ['Gen', ['ἐκείνης', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ης.', smythRef: 'Smyth §333' }], ['ἐκείνοιν / ἐκείναιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείνων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. (barytone adjective rule; Smyth §214a).', smythRef: 'Smyth §214a, §333' }]],
        ['Dat', ['ἐκείνῃ', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ῃ.', smythRef: 'Smyth §333' }], ['ἐκείνοιν / ἐκείναιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείναις', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -αις.', smythRef: 'Smyth §333' }]],
        ['Acc', ['ἐκείνην', { accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ην.', smythRef: 'Smyth §333' }], ['ἐκείνω / ἐκείνα', { macronizedForm: 'ἐκείνω / ἐκείνα\u0304', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκείνας', { macronizedForm: 'ἐκείνα\u0304ς', accentPos: 'paroxytone', accentRule: 'Paroxytone before long -ᾱς.', smythRef: 'Smyth §333' }]],
      ]),
      buildPronTable('Neuter (ἐκεῖνο)', 'Neut', undefined, [
        ['Nom', ['ἐκεῖνο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §333).', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ο.', smythRef: 'Smyth §333' }], ['ἐκείνω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκεῖνα', { fullQuantityForm: 'ἐκεῖνα\u0306', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ᾰ.', smythRef: 'Smyth §333' }]],
        ['Gen', ['ἐκείνου', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Sg.', smythRef: 'Smyth §333' }], ['ἐκείνοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείνων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §333' }]],
        ['Dat', ['ἐκείνῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Sg.', smythRef: 'Smyth §333' }], ['ἐκείνοιν', { accentPos: 'paroxytone', accentRule: 'Paroxytone dual.', smythRef: 'Smyth §333' }], ['ἐκείνοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl.', smythRef: 'Smyth §333' }]],
        ['Acc', ['ἐκεῖνο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §333).', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ο.', smythRef: 'Smyth §333' }], ['ἐκείνω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §333' }], ['ἐκεῖνα', { fullQuantityForm: 'ἐκεῖνα\u0306', accentPos: 'properispomenon', accentRule: 'Properispomenon before short -ᾰ.', smythRef: 'Smyth §333' }]],
      ]),
    ],
  },

  // 13. ὅς, ἥ, ὅ — Relative Pronoun (Smyth §338)
  {
    aliases: ['ὅς', 'οσ', 'ἥ', 'ὅ', 'οὗ', 'ἧς', 'ᾧ', 'ᾗ', 'ὅν', 'ἥν', 'οἵ', 'αἵ', 'ἅ', 'ὧν', 'οἷς', 'αἷς', 'οὕς', 'ἅς'],
    lemma: {
      id: 'pron-hos-relative',
      headword: 'ὅς',
      partOfSpeech: 'pronoun',
      gloss: 'who, which, that (relative pronoun)',
      gender: 'Masc/Fem/Neut',
      genitive: 'οὗ, ἧς, οὗ',
      inflectionClass: 'Relative Pronoun (ὅς, ἥ, ὅ · Smyth §338)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: false,
      regularitySummary: 'Monosyllabic rough-breathing relative stem (*yos > ὁ-) inflected with 1st/2nd-declension endings and pronominal neuter ὅ. Every form carries an accent (unlike proclitic article ὁ, ἡ, οἱ, αἱ).',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Oxytone (Nom./Acc.) and perispomenon (Gen./Dat.)',
        ruleSummary: 'Never proclitic: Nom. ὅς, ἥ, ὅ, οἵ, αἵ, ἅ and Acc. ὅν, ἥν, οὕς, ἅς are oxytone; all Gen./Dat. forms (οὗ, ἧς, ᾧ, ᾗ, ὧν, οἷς, αἷς) are perispomenon (Smyth §338).',
        smythRef: 'Smyth §338',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Dual ὥ, οἷν disappears in Koine; ὅς remains the primary relative pronoun across Hellenistic prose (with occasional Nom. competition from ὅστις in LXX/NT; BDF §293).',
      sources: [
        { authority: 'Smyth', citation: '§338' },
        { authority: 'BDF', citation: '§293' },
      ],
      nuances: [
        'Accent strictly distinguishes relative ἥ, οἵ, αἵ from proclitic article ἡ, οἱ, αἱ, and rough breathing distinguishes relative ἥ, οἵ, αἵ, ᾧ, ᾗ from conjunctions ἤ ("or"), εἰ ("if").',
        'Frequently strengthened with enclitic -περ (ὅσπερ, ἥπερ, ὅπερ "the very one who") or -γε (ὅς γε).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ὅς)', 'Masc', undefined, [
        ['Nom', ['ὅς', { accentPos: 'oxytone', accentRule: 'Oxytone relative pronoun (never proclitic; Smyth §338).', smythRef: 'Smyth §338' }], ['ὥ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §338' }], ['οἵ', { accentPos: 'oxytone', accentRule: 'Oxytone relative (contrasts with proclitic article οἱ).', smythRef: 'Smyth §338' }]],
        ['Gen', ['οὗ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. (homograph of 3rd-person reflexive οὗ and adverb οὗ "where").', alternates: [{ form: 'ὅο / ὅου', dialect: 'Epic', attestation: 'epic-only' }], smythRef: 'Smyth §338' }], ['οἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['ὧν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §338' }]],
        ['Dat', ['ᾧ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §338' }], ['οἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['οἷς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', smythRef: 'Smyth §338' }]],
        ['Acc', ['ὅν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg.', smythRef: 'Smyth §338' }], ['ὥ', { accentPos: 'oxytone', accentRule: 'Attic oxytone dual.', smythRef: 'Smyth §338' }], ['οὕς', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl.', smythRef: 'Smyth §338' }]],
      ]),
      buildPronTable('Feminine (ἥ)', 'Fem', undefined, [
        ['Nom', ['ἥ', { accentPos: 'oxytone', accentRule: 'Oxytone relative (contrasts with proclitic article ἡ and conjunction ἤ).', smythRef: 'Smyth §338' }], ['ὥ / ἅ', { macronizedForm: 'ὥ / ἅ\u0304', accentPos: 'oxytone', accentRule: 'Attic dual (usually masc. ὥ).', smythRef: 'Smyth §338' }], ['αἵ', { accentPos: 'oxytone', accentRule: 'Oxytone relative (contrasts with proclitic article αἱ).', smythRef: 'Smyth §338' }]],
        ['Gen', ['ἧς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg. Fem.', smythRef: 'Smyth §338' }], ['οἷν / αἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['ὧν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §338' }]],
        ['Dat', ['ᾗ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg. Fem.', smythRef: 'Smyth §338' }], ['οἷν / αἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['αἷς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl. Fem.', smythRef: 'Smyth §338' }]],
        ['Acc', ['ἥν', { accentPos: 'oxytone', accentRule: 'Oxytone Acc. Sg. Fem.', smythRef: 'Smyth §338' }], ['ὥ / ἅ', { macronizedForm: 'ὥ / ἅ\u0304', accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §338' }], ['ἅς', { macronizedForm: 'ἅ\u0304ς', accentPos: 'oxytone', accentRule: 'Oxytone Acc. Pl. Fem. (long ᾱ).', smythRef: 'Smyth §338' }]],
      ]),
      buildPronTable('Neuter (ὅ)', 'Neut', undefined, [
        ['Nom', ['ὅ', { accentPos: 'oxytone', accentRule: 'Oxytone pronominal neuter (contrasts with proclitic Masc. article ὁ).', smythRef: 'Smyth §338' }], ['ὥ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §338' }], ['ἅ', { fullQuantityForm: 'ἅ\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut. (short ᾰ).', smythRef: 'Smyth §338' }]],
        ['Gen', ['οὗ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Sg.', smythRef: 'Smyth §338' }], ['οἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['ὧν', { accentPos: 'perispomenon', accentRule: 'Perispomenon Gen. Pl.', smythRef: 'Smyth §338' }]],
        ['Dat', ['ᾧ', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Sg.', smythRef: 'Smyth §338' }], ['οἷν', { accentPos: 'perispomenon', accentRule: 'Perispomenon dual.', smythRef: 'Smyth §338' }], ['οἷς', { accentPos: 'perispomenon', accentRule: 'Perispomenon Dat. Pl.', smythRef: 'Smyth §338' }]],
        ['Acc', ['ὅ', { accentPos: 'oxytone', accentRule: 'Oxytone pronominal neuter.', smythRef: 'Smyth §338' }], ['ὥ', { accentPos: 'oxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §338' }], ['ἅ', { fullQuantityForm: 'ἅ\u0306', accentPos: 'oxytone', accentRule: 'Oxytone Nom./Acc. Pl. Neut.', smythRef: 'Smyth §338' }]],
      ]),
    ],
  },

  // 14. ὅστις, ἥτις, ὅ τι — Indefinite Relative & Indirect Interrogative Pronoun (Smyth §339)
  {
    aliases: ['ὅστις', 'οστις', 'ἥτις', 'ὅ τι', 'ὅτι', 'οὗτινος', 'ὅτου', 'ἧστινος', 'ᾧτινι', 'ὅτῳ', 'ᾗτινι', 'ὅντινα', 'ἥντινα', 'οἵτινες', 'αἵτινες', 'ἅτινα', 'ἅττα', 'ὧντινων', 'ὅτων', 'οἷστισι', 'οἷστισιν', 'ὅτοις', 'αἷστισι', 'αἷστισιν', 'οὕστινας', 'ἅστινας'],
    lemma: {
      id: 'pron-hostis',
      headword: 'ὅστις',
      partOfSpeech: 'pronoun',
      gloss: 'whoever, whichever, anyone who; (indirect interrog.) who, what',
      gender: 'Masc/Fem/Neut',
      genitive: 'οὗτινος / ὅτου, ἧστινος, οὗτινος / ὅτου',
      inflectionClass: 'Indefinite Relative Pronoun (ὅς + Enclitic τις · Smyth §339)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Double-inflected compound of relative ὅς + indefinite enclitic τις. Classical Attic prose heavily favors the shorter uninflected-first-member oblique forms ὅτου, ὅτῳ, ὅτων, ὅτοις, and Neut. Pl. ἅττα alongside full οὗτινος, ᾧτινι, ὧντινων, οἷστισι(ν), ἅτινα.',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'First element retains its own accent before enclitic τις (Smyth §186, §339)',
        ruleSummary: 'The relative component ὅς keeps its accent as though followed by a separate enclitic, even on a long penult before a short ultima (ἥτις, ἥντινα, οὕστινας; Smyth §186, §339).',
        smythRef: 'Smyth §186, §339',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Shorter Attic forms ὅτου, ὅτῳ, ὅτων, ὅτοις, and ἅττα vanish in vernacular Koine (except fossilized ἕως ὅτου in LXX/NT); in NT Greek, ὅστις is largely restricted to the Nominative (BDF §64, §293).',
      sources: [
        { authority: 'Smyth', citation: '§186, §339' },
        { authority: 'Probert', citation: '§271' },
        { authority: 'BDF', citation: '§64, §293' },
      ],
      nuances: [
        'Neuter singular ὅ τι is conventionally written with a space (or hypodiastole ὅ,τι) to distinguish it from the conjunction ὅτι ("that, because"; Smyth §339a).',
        'Attic neuter plural ἅττα (rough breathing, "whatever things") must be distinguished from indefinite ἄττα (smooth breathing, "some things", Neut. Pl. of τις).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ὅστις)', 'Masc', undefined, [
        ['Nom', ['ὅστις', { accentPos: 'paroxytone', accentRule: 'Relative ὅς + enclitic τις (Smyth §186, §339).', smythRef: 'Smyth §339' }], ['ὥτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['οἵτινες', { accentPos: 'proparoxytone', accentRule: 'Relative οἵ + enclitic τινες.', smythRef: 'Smyth §339' }]],
        ['Gen', ['οὗτινος / ὅτου', { accentPos: 'proparoxytone', accentRule: 'Shorter Attic ὅτου (standard in prose) alongside full οὗτινος (Smyth §339).', koineVariants: [{ form: 'οὗτινος', register: 'general', shiftType: 'Loss of short Attic ὅτου', note: 'Koine uses οὗτινος (ὅτου survives only in fossilized ἕως ὅτου).', source: 'BDF §64' }], smythRef: 'Smyth §339' }], ['οἷντινοιν / ὅτοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual Gen./Dat.', smythRef: 'Smyth §339' }], ['ὧντινων / ὅτων', { accentPos: 'proparoxytone', accentRule: 'Full ὧντινων and shorter Attic ὅτων (Smyth §339).', koineVariants: [{ form: 'ὧντινων', register: 'general', shiftType: 'Loss of short Attic ὅτων', note: 'Shorter ὅτων disappears in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §339' }]],
        ['Dat', ['ᾧτινι / ὅτῳ', { accentPos: 'proparoxytone', accentRule: 'Shorter Attic ὅτῳ (standard in prose) alongside full ᾧτινι (Smyth §339).', koineVariants: [{ form: 'ᾧτινι', register: 'general', shiftType: 'Loss of short Attic ὅτῳ', note: 'Shorter ὅτῳ disappears in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §339' }], ['οἷντινοιν / ὅτοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['οἷστισι(ν) / ὅτοις', { accentPos: 'proparoxytone', accentRule: 'Full οἷστισι(ν) and shorter Attic ὅτοις (Smyth §339).', koineVariants: [{ form: 'οἷστισι(ν)', register: 'general', shiftType: 'Loss of short Attic ὅτοις', note: 'Shorter ὅτοις disappears in Koine.', source: 'BDF §64' }], smythRef: 'Smyth §339' }]],
        ['Acc', ['ὅντινα', { accentPos: 'proparoxytone', accentRule: 'Relative ὅν + enclitic τινα.', smythRef: 'Smyth §339' }], ['ὥτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['οὕστινας', { accentPos: 'proparoxytone', accentRule: 'Relative οὕς + enclitic τινας.', smythRef: 'Smyth §339' }]],
      ]),
      buildPronTable('Feminine (ἥτις)', 'Fem', undefined, [
        ['Nom', ['ἥτις', { accentPos: 'paroxytone', accentStatus: 'rule-shifted', accentRule: 'Retains acute on long ἥ- before enclitic -τις (Smyth §186).', smythRef: 'Smyth §186, §339' }], ['ὥτινε / ἅτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['αἵτινες', { accentPos: 'proparoxytone', accentRule: 'Relative αἵ + enclitic τινες.', smythRef: 'Smyth §339' }]],
        ['Gen', ['ἧστινος', { accentPos: 'proparoxytone', accentRule: 'Relative ἧς + enclitic τινος (no shorter ὅτου for Fem. in prose).', smythRef: 'Smyth §339' }], ['οἷντινοιν / αἷντινοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['ὧντινων', { accentPos: 'proparoxytone', accentRule: 'Relative ὧν + enclitic τινων.', smythRef: 'Smyth §339' }]],
        ['Dat', ['ᾗτινι', { accentPos: 'proparoxytone', accentRule: 'Relative ᾗ + enclitic τινι.', smythRef: 'Smyth §339' }], ['οἷντινοιν / αἷντινοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['αἷστισι(ν)', { accentPos: 'proparoxytone', accentRule: 'Relative αἷς + enclitic τισι(ν).', smythRef: 'Smyth §339' }]],
        ['Acc', ['ἥντινα', { accentPos: 'proparoxytone', accentRule: 'Relative ἥν + enclitic τινα.', smythRef: 'Smyth §339' }], ['ὥτινε / ἅτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['ἅστινας', { macronizedForm: 'ἅ\u0304στινας', accentPos: 'proparoxytone', accentRule: 'Relative ἅ̄ς + enclitic τινας.', smythRef: 'Smyth §339' }]],
      ]),
      buildPronTable('Neuter (ὅ τι)', 'Neut', undefined, [
        ['Nom', ['ὅ τι', { accentPos: 'paroxytone', accentRule: 'Spaced ὅ τι distinguishes neuter relative from conjunction ὅτι (Smyth §339a).', smythRef: 'Smyth §339a' }], ['ὥτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['ἅτινα / ἅττα', { fullQuantityForm: 'ἅ\u0306τῐνα\u0306 / ἅ\u0306ττα\u0306', accentPos: 'proparoxytone', accentRule: 'Attic shorter ἅττα (rough breathing, < *ἅ-τjα) alongside ἅτινα (Smyth §339).', koineVariants: [{ form: 'ἅτινα', register: 'general', shiftType: 'Loss of Attic ἅττα', note: 'Koine uses only ἅτινα (Attic ἅττα disappears).', source: 'BDF §64' }], smythRef: 'Smyth §339' }]],
        ['Gen', ['οὗτινος / ὅτου', { accentPos: 'proparoxytone', accentRule: 'Shorter Attic ὅτου alongside οὗτινος.', koineVariants: [{ form: 'οὗτινος', register: 'general', shiftType: 'Loss of short Attic ὅτου', note: 'Koine prefers οὗτινος.', source: 'BDF §64' }], smythRef: 'Smyth §339' }], ['οἷντινοιν / ὅτοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['ὧντινων / ὅτων', { accentPos: 'proparoxytone', accentRule: 'Full ὧντινων and shorter Attic ὅτων.', smythRef: 'Smyth §339' }]],
        ['Dat', ['ᾧτινι / ὅτῳ', { accentPos: 'proparoxytone', accentRule: 'Shorter Attic ὅτῳ alongside ᾧτινι.', koineVariants: [{ form: 'ᾧτινι', register: 'general', shiftType: 'Loss of short Attic ὅτῳ', note: 'Koine prefers ᾧτινι.', source: 'BDF §64' }], smythRef: 'Smyth §339' }], ['οἷντινοιν / ὅτοιν', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['οἷστισι(ν) / ὅτοις', { accentPos: 'proparoxytone', accentRule: 'Full οἷστισι(ν) and shorter Attic ὅτοις.', smythRef: 'Smyth §339' }]],
        ['Acc', ['ὅ τι', { accentPos: 'paroxytone', accentRule: 'Spaced ὅ τι (Smyth §339a).', smythRef: 'Smyth §339a' }], ['ὥτινε', { accentPos: 'proparoxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §339' }], ['ἅτινα / ἅττα', { fullQuantityForm: 'ἅ\u0306τῐνα\u0306 / ἅ\u0306ττα\u0306', accentPos: 'proparoxytone', accentRule: 'Attic shorter ἅττα alongside ἅτινα.', koineVariants: [{ form: 'ἅτινα', register: 'general', shiftType: 'Loss of Attic ἅττα', note: 'Koine uses ἅτινα.', source: 'BDF §64' }], smythRef: 'Smyth §339' }]],
      ]),
    ],
  },

  // 15. τίς, τί — Interrogative Pronoun (Smyth §334)
  {
    aliases: ['τίς', 'τί', 'τίνος', 'τίνι', 'τίνα', 'τίνες', 'τίνων', 'τίσι', 'τίσιν', 'τίνας', 'τίνε', 'τίνοιν'],
    lemma: {
      id: 'pron-tis-interrogative',
      headword: 'τίς',
      fullQuantityHeadword: 'τί\u0306ς',
      partOfSpeech: 'pronoun',
      gloss: 'who? which? what? (interrogative pronoun & adjective)',
      gender: 'Masc/Fem & Neut',
      genitive: 'τίνος / τοῦ',
      inflectionClass: 'Interrogative Pronoun (3rd-Declension Nasal Stem · Smyth §334)',
      phenomenaTags: ['Pronouns', 'Irregular Accent', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Two-termination 3rd-declension stem τιν- (shared Masc./Fem., separate Neut. Nom./Acc. τί / τίνα). Classical Attic also uses monosyllabic Gen./Dat. Sg. τοῦ, τῷ alongside τίνος, τίνι.',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Fixed acute on ῐ — NEVER turns grave (Smyth §154a, §334)',
        ruleSummary: 'The acute accent remains fixed on the first syllable ῐ throughout every inflected form (τίς, τί, τίνος, τίνων) and NEVER changes to a grave accent before a following word, distinguishing it unconditionally from enclitic indefinite τις (Smyth §154a, §334).',
        smythRef: 'Smyth §154a, §334',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Stem ῐ in τίς, τί, τίνος is always short.',
      koineSummary: 'Attic short Gen./Dat. τοῦ, τῷ and dual τίνε, τίνοιν disappear in Koine. In LXX/NT, τίς occasionally encroaches on relative ὅς and alternative πότερος ("which of two?"; BDF §298).',
      sources: [
        { authority: 'Smyth', citation: '§154a, §334' },
        { authority: 'Probert', citation: '§275' },
        { authority: 'BDF', citation: '§298' },
      ],
      nuances: [
        'Unlike ordinary oxytone monosyllables, τίς and τί NEVER turn grave in connected text (Smyth §154a).',
        'Unlike other monosyllabic 3rd-declension stems (e.g., πούς/ποδός), interrogative τίς NEVER shifts accent to the ultima in Gen./Dat. (τίνος, τίνι, τίνων, τίσι(ν) — whereas indefinite enclitic τις DOES accent the ultima when accented: τινός, τινί, τινῶν, τισί(ν)!).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine & Feminine (τίς)', 'Masc', undefined, [
        ['Nom', ['τίς', { fullQuantityForm: 'τί\u0306ς', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Interrogative τίς ALWAYS keeps acute and NEVER turns grave before another word (Smyth §154a).', smythRef: 'Smyth §154a, §334' }], ['τίνε', { fullQuantityForm: 'τί\u0306νε', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίνες', { fullQuantityForm: 'τί\u0306νες', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ.', smythRef: 'Smyth §334' }]],
        ['Gen', ['τίνος / τοῦ', { fullQuantityForm: 'τί\u0306νος / τοῦ', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (contrasts with enclitic τινός); Attic also uses shorter τοῦ (Smyth §334).', koineVariants: [{ form: 'τίνος', register: 'general', shiftType: 'Loss of short Attic τοῦ', note: 'Koine uses only τίνος.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τίνοιν', { fullQuantityForm: 'τί\u0306νοιν', accentPos: 'paroxytone', accentRule: 'Attic dual Gen./Dat.', smythRef: 'Smyth §334' }], ['τίνων', { fullQuantityForm: 'τί\u0306νων', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (contrasts with enclitic τινῶν; Smyth §334).', smythRef: 'Smyth §334' }]],
        ['Dat', ['τίνι / τῷ', { fullQuantityForm: 'τί\u0306νῐ / τῷ', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (contrasts with enclitic τινί); Attic also uses shorter τῷ (Smyth §334).', koineVariants: [{ form: 'τίνι', register: 'general', shiftType: 'Loss of short Attic τῷ', note: 'Koine uses only τίνι.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τίνοιν', { fullQuantityForm: 'τί\u0306νοιν', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίσι(ν)', { fullQuantityForm: 'τί\u0306σῐ(ν)', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ; -ν- drops before -σι(ν) without lengthening (Smyth §334).', smythRef: 'Smyth §334' }]],
        ['Acc', ['τίνα', { fullQuantityForm: 'τί\u0306να\u0306', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (contrasts with enclitic τινά).', smythRef: 'Smyth §334' }], ['τίνε', { fullQuantityForm: 'τί\u0306νε', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίνας', { fullQuantityForm: 'τί\u0306να\u0306ς', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (3rd-decl. short -ᾰς).', smythRef: 'Smyth §334' }]],
      ]),
      buildPronTable('Neuter (τί)', 'Neut', undefined, [
        ['Nom', ['τί', { fullQuantityForm: 'τί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Interrogative τί ALWAYS keeps acute and NEVER turns grave before another word (Smyth §154a).', smythRef: 'Smyth §154a, §334' }], ['τίνε', { fullQuantityForm: 'τί\u0306νε', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίνα', { fullQuantityForm: 'τί\u0306να\u0306', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ (short final -ᾰ).', smythRef: 'Smyth §334' }]],
        ['Gen', ['τίνος / τοῦ', { fullQuantityForm: 'τί\u0306νος / τοῦ', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ; Attic shorter τοῦ.', koineVariants: [{ form: 'τίνος', register: 'general', shiftType: 'Loss of short Attic τοῦ', note: 'Koine uses only τίνος.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τίνοιν', { fullQuantityForm: 'τί\u0306νοιν', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίνων', { fullQuantityForm: 'τί\u0306νων', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ.', smythRef: 'Smyth §334' }]],
        ['Dat', ['τίνι / τῷ', { fullQuantityForm: 'τί\u0306νῐ / τῷ', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ; Attic shorter τῷ.', koineVariants: [{ form: 'τίνι', register: 'general', shiftType: 'Loss of short Attic τῷ', note: 'Koine uses only τίνι.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τίνοιν', { fullQuantityForm: 'τί\u0306νοιν', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίσι(ν)', { fullQuantityForm: 'τί\u0306σῐ(ν)', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ.', smythRef: 'Smyth §334' }]],
        ['Acc', ['τί', { fullQuantityForm: 'τί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Interrogative τί NEVER turns grave (Smyth §154a).', smythRef: 'Smyth §154a, §334' }], ['τίνε', { fullQuantityForm: 'τί\u0306νε', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §334' }], ['τίνα', { fullQuantityForm: 'τί\u0306να\u0306', accentPos: 'paroxytone', accentRule: 'Fixed acute on ῐ.', smythRef: 'Smyth §334' }]],
      ]),
    ],
  },

  // 16. τις, τι — Indefinite Enclitic Pronoun (Smyth §334)
  {
    aliases: ['τις', 'τι', 'τινός', 'τινος', 'τινί', 'τινι', 'τινά', 'τινα', 'τινές', 'τινες', 'τινῶν', 'τινων', 'τισί', 'τισίν', 'τισι', 'τινάς', 'τινας', 'ἄττα'],
    lemma: {
      id: 'pron-tis-indefinite',
      headword: 'τις',
      fullQuantityHeadword: 'τῐς',
      partOfSpeech: 'pronoun',
      gloss: 'someone, anyone, a certain; (neut.) something, anything (enclitic)',
      gender: 'Masc/Fem & Neut',
      genitive: 'τινός / του',
      inflectionClass: 'Indefinite Enclitic Pronoun (3rd-Declension Nasal Stem · Smyth §334)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Morphologically identical to interrogative τίς, except enclitic throughout (postpositive) and accented on the ultima whenever it carries its own accent. Classical Attic also uses enclitic Gen./Dat. Sg. του, τῳ and non-enclitic Neut. Pl. ἄττα.',
      defaultAccent: {
        position: 'enclitic-default',
        label: 'Enclitic (atonal; ultima accent when retained)',
        ruleSummary: 'Monosyllabic τις, τι, του, τῳ and disyllabic τινός, τινί, τινά, τινές, τινῶν, τισί(ν), τινάς are enclitics (Smyth §181a, §334). When a disyllabic form retains its accent (e.g., after a paroxytone or at clause start), the accent falls on the ultima (τινός, τινῶν — never *τίνος).',
        smythRef: 'Smyth §181a, §183d, §334',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Attic short του, τῳ and Neut. Pl. ἄττα disappear in Koine; indefinite τις occasionally serves almost like an English indefinite article "a certain" (BDF §301).',
      sources: [
        { authority: 'Smyth', citation: '§181a, §183, §334' },
        { authority: 'Probert', citation: '§275–278' },
        { authority: 'BDF', citation: '§301' },
      ],
      nuances: [
        'Attic Neut. Pl. ἄττα (smooth breathing, non-enclitic, "some things") contrasts with relative ἅττα (rough breathing, "whatever things", from ὅστις).',
        'In an enclitic chain (e.g., εἴ πού τίς ἐστιν), τις receives an acute from the following enclitic (Smyth §185).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine & Feminine (τις)', 'Masc', undefined, [
        ['Nom', ['τις', { fullQuantityForm: 'τῐς', accentPos: 'atonal-enclitic', accentStatus: 'enclitic', accentRule: 'Monosyllabic enclitic (throws acute onto preceding proparoxytone/properispomenon; Smyth §183).', smythRef: 'Smyth §181a, §334' }], ['τινέ', { fullQuantityForm: 'τῐνέ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual (ultima acute when retained).', smythRef: 'Smyth §334' }], ['τινές', { fullQuantityForm: 'τῐνές', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic (retains oxytone accent after paroxytone; Smyth §183d).', smythRef: 'Smyth §183d, §334' }]],
        ['Gen', ['τινός / του', { fullQuantityForm: 'τῐνός / του', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic τινός (ultima acute when retained) and Attic monosyllabic enclitic του (Smyth §334).', koineVariants: [{ form: 'τινός', register: 'general', shiftType: 'Loss of Attic του', note: 'Koine uses only τινός.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τινοῖν', { fullQuantityForm: 'τῐνοῖν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual (perispomenon when retained).', smythRef: 'Smyth §334' }], ['τινῶν', { fullQuantityForm: 'τῐνῶν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic (retains circumflex after paroxytone; Smyth §183d).', smythRef: 'Smyth §183d, §334' }]],
        ['Dat', ['τινί / τῳ', { fullQuantityForm: 'τῐνί\u0306 / τῳ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic τινί and Attic monosyllabic enclitic τῳ (Smyth §334).', koineVariants: [{ form: 'τινί', register: 'general', shiftType: 'Loss of Attic τῳ', note: 'Koine uses only τινί.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τινοῖν', { fullQuantityForm: 'τῐνοῖν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τισί(ν)', { fullQuantityForm: 'τῐσί\u0306(ν)', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic Dat. Pl. (ultima acute when retained).', smythRef: 'Smyth §334' }]],
        ['Acc', ['τινά', { fullQuantityForm: 'τῐνά\u0306', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic Acc. Sg.', smythRef: 'Smyth §334' }], ['τινέ', { fullQuantityForm: 'τῐνέ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τινάς', { fullQuantityForm: 'τῐνά\u0306ς', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic Acc. Pl.', smythRef: 'Smyth §334' }]],
      ]),
      buildPronTable('Neuter (τι)', 'Neut', undefined, [
        ['Nom', ['τι', { fullQuantityForm: 'τῐ', accentPos: 'atonal-enclitic', accentStatus: 'enclitic', accentRule: 'Monosyllabic enclitic Neut. Sg.', smythRef: 'Smyth §334' }], ['τινέ', { fullQuantityForm: 'τῐνέ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τινά / ἄττα', { fullQuantityForm: 'τῐνά\u0306 / ἄ\u0306ττα\u0306', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Enclitic τινά alongside non-enclitic Attic ἄττα (smooth breathing, "some things"; Smyth §334a).', koineVariants: [{ form: 'τινά', register: 'general', shiftType: 'Loss of Attic ἄττα', note: 'Koine uses only τινά (Attic ἄττα disappears).', source: 'BDF §64' }], smythRef: 'Smyth §334a' }]],
        ['Gen', ['τινός / του', { fullQuantityForm: 'τῐνός / του', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic τινός / Attic enclitic του.', koineVariants: [{ form: 'τινός', register: 'general', shiftType: 'Loss of Attic του', note: 'Koine uses only τινός.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τινοῖν', { fullQuantityForm: 'τῐνοῖν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τινῶν', { fullQuantityForm: 'τῐνῶν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic Gen. Pl.', smythRef: 'Smyth §334' }]],
        ['Dat', ['τινί / τῳ', { fullQuantityForm: 'τῐνί\u0306 / τῳ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic τινί / Attic enclitic τῳ.', koineVariants: [{ form: 'τινί', register: 'general', shiftType: 'Loss of Attic τῳ', note: 'Koine uses only τινί.', source: 'BDF §64' }], smythRef: 'Smyth §334' }], ['τινοῖν', { fullQuantityForm: 'τῐνοῖν', accentPos: 'perispomenon', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τισί(ν)', { fullQuantityForm: 'τῐσί\u0306(ν)', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic Dat. Pl.', smythRef: 'Smyth §334' }]],
        ['Acc', ['τι', { fullQuantityForm: 'τῐ', accentPos: 'atonal-enclitic', accentStatus: 'enclitic', accentRule: 'Monosyllabic enclitic Neut. Sg.', smythRef: 'Smyth §334' }], ['τινέ', { fullQuantityForm: 'τῐνέ', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Disyllabic enclitic dual.', smythRef: 'Smyth §334' }], ['τινά / ἄττα', { fullQuantityForm: 'τῐνά\u0306 / ἄ\u0306ττα\u0306', accentPos: 'oxytone', accentStatus: 'enclitic', accentRule: 'Enclitic τινά alongside non-enclitic Attic ἄττα (Smyth §334a).', koineVariants: [{ form: 'τινά', register: 'general', shiftType: 'Loss of Attic ἄττα', note: 'Koine uses only τινά.', source: 'BDF §64' }], smythRef: 'Smyth §334a' }]],
      ]),
    ],
  },

  // 17. οὐδείς, οὐδεμία, οὐδέν — Objective Negative Pronoun (Smyth §349)
  {
    aliases: ['οὐδείς', 'ουδεις', 'οὐδεμία', 'οὐδέν', 'οὐδενός', 'οὐδεμιᾶς', 'οὐδενί', 'οὐδεμιᾷ', 'οὐδένα', 'οὐδεμίαν', 'οὐθείς', 'οὐθέν', 'οὐθενός', 'οὐδένες'],
    lemma: {
      id: 'pron-oudeis',
      headword: 'οὐδείς',
      koineHeadword: 'οὐδείς / οὐθείς',
      partOfSpeech: 'pronoun',
      gloss: 'no one, nobody, none; (neut. οὐδέν) nothing (objective negation)',
      gender: 'Masc/Fem/Neut',
      genitive: 'οὐδενός, οὐδεμιᾶς, οὐδενός',
      inflectionClass: 'Negative Pronoun (οὐδέ + Numeral εἷς, μία, ἕν · Smyth §349)',
      phenomenaTags: ['Pronouns', 'Irregular Accent', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Compounded from οὐδέ + εἷς, μία, ἕν (Masc./Neut. 3rd-declension ἑν- stem; Fem. suppletive 1st-declension μι- stem). Attic also occasionally forms a plural (οὐδένες "nobodies / none").',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Retains accent of simplex εἷς, μία, ἕν (Smyth §349)',
        ruleSummary: 'Unlike ordinary compounds, οὐδείς preserves the ultima accent of monosyllabic ἑνός, ἑνί (→ οὐδενός, οὐδενί) and the penult/ultima alternation of μία, μιᾶς, μιᾷ, μίαν (→ οὐδεμία, οὐδεμιᾶς, οὐδεμιᾷ, οὐδεμίαν; Smyth §349).',
        smythRef: 'Smyth §349',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      vowelQuantityNotes: 'Fem. Nom./Acc. Sg. οὐδεμί̆ᾰ / οὐδεμί̆ᾰν has short ᾰ (and short ῐ).',
      koineSummary: 'In late Attic and Broad Hellenistic Koine (3rd–1st c. BCE inscriptions, Polybius, LXX, occasionally NT), elision + aspiration of οὐδ’ + εἷς produces Masc./Neut. οὐθείς, οὐθενός, οὐθενί, οὐθένα, οὐθέν (while Fem. stays οὐδεμία because μία has no rough breathing; BDF §33; Horrocks).',
      sources: [
        { authority: 'Smyth', citation: '§349' },
        { authority: 'BDF', citation: '§33' },
        { authority: 'Horrocks', citation: 'ch. 4' },
      ],
      nuances: [
        'Fem. οὐδεμία never becomes *οὐθεμία in Koine because μία begins with μ-, not a rough breathing (BDF §33).',
        'Separate emphatic spelling οὐδ’ εἷς ("not even one") allows an intervening preposition (οὐδὲ παρ’ ἑνός).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (οὐδείς)', 'Masc', undefined, [
        ['Nom', ['οὐδείς', { accentPos: 'oxytone', accentRule: 'Oxytone (< οὐδέ + εἷς; acute replaces circumflex in compound; Smyth §349).', koineVariants: [{ form: 'οὐθείς', register: 'general', shiftType: 'Aspirated Koine spelling (οὐδ’ + εἷς)', note: 'Standard in Polybius and 3rd–1st c. BCE inscriptions; alternates with οὐδείς in LXX/NT.', source: 'BDF §33; Horrocks' }], smythRef: 'Smyth §349' }], null, ['οὐδένες', { accentPos: 'proparoxytone', accentRule: 'Rare Attic emphatic plural ("nobodies / no people"; Smyth §349b).', smythRef: 'Smyth §349b' }]],
        ['Gen', ['οὐδενός', { accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves monosyllabic 3rd-decl. ultima accent of ἑνός (Smyth §349).', koineVariants: [{ form: 'οὐθενός', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose alongside οὐδενός.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['οὐδένων', { accentPos: 'paroxytone', accentRule: 'Rare Attic plural Gen.', smythRef: 'Smyth §349b' }]],
        ['Dat', ['οὐδενί', { fullQuantityForm: 'οὐδενί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνί (Smyth §349).', koineVariants: [{ form: 'οὐθενί', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose alongside οὐδενί.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['οὐδέσι(ν)', { fullQuantityForm: 'οὐδέσῐ(ν)', accentPos: 'paroxytone', accentRule: 'Rare Attic plural Dat.', smythRef: 'Smyth §349b' }]],
        ['Acc', ['οὐδένα', { fullQuantityForm: 'οὐδένα\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone (< ἕνα; Smyth §349).', koineVariants: [{ form: 'οὐθένα', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose alongside οὐδένα.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['οὐδένας', { fullQuantityForm: 'οὐδένα\u0306ς', accentPos: 'paroxytone', accentRule: 'Rare Attic plural Acc.', smythRef: 'Smyth §349b' }]],
      ]),
      buildPronTable('Feminine (οὐδεμία)', 'Fem', undefined, [
        ['Nom', ['οὐδεμία', { fullQuantityForm: 'οὐδεμί\u0306α\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone (< μία with short final ᾰ; Smyth §349).', smythRef: 'Smyth §349' }], null, null],
        ['Gen', ['οὐδεμιᾶς', { fullQuantityForm: 'οὐδεμῐᾶς', accentPos: 'perispomenon', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves perispomenon accent of μιᾶς (Smyth §349).', smythRef: 'Smyth §349' }], null, null],
        ['Dat', ['οὐδεμιᾷ', { fullQuantityForm: 'οὐδεμῐᾷ', accentPos: 'perispomenon', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves perispomenon accent of μιᾷ (Smyth §349).', smythRef: 'Smyth §349' }], null, null],
        ['Acc', ['οὐδεμίαν', { fullQuantityForm: 'οὐδεμί\u0306α\u0306ν', accentPos: 'paroxytone', accentRule: 'Paroxytone (< μίαν with short ᾰ; Smyth §349).', smythRef: 'Smyth §349' }], null, null],
      ]),
      buildPronTable('Neuter (οὐδέν)', 'Neut', undefined, [
        ['Nom', ['οὐδέν', { accentPos: 'oxytone', accentRule: 'Oxytone (< οὐδέ + ἕν; Smyth §349).', koineVariants: [{ form: 'οὐθέν', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Frequent in Polybius, papyri, LXX, and NT (e.g., 1 Cor. 13:2).', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Gen', ['οὐδενός', { accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνός (Smyth §349).', koineVariants: [{ form: 'οὐθενός', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Dat', ['οὐδενί', { fullQuantityForm: 'οὐδενί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνί (Smyth §349).', koineVariants: [{ form: 'οὐθενί', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Acc', ['οὐδέν', { accentPos: 'oxytone', accentRule: 'Oxytone (< οὐδέ + ἕν; often adverbial "not at all").', koineVariants: [{ form: 'οὐθέν', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Frequent in Hellenistic Koine.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
      ]),
    ],
  },

  // 18. μηδείς, μηδεμία, μηδέν — Modal / Prohibitive Negative Pronoun (Smyth §349)
  {
    aliases: ['μηδείς', 'μηδεις', 'μηδεμία', 'μηδέν', 'μηδενός', 'μηδεμιᾶς', 'μηδενί', 'μηδεμιᾷ', 'μηδένα', 'μηδεμίαν', 'μηθείς', 'μηθέν', 'μηθενός', 'μηδένες'],
    lemma: {
      id: 'pron-medeis',
      headword: 'μηδείς',
      koineHeadword: 'μηδείς / μηθείς',
      partOfSpeech: 'pronoun',
      gloss: 'no one, nobody, none; (neut. μηδέν) nothing (modal / prohibitive negation)',
      gender: 'Masc/Fem/Neut',
      genitive: 'μηδενός, μηδεμιᾶς, μηδενός',
      inflectionClass: 'Negative Pronoun (μηδέ + Numeral εἷς, μία, ἕν · Smyth §349)',
      phenomenaTags: ['Pronouns', 'Irregular Accent', 'Accent Rules', 'Koine Shifts'],
      isIrregular: true,
      regularitySummary: 'Identical in morphology and accentuation to οὐδείς, used in prohibitions, wishes, conditions, infinitives, and participles where μή is required.',
      defaultAccent: {
        position: 'persistent-ultima',
        label: 'Retains accent of simplex εἷς, μία, ἕν (Smyth §349)',
        ruleSummary: 'Preserves ultima accent in μηδενός, μηδενί and perispomenon in μηδεμιᾶς, μηδεμιᾷ (Smyth §349).',
        smythRef: 'Smyth §349',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Parallel to οὐθείς, Broad Hellenistic Koine frequently writes Masc./Neut. μηθείς, μηθενός, μηθενί, μηθένα, μηθέν (Polybius, inscriptions, LXX, Acts 27:33; BDF §33).',
      sources: [
        { authority: 'Smyth', citation: '§349' },
        { authority: 'BDF', citation: '§33' },
      ],
      nuances: [
        'Used wherever Greek syntax selects μή over οὐ (imperatives, subjunctive, optative wishes, protases, infinitives, generic participles).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (μηδείς)', 'Masc', undefined, [
        ['Nom', ['μηδείς', { accentPos: 'oxytone', accentRule: 'Oxytone (< μηδέ + εἷς; Smyth §349).', koineVariants: [{ form: 'μηθείς', register: 'general', shiftType: 'Aspirated Koine spelling (μηδ’ + εἷς)', note: 'Common in Polybius, inscriptions, and LXX alongside μηδείς.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['μηδένες', { accentPos: 'proparoxytone', accentRule: 'Rare Attic emphatic plural (Smyth §349b).', smythRef: 'Smyth §349b' }]],
        ['Gen', ['μηδενός', { accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνός (Smyth §349).', koineVariants: [{ form: 'μηθενός', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['μηδένων', { accentPos: 'paroxytone', accentRule: 'Rare Attic plural Gen.', smythRef: 'Smyth §349b' }]],
        ['Dat', ['μηδενί', { fullQuantityForm: 'μηδενί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνί (Smyth §349).', koineVariants: [{ form: 'μηθενί', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['μηδέσι(ν)', { fullQuantityForm: 'μηδέσῐ(ν)', accentPos: 'paroxytone', accentRule: 'Rare Attic plural Dat.', smythRef: 'Smyth §349b' }]],
        ['Acc', ['μηδένα', { fullQuantityForm: 'μηδένα\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone (< ἕνα).', koineVariants: [{ form: 'μηθένα', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, ['μηδένας', { fullQuantityForm: 'μηδένα\u0306ς', accentPos: 'paroxytone', accentRule: 'Rare Attic plural Acc.', smythRef: 'Smyth §349b' }]],
      ]),
      buildPronTable('Feminine (μηδεμία)', 'Fem', undefined, [
        ['Nom', ['μηδεμία', { fullQuantityForm: 'μηδεμί\u0306α\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone (< μία with short final ᾰ).', smythRef: 'Smyth §349' }], null, null],
        ['Gen', ['μηδεμιᾶς', { fullQuantityForm: 'μηδεμῐᾶς', accentPos: 'perispomenon', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves perispomenon accent of μιᾶς (Smyth §349).', smythRef: 'Smyth §349' }], null, null],
        ['Dat', ['μηδεμιᾷ', { fullQuantityForm: 'μηδεμῐᾷ', accentPos: 'perispomenon', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves perispomenon accent of μιᾷ (Smyth §349).', smythRef: 'Smyth §349' }], null, null],
        ['Acc', ['μηδεμίαν', { fullQuantityForm: 'μηδεμί\u0306α\u0306ν', accentPos: 'paroxytone', accentRule: 'Paroxytone (< μίαν with short ᾰ).', smythRef: 'Smyth §349' }], null, null],
      ]),
      buildPronTable('Neuter (μηδέν)', 'Neut', undefined, [
        ['Nom', ['μηδέν', { accentPos: 'oxytone', accentRule: 'Oxytone (< μηδέ + ἕν).', koineVariants: [{ form: 'μηθέν', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose and NT (Acts 27:33).', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Gen', ['μηδενός', { accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνός.', koineVariants: [{ form: 'μηθενός', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Dat', ['μηδενί', { fullQuantityForm: 'μηδενί\u0306', accentPos: 'oxytone', accentStatus: 'irregular-exception', isIrregularAccent: true, accentRule: 'Preserves ultima accent of ἑνί.', koineVariants: [{ form: 'μηθενί', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
        ['Acc', ['μηδέν', { accentPos: 'oxytone', accentRule: 'Oxytone (< μηδέ + ἕν).', koineVariants: [{ form: 'μηθέν', register: 'general', shiftType: 'Aspirated Koine spelling', note: 'Common in Hellenistic prose.', source: 'BDF §33' }], smythRef: 'Smyth §349' }], null, null],
      ]),
    ],
  },

  // 19. ἄλλος, ἄλλη, ἄλλο — Pronominal Adjective (Smyth §328)
  {
    aliases: ['ἄλλος', 'αλλος', 'ἄλλη', 'ἄλλο', 'ἄλλου', 'ἄλλης', 'ἄλλῳ', 'ἄλλῃ', 'ἄλλον', 'ἄλλην', 'ἄλλοι', 'ἄλλαι', 'ἄλλα', 'ἄλλων', 'ἄλλοις', 'ἄλλαις', 'ἄλλους', 'ἄλλας'],
    lemma: {
      id: 'pron-allos',
      headword: 'ἄλλος',
      partOfSpeech: 'pronoun',
      gloss: 'other, another (of more than two; contrasts with ἕτερος)',
      gender: 'Masc/Fem/Neut',
      genitive: 'ἄλλου, ἄλλης, ἄλλου',
      inflectionClass: 'Pronominal Adjective (ἄλλος, -η, -ο · Smyth §328)',
      phenomenaTags: ['Pronouns', 'Accent Rules', 'Koine Shifts'],
      isIrregular: false,
      regularitySummary: 'Declines like a regular barytone 1st/2nd-declension adjective (-ος, -η, -ο) except for pronominal neuter Nom./Acc. Sg. ἄλλο (no final -ν; Smyth §328).',
      defaultAccent: {
        position: 'persistent-penult',
        label: 'Persistent penult (paroxytone throughout)',
        ruleSummary: 'Short stem vowel ᾰ takes persistent acute on the penult throughout, including Gen. Pl. Fem. ἄλλων (barytone adjective rule; Smyth §214a, §328).',
        smythRef: 'Smyth §214a, §328',
      },
      dialectScope: 'Attic / Koine',
      attestation: 'attic-prose',
      koineSummary: 'Dual disappears in Koine; in Hellenistic prose ἄλλος and ἕτερος increasingly overlap in sense (BDF §306).',
      sources: [
        { authority: 'Smyth', citation: '§328' },
        { authority: 'BDF', citation: '§306' },
      ],
      nuances: [
        'Forms frequent Attic crasis with the article: τἄλλα (< τὰ ἄλλα "the other things"), ἅλλοι (< οἱ ἄλλοι; Smyth §68).',
        'Reduplication of ἄλλος yields the reciprocal pronoun ἀλλήλων ("one another"; Smyth §331).',
      ],
      provenance: 'curated-lexicon',
    },
    tables: [
      buildPronTable('Masculine (ἄλλος)', 'Masc', undefined, [
        ['Nom', ['ἄλλος', { fullQuantityForm: 'ἄ\u0306λλος', accentPos: 'paroxytone', accentRule: 'Paroxytone (short ᾰ in stem).', smythRef: 'Smyth §328' }], ['ἄλλω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλοι', { accentPos: 'paroxytone', accentRule: 'Paroxytone Nom. Pl.', smythRef: 'Smyth §328' }]],
        ['Gen', ['ἄλλου', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Sg.', smythRef: 'Smyth §328' }], ['ἄλλοιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §328' }]],
        ['Dat', ['ἄλλῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Sg.', smythRef: 'Smyth §328' }], ['ἄλλοιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl.', smythRef: 'Smyth §328' }]],
        ['Acc', ['ἄλλον', { accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Sg.', smythRef: 'Smyth §328' }], ['ἄλλω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλους', { accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Pl.', smythRef: 'Smyth §328' }]],
      ]),
      buildPronTable('Feminine (ἄλλη)', 'Fem', undefined, [
        ['Nom', ['ἄλλη', { accentPos: 'paroxytone', accentRule: 'Paroxytone Nom. Sg. Fem.', smythRef: 'Smyth §328' }], ['ἄλλω / ἄλλα', { macronizedForm: 'ἄλλω / ἄλλα\u0304', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλαι', { accentPos: 'paroxytone', accentRule: 'Paroxytone Nom. Pl. Fem.', smythRef: 'Smyth §328' }]],
        ['Gen', ['ἄλλης', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Sg. Fem.', smythRef: 'Smyth §328' }], ['ἄλλοιν / ἄλλαιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl. Fem. (barytone adjective rule; Smyth §214a).', smythRef: 'Smyth §214a' }]],
        ['Dat', ['ἄλλῃ', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Sg. Fem.', smythRef: 'Smyth §328' }], ['ἄλλοιν / ἄλλαιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλαις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl. Fem.', smythRef: 'Smyth §328' }]],
        ['Acc', ['ἄλλην', { accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Sg. Fem.', smythRef: 'Smyth §328' }], ['ἄλλω / ἄλλα', { macronizedForm: 'ἄλλω / ἄλλα\u0304', accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλας', { macronizedForm: 'ἄλλα\u0304ς', accentPos: 'paroxytone', accentRule: 'Paroxytone Acc. Pl. Fem. (long ᾱ).', smythRef: 'Smyth §328' }]],
      ]),
      buildPronTable('Neuter (ἄλλο)', 'Neut', undefined, [
        ['Nom', ['ἄλλο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §328).', accentPos: 'paroxytone', accentRule: 'Paroxytone pronominal neuter.', smythRef: 'Smyth §328' }], ['ἄλλω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλα', { fullQuantityForm: 'ἄ\u0306λλα\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone Neut. Pl. (crasis τἄλλα < τὰ ἄλλα).', smythRef: 'Smyth §328' }]],
        ['Gen', ['ἄλλου', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Sg.', smythRef: 'Smyth §328' }], ['ἄλλοιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλων', { accentPos: 'paroxytone', accentRule: 'Paroxytone Gen. Pl.', smythRef: 'Smyth §328' }]],
        ['Dat', ['ἄλλῳ', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Sg.', smythRef: 'Smyth §328' }], ['ἄλλοιν', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλοις', { accentPos: 'paroxytone', accentRule: 'Paroxytone Dat. Pl.', smythRef: 'Smyth §328' }]],
        ['Acc', ['ἄλλο', { isIrregular: true, regularityNote: 'Pronominal neuter -ο (no final -ν; Smyth §328).', accentPos: 'paroxytone', accentRule: 'Paroxytone pronominal neuter.', smythRef: 'Smyth §328' }], ['ἄλλω', { accentPos: 'paroxytone', accentRule: 'Attic dual.', smythRef: 'Smyth §328' }], ['ἄλλα', { fullQuantityForm: 'ἄ\u0306λλα\u0306', accentPos: 'paroxytone', accentRule: 'Paroxytone Neut. Pl.', smythRef: 'Smyth §328' }]],
      ]),
    ],
  },
];
