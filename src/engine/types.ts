/**
 * Canonical TypeScript types for Grammatikē Classical Greek Morphological Engine & REST API.
 * Mirrors the Draft 2020-12 JSON Schema exposed at GET /api/v1/schema.
 */

export type DialectMode = 'attic' | 'koine';
export type QuantityMode = 'macrons' | 'full' | 'standard';
export type KoineRegister = 'general' | 'literary' | 'lxx-nt' | 'vernacular';

export type AttestationStatus =
  | 'attic-prose'
  | 'poetic-only'
  | 'epic-only'
  | 'ionic'
  | 'koine-only'
  | 'hypothetical'
  | 'rare'
  | 'unattested-slot';

export type DerivationStatus =
  | 'expected-regular'
  | 'regular-phonological'
  | 'irregular'
  | 'suppletive'
  | 'defective';

export type AccentPositionType =
  | 'oxytone'
  | 'paroxytone'
  | 'proparoxytone'
  | 'perispomenon'
  | 'properispomenon'
  | 'atonal-enclitic'
  | 'atonal-proclitic'
  | 'unaccented';

export type AccentStatus =
  | 'default-regular'
  | 'rule-shifted'
  | 'irregular-exception'
  | 'enclitic'
  | 'proclitic';

export type PartOfSpeech =
  | 'noun'
  | 'adjective'
  | 'pronoun'
  | 'verb'
  | 'participle'
  | 'indeclinable';

export type ProvenanceSource =
  | 'curated-lexicon'
  | 'open-corpus'
  | 'deterministic-rules'
  | 'ai-assisted';

export type LexiconCompleteness =
  | 'full-paradigm'
  | 'partial-paradigm'
  | 'gloss-only'
  | 'indeclinable';

export interface SourceCitation {
  authority: string;
  citation: string;
  note?: string;
}

export interface DefaultAccentProfile {
  position:
    | 'recessive'
    | 'persistent-antepenult'
    | 'persistent-penult'
    | 'persistent-ultima'
    | 'enclitic-default'
    | 'proclitic-default';
  label: string;
  ruleSummary: string;
  smythRef: string;
}

export interface AccentAnalysis {
  positionType: AccentPositionType;
  status: AccentStatus;
  isIrregularAccent: boolean;
  ruleApplied: string;
  historicalQuantityBasis?: string;
  koineIsochronyNote?: string;
  smythRef?: string;
}

export interface KoineVariant {
  form: string;
  register: KoineRegister;
  shiftType: string;
  note: string;
  source?: string;
}

export interface AlternateForm {
  form: string;
  dialect: string;
  attestation: AttestationStatus;
  note?: string;
}

export interface InflectedFormCell {
  form: string;
  macronizedForm?: string;
  fullQuantityForm?: string;
  uncontracted?: string;
  contractionApplied?: string;
  isIrregular: boolean;
  irregularityType?: string;
  regularityNote?: string;
  accentAnalysis: AccentAnalysis;
  vowelQuantityNotes?: string;
  features: {
    case?: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc';
    number?: 'Sg' | 'Du' | 'Pl';
    gender?: 'Masc' | 'Fem' | 'Neut';
    degree?: 'Pos' | 'Comp' | 'Sup';
    tense?: 'Pres' | 'Impf' | 'Fut' | 'Aor' | 'Perf' | 'Plup' | 'FutPerf';
    voice?: 'Act' | 'Mid' | 'Pass' | 'MidPass';
    mood?: 'Ind' | 'Subj' | 'Opt' | 'Impv' | 'Inf' | 'Ptcp';
    person?: '1' | '2' | '3';
  };
  attestation: AttestationStatus;
  isHypothetical: boolean;
  isPoeticOnly: boolean;
  dialect: string;
  koineVariants?: KoineVariant[];
  alternates?: AlternateForm[];
  notes?: string[];
}

export interface PrincipalPartEntry {
  index: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  form: string;
  macronizedForm?: string;
  fullQuantityForm?: string;
  uncontracted?: string;
  derivationStatus: DerivationStatus;
  rootDerivation?: string;
  isIrregular: boolean;
  irregularityNote?: string;
  accentAnalysis: AccentAnalysis;
  attestation: AttestationStatus;
  isHypothetical: boolean;
  isPoeticOnly: boolean;
  isDefective: boolean;
  vowelQuantityNotes?: string;
  koineVariants?: KoineVariant[];
  sources?: SourceCitation[];
}

export interface LemmaRecord {
  id: string;
  headword: string;
  macronizedHeadword?: string;
  fullQuantityHeadword?: string;
  uncontractedHeadword?: string;
  koineHeadword?: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  gender?: string;
  genitive?: string;
  article?: string;
  inflectionClass: string;
  phenomenaTags: string[];
  isIrregular: boolean;
  regularitySummary: string;
  defaultAccent: DefaultAccentProfile;
  dialectScope: string;
  attestation: AttestationStatus;
  vowelQuantityNotes?: string;
  koineSummary?: string;
  sources: SourceCitation[];
  nuances: string[];
  provenance: ProvenanceSource;
  completeness?: LexiconCompleteness;
  isCuratorOverride?: boolean;
  corpusSources?: string[];
}

export interface DeclensionTable {
  label: string;
  gender?: 'Masc' | 'Fem' | 'Neut';
  degree?: 'Pos' | 'Comp' | 'Sup';
  koineCategoryNote?: string;
  rows: {
    case: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc';
    singular?: InflectedFormCell;
    dual?: InflectedFormCell;
    plural?: InflectedFormCell;
  }[];
}

export type EngineGapCategory =
  | 'missing-lexicon-entry'
  | 'missing-regular-pattern'
  | 'missing-sandhi-or-crasis'
  | 'koine-variant-gap'
  | 'user-correction';

export interface StagedLexiconCandidate {
  headword: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  inflectionClass: string;
  dialectMode: DialectMode;
  genitive?: string;
  gender?: string;
  principalParts?: string[];
  notes: string;
}

export interface AiGapDiagnosis {
  category: EngineGapCategory;
  summary: string;
  suggestedCodeChange: string;
  canRepresentAsStandardEntry: boolean;
}

export interface AiFallbackMetadata {
  stagingCandidate?: StagedLexiconCandidate;
  gapDiagnosis?: AiGapDiagnosis;
}

export interface DeclensionResponse {
  schemaVersion: '1.2.0';
  operation: 'decline';
  query: string;
  dialectMode: DialectMode;
  quantityMode: QuantityMode;
  lemma: LemmaRecord;
  tables: DeclensionTable[];
  comparisonForms?: {
    comparative?: InflectedFormCell;
    superlative?: InflectedFormCell;
    adverb?: InflectedFormCell;
  };
  aiMetadata?: AiFallbackMetadata;
}

export interface ConjugationMatrix {
  tense: 'Pres' | 'Impf' | 'Fut' | 'Aor' | 'Perf' | 'Plup' | 'FutPerf';
  tenseLabel: string;
  voice: 'Act' | 'Mid' | 'Pass' | 'MidPass';
  voiceLabel: string;
  mood: 'Ind' | 'Subj' | 'Opt' | 'Impv';
  moodLabel: string;
  koineCategoryNote?: string;
  forms: {
    person: '1' | '2' | '3';
    singular?: InflectedFormCell;
    dual?: InflectedFormCell;
    plural?: InflectedFormCell;
  }[];
}

export interface NonFiniteVerbForms {
  tense: 'Pres' | 'Fut' | 'Aor' | 'Perf';
  tenseLabel: string;
  voice: 'Act' | 'Mid' | 'Pass' | 'MidPass';
  voiceLabel: string;
  infinitive?: InflectedFormCell;
  participle?: {
    masculine: InflectedFormCell;
    feminine: InflectedFormCell;
    neuter: InflectedFormCell;
    genitiveMasc?: string;
  };
}

export interface ConjugationResponse {
  schemaVersion: '1.2.0';
  operation: 'conjugate';
  query: string;
  dialectMode: DialectMode;
  quantityMode: QuantityMode;
  lemma: LemmaRecord;
  principalParts: PrincipalPartEntry[];
  matrices: ConjugationMatrix[];
  nonFinite: NonFiniteVerbForms[];
  verbalAdjectives?: {
    passivePossible?: InflectedFormCell;
    obligation?: InflectedFormCell;
  };
  aiMetadata?: AiFallbackMetadata;
}

export type LookupEntry =
  | {
      kind: 'nominal';
      lemma: LemmaRecord;
      tables: DeclensionTable[];
      comparisonForms?: DeclensionResponse['comparisonForms'];
      aiMetadata?: AiFallbackMetadata;
    }
  | {
      kind: 'verbal';
      lemma: LemmaRecord;
      principalParts: PrincipalPartEntry[];
      matrices: ConjugationMatrix[];
      nonFinite: NonFiniteVerbForms[];
      verbalAdjectives?: ConjugationResponse['verbalAdjectives'];
      aiMetadata?: AiFallbackMetadata;
    };

export interface LookupResponse {
  schemaVersion: '1.2.0';
  operation: 'lookup';
  query: string;
  dialectMode: DialectMode;
  quantityMode: QuantityMode;
  /** Primary matched lexical entry (disambiguated by optional partOfSpeech hint, exact accent/spelling, provenance, and frequency). */
  entry: LookupEntry;
  /** Additional homograph entries sharing the same headword (e.g., noun vs. particle or verb), when attested. */
  homographs?: LookupEntry[];
}

export interface LemmatizationCandidate {
  token: string;
  normalizedToken: string;
  lemma: {
    id?: string;
    headword: string;
    macronizedHeadword?: string;
    fullQuantityHeadword?: string;
    uncontractedHeadword?: string;
    koineHeadword?: string;
    defaultAccent: DefaultAccentProfile;
  };
  partOfSpeech: PartOfSpeech;
  gloss: string;
  parses: {
    label: string;
    features: InflectedFormCell['features'];
  }[];
  dialect: string;
  koineRegister?: KoineRegister;
  isIrregular: boolean;
  irregularityNote?: string;
  accentAnalysis: AccentAnalysis;
  morphologyTrace: {
    preverb?: string;
    augmentOrReduplication?: string;
    rootOrStem?: string;
    vowelQuantityNote?: string;
    contraction?: string;
    koineShift?: string;
    ending?: string;
  };
  attestation: AttestationStatus;
  isPoeticOnly: boolean;
  isHypothetical: boolean;
  confidence: number;
  sources: SourceCitation[];
  provenance: ProvenanceSource;
}

export interface CrasisConstituent {
  /** 0-based word position within the fused crasis sequence (0 = first word, 1 = second word). */
  index: number;
  /** Surface fragment contributed to the fused token (e.g., "κ-", "-ἀγώ", "θ-", "-ὤπλα"). */
  surfacePart: string;
  /** Restored underlying inflected word prior to crasis (e.g., "καί", "ἐγώ", "τά", "ὅπλα"). */
  underlyingWord: string;
  /** Concise gloss for quick display. */
  gloss: string;
  /** Full morphological lemmatization candidates for this constituent word alone. */
  candidates: LemmatizationCandidate[];
}

export interface CrasisAnalysis {
  /** Canonical polytonic crasis spelling (e.g., "κἀγώ", "θὤπλα", "ταὐτά"). */
  canonicalSurface: string;
  /** Space-separated underlying sequence (e.g., "καὶ ἐγώ", "τὰ ὅπλα"). */
  underlyingSpan: string;
  /** Specific Attic/Koine crasis phonology rule (Smyth §§62–69). */
  phonologicalRule: string;
  /** Governing grammar citation (e.g., "Smyth §64, §68"). */
  smythRef: string;
  /** Orthographic status of the coronis (smooth breathing on medial contracted vowel). */
  coronisStatus: 'coronis-present' | 'absorbed-by-rough-breathing' | 'omitted-by-convention';
  /** True when an initial unaspirated stop (τ, κ, π) aspirated (θ, χ, φ) before rough breathing. */
  roughBreathingAspiration: boolean;
  /** Ordered grammatical words fused in this crasis, each with independent lemmatization candidates. */
  constituents: CrasisConstituent[];
  /** Provenance of this crasis decomposition ('curated-lexicon' or 'deterministic-rules'). */
  provenance: ProvenanceSource;
  /** Confidence score (0–1) for this crasis decomposition. */
  confidence: number;
}

export interface LemmatizationResponse {
  schemaVersion: '1.2.0';
  operation: 'lemmatize';
  query: string;
  normalizedQuery: string;
  dialectMode: DialectMode;
  /** Distinguishes ordinary single-word tokens from fused multi-word crasis tokens. */
  tokenKind: 'single-word' | 'crasis';
  /** Ranked crasis decompositions when the token is (or may be) a fused crasis form. */
  crasisAnalyses?: CrasisAnalysis[];
  /** Single-word morphological candidates (empty when the token is purely a fused crasis). */
  candidates: LemmatizationCandidate[];
  aiMetadata?: AiFallbackMetadata;
}

export type BoundaryPhenomenonType =
  | 'grave-shift'
  | 'oxytone-retained-punctuation'
  | 'oxytone-retained-enclitic'
  | 'enclitic-throwback'
  | 'enclitic-retention'
  | 'enclitic-chain'
  | 'proclitic-accent-gain'
  | 'proclitic-clause-final'
  | 'elision'
  | 'elision-aspiration'
  | 'elision-accent-retraction'
  | 'crasis'
  | 'aphaeresis'
  | 'movable-nu'
  | 'ou-ouk-ouch'
  | 'ek-ex'
  | 'orthographic-variant'
  | 'dialect-orthography';

export interface BoundaryPhenomenon {
  id: string;
  type: BoundaryPhenomenonType;
  label: string;
  tokenIndices: number[];
  surfaceSpan: string;
  underlyingSpan: string;
  ruleExplanation: string;
  smythRef?: string;
}

export interface ExcerptTokenAnalysis {
  index: number;
  surface: string;
  orthographicNormalized: string;
  citationSurface: string;
  followingPunctuation?: string;
  orthographicNotes: string[];
  /**
   * Distinguishes single-word tokens ('single-word') from multi-word fused crasis tokens ('crasis').
   * For crasis tokens, each underlying word's morphological parses live inside
   * `crasisAnalyses[*].constituents[*].candidates` rather than being flattened into `candidates`.
   */
  tokenKind: 'single-word' | 'crasis';
  /** Ranked crasis decompositions (each containing ordered underlying word constituents + candidates). */
  crasisAnalyses?: CrasisAnalysis[];
  phenomenonIds: string[];
  /** Single-word morphological candidates (empty for unambiguous crasis tokens). */
  candidates: LemmatizationCandidate[];
}

export interface ExcerptAnalysisResponse {
  schemaVersion: '1.2.0';
  operation: 'analyze-excerpt';
  inputText: string;
  normalizedText: string;
  dialectMode: DialectMode;
  scopeNote: string;
  tokens: ExcerptTokenAnalysis[];
  boundaryPhenomena: BoundaryPhenomenon[];
}

export interface LexiconIndexItem {
  id: string;
  headword: string;
  macronizedHeadword?: string;
  uncontractedHeadword?: string;
  koineHeadword?: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  glossKoine?: string;
  inflectionClass: string;
  phenomenaTags: string[];
  isIrregular: boolean;
  hasIrregularAccent: boolean;
  hasKoineShifts: boolean;
  hasPoeticOrHypothetical: boolean;
  provenance?: ProvenanceSource;
  completeness?: LexiconCompleteness;
  isCuratorOverride?: boolean;
  corpusSources?: string[];
}

export interface ProvenanceTierDoc {
  tier: ProvenanceSource;
  label: string;
  authoritative: boolean;
  deterministic: boolean;
  description: string;
  recommendedScholarlyUse: string;
}

export interface ScholarlyChoiceDoc {
  id: string;
  category: string;
  title: string;
  decision: string;
  rationale: string;
  examples?: string[];
  caveats?: string;
}

export interface BibliographyEntry {
  shortName: string;
  fullCitation: string;
  scopeInEngine: string;
}

export interface AboutResponse {
  schemaVersion: '1.2.0';
  operation: 'about';
  project: {
    name: string;
    greekTitle: string;
    summary: string;
    primaryDialect: string;
    secondaryDialect: string;
    outOfScope: string[];
  };
  corpusCoverage: {
    curatedNominals: number;
    curatedVerbs: number;
    curatedFunctionWords: number;
    dccCoreEntries: number;
    sampleExcerpts: number;
    fallbackModel: string;
    openCorpus?: {
      available: boolean;
      totalLemmas: number;
      fullParadigmNominals: number;
      fullParadigmVerbs: number;
      partialParadigmVerbs: number;
      indeclinableLemmas: number;
      glossOnlyLemmas: number;
      koineTaggedLemmas: number;
      irregularForms: number;
      activeOverrides: number;
      builtAt?: string;
    };
  };
  provenanceTiers: ProvenanceTierDoc[];
  accuracyAndVerification: {
    attestationDiscipline: string;
    regularityClassification: string;
    knownLimitations: string[];
    reproducibilityNote: string;
  };
  scholarlyChoices: ScholarlyChoiceDoc[];
  authoritativeSources: BibliographyEntry[];
}

