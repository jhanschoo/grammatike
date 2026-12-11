/**
 * Classical Attic & Broad Hellenistic Koine Crasis Engine (Smyth §§62–69; BDF §18).
 *
 * Two-tier deterministic architecture:
 *  1. Curated Crasis Lexicon: ~95 high-frequency, irregular, rough-breathing, and
 *     editorial-convention Attic/Koine crasis forms (including multi-analysis forms like
 *     κἄν → [καὶ ἄν, καὶ ἐάν] and θατέρα → [ἡ ἑτέρα, τὰ ἕτερα]), with strict diacritic
 *     guards so non-crasis homographs (αὐτός vs. αὑτός, ταῦτα vs. ταὐτά, ἀνήρ vs. ἁνήρ,
 *     ἄνθρωπος vs. ἅνθρωπος, κἀν vs. κἄν) never collide.
 *  2. Productive Medial-Coronis Decomposer: Algorithmically decomposes ANY unlisted Attic
 *     or Koine crasis carrying a medial coronis (combining smooth breathing U+0313 after an
 *     initial consonant/prefix, e.g., κἀνθρώπους, κἄλεγε, τἀρχαῖον, τἀληθοῦς, τοὐλευθέρου,
 *     θἡμέρας, καὐτῷ, κοὐδενός, χὑμῶν), verifying the restored second word against the
 *     deterministic lemmatizer and enforcing case/number/gender agreement on definite-article
 *     crases.
 */

import type {
  CrasisAnalysis,
  CrasisConstituent,
  DialectMode,
  InflectedFormCell,
  LemmatizationCandidate,
  LemmatizationResponse,
} from './types.ts';
import {
  COMBINING_ACUTE,
  COMBINING_CIRCUMFLEX,
  COMBINING_GRAVE,
  COMBINING_IOTA_SUB,
  COMBINING_ROUGH,
  COMBINING_SMOOTH,
  graveToAcute,
  stripDiacritics,
  stripQuantityMarks,
} from './greekUnicode.ts';

export type SingleWordLemmatizerFn = (word: string, dialectMode: DialectMode) => LemmatizationResponse;

interface CuratedCrasisComponentSpec {
  surfacePart: string;
  underlyingWord: string;
  gloss: string;
  /** Optional filter to keep only the matching parse(s) on a multi-parse function word/article. */
  preferredFeatures?: Partial<InflectedFormCell['features']>;
}

interface CuratedCrasisDecompositionSpec {
  canonicalSurface: string;
  underlyingSpan: string;
  phonologicalRule: string;
  smythRef: string;
  coronisStatus: CrasisAnalysis['coronisStatus'];
  roughBreathingAspiration: boolean;
  components: CuratedCrasisComponentSpec[];
  confidence?: number;
}

interface CuratedCrasisEntry {
  /** Exact normalized lowercase forms (grave already converted to acute) that trigger this entry. */
  exactForms: string[];
  /**
   * Optional bare (diacritic-stripped) match allowed ONLY when the bare form has NO common
   * non-crasis homograph (e.g., καγω, ταγαθα, τουνομα, θωπλα, εγωδα). NEVER set for
   * homographs like αυτος, ταυτα, ανηρ, ανθρωπος, καν, ταν!
   */
  safeBare?: string;
  decompositions: CuratedCrasisDecompositionSpec[];
}

function mkKaiComp(surfacePart: string, gloss = 'and, also, even'): CuratedCrasisComponentSpec {
  return { surfacePart, underlyingWord: 'καί', gloss };
}

function mkArtComp(
  surfacePart: string,
  underlyingWord: string,
  gloss: string,
  preferredFeatures?: Partial<InflectedFormCell['features']>,
): CuratedCrasisComponentSpec {
  return { surfacePart, underlyingWord, gloss, preferredFeatures };
}

const CURATED_CRASIS_ENTRIES: CuratedCrasisEntry[] = [
  // =========================================================================
  // 1. καί + vowel-initial word (smooth breathing -> κ-, rough -> χ-)
  // =========================================================================
  {
    exactForms: ['κἀγώ'],
    safeBare: 'καγω',
    decompositions: [
      {
        canonicalSurface: 'κἀγώ',
        underlyingSpan: 'καὶ ἐγώ',
        phonologicalRule: 'Crasis with coronis: καί + ἐγώ → κἀγώ (α + ε → long α\u0304; ι of καί is lost before contraction, so no iota subscript; Smyth §62, §65, §68).',
        smythRef: 'Smyth §62, §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀγώ', underlyingWord: 'ἐγώ', gloss: 'I' }],
      },
    ],
  },
  {
    exactForms: ['κἀμοῦ'],
    safeBare: 'καμου',
    decompositions: [
      {
        canonicalSurface: 'κἀμοῦ',
        underlyingSpan: 'καὶ ἐμοῦ',
        phonologicalRule: 'Crasis with coronis: καί + ἐμοῦ → κἀμοῦ (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀμοῦ', underlyingWord: 'ἐμοῦ', gloss: 'of me (emphatic)' }],
      },
    ],
  },
  {
    exactForms: ['κἀμοί'],
    safeBare: 'καμοι',
    decompositions: [
      {
        canonicalSurface: 'κἀμοί',
        underlyingSpan: 'καὶ ἐμοί',
        phonologicalRule: 'Crasis with coronis: καί + ἐμοί → κἀμοί (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀμοί', underlyingWord: 'ἐμοί', gloss: 'to/for me (emphatic)' }],
      },
    ],
  },
  {
    exactForms: ['κἀμέ'],
    safeBare: 'καμε',
    decompositions: [
      {
        canonicalSurface: 'κἀμέ',
        underlyingSpan: 'καὶ ἐμέ',
        phonologicalRule: 'Crasis with coronis: καί + ἐμέ → κἀμέ (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀμέ', underlyingWord: 'ἐμέ', gloss: 'me (emphatic)' }],
      },
    ],
  },
  {
    exactForms: ['κἄν'],
    // Note: NOT safeBare 'καν', because κἀν (unaccented) = καὶ ἐν!
    decompositions: [
      {
        canonicalSurface: 'κἄν',
        underlyingSpan: 'καὶ ἐάν',
        phonologicalRule: 'Crasis with coronis: καί + ἐάν → κἄν ("even if, and if"; α + εα → long α\u0304, no iota subscript; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-', 'and, even'), { surfacePart: '-ἄν', underlyingWord: 'ἐάν', gloss: 'if (+ subjunctive)' }],
        confidence: 0.99,
      },
      {
        canonicalSurface: 'κἄν',
        underlyingSpan: 'καὶ ἄν',
        phonologicalRule: 'Crasis with coronis: καί + ἄν → κἄν ("and [would], even"; α + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-', 'and, even'), { surfacePart: '-ἄν', underlyingWord: 'ἄν', gloss: 'modal particle' }],
        confidence: 0.97,
      },
    ],
  },
  {
    exactForms: ['κἀν'],
    decompositions: [
      {
        canonicalSurface: 'κἀν',
        underlyingSpan: 'καὶ ἐν',
        phonologicalRule: 'Proclitic crasis with coronis: καί + ἐν → κἀν ("and in"; α + ε → long α\u0304, unaccented proclitic distinguishing it from accented κἄν < καὶ ἐάν/ἄν; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀν', underlyingWord: 'ἐν', gloss: 'in (+ dat.)' }],
      },
    ],
  },
  {
    exactForms: ['κᾆτα', 'κἆτα'],
    safeBare: 'κατα_never_bare', // never match bare κατα (preposition κατά!)
    decompositions: [
      {
        canonicalSurface: 'κᾆτα',
        underlyingSpan: 'καὶ εἶτα',
        phonologicalRule: 'Crasis with coronis and iota subscript: καί + εἶτα → κᾆτα (α + ει → ᾳ; iota subscript is written here ONLY because the second word εἶτα contains ι; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ᾆτα', underlyingWord: 'εἶτα', gloss: 'then, next' }],
      },
    ],
  },
  {
    exactForms: ['κἄπειτα'],
    safeBare: 'καπειτα',
    decompositions: [
      {
        canonicalSurface: 'κἄπειτα',
        underlyingSpan: 'καὶ ἔπειτα',
        phonologicalRule: 'Crasis with coronis: καί + ἔπειτα → κἄπειτα (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἄπειτα', underlyingWord: 'ἔπειτα', gloss: 'then, thereupon' }],
      },
    ],
  },
  {
    exactForms: ['κἀπεί'],
    safeBare: 'καπει',
    decompositions: [
      {
        canonicalSurface: 'κἀπεί',
        underlyingSpan: 'καὶ ἐπεί',
        phonologicalRule: 'Crasis with coronis: καί + ἐπεί → κἀπεί (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀπεί', underlyingWord: 'ἐπεί', gloss: 'when, since' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖνος'],
    safeBare: 'κακεινος',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖνος',
        underlyingSpan: 'καὶ ἐκεῖνος',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖνος → κἀκεῖνος (α + ε → long α\u0304; frequent in Attic and Koine/NT; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖνος', underlyingWord: 'ἐκεῖνος', gloss: 'that (one)' }],
      },
    ],
  },
  {
    exactForms: ['κἀκείνη'],
    safeBare: 'κακεινη',
    decompositions: [
      {
        canonicalSurface: 'κἀκείνη',
        underlyingSpan: 'καὶ ἐκείνη',
        phonologicalRule: 'Crasis with coronis: καί + ἐκείνη → κἀκείνη (α + ε → long α\u0304; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκείνη', underlyingWord: 'ἐκείνη', gloss: 'that (fem.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖνο'],
    safeBare: 'κακεινο',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖνο',
        underlyingSpan: 'καὶ ἐκεῖνο',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖνο → κἀκεῖνο (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖνο', underlyingWord: 'ἐκεῖνο', gloss: 'that (neut.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖνον'],
    safeBare: 'κακεινον',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖνον',
        underlyingSpan: 'καὶ ἐκεῖνον',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖνον → κἀκεῖνον (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖνον', underlyingWord: 'ἐκεῖνον', gloss: 'that (masc. acc.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖνοι'],
    safeBare: 'κακεινοι',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖνοι',
        underlyingSpan: 'καὶ ἐκεῖνοι',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖνοι → κἀκεῖνοι (α + ε → long α\u0304; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖνοι', underlyingWord: 'ἐκεῖνοι', gloss: 'those (masc. nom. pl.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖ'],
    safeBare: 'κακει',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖ',
        underlyingSpan: 'καὶ ἐκεῖ',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖ → κἀκεῖ ("and there"; α + ε → long α\u0304; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖ', underlyingWord: 'ἐκεῖ', gloss: 'there' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖθεν'],
    safeBare: 'κακειθεν',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖθεν',
        underlyingSpan: 'καὶ ἐκεῖθεν',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖθεν → κἀκεῖθεν ("and from there"; α + ε → long α\u0304; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖθεν', underlyingWord: 'ἐκεῖθεν', gloss: 'from there' }],
      },
    ],
  },
  {
    exactForms: ['κἀκεῖσε'],
    safeBare: 'κακεισε',
    decompositions: [
      {
        canonicalSurface: 'κἀκεῖσε',
        underlyingSpan: 'καὶ ἐκεῖσε',
        phonologicalRule: 'Crasis with coronis: καί + ἐκεῖσε → κἀκεῖσε ("and thither"; α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκεῖσε', underlyingWord: 'ἐκεῖσε', gloss: 'thither, to that place' }],
      },
    ],
  },
  {
    exactForms: ['κἄστι', 'κἄστιν'],
    safeBare: 'καστι',
    decompositions: [
      {
        canonicalSurface: 'κἄστι(ν)',
        underlyingSpan: 'καὶ ἔστι(ν)',
        phonologicalRule: 'Crasis with coronis: καί + ἔστι(ν) → κἄστι(ν) (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἄστι(ν)', underlyingWord: 'ἔστιν', gloss: 'is, exists' }],
      },
    ],
  },
  {
    exactForms: ['κἀνταῦθα'],
    safeBare: 'κανταυθα',
    decompositions: [
      {
        canonicalSurface: 'κἀνταῦθα',
        underlyingSpan: 'καὶ ἐνταῦθα',
        phonologicalRule: 'Crasis with coronis: καί + ἐνταῦθα → κἀνταῦθα (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀνταῦθα', underlyingWord: 'ἐνταῦθα', gloss: 'here, there, then' }],
      },
    ],
  },
  {
    exactForms: ['κἀντεῦθεν'],
    safeBare: 'καντευθεν',
    decompositions: [
      {
        canonicalSurface: 'κἀντεῦθεν',
        underlyingSpan: 'καὶ ἐντεῦθεν',
        phonologicalRule: 'Crasis with coronis: καί + ἐντεῦθεν → κἀντεῦθεν (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀντεῦθεν', underlyingWord: 'ἐντεῦθεν', gloss: 'thence, from there' }],
      },
    ],
  },
  {
    exactForms: ['κἀνθάδε'],
    safeBare: 'κανθαδε',
    decompositions: [
      {
        canonicalSurface: 'κἀνθάδε',
        underlyingSpan: 'καὶ ἐνθάδε',
        phonologicalRule: 'Crasis with coronis: καί + ἐνθάδε → κἀνθάδε (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀνθάδε', underlyingWord: 'ἐνθάδε', gloss: 'here, hither' }],
      },
    ],
  },
  {
    exactForms: ['κἄτι'],
    decompositions: [
      {
        canonicalSurface: 'κἄτι',
        underlyingSpan: 'καὶ ἔτι',
        phonologicalRule: 'Crasis with coronis: καί + ἔτι → κἄτι (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἄτι', underlyingWord: 'ἔτι', gloss: 'still, yet, besides' }],
      },
    ],
  },
  {
    exactForms: ['κἀπό'],
    decompositions: [
      {
        canonicalSurface: 'κἀπό',
        underlyingSpan: 'καὶ ἀπό',
        phonologicalRule: 'Crasis with coronis: καί + ἀπό → κἀπό (α + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀπό', underlyingWord: 'ἀπό', gloss: 'from, away from (+ gen.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀπί'],
    decompositions: [
      {
        canonicalSurface: 'κἀπί',
        underlyingSpan: 'καὶ ἐπί',
        phonologicalRule: 'Crasis with coronis: καί + ἐπί → κἀπί (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀπί', underlyingWord: 'ἐπί', gloss: 'upon, on, against' }],
      },
    ],
  },
  {
    exactForms: ['κἀκ'],
    decompositions: [
      {
        canonicalSurface: 'κἀκ',
        underlyingSpan: 'καὶ ἐκ',
        phonologicalRule: 'Proclitic crasis with coronis: καί + ἐκ → κἀκ (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀκ', underlyingWord: 'ἐκ', gloss: 'out of (+ gen.)' }],
      },
    ],
  },
  {
    exactForms: ['κἀξ'],
    decompositions: [
      {
        canonicalSurface: 'κἀξ',
        underlyingSpan: 'καὶ ἐξ',
        phonologicalRule: 'Proclitic crasis with coronis: καί + ἐξ → κἀξ (α + ε → long α\u0304 before following vowel; Smyth §68, §136).',
        smythRef: 'Smyth §68, §136',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-ἀξ', underlyingWord: 'ἐξ', gloss: 'out of (+ gen.)' }],
      },
    ],
  },
  {
    exactForms: ['καὐτός'],
    safeBare: 'καυτος',
    decompositions: [
      {
        canonicalSurface: 'καὐτός',
        underlyingSpan: 'καὶ αὐτός',
        phonologicalRule: 'Crasis with coronis: καί + αὐτός → καὐτός (α + αυ → αυ; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-αὐτός', underlyingWord: 'αὐτός', gloss: 'himself, self' }],
      },
    ],
  },
  {
    exactForms: ['καὐτή'],
    safeBare: 'καυτη',
    decompositions: [
      {
        canonicalSurface: 'καὐτή',
        underlyingSpan: 'καὶ αὐτή',
        phonologicalRule: 'Crasis with coronis: καί + αὐτή → καὐτή (α + αυ → αυ; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-αὐτή', underlyingWord: 'αὐτή', gloss: 'herself, self' }],
      },
    ],
  },
  {
    exactForms: ['καὐτό'],
    safeBare: 'καυτο',
    decompositions: [
      {
        canonicalSurface: 'καὐτό',
        underlyingSpan: 'καὶ αὐτό',
        phonologicalRule: 'Crasis with coronis: καί + αὐτό → καὐτό (α + αυ → αυ; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-αὐτό', underlyingWord: 'αὐτό', gloss: 'itself' }],
      },
    ],
  },
  {
    exactForms: ['κοὐ'],
    decompositions: [
      {
        canonicalSurface: 'κοὐ',
        underlyingSpan: 'καὶ οὐ',
        phonologicalRule: 'Proclitic crasis with coronis: καί + οὐ → κοὐ (α + ου → ου, poetic/dramatic; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐ', underlyingWord: 'οὐ', gloss: 'not' }],
      },
    ],
  },
  {
    exactForms: ['κοὐκ'],
    safeBare: 'κουκ',
    decompositions: [
      {
        canonicalSurface: 'κοὐκ',
        underlyingSpan: 'καὶ οὐκ',
        phonologicalRule: 'Proclitic crasis with coronis: καί + οὐκ → κοὐκ (α + ου → ου before smooth breathing; Smyth §68, §137).',
        smythRef: 'Smyth §68, §137',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐκ', underlyingWord: 'οὐκ', gloss: 'not (before smooth breathing)' }],
      },
    ],
  },
  {
    exactForms: ['κοὐχ'],
    safeBare: 'κουχ',
    decompositions: [
      {
        canonicalSurface: 'κοὐχ',
        underlyingSpan: 'καὶ οὐχ',
        phonologicalRule: 'Proclitic crasis with coronis: καί + οὐχ → κοὐχ (α + ου → ου before rough breathing; Smyth §68, §137).',
        smythRef: 'Smyth §68, §137',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐχ', underlyingWord: 'οὐχ', gloss: 'not (before rough breathing)' }],
      },
    ],
  },
  {
    exactForms: ['κοὐδείς'],
    safeBare: 'κουδεις',
    decompositions: [
      {
        canonicalSurface: 'κοὐδείς',
        underlyingSpan: 'καὶ οὐδείς',
        phonologicalRule: 'Crasis with coronis: καί + οὐδείς → κοὐδείς (α + ου → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐδείς', underlyingWord: 'οὐδείς', gloss: 'no one, nobody' }],
      },
    ],
  },
  {
    exactForms: ['κοὐδέν'],
    safeBare: 'κουδεν',
    decompositions: [
      {
        canonicalSurface: 'κοὐδέν',
        underlyingSpan: 'καὶ οὐδέν',
        phonologicalRule: 'Crasis with coronis: καί + οὐδέν → κοὐδέν (α + ου → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐδέν', underlyingWord: 'οὐδέν', gloss: 'nothing' }],
      },
    ],
  },
  {
    exactForms: ['κοὐδέ'],
    safeBare: 'κουδε',
    decompositions: [
      {
        canonicalSurface: 'κοὐδέ',
        underlyingSpan: 'καὶ οὐδέ',
        phonologicalRule: 'Crasis with coronis: καί + οὐδέ → κοὐδέ (α + ου → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὐδέ', underlyingWord: 'οὐδέ', gloss: 'and not, not even' }],
      },
    ],
  },
  {
    exactForms: ['κοὔτε'],
    safeBare: 'κουτε',
    decompositions: [
      {
        canonicalSurface: 'κοὔτε',
        underlyingSpan: 'καὶ οὔτε',
        phonologicalRule: 'Crasis with coronis: καί + οὔτε → κοὔτε (α + ου → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὔτε', underlyingWord: 'οὔτε', gloss: 'and neither, nor' }],
      },
    ],
  },
  {
    exactForms: ['κοὔποτε'],
    safeBare: 'κουποτε',
    decompositions: [
      {
        canonicalSurface: 'κοὔποτε',
        underlyingSpan: 'καὶ οὔποτε',
        phonologicalRule: 'Crasis with coronis: καί + οὔποτε → κοὔποτε (α + ου → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [mkKaiComp('κ-'), { surfacePart: '-οὔποτε', underlyingWord: 'οὔποτε', gloss: 'and never' }],
      },
    ],
  },

  // καί + rough-breathing word (κ aspirates to χ, Smyth §64)
  {
    exactForms: ['χὠ', 'χὤ'],
    decompositions: [
      {
        canonicalSurface: 'χὠ',
        underlyingSpan: 'καὶ ὁ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὁ → χὠ (κ aspirates to χ before the rough breathing of ὁ; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkKaiComp('χ-', 'and (aspirated < κ)'),
          mkArtComp('-ὠ', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
        ],
      },
    ],
  },
  {
    exactForms: ['χἠ', 'χἤ'],
    decompositions: [
      {
        canonicalSurface: 'χἠ',
        underlyingSpan: 'καὶ ἡ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ἡ → χἠ (κ aspirates to χ before rough breathing of ἡ; α + η → η; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkKaiComp('χ-', 'and (aspirated < κ)'),
          mkArtComp('-ἠ', 'ἡ', 'the (fem. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Fem' }),
        ],
      },
    ],
  },
  {
    exactForms: ['χοἰ', 'χοἴ'],
    decompositions: [
      {
        canonicalSurface: 'χοἰ',
        underlyingSpan: 'καὶ οἱ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + οἱ → χοἰ (κ aspirates to χ before rough breathing of οἱ; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkKaiComp('χ-', 'and (aspirated < κ)'),
          mkArtComp('-οἰ', 'οἱ', 'the (masc. nom. pl.)', { case: 'Nom', number: 'Pl', gender: 'Masc' }),
        ],
      },
    ],
  },
  {
    exactForms: ['χὤτι', 'χὠτι'],
    decompositions: [
      {
        canonicalSurface: 'χὤτι',
        underlyingSpan: 'καὶ ὅ τι',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὅ τι → χὤτι (κ → χ before rough breathing of ὅ τι; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤτι', underlyingWord: 'ὅ τι', gloss: 'whatever (neut. sg.)' }],
      },
    ],
  },
  {
    exactForms: ['χὤς'],
    decompositions: [
      {
        canonicalSurface: 'χὤς',
        underlyingSpan: 'καὶ ὡς',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὡς → χὤς (κ → χ before rough breathing of ὡς; α + ω → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤς', underlyingWord: 'ὡς', gloss: 'as, how, that' }],
      },
    ],
  },
  {
    exactForms: ['χὤσπερ'],
    safeBare: 'χωσπερ',
    decompositions: [
      {
        canonicalSurface: 'χὤσπερ',
        underlyingSpan: 'καὶ ὥσπερ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὥσπερ → χὤσπερ (κ → χ; α + ω → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤσπερ', underlyingWord: 'ὥσπερ', gloss: 'just as' }],
      },
    ],
  },
  {
    exactForms: ['χὤστις'],
    safeBare: 'χωστις',
    decompositions: [
      {
        canonicalSurface: 'χὤστις',
        underlyingSpan: 'καὶ ὅστις',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὅστις → χὤστις (κ → χ; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤστις', underlyingWord: 'ὅστις', gloss: 'whoever' }],
      },
    ],
  },
  {
    exactForms: ['χὤπως'],
    safeBare: 'χωπως',
    decompositions: [
      {
        canonicalSurface: 'χὤπως',
        underlyingSpan: 'καὶ ὅπως',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὅπως → χὤπως (κ → χ; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤπως', underlyingWord: 'ὅπως', gloss: 'how, in order that' }],
      },
    ],
  },
  {
    exactForms: ['χὤσα'],
    decompositions: [
      {
        canonicalSurface: 'χὤσα',
        underlyingSpan: 'καὶ ὅσα',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὅσα → χὤσα (κ → χ; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤσα', underlyingWord: 'ὅσα', gloss: 'as many things as' }],
      },
    ],
  },
  {
    exactForms: ['χὤτε'],
    decompositions: [
      {
        canonicalSurface: 'χὤτε',
        underlyingSpan: 'καὶ ὅτε',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὅτε → χὤτε (κ → χ; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὤτε', underlyingWord: 'ὅτε', gloss: 'when' }],
      },
    ],
  },
  {
    exactForms: ['χὑμεῖς', 'χὐμεῖς'],
    safeBare: 'χυμεις',
    decompositions: [
      {
        canonicalSurface: 'χὑμεῖς',
        underlyingSpan: 'καὶ ὑμεῖς',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὑμεῖς → χὑμεῖς (κ → χ before rough breathing of ὑμεῖς; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὑμεῖς', underlyingWord: 'ὑμεῖς', gloss: 'you (pl.)' }],
      },
    ],
  },
  {
    exactForms: ['χὑμῖν', 'χὐμῖν'],
    safeBare: 'χυμιν',
    decompositions: [
      {
        canonicalSurface: 'χὑμῖν',
        underlyingSpan: 'καὶ ὑμῖν',
        phonologicalRule: 'Crasis with rough-breathing aspiration: καί + ὑμῖν → χὑμῖν (κ → χ before rough breathing; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: true,
        components: [mkKaiComp('χ-', 'and (aspirated < κ)'), { surfacePart: '-ὑμῖν', underlyingWord: 'ὑμῖν', gloss: 'to/for you (pl.)' }],
      },
    ],
  },

  // =========================================================================
  // 2. Definite Article + Vowel-Initial Word (Smyth §64, §68)
  // =========================================================================
  {
    exactForms: ['τἀγαθά'],
    safeBare: 'ταγαθα',
    decompositions: [
      {
        canonicalSurface: 'τἀγαθά',
        underlyingSpan: 'τὰ ἀγαθά',
        phonologicalRule: 'Crasis with coronis: τά + ἀγαθά → τἀγαθά (α + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἀγαθά', underlyingWord: 'ἀγαθά', gloss: 'good things' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀγαθόν'],
    safeBare: 'ταγαθον',
    decompositions: [
      {
        canonicalSurface: 'τἀγαθόν',
        underlyingSpan: 'τὸ ἀγαθόν',
        phonologicalRule: 'Crasis with coronis: τό + ἀγαθόν → τἀγαθόν (Attic article crasis ο + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-ἀγαθόν', underlyingWord: 'ἀγαθόν', gloss: 'the good' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀγαθοῦ'],
    safeBare: 'ταγαθου',
    decompositions: [
      {
        canonicalSurface: 'τἀγαθοῦ',
        underlyingSpan: 'τοῦ ἀγαθοῦ',
        phonologicalRule: 'Crasis with coronis: τοῦ + ἀγαθοῦ → τἀγαθοῦ (ου + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of the (masc./neut. gen. sg.)', { case: 'Gen', number: 'Sg' }),
          { surfacePart: '-ἀγαθοῦ', underlyingWord: 'ἀγαθοῦ', gloss: 'good (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀγαθῷ'],
    safeBare: 'ταγαθω',
    decompositions: [
      {
        canonicalSurface: 'τἀγαθῷ',
        underlyingSpan: 'τῷ ἀγαθῷ',
        phonologicalRule: 'Crasis with coronis: τῷ + ἀγαθῷ → τἀγαθῷ (ῳ + α → long α\u0304, no iota subscript; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῷ', 'to/for the (masc./neut. dat. sg.)', { case: 'Dat', number: 'Sg' }),
          { surfacePart: '-ἀγαθῷ', underlyingWord: 'ἀγαθῷ', gloss: 'good (dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἄλλα', 'τἆλλα'],
    safeBare: 'ταλλα',
    decompositions: [
      {
        canonicalSurface: 'τἄλλα',
        underlyingSpan: 'τὰ ἄλλα',
        phonologicalRule: 'Crasis with coronis: τά + ἄλλα → τἄλλα / τἆλλα (α + α → long α\u0304; Smyth §68, §69).',
        smythRef: 'Smyth §68, §69',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἄλλα', underlyingWord: 'ἄλλα', gloss: 'other things, the rest' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὔνομα'],
    safeBare: 'τουνομα',
    decompositions: [
      {
        canonicalSurface: 'τοὔνομα',
        underlyingSpan: 'τὸ ὄνομα',
        phonologicalRule: 'Crasis with coronis: τό + ὄνομα → τοὔνομα (ο + ο → spurious diphthong ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-οὔνομα', underlyingWord: 'ὄνομα', gloss: 'name' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὔργον', 'τοὖργον'],
    safeBare: 'τουργον',
    decompositions: [
      {
        canonicalSurface: 'τοὔργον',
        underlyingSpan: 'τὸ ἔργον',
        phonologicalRule: 'Crasis with coronis: τό + ἔργον → τοὔργον / τοὖργον (ο + ε → spurious diphthong ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-οὔργον', underlyingWord: 'ἔργον', gloss: 'deed, work' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἄργα', 'τἆργα'],
    safeBare: 'ταργα',
    decompositions: [
      {
        canonicalSurface: 'τἄργα',
        underlyingSpan: 'τὰ ἔργα',
        phonologicalRule: 'Crasis with coronis: τά + ἔργα → τἄργα / τἆργα (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἄργα', underlyingWord: 'ἔργα', gloss: 'deeds, works' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὐναντίον'],
    safeBare: 'τουναντιον',
    decompositions: [
      {
        canonicalSurface: 'τοὐναντίον',
        underlyingSpan: 'τὸ ἐναντίον',
        phonologicalRule: 'Crasis with coronis: τό + ἐναντίον → τοὐναντίον (ο + ε → spurious diphthong ου; Smyth §68; BDF §18).',
        smythRef: 'Smyth §68; BDF §18',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-οὐναντίον', underlyingWord: 'ἐναντίον', gloss: 'the opposite, on the contrary' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀναντία'],
    safeBare: 'ταναντια',
    decompositions: [
      {
        canonicalSurface: 'τἀναντία',
        underlyingSpan: 'τὰ ἐναντία',
        phonologicalRule: 'Crasis with coronis: τά + ἐναντία → τἀναντία (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἀναντία', underlyingWord: 'ἐναντία', gloss: 'the opposite things' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀληθές'],
    safeBare: 'ταληθες',
    decompositions: [
      {
        canonicalSurface: 'τἀληθές',
        underlyingSpan: 'τὸ ἀληθές',
        phonologicalRule: 'Crasis with coronis: τό + ἀληθές → τἀληθές (ο + α → long α\u0304 in Attic article crasis; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-ἀληθές', underlyingWord: 'ἀληθές', gloss: 'true, the truth' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀληθῆ'],
    safeBare: 'ταληθη',
    decompositions: [
      {
        canonicalSurface: 'τἀληθῆ',
        underlyingSpan: 'τὰ ἀληθῆ',
        phonologicalRule: 'Crasis with coronis: τά + ἀληθῆ → τἀληθῆ (α + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἀληθῆ', underlyingWord: 'ἀληθῆ', gloss: 'true things, the truth' },
        ],
      },
    ],
  },
  {
    exactForms: ['ἁνήρ', 'ἁνὴρ'],
    // NEVER safeBare 'ανηρ' (would collide with plain ἀνήρ!)
    decompositions: [
      {
        canonicalSurface: 'ἁνήρ',
        underlyingSpan: 'ὁ ἀνήρ',
        phonologicalRule: 'Crasis with rough-breathing absorption: ὁ + ἀνήρ → ἁνήρ (ο + α → long α\u0304; initial rough breathing of ὁ absorbs the coronis; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ἁ-', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-νήρ', underlyingWord: 'ἀνήρ', gloss: 'man, husband' },
        ],
      },
    ],
  },
  {
    exactForms: ['ἅνθρωπος'],
    // NEVER safeBare 'ανθρωπος' (would collide with plain ἄνθρωπος!)
    decompositions: [
      {
        canonicalSurface: 'ἅνθρωπος',
        underlyingSpan: 'ὁ ἄνθρωπος',
        phonologicalRule: 'Crasis with rough-breathing absorption: ὁ + ἄνθρωπος → ἅνθρωπος (ο + α → long α\u0304; rough breathing of ὁ absorbs the coronis; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ἅ-', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-νθρωπος', underlyingWord: 'ἄνθρωπος', gloss: 'human being, person' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀνδρός'],
    safeBare: 'τανδρος',
    decompositions: [
      {
        canonicalSurface: 'τἀνδρός',
        underlyingSpan: 'τοῦ ἀνδρός',
        phonologicalRule: 'Crasis with coronis: τοῦ + ἀνδρός → τἀνδρός (ου + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of the (masc. gen. sg.)', { case: 'Gen', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-ἀνδρός', underlyingWord: 'ἀνδρός', gloss: 'man (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀνδρί'],
    safeBare: 'τανδρι',
    decompositions: [
      {
        canonicalSurface: 'τἀνδρί',
        underlyingSpan: 'τῷ ἀνδρί',
        phonologicalRule: 'Crasis with coronis: τῷ + ἀνδρί → τἀνδρί (ῳ + α → long α\u0304, no iota subscript; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῷ', 'to/for the (masc. dat. sg.)', { case: 'Dat', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-ἀνδρί', underlyingWord: 'ἀνδρί', gloss: 'man (dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀνθρώπου'],
    safeBare: 'τανθρωπου',
    decompositions: [
      {
        canonicalSurface: 'τἀνθρώπου',
        underlyingSpan: 'τοῦ ἀνθρώπου',
        phonologicalRule: 'Crasis with coronis: τοῦ + ἀνθρώπου → τἀνθρώπου (ου + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of the (masc. gen. sg.)', { case: 'Gen', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-ἀνθρώπου', underlyingWord: 'ἀνθρώπου', gloss: 'human being (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀνθρώπῳ'],
    safeBare: 'τανθρωπω',
    decompositions: [
      {
        canonicalSurface: 'τἀνθρώπῳ',
        underlyingSpan: 'τῷ ἀνθρώπῳ',
        phonologicalRule: 'Crasis with coronis: τῷ + ἀνθρώπῳ → τἀνθρώπῳ (ῳ + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῷ', 'to/for the (masc. dat. sg.)', { case: 'Dat', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-ἀνθρώπῳ', underlyingWord: 'ἀνθρώπῳ', gloss: 'human being (dat. sg.)' },
        ],
      },
    ],
  },

  // Article + αὐτός ("the same" — Smyth §68, §328; strict exact diacritics!)
  {
    exactForms: ['αὑτός'],
    // NEVER safeBare 'αυτος' (collides with intensive αὐτός!)
    decompositions: [
      {
        canonicalSurface: 'αὑτός',
        underlyingSpan: 'ὁ αὐτός',
        phonologicalRule: 'Crasis with rough-breathing absorption: ὁ + αὐτός → αὑτός ("the same"; rough breathing of ὁ appears on the second vowel of the diphthong αυ and absorbs the coronis; Smyth §64, §68, §328).',
        smythRef: 'Smyth §64, §68, §328',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ὁ', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
          { surfacePart: 'αὑτός', underlyingWord: 'αὐτός', gloss: 'same (attributive αὐτός)' },
        ],
      },
    ],
  },
  {
    exactForms: ['αὑτή'],
    // NEVER safeBare 'αυτη' (collides with αὐτή / αὕτη!)
    decompositions: [
      {
        canonicalSurface: 'αὑτή',
        underlyingSpan: 'ἡ αὐτή',
        phonologicalRule: 'Crasis with rough-breathing absorption: ἡ + αὐτή → αὑτή ("the same", fem. nom. sg.; rough breathing of ἡ distinguishes it from intensive αὐτή and demonstrative αὕτη; Smyth §64, §68, §328).',
        smythRef: 'Smyth §64, §68, §328',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ἡ', 'ἡ', 'the (fem. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Fem' }),
          { surfacePart: 'αὑτή', underlyingWord: 'αὐτή', gloss: 'same (fem. nom. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτό', 'ταὐτόν'],
    safeBare: 'ταυτον', // ταὐτόν is unambiguous; ταυτο could be typo, keep exact for ταὐτό
    decompositions: [
      {
        canonicalSurface: 'ταὐτό(ν)',
        underlyingSpan: 'τὸ αὐτό',
        phonologicalRule: 'Crasis with coronis: τό + αὐτό → ταὐτό / ταὐτόν ("the same thing"; Attic frequently adds -ν to the neuter crasis ταὐτόν; Smyth §68, §328).',
        smythRef: 'Smyth §68, §328',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. nom./acc. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-αὐτό(ν)', underlyingWord: 'αὐτό', gloss: 'same (neut. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτά'],
    // NEVER safeBare 'ταυτα' (collides with demonstrative ταῦτα!)
    decompositions: [
      {
        canonicalSurface: 'ταὐτά',
        underlyingSpan: 'τὰ αὐτά',
        phonologicalRule: 'Crasis with coronis: τά + αὐτά → ταὐτά ("the same things"; medial coronis on υ and oxytone accent distinguish it from demonstrative ταῦτα; Smyth §68, §328).',
        smythRef: 'Smyth §68, §328',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. nom./acc. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-αὐτά', underlyingWord: 'αὐτά', gloss: 'same (neut. pl.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτοῦ'],
    decompositions: [
      {
        canonicalSurface: 'ταὐτοῦ',
        underlyingSpan: 'τοῦ αὐτοῦ',
        phonologicalRule: 'Crasis with coronis: τοῦ + αὐτοῦ → ταὐτοῦ ("of the same"; Smyth §68, §328).',
        smythRef: 'Smyth §68, §328',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of the (masc./neut. gen. sg.)', { case: 'Gen', number: 'Sg' }),
          { surfacePart: '-αὐτοῦ', underlyingWord: 'αὐτοῦ', gloss: 'same (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτῷ'],
    decompositions: [
      {
        canonicalSurface: 'ταὐτῷ',
        underlyingSpan: 'τῷ αὐτῷ',
        phonologicalRule: 'Crasis with coronis: τῷ + αὐτῷ → ταὐτῷ ("in/to the same"; Smyth §68, §328).',
        smythRef: 'Smyth §68, §328',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῷ', 'to/for the (masc./neut. dat. sg.)', { case: 'Dat', number: 'Sg' }),
          { surfacePart: '-αὐτῷ', underlyingWord: 'αὐτῷ', gloss: 'same (dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτῇ'],
    // NEVER safeBare 'ταυτη' (collides with demonstrative ταύτῃ!)
    decompositions: [
      {
        canonicalSurface: 'ταὐτῇ',
        underlyingSpan: 'τῇ αὐτῇ',
        phonologicalRule: 'Crasis with coronis: τῇ + αὐτῇ → ταὐτῇ ("to/in the same", fem. dat. sg.; medial coronis and perispomenon distinguish it from demonstrative ταύτῃ; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῇ', 'to/for the (fem. dat. sg.)', { case: 'Dat', number: 'Sg', gender: 'Fem' }),
          { surfacePart: '-αὐτῇ', underlyingWord: 'αὐτῇ', gloss: 'same (fem. dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ταὐτῆς'],
    decompositions: [
      {
        canonicalSurface: 'ταὐτῆς',
        underlyingSpan: 'τῆς αὐτῆς',
        phonologicalRule: 'Crasis with coronis: τῆς + αὐτῆς → ταὐτῆς ("of the same", fem. gen. sg.; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῆς', 'of the (fem. gen. sg.)', { case: 'Gen', number: 'Sg', gender: 'Fem' }),
          { surfacePart: '-αὐτῆς', underlyingWord: 'αὐτῆς', gloss: 'same (fem. gen. sg.)' },
        ],
      },
    ],
  },

  // Article + ἕτερος (ἅτερος / θάτερον — Attic α-vocalism + rough breathing, Smyth §64, §68)
  {
    exactForms: ['ἅτερος'],
    safeBare: 'ατερος',
    decompositions: [
      {
        canonicalSurface: 'ἅτερος',
        underlyingSpan: 'ὁ ἕτερος',
        phonologicalRule: 'Crasis with rough-breathing absorption: ὁ + ἕτερος → ἅτερος (archaic Attic/Doric α-stem *ἅτερος + rough breathing absorbs coronis; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ὁ', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
          { surfacePart: 'ἕτερος', underlyingWord: 'ἕτερος', gloss: 'other (of two)' },
        ],
      },
    ],
  },
  {
    exactForms: ['θάτερον', 'θἄτερον'],
    safeBare: 'θατερον',
    decompositions: [
      {
        canonicalSurface: 'θάτερον',
        underlyingSpan: 'τὸ ἕτερον',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τό + ἕτερον → θάτερον (τ aspirates to θ before rough breathing of ἕτερον; Attic α-vocalism; coronis conventionally omitted; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'omitted-by-convention',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τό', 'the (neut. sg., aspirated < τ)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-άτερον', underlyingWord: 'ἕτερον', gloss: 'other (of two, neut. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['θατέρου', 'θἀτέρου'],
    safeBare: 'θατερου',
    decompositions: [
      {
        canonicalSurface: 'θατέρου',
        underlyingSpan: 'τοῦ ἑτέρου',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τοῦ + ἑτέρου → θατέρου (τ → θ before rough breathing of ἑτέρου; Attic α-vocalism; coronis conventionally omitted; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'omitted-by-convention',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τοῦ', 'of the (masc./neut. gen. sg., aspirated < τ)', { case: 'Gen', number: 'Sg' }),
          { surfacePart: '-ατέρου', underlyingWord: 'ἑτέρου', gloss: 'other (of two, gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['θατέρῳ', 'θἀτέρῳ'],
    safeBare: 'θατερω',
    decompositions: [
      {
        canonicalSurface: 'θατέρῳ',
        underlyingSpan: 'τῷ ἑτέρῳ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τῷ + ἑτέρῳ → θατέρῳ (τ → θ; coronis conventionally omitted; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'omitted-by-convention',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τῷ', 'to/for the (masc./neut. dat. sg., aspirated < τ)', { case: 'Dat', number: 'Sg' }),
          { surfacePart: '-ατέρῳ', underlyingWord: 'ἑτέρῳ', gloss: 'other (of two, dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['θατέρα', 'θἀτέρα', 'θατέρᾳ'],
    safeBare: 'θατερα',
    decompositions: [
      {
        canonicalSurface: 'θατέρα',
        underlyingSpan: 'τὰ ἕτερα',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τά + ἕτερα → θατέρα (neut. pl., τ → θ before rough breathing; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'omitted-by-convention',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τά', 'the (neut. pl., aspirated < τ)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ατέρα', underlyingWord: 'ἕτερα', gloss: 'other things (of two)' },
        ],
        confidence: 0.98,
      },
      {
        canonicalSurface: 'θατέρα',
        underlyingSpan: 'ἡ ἑτέρα',
        phonologicalRule: 'Crasis with rough-breathing aspiration (analogical θ- from θάτερον): ἡ + ἑτέρα → θατέρα (fem. nom. sg.; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'omitted-by-convention',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'ἡ', 'the (fem. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Fem' }),
          { surfacePart: '-ατέρα', underlyingWord: 'ἑτέρα', gloss: 'other (of two, fem. sg.)' },
        ],
        confidence: 0.95,
      },
    ],
  },
  {
    exactForms: ['θὤπλα', 'θὦπλα'],
    safeBare: 'θωπλα',
    decompositions: [
      {
        canonicalSurface: 'θὤπλα',
        underlyingSpan: 'τὰ ὅπλα',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τά + ὅπλα → θὤπλα (τ aspirates to θ before rough breathing of ὅπλα; α + ο → ω; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τά', 'the (neut. pl., aspirated < τ)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ὤπλα', underlyingWord: 'ὅπλα', gloss: 'arms, weapons' },
        ],
      },
    ],
  },
  {
    exactForms: ['θοἰμάτιον', 'θοἱμάτιον'],
    safeBare: 'θοιματιον',
    decompositions: [
      {
        canonicalSurface: 'θοἰμάτιον',
        underlyingSpan: 'τὸ ἱμάτιον',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τό + ἱμάτιον → θοἰμάτιον (τ → θ before rough breathing of ἱμάτιον; ο + ι → οι; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τό', 'the (neut. sg., aspirated < τ)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-οἰμάτιον', underlyingWord: 'ἱμάτιον', gloss: 'cloak, outer garment' },
        ],
      },
    ],
  },
  {
    exactForms: ['θἠμέρᾳ', 'θἡμέρᾳ'],
    safeBare: 'θημερα',
    decompositions: [
      {
        canonicalSurface: 'θἠμέρᾳ',
        underlyingSpan: 'τῇ ἡμέρᾳ',
        phonologicalRule: 'Crasis with rough-breathing aspiration: τῇ + ἡμέρᾳ → θἠμέρᾳ (τ → θ before rough breathing of ἡμέρᾳ; ῃ + η → η; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: true,
        components: [
          mkArtComp('θ-', 'τῇ', 'to/on the (fem. dat. sg., aspirated < τ)', { case: 'Dat', number: 'Sg', gender: 'Fem' }),
          { surfacePart: '-ἠμέρᾳ', underlyingWord: 'ἡμέρᾳ', gloss: 'day (dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὐμόν'],
    safeBare: 'τουμον',
    decompositions: [
      {
        canonicalSurface: 'τοὐμόν',
        underlyingSpan: 'τὸ ἐμόν',
        phonologicalRule: 'Crasis with coronis: τό + ἐμόν → τοὐμόν (ο + ε → spurious diphthong ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τό', 'the (neut. sg.)', { number: 'Sg', gender: 'Neut' }),
          { surfacePart: '-οὐμόν', underlyingWord: 'ἐμόν', gloss: 'my, mine (neut. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὐμοῦ'],
    safeBare: 'τουμου',
    decompositions: [
      {
        canonicalSurface: 'τοὐμοῦ',
        underlyingSpan: 'τοῦ ἐμοῦ',
        phonologicalRule: 'Crasis with coronis: τοῦ + ἐμοῦ → τοὐμοῦ (ου + ε → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of the (masc./neut. gen. sg.)', { case: 'Gen', number: 'Sg' }),
          { surfacePart: '-οὐμοῦ', underlyingWord: 'ἐμοῦ', gloss: 'my, mine (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὐμῷ'],
    safeBare: 'τουμω',
    decompositions: [
      {
        canonicalSurface: 'τοὐμῷ',
        underlyingSpan: 'τῷ ἐμῷ',
        phonologicalRule: 'Crasis with coronis: τῷ + ἐμῷ → τοὐμῷ (analogical ου from τοὐμόν; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τῷ', 'to/for the (masc./neut. dat. sg.)', { case: 'Dat', number: 'Sg' }),
          { surfacePart: '-οὐμῷ', underlyingWord: 'ἐμῷ', gloss: 'my, mine (dat. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀμά'],
    safeBare: 'ταμα',
    decompositions: [
      {
        canonicalSurface: 'τἀμά',
        underlyingSpan: 'τὰ ἐμά',
        phonologicalRule: 'Crasis with coronis: τά + ἐμά → τἀμά (α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἀμά', underlyingWord: 'ἐμά', gloss: 'my things (neut. pl.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['οὑμός'],
    decompositions: [
      {
        canonicalSurface: 'οὑμός',
        underlyingSpan: 'ὁ ἐμός',
        phonologicalRule: 'Crasis with rough-breathing absorption: ὁ + ἐμός → οὑμός (ο + ε → spurious diphthong ου; rough breathing of ὁ absorbs coronis; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('ὁ', 'ὁ', 'the (masc. nom. sg.)', { case: 'Nom', number: 'Sg', gender: 'Masc' }),
          { surfacePart: '-ὑμός', underlyingWord: 'ἐμός', gloss: 'my, mine (masc. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἀν'],
    decompositions: [
      {
        canonicalSurface: 'τἀν',
        underlyingSpan: 'τὰ ἐν',
        phonologicalRule: 'Proclitic crasis with coronis: τά + ἐν → τἀν ("the things in"; α + ε → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τά', 'the (neut. pl.)', { number: 'Pl', gender: 'Neut' }),
          { surfacePart: '-ἀν', underlyingWord: 'ἐν', gloss: 'in (+ dat.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τὠφθαλμώ'],
    safeBare: 'τωφθαλμω',
    decompositions: [
      {
        canonicalSurface: 'τὠφθαλμώ',
        underlyingSpan: 'τὼ ὀφθαλμώ',
        phonologicalRule: 'Crasis with coronis: τώ + ὀφθαλμώ → τὠφθαλμώ (dual article + dual noun; ω + ο → ω; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τώ', 'the (masc. dual)', { number: 'Du', gender: 'Masc' }),
          { surfacePart: '-ὠφθαλμώ', underlyingWord: 'ὀφθαλμώ', gloss: 'two eyes (dual)' },
        ],
      },
    ],
  },

  // =========================================================================
  // 3. Vocative ὦ, Personal ἐγώ, Particles τοι/μέντοι, Relative/Preposition
  // =========================================================================
  {
    exactForms: ['ὤνθρωπε'],
    safeBare: 'ωνθρωπε',
    decompositions: [
      {
        canonicalSurface: 'ὤνθρωπε',
        underlyingSpan: 'ὦ ἄνθρωπε',
        phonologicalRule: 'Crasis with coronis: ὦ + ἄνθρωπε → ὤνθρωπε (ω + α → ω; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ὤ-', underlyingWord: 'ὦ', gloss: 'O (vocative)' },
          { surfacePart: '-νθρωπε', underlyingWord: 'ἄνθρωπε', gloss: 'human being (voc. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ὦγαθέ'],
    safeBare: 'ωγαθε',
    decompositions: [
      {
        canonicalSurface: 'ὦγαθέ',
        underlyingSpan: 'ὦ ἀγαθέ',
        phonologicalRule: 'Crasis with coronis: ὦ + ἀγαθέ → ὦγαθέ ("my good friend"; ω + α → ω; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ὦ-', underlyingWord: 'ὦ', gloss: 'O (vocative)' },
          { surfacePart: '-γαθέ', underlyingWord: 'ἀγαθέ', gloss: 'good (voc. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ὦναξ'],
    safeBare: 'ωναξ',
    decompositions: [
      {
        canonicalSurface: 'ὦναξ',
        underlyingSpan: 'ὦ ἄναξ',
        phonologicalRule: 'Crasis with coronis: ὦ + ἄναξ → ὦναξ ("O lord"; ω + α → ω; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ὦ-', underlyingWord: 'ὦ', gloss: 'O (vocative)' },
          { surfacePart: '-ναξ', underlyingWord: 'ἄναξ', gloss: 'lord, king (voc. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ὦνερ'],
    safeBare: 'ωνερ',
    decompositions: [
      {
        canonicalSurface: 'ὦνερ',
        underlyingSpan: 'ὦ ἄνερ',
        phonologicalRule: 'Crasis with coronis: ὦ + ἄνερ → ὦνερ ("O man/husband"; ω + α → ω; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ὦ-', underlyingWord: 'ὦ', gloss: 'O (vocative)' },
          { surfacePart: '-νερ', underlyingWord: 'ἄνερ', gloss: 'man, husband (voc. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['ἐγᾦδα'],
    safeBare: 'εγωδα',
    decompositions: [
      {
        canonicalSurface: 'ἐγᾦδα',
        underlyingSpan: 'ἐγὼ οἶδα',
        phonologicalRule: 'Crasis with coronis and iota subscript: ἐγώ + οἶδα → ἐγᾦδα (ω + οι → ῳ, iota subscript preserved from οἶδα; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ἐγ-', underlyingWord: 'ἐγώ', gloss: 'I' },
          { surfacePart: '-ᾦδα', underlyingWord: 'οἶδα', gloss: 'I know' },
        ],
      },
    ],
  },
  {
    exactForms: ['ἐγᾦμαι'],
    safeBare: 'εγωμαι',
    decompositions: [
      {
        canonicalSurface: 'ἐγᾦμαι',
        underlyingSpan: 'ἐγὼ οἶμαι',
        phonologicalRule: 'Crasis with coronis and iota subscript: ἐγώ + οἶμαι → ἐγᾦμαι (ω + οι → ῳ, iota subscript preserved from οἶμαι; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'ἐγ-', underlyingWord: 'ἐγώ', gloss: 'I' },
          { surfacePart: '-ᾦμαι', underlyingWord: 'οἶμαι', gloss: 'I think, suppose' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἄν', 'τἂν'],
    decompositions: [
      {
        canonicalSurface: 'τἄν',
        underlyingSpan: 'τοι ἄν',
        phonologicalRule: 'Crasis with coronis: τοι + ἄν → τἄν ("truly [would]"; οι + α → long α\u0304, no iota subscript; Smyth §65, §68).',
        smythRef: 'Smyth §65, §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'τ-', underlyingWord: 'τοι', gloss: 'truly, surely (enclitic particle)' },
          { surfacePart: '-ἄν', underlyingWord: 'ἄν', gloss: 'modal particle' },
        ],
      },
    ],
  },
  {
    exactForms: ['τἆρα', 'τἄρα'],
    decompositions: [
      {
        canonicalSurface: 'τἆρα',
        underlyingSpan: 'τοι ἄρα',
        phonologicalRule: 'Crasis with coronis: τοι + ἄρα → τἆρα (οι + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'τ-', underlyingWord: 'τοι', gloss: 'truly, surely' },
          { surfacePart: '-ἆρα', underlyingWord: 'ἄρα', gloss: 'then, therefore' },
        ],
      },
    ],
  },
  {
    exactForms: ['μέντἄν', 'μεντἄν'],
    safeBare: 'μενταν',
    decompositions: [
      {
        canonicalSurface: 'μέντἄν',
        underlyingSpan: 'μέντοι ἄν',
        phonologicalRule: 'Crasis with coronis: μέντοι + ἄν → μέντἄν (οι + α → long α\u0304; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'μέντ-', underlyingWord: 'μέντοι', gloss: 'however, indeed' },
          { surfacePart: '-ἄν', underlyingWord: 'ἄν', gloss: 'modal particle' },
        ],
      },
    ],
  },
  {
    exactForms: ['προὔργου'],
    safeBare: 'προυργου',
    decompositions: [
      {
        canonicalSurface: 'προὔργου',
        underlyingSpan: 'πρὸ ἔργου',
        phonologicalRule: 'Crasis with coronis: πρό + ἔργου → προὔργου ("of service, profitable"; ο + ε → spurious diphthong ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'πρ-', underlyingWord: 'πρό', gloss: 'before, in front of (+ gen.)' },
          { surfacePart: '-οὔργου', underlyingWord: 'ἔργου', gloss: 'work, deed (gen. sg.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['οὕνεκα'],
    safeBare: 'ουνεκα',
    decompositions: [
      {
        canonicalSurface: 'οὕνεκα',
        underlyingSpan: 'οὗ ἕνεκα',
        phonologicalRule: 'Crasis with rough-breathing absorption: οὗ + ἕνεκα → οὕνεκα ("wherefore, because"; ου + ε → ου; Smyth §64, §68).',
        smythRef: 'Smyth §64, §68',
        coronisStatus: 'absorbed-by-rough-breathing',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'οὕ-', underlyingWord: 'οὗ', gloss: 'of which (rel. pron. gen. sg.)', preferredFeatures: { case: 'Gen', number: 'Sg' } },
          { surfacePart: '-νεκα', underlyingWord: 'ἕνεκα', gloss: 'on account of, for the sake of (+ gen.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['τοὔνεκα'],
    safeBare: 'τουνεκα',
    decompositions: [
      {
        canonicalSurface: 'τοὔνεκα',
        underlyingSpan: 'τοῦ ἕνεκα',
        phonologicalRule: 'Crasis with coronis: τοῦ + ἕνεκα → τοὔνεκα ("therefore, on that account"; ου + ε → ου; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          mkArtComp('τ-', 'τοῦ', 'of that (demonstrative/article gen. sg.)', { case: 'Gen', number: 'Sg' }),
          { surfacePart: '-οὔνεκα', underlyingWord: 'ἕνεκα', gloss: 'on account of (+ gen.)' },
        ],
      },
    ],
  },
  {
    exactForms: ['μἠγώ'],
    decompositions: [
      {
        canonicalSurface: 'μἠγώ',
        underlyingSpan: 'μὴ ἐγώ',
        phonologicalRule: 'Crasis with coronis: μή + ἐγώ → μἠγώ (η + ε → η; poetic/dramatic; Smyth §68).',
        smythRef: 'Smyth §68',
        coronisStatus: 'coronis-present',
        roughBreathingAspiration: false,
        components: [
          { surfacePart: 'μ-', underlyingWord: 'μή', gloss: 'not (modal negative)' },
          { surfacePart: '-ἠγώ', underlyingWord: 'ἐγώ', gloss: 'I' },
        ],
      },
    ],
  },
];

// =========================================================================
// Helpers: Build Constituent Candidates & Filter Article Agreement
// =========================================================================

function filterCandidatesByFeatures(
  candidates: LemmatizationCandidate[],
  preferred?: Partial<InflectedFormCell['features']>,
): LemmatizationCandidate[] {
  if (!preferred || candidates.length === 0) return candidates;
  const filtered: LemmatizationCandidate[] = [];
  for (const c of candidates) {
    const matchingParses = c.parses.filter((p) => {
      if (preferred.case && p.features.case && p.features.case !== preferred.case) return false;
      if (preferred.number && p.features.number && p.features.number !== preferred.number) return false;
      if (preferred.gender && p.features.gender && p.features.gender !== preferred.gender) return false;
      return true;
    });
    if (matchingParses.length > 0) {
      filtered.push({ ...c, parses: matchingParses });
    }
  }
  return filtered.length > 0 ? filtered : candidates;
}

function hydrateConstituents(
  specs: CuratedCrasisComponentSpec[],
  dialectMode: DialectMode,
  lemmatizeWord: SingleWordLemmatizerFn,
): CrasisConstituent[] {
  return specs.map((spec, idx) => {
    const lem = lemmatizeWord(spec.underlyingWord, dialectMode);
    const candidates = filterCandidatesByFeatures(lem.candidates, spec.preferredFeatures);
    const gloss = spec.gloss || candidates[0]?.gloss || '';
    return {
      index: idx,
      surfacePart: spec.surfacePart,
      underlyingWord: spec.underlyingWord,
      gloss,
      candidates,
    };
  });
}

// =========================================================================
// Tier 2: Productive Medial-Coronis Crasis Decomposer (Smyth §§62–68)
// =========================================================================

interface Cluster {
  base: string;
  marks: string;
  raw: string;
}

function splitClusters(str: string): Cluster[] {
  const nfd = str.normalize('NFD');
  const clusters: Cluster[] = [];
  for (const ch of nfd) {
    if (/[\u0300-\u036f\u0342\u0345]/.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
      clusters[clusters.length - 1].raw += ch;
    } else {
      clusters.push({ base: ch, marks: '', raw: ch });
    }
  }
  return clusters;
}

const VOWELS = new Set(['α', 'ε', 'η', 'ι', 'ο', 'υ', 'ω']);
const DIPHTHONG_PAIRS = new Set(['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ου', 'ηυ']);

interface MedialCoronisSplit {
  prefixConsonant: string;
  nucleusBase: string;
  nucleusHasIotaSub: boolean;
  nucleusTone: string;
  tail: string;
  hasMedialRoughBreathing: boolean;
}

/**
 * Detect a medial coronis (combining smooth breathing U+0313 on a vowel after an initial
 * consonant onset, e.g., κἀνθρώπους, τἀρχαῖον, τοὐλευθέρου, καὐτῷ, θὤπλα) OR a medial
 * rough breathing (U+0314 after aspirated χ/θ, e.g., θἡμέρας, χὑμῶν, χὑπό, θοἱμάτιον).
 */
function parseMedialCoronis(citation: string): MedialCoronisSplit | null {
  const clusters = splitClusters(citation);
  if (clusters.length < 3) return null;

  let coronisIdx = -1;
  let hasMedialRoughBreathing = false;
  for (let i = 1; i < clusters.length; i++) {
    if (!VOWELS.has(clusters[i].base.toLowerCase())) continue;
    if (clusters[i].marks.includes(COMBINING_SMOOTH)) {
      coronisIdx = i;
      hasMedialRoughBreathing = false;
      break;
    }
    if (clusters[i].marks.includes(COMBINING_ROUGH)) {
      coronisIdx = i;
      hasMedialRoughBreathing = true;
      break;
    }
  }
  if (coronisIdx < 1) return null;

  // Check whether the breathing/coronis sits on the second vowel of a diphthong (e.g., τ-α-ὐ-τῷ, θ-ο-ἱ-μάτιον)
  let nucleusStart = coronisIdx;
  let nucleusBase = clusters[coronisIdx].base.toLowerCase();
  if (coronisIdx >= 2) {
    const prevBase = clusters[coronisIdx - 1].base.toLowerCase();
    if (
      VOWELS.has(prevBase) &&
      !clusters[coronisIdx - 1].marks &&
      DIPHTHONG_PAIRS.has(prevBase + nucleusBase)
    ) {
      nucleusStart = coronisIdx - 1;
      nucleusBase = prevBase + nucleusBase;
    }
  }

  const prefixConsonant = clusters
    .slice(0, nucleusStart)
    .map((c) => c.base.toLowerCase())
    .join('');

  if (!prefixConsonant || [...prefixConsonant].some((ch) => VOWELS.has(ch))) {
    // Only handle consonant-onset prefixes (κ, χ, τ, θ, πρ) in productive decomposer
    return null;
  }

  // Medial rough breathing is only valid after aspirated χ or θ
  if (hasMedialRoughBreathing && prefixConsonant !== 'χ' && prefixConsonant !== 'θ') {
    return null;
  }

  const marks = clusters[coronisIdx].marks;
  const nucleusHasIotaSub = marks.includes(COMBINING_IOTA_SUB);
  const nucleusTone = marks.includes(COMBINING_CIRCUMFLEX)
    ? COMBINING_CIRCUMFLEX
    : marks.includes(COMBINING_ACUTE)
      ? COMBINING_ACUTE
      : marks.includes(COMBINING_GRAVE)
        ? COMBINING_ACUTE
        : '';

  const tail = clusters
    .slice(coronisIdx + 1)
    .map((c) => c.raw)
    .join('')
    .normalize('NFC');

  if (!tail) return null;

  return {
    prefixConsonant,
    nucleusBase,
    nucleusHasIotaSub,
    nucleusTone,
    tail,
    hasMedialRoughBreathing,
  };
}

function buildRestoredSecondWord(initialVowel: string, breathing: string, tone: string, tail: string): string {
  // Place breathing (and tone if nucleus carried tone, except circumflex on a short restored vowel becomes acute)
  const effectiveTone =
    tone === COMBINING_CIRCUMFLEX && (initialVowel === 'ε' || initialVowel === 'ο' || initialVowel === 'α')
      ? COMBINING_ACUTE
      : tone;

  if (initialVowel.length === 2) {
    return (initialVowel[0] + initialVowel[1] + breathing + effectiveTone + tail).normalize('NFC');
  }
  return (initialVowel + breathing + effectiveTone + tail).normalize('NFC');
}

interface ArticleMatch {
  articleForm: string;
  gloss: string;
  features: Partial<InflectedFormCell['features']>;
}

/**
 * Given a definite-article crasis consonant (τ or θ), contracted nucleus, and lemmatized
 * second word candidates, infer the agreeing definite article form(s) (Smyth §68).
 */
function inferAgreeingArticle(
  nucleusBase: string,
  secondWordCandidates: LemmatizationCandidate[],
): ArticleMatch | null {
  // Collect nominal/adjectival/pronominal case-number-gender parses from top curated candidate
  const parses = secondWordCandidates
    .filter((c) => c.partOfSpeech === 'noun' || c.partOfSpeech === 'adjective' || c.partOfSpeech === 'pronoun' || c.partOfSpeech === 'participle')
    .flatMap((c) => c.parses);

  const allowedByNucleus: Record<string, string[]> = {
    α: ['τά', 'τό', 'τοῦ', 'τῷ', 'τῇ', 'τῆς', 'τῶν'],
    ου: ['τό', 'τοῦ', 'τῷ'],
    αυ: ['τό', 'τοῦ', 'τῷ', 'τά', 'τῇ', 'τῆς', 'τοῖς', 'τῶν'],
    ω: ['τό', 'τά', 'τοῦ', 'τῷ', 'τώ'],
    η: ['τῇ', 'τῆς', 'τά', 'τό'],
    οι: ['τό', 'τοῦ', 'τῷ'],
  };
  const allowed = new Set(allowedByNucleus[nucleusBase] ?? ['τό', 'τοῦ', 'τῷ', 'τά', 'τῇ', 'τῆς']);

  const mapParseToArticle = (f: InflectedFormCell['features']): ArticleMatch | null => {
    const { case: kase, number: num, gender: gen } = f;
    if (!kase || !num) return null;
    if (num === 'Sg') {
      if (kase === 'Gen') {
        if (gen === 'Fem') return { articleForm: 'τῆς', gloss: 'of the (fem. gen. sg.)', features: { case: 'Gen', number: 'Sg', gender: 'Fem' } };
        return { articleForm: 'τοῦ', gloss: 'of the (masc./neut. gen. sg.)', features: { case: 'Gen', number: 'Sg', gender: gen } };
      }
      if (kase === 'Dat') {
        if (gen === 'Fem') return { articleForm: 'τῇ', gloss: 'to/for the (fem. dat. sg.)', features: { case: 'Dat', number: 'Sg', gender: 'Fem' } };
        return { articleForm: 'τῷ', gloss: 'to/for the (masc./neut. dat. sg.)', features: { case: 'Dat', number: 'Sg', gender: gen } };
      }
      if ((kase === 'Nom' || kase === 'Acc') && gen === 'Neut') {
        return { articleForm: 'τό', gloss: 'the (neut. sg.)', features: { case: kase, number: 'Sg', gender: 'Neut' } };
      }
    } else if (num === 'Pl') {
      if ((kase === 'Nom' || kase === 'Acc') && gen === 'Neut') {
        return { articleForm: 'τά', gloss: 'the (neut. pl.)', features: { case: kase, number: 'Pl', gender: 'Neut' } };
      }
      if (kase === 'Gen') {
        return { articleForm: 'τῶν', gloss: 'of the (gen. pl.)', features: { case: 'Gen', number: 'Pl' } };
      }
      if (kase === 'Dat' && gen !== 'Fem') {
        return { articleForm: 'τοῖς', gloss: 'to/for the (dat. pl.)', features: { case: 'Dat', number: 'Pl' } };
      }
    } else if (num === 'Du') {
      if (kase === 'Nom' || kase === 'Acc') {
        return { articleForm: 'τώ', gloss: 'the (dual)', features: { number: 'Du' } };
      }
    }
    return null;
  };

  for (const p of parses) {
    const m = mapParseToArticle(p.features);
    if (m && allowed.has(m.articleForm)) {
      return m;
    }
  }

  // Fallback by nucleus when second word is an adverb/preposition (e.g., τἀν, τοὐπίσω)
  if (nucleusBase === 'ου') return { articleForm: 'τό', gloss: 'the (neut. sg.)', features: { number: 'Sg', gender: 'Neut' } };
  if (nucleusBase === 'α') return { articleForm: 'τά', gloss: 'the (neut. pl.)', features: { number: 'Pl', gender: 'Neut' } };
  if (nucleusBase === 'η') return { articleForm: 'τῇ', gloss: 'to/for the (fem. dat. sg.)', features: { case: 'Dat', number: 'Sg', gender: 'Fem' } };
  return null;
}

function tryProductiveCrasis(
  citationSurface: string,
  dialectMode: DialectMode,
  lemmatizeWord: SingleWordLemmatizerFn,
): CrasisAnalysis[] {
  const split = parseMedialCoronis(citationSurface);
  if (!split) return [];

  const { prefixConsonant, nucleusBase, nucleusHasIotaSub, nucleusTone, tail } = split;
  const isRoughPrefix = prefixConsonant === 'χ' || prefixConsonant === 'θ';
  const breathing = isRoughPrefix ? COMBINING_ROUGH : COMBINING_SMOOTH;

  interface Hypothesis {
    firstKind: 'kai' | 'article' | 'pro';
    firstLabel: string;
    secondInitials: string[];
    ruleTemplate: (firstWord: string, secondWord: string, v2: string) => string;
    smythRef: string;
  }

  const hypotheses: Hypothesis[] = [];

  if (prefixConsonant === 'κ' || prefixConsonant === 'χ') {
    const vMap: Record<string, string[]> = nucleusHasIotaSub
      ? {
          α: ['ει', 'αι'],
          ω: ['οι'],
          η: ['ει', 'ῃ'],
        }
      : {
          α: ['α', 'ε'],
          αυ: ['αυ'],
          ου: ['ου'],
          ω: ['ο', 'ω'],
          η: ['η', 'ε'],
          οι: ['οι'],
          αι: ['αι'],
          υ: ['υ'],
        };
    const initials = vMap[nucleusBase];
    if (initials) {
      hypotheses.push({
        firstKind: 'kai',
        firstLabel: 'καί',
        secondInitials: initials,
        ruleTemplate: (_f, secondWord, v2) =>
          isRoughPrefix
            ? `Productive crasis with rough-breathing aspiration: καί + ${secondWord} → ${citationSurface} (κ aspirates to χ before rough breathing; α + ${v2} → ${nucleusBase}${nucleusHasIotaSub ? ' with ι-subscript' : ''}; Smyth §64, §68).`
            : `Productive crasis with coronis: καί + ${secondWord} → ${citationSurface} (α + ${v2} → ${nucleusBase}${nucleusHasIotaSub ? ' with ι-subscript' : ''}; ι of καί lost before contraction; Smyth §62, §68).`,
        smythRef: isRoughPrefix ? 'Smyth §64, §68' : 'Smyth §62, §68',
      });
    }
  } else if (prefixConsonant === 'τ' || prefixConsonant === 'θ') {
    const vMap: Record<string, string[]> = {
      α: ['α', 'ε'],
      ου: ['ε', 'ο', 'ου'],
      αυ: ['αυ'],
      ω: ['ο', 'ω'],
      η: ['η', 'ε'],
      οι: ['ι', 'οι'],
    };
    const initials = vMap[nucleusBase];
    if (initials) {
      hypotheses.push({
        firstKind: 'article',
        firstLabel: 'article',
        secondInitials: initials,
        ruleTemplate: (firstWord, secondWord, v2) =>
          isRoughPrefix
            ? `Productive article crasis with rough-breathing aspiration: ${firstWord} + ${secondWord} → ${citationSurface} (τ aspirates to θ before rough breathing of ${secondWord}; contraction with initial ${v2}- → ${nucleusBase}; Smyth §64, §68).`
            : `Productive article crasis with coronis: ${firstWord} + ${secondWord} → ${citationSurface} (article final vowel + initial ${v2}- → ${nucleusBase}; Smyth §68).`,
        smythRef: isRoughPrefix ? 'Smyth §64, §68' : 'Smyth §68',
      });
    }
  } else if (prefixConsonant === 'πρ' && nucleusBase === 'ου') {
    hypotheses.push({
      firstKind: 'pro',
      firstLabel: 'πρό',
      secondInitials: ['ε', 'ο'],
      ruleTemplate: (_f, secondWord, v2) =>
        `Productive crasis with coronis: πρό + ${secondWord} → ${citationSurface} (ο + ${v2} → spurious diphthong ου; Smyth §68).`,
      smythRef: 'Smyth §68',
    });
  }

  const results: CrasisAnalysis[] = [];
  const seenUnderlying = new Set<string>();

  for (const hyp of hypotheses) {
    for (const v2 of hyp.secondInitials) {
      const candidateSecondWord = buildRestoredSecondWord(v2, breathing, nucleusTone, tail);
      const lem2 = lemmatizeWord(candidateSecondWord, dialectMode);

      // Require a genuine lexical match (curated-lexicon or high-confidence rule match, not low-confidence guesses)
      const curatedOrStrong = lem2.candidates.filter(
        (c) => c.provenance === 'curated-lexicon' || c.confidence >= 0.8,
      );
      if (curatedOrStrong.length === 0) continue;

      // Verify breathing compatibility with the actual matched lemma/form when possible
      const matchedHead = curatedOrStrong[0].lemma.headword;
      const headNfd = matchedHead.normalize('NFD');
      const headStartsRough = headNfd.length > 0 && headNfd.slice(0, 4).includes(COMBINING_ROUGH);
      const headStartsSmooth = headNfd.length > 0 && headNfd.slice(0, 4).includes(COMBINING_SMOOTH);
      if (isRoughPrefix && headStartsSmooth && !curatedOrStrong[0].morphologyTrace.augmentOrReduplication) {
        continue;
      }
      if (!isRoughPrefix && headStartsRough) {
        continue;
      }

      let firstWord = hyp.firstLabel;
      let firstGloss = hyp.firstKind === 'kai' ? (isRoughPrefix ? 'and (aspirated < κ)' : 'and, also, even') : 'before (+ gen.)';
      let firstPreferred: Partial<InflectedFormCell['features']> | undefined;

      if (hyp.firstKind === 'article') {
        const art = inferAgreeingArticle(nucleusBase, curatedOrStrong);
        if (!art) continue;
        firstWord = art.articleForm;
        firstGloss = isRoughPrefix ? `${art.gloss} (aspirated < τ)` : art.gloss;
        firstPreferred = art.features;
      }

      const contextualFirst = firstWord
        .replace(/αί$/, 'αὶ')
        .replace(/ό$/, 'ὸ')
        .replace(/ά$/, 'ὰ');
      const underlyingSpan = `${contextualFirst} ${candidateSecondWord}`;
      if (seenUnderlying.has(underlyingSpan)) continue;
      seenUnderlying.add(underlyingSpan);

      const lem1 = lemmatizeWord(firstWord, dialectMode);
      const c1Candidates = filterCandidatesByFeatures(lem1.candidates, firstPreferred);

      const secondPart = `-${citationSurface.slice(prefixConsonant.length)}`;
      const constituents: CrasisConstituent[] = [
        {
          index: 0,
          surfacePart: `${prefixConsonant}-`,
          underlyingWord: firstWord,
          gloss: firstGloss,
          candidates: c1Candidates,
        },
        {
          index: 1,
          surfacePart: secondPart,
          underlyingWord: candidateSecondWord,
          gloss: curatedOrStrong[0].gloss,
          candidates: curatedOrStrong,
        },
      ];

      results.push({
        canonicalSurface: citationSurface,
        underlyingSpan,
        phonologicalRule: hyp.ruleTemplate(firstWord, candidateSecondWord, v2),
        smythRef: hyp.smythRef,
        coronisStatus: split.hasMedialRoughBreathing ? 'absorbed-by-rough-breathing' : 'coronis-present',
        roughBreathingAspiration: isRoughPrefix,
        constituents,
        provenance: 'deterministic-rules',
        confidence: curatedOrStrong[0].provenance === 'curated-lexicon' ? 0.93 : 0.84,
      });
    }
  }

  return results.sort((a, b) => b.confidence - a.confidence);
}

// =========================================================================
// Public Entry Point
// =========================================================================

/**
 * Detect and structurally decompose Classical Attic / Broad Hellenistic Koine crasis tokens.
 * Returns ranked `CrasisAnalysis[]` (empty array if the token is not a crasis).
 *
 * Strictly preserves diacritic minimal pairs (αὐτός vs. αὑτός, ταῦτα vs. ταὐτά,
 * ἀνήρ vs. ἁνήρ, ἄνθρωπος vs. ἅνθρωπος, κἄν vs. κἀν).
 */
export function analyzeCrasisToken(
  rawSurface: string,
  dialectMode: DialectMode,
  lemmatizeWord: SingleWordLemmatizerFn,
): CrasisAnalysis[] {
  const clean = stripQuantityMarks(rawSurface).trim().normalize('NFC');
  if (!clean) return [];

  const citation = graveToAcute(clean).toLowerCase().normalize('NFC');
  const bare = stripDiacritics(citation);

  // Tier 1A: Exact polytonic match in Curated Crasis Lexicon (highest precision)
  for (const entry of CURATED_CRASIS_ENTRIES) {
    if (entry.exactForms.some((f) => f.toLowerCase().normalize('NFC') === citation)) {
      return entry.decompositions.map((d) => ({
        canonicalSurface: d.canonicalSurface,
        underlyingSpan: d.underlyingSpan,
        phonologicalRule: d.phonologicalRule,
        smythRef: d.smythRef,
        coronisStatus: d.coronisStatus,
        roughBreathingAspiration: d.roughBreathingAspiration,
        constituents: hydrateConstituents(d.components, dialectMode, lemmatizeWord),
        provenance: 'curated-lexicon',
        confidence: d.confidence ?? 0.99,
      }));
    }
  }

  // Tier 1B: Safe bare match (ONLY for unambiguous crasis forms with no non-crasis homograph)
  for (const entry of CURATED_CRASIS_ENTRIES) {
    if (entry.safeBare && entry.safeBare === bare) {
      return entry.decompositions.map((d) => ({
        canonicalSurface: d.canonicalSurface,
        underlyingSpan: d.underlyingSpan,
        phonologicalRule: d.phonologicalRule,
        smythRef: d.smythRef,
        coronisStatus: d.coronisStatus,
        roughBreathingAspiration: d.roughBreathingAspiration,
        constituents: hydrateConstituents(d.components, dialectMode, lemmatizeWord),
        provenance: 'curated-lexicon',
        confidence: (d.confidence ?? 0.99) - 0.03,
      }));
    }
  }

  // Tier 2: Productive medial-coronis rule-based decomposer (Smyth §§62–68)
  return tryProductiveCrasis(graveToAcute(clean), dialectMode, lemmatizeWord);
}
