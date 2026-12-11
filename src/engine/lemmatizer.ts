/**
 * Classical Attic & Broad Hellenistic Koine Deterministic Lemmatizer.
 * Builds a reverse lookup index from the curated nominal/verbal paradigms,
 * high-frequency function words, enclitics, proclitics, and heuristic morphological rules.
 */

import type {
  AccentAnalysis,
  AttestationStatus,
  DefaultAccentProfile,
  DialectMode,
  InflectedFormCell,
  KoineRegister,
  LemmatizationCandidate,
  LemmatizationResponse,
  PartOfSpeech,
  SourceCitation,
} from './types.ts';
import { CURATED_NOMINALS } from './lexiconNominals.ts';
import { CURATED_PRONOUNS } from './lexiconPronouns.ts';
import { CURATED_VERBS } from './lexiconVerbs.ts';
import { DCC_CORE_ENTRIES, DCC_SOURCE_CITATION } from './dccCorpus.ts';
import { declineDeterministic } from './decliner.ts';
import { conjugateDeterministic } from './conjugator.ts';
import { analyzeCrasisToken } from './crasis.ts';
import {
  attachPreverbToGreekForm,
  classifyGreekOnset,
  findPreverbSplits,
  onsetMatchesPreverbRequirement,
} from './verbRules.ts';
import {
  canonicalizeOrthography,
  classifyAccentPosition,
  deepNormalizeCombiningQuantities,
  graveToAcute,
  normalizeGreekInput,
  stripDiacritics,
  stripEncliticThrowback,
  stripQuantityMarks,
} from './greekUnicode.ts';

export interface FunctionWordSpec {
  surface: string;
  lemma: string;
  pos: PartOfSpeech;
  gloss: string;
  parseLabel: string;
  features: InflectedFormCell['features'];
  isEnclitic?: boolean;
  isProclitic?: boolean;
  isInterrogative?: boolean;
  elidableFull?: string;
  dialect?: string;
  koineRegister?: KoineRegister;
  koineShift?: string;
  accentRule: string;
  smythRef: string;
}

export const FUNCTION_WORDS: FunctionWordSpec[] = [
  // Definite article ὁ, ἡ, τό
  { surface: 'ὁ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the (definite article)', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, isProclitic: true, accentRule: 'Proclitic (atonal before following word; Smyth §179).', smythRef: 'Smyth §179, §332' },
  { surface: 'ἡ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the (definite article)', parseLabel: 'Nom. Sg. Fem.', features: { case: 'Nom', number: 'Sg', gender: 'Fem' }, isProclitic: true, accentRule: 'Proclitic (atonal; Smyth §179).', smythRef: 'Smyth §179, §332' },
  { surface: 'τό', lemma: 'ὁ', pos: 'pronoun', gloss: 'the (definite article)', parseLabel: 'Nom./Acc. Sg. Neut.', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, accentRule: 'Oxytone (turns grave before accented word; Smyth §154).', smythRef: 'Smyth §332' },
  { surface: 'τοῦ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Gen. Sg. Masc./Neut.', features: { case: 'Gen', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone article takes circumflex in gen./dat. (Smyth §332).', smythRef: 'Smyth §332' },
  { surface: 'τῆς', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Gen. Sg. Fem.', features: { case: 'Gen', number: 'Sg', gender: 'Fem' }, accentRule: 'Perispomenon genitive article.', smythRef: 'Smyth §332' },
  { surface: 'τῷ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Dat. Sg. Masc./Neut.', features: { case: 'Dat', number: 'Sg', gender: 'Masc' }, accentRule: 'Perispomenon dative article.', smythRef: 'Smyth §332' },
  { surface: 'τῇ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Dat. Sg. Fem.', features: { case: 'Dat', number: 'Sg', gender: 'Fem' }, accentRule: 'Perispomenon dative article.', smythRef: 'Smyth §332' },
  { surface: 'τόν', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Acc. Sg. Masc.', features: { case: 'Acc', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone accusative article.', smythRef: 'Smyth §332' },
  { surface: 'τήν', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Acc. Sg. Fem.', features: { case: 'Acc', number: 'Sg', gender: 'Fem' }, accentRule: 'Oxytone accusative article.', smythRef: 'Smyth §332' },
  { surface: 'οἱ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Nom. Pl. Masc.', features: { case: 'Nom', number: 'Pl', gender: 'Masc' }, isProclitic: true, accentRule: 'Proclitic (atonal; Smyth §179).', smythRef: 'Smyth §179, §332' },
  { surface: 'αἱ', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Nom. Pl. Fem.', features: { case: 'Nom', number: 'Pl', gender: 'Fem' }, isProclitic: true, accentRule: 'Proclitic (atonal; Smyth §179).', smythRef: 'Smyth §179, §332' },
  { surface: 'τά', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Nom./Acc. Pl. Neut.', features: { case: 'Nom', number: 'Pl', gender: 'Neut' }, accentRule: 'Oxytone neuter plural article.', smythRef: 'Smyth §332' },
  { surface: 'τῶν', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Gen. Pl. All Genders', features: { case: 'Gen', number: 'Pl' }, accentRule: 'Perispomenon genitive plural.', smythRef: 'Smyth §332' },
  { surface: 'τοῖς', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Dat. Pl. Masc./Neut.', features: { case: 'Dat', number: 'Pl', gender: 'Masc' }, accentRule: 'Perispomenon dative plural.', smythRef: 'Smyth §332' },
  { surface: 'ταῖς', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Dat. Pl. Fem.', features: { case: 'Dat', number: 'Pl', gender: 'Fem' }, accentRule: 'Perispomenon dative plural.', smythRef: 'Smyth §332' },
  { surface: 'τούς', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Acc. Pl. Masc.', features: { case: 'Acc', number: 'Pl', gender: 'Masc' }, accentRule: 'Oxytone accusative plural.', smythRef: 'Smyth §332' },
  { surface: 'τάς', lemma: 'ὁ', pos: 'pronoun', gloss: 'the', parseLabel: 'Acc. Pl. Fem.', features: { case: 'Acc', number: 'Pl', gender: 'Fem' }, accentRule: 'Oxytone accusative plural.', smythRef: 'Smyth §332' },

  // Proclitics
  { surface: 'ἐν', lemma: 'ἐν', pos: 'indeclinable', gloss: 'in, among (+ dat.)', parseLabel: 'Preposition (proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic (takes acute only before enclitic; Smyth §179, §183e).', smythRef: 'Smyth §179' },
  { surface: 'εἰς', lemma: 'εἰς', pos: 'indeclinable', gloss: 'into, to (+ acc.)', parseLabel: 'Preposition (proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic (Attic/Koine standard; Smyth §179).', smythRef: 'Smyth §179' },
  { surface: 'ἐς', lemma: 'εἰς', pos: 'indeclinable', gloss: 'into, to (+ acc.)', parseLabel: 'Preposition (Old Attic / Ionic / Thucydidean)', features: {}, isProclitic: true, dialect: 'Old Attic / Ionic', accentRule: 'Proclitic variant of εἰς (Thucydides, Herodotus, tragedy).', smythRef: 'Smyth §179, §1686' },
  { surface: 'ἐκ', lemma: 'ἐκ', pos: 'indeclinable', gloss: 'out of, from (+ gen.)', parseLabel: 'Preposition (pre-consonantal proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic pre-consonantal form of ἐκ/ἐξ (Smyth §136, §179).', smythRef: 'Smyth §136, §179' },
  { surface: 'ἐξ', lemma: 'ἐκ', pos: 'indeclinable', gloss: 'out of, from (+ gen.)', parseLabel: 'Preposition (pre-vocalic proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic pre-vocalic form of ἐκ/ἐξ (Smyth §136, §179).', smythRef: 'Smyth §136, §179' },
  { surface: 'ὡς', lemma: 'ὡς', pos: 'indeclinable', gloss: 'as, that, how', parseLabel: 'Conjunction / Adverb (proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic (orthotone ὥς when meaning "thus" or postpositive; Smyth §179).', smythRef: 'Smyth §179' },
  { surface: 'εἰ', lemma: 'εἰ', pos: 'indeclinable', gloss: 'if, whether', parseLabel: 'Conjunction (proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic (gains acute εἴ before enclitic; Smyth §179, §183e).', smythRef: 'Smyth §179' },
  { surface: 'οὐ', lemma: 'οὐ', pos: 'indeclinable', gloss: 'not (objective negation)', parseLabel: 'Negative Adverb (pre-consonantal proclitic)', features: {}, isProclitic: true, accentRule: 'Proclitic before consonant; takes acute οὔ at clause end or before enclitic (Smyth §137, §180).', smythRef: 'Smyth §137, §180' },
  { surface: 'οὐκ', lemma: 'οὐ', pos: 'indeclinable', gloss: 'not', parseLabel: 'Negative Adverb (before smooth breathing)', features: {}, isProclitic: true, accentRule: 'Proclitic pre-vocalic form before smooth breathing (Smyth §137).', smythRef: 'Smyth §137' },
  { surface: 'οὐχ', lemma: 'οὐ', pos: 'indeclinable', gloss: 'not', parseLabel: 'Negative Adverb (before rough breathing)', features: {}, isProclitic: true, accentRule: 'Proclitic aspirated form before rough breathing (Smyth §137).', smythRef: 'Smyth §137' },
  { surface: 'οὔ', lemma: 'οὐ', pos: 'indeclinable', gloss: 'no, not', parseLabel: 'Negative Adverb (accented)', features: {}, isProclitic: true, accentRule: 'Proclitic οὐ takes acute at end of clause, standing alone ("No!"), or before enclitic (Smyth §180).', smythRef: 'Smyth §180' },

  // Enclitics & Interrogatives
  { surface: 'τις', lemma: 'τις', pos: 'pronoun', gloss: 'someone, anyone, a certain (indefinite)', parseLabel: 'Nom. Sg. Masc./Fem. (enclitic)', features: { case: 'Nom', number: 'Sg' }, isEnclitic: true, accentRule: 'Indefinite pronoun enclitic (contrasts with orthotone interrogative τίς; Smyth §181, §334).', smythRef: 'Smyth §181, §334' },
  { surface: 'τι', lemma: 'τις', pos: 'pronoun', gloss: 'something, anything (indefinite)', parseLabel: 'Nom./Acc. Sg. Neut. (enclitic)', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, isEnclitic: true, accentRule: 'Indefinite neuter enclitic.', smythRef: 'Smyth §181, §334' },
  { surface: 'τινός', lemma: 'τις', pos: 'pronoun', gloss: 'of someone (indefinite)', parseLabel: 'Gen. Sg. (disyllabic enclitic)', features: { case: 'Gen', number: 'Sg' }, isEnclitic: true, accentRule: 'Disyllabic enclitic (retains oxytone accent after paroxytone; Smyth §183d).', smythRef: 'Smyth §183d, §334' },
  { surface: 'τινί', lemma: 'τις', pos: 'pronoun', gloss: 'to someone (indefinite)', parseLabel: 'Dat. Sg. (disyllabic enclitic)', features: { case: 'Dat', number: 'Sg' }, isEnclitic: true, accentRule: 'Disyllabic enclitic.', smythRef: 'Smyth §334' },
  { surface: 'τινά', lemma: 'τις', pos: 'pronoun', gloss: 'someone (indefinite)', parseLabel: 'Acc. Sg. Masc./Fem. or Nom./Acc. Pl. Neut.', features: { case: 'Acc', number: 'Sg' }, isEnclitic: true, accentRule: 'Disyllabic enclitic.', smythRef: 'Smyth §334' },
  { surface: 'τινές', lemma: 'τις', pos: 'pronoun', gloss: 'some (indefinite)', parseLabel: 'Nom. Pl. Masc./Fem. (enclitic)', features: { case: 'Nom', number: 'Pl' }, isEnclitic: true, accentRule: 'Disyllabic enclitic.', smythRef: 'Smyth §334' },
  { surface: 'τινῶν', lemma: 'τις', pos: 'pronoun', gloss: 'of some (indefinite)', parseLabel: 'Gen. Pl. (disyllabic enclitic)', features: { case: 'Gen', number: 'Pl' }, isEnclitic: true, accentRule: 'Disyllabic enclitic (retains circumflex after paroxytone; Smyth §183d).', smythRef: 'Smyth §183d' },
  { surface: 'τίς', lemma: 'τίς', pos: 'pronoun', gloss: 'who? which? (interrogative)', parseLabel: 'Nom. Sg. Masc./Fem. (interrogative)', features: { case: 'Nom', number: 'Sg' }, isInterrogative: true, accentRule: 'Interrogative τίς ALWAYS retains acute accent and NEVER turns grave before another word (Smyth §154a, §334).', smythRef: 'Smyth §154a, §334' },
  { surface: 'τί', lemma: 'τίς', pos: 'pronoun', gloss: 'what? why? (interrogative)', parseLabel: 'Nom./Acc. Sg. Neut. (interrogative)', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, isInterrogative: true, accentRule: 'Interrogative τί NEVER turns grave before a following word (Smyth §154a, §334).', smythRef: 'Smyth §154a, §334' },
  { surface: 'τε', lemma: 'τε', pos: 'indeclinable', gloss: 'and, both (postpositive enclitic)', parseLabel: 'Enclitic Conjunction', features: {}, isEnclitic: true, accentRule: 'Monosyllabic enclitic particle (Smyth §181).', smythRef: 'Smyth §181' },
  { surface: 'γε', lemma: 'γε', pos: 'indeclinable', gloss: 'at least, indeed (enclitic)', parseLabel: 'Enclitic Particle', features: {}, isEnclitic: true, accentRule: 'Monosyllabic enclitic particle (Smyth §181).', smythRef: 'Smyth §181' },
  { surface: 'που', lemma: 'που', pos: 'indeclinable', gloss: 'somewhere, I suppose (enclitic)', parseLabel: 'Enclitic Adverb', features: {}, isEnclitic: true, accentRule: 'Indefinite enclitic adverb (contrasts with interrogative ποῦ; Smyth §181).', smythRef: 'Smyth §181' },
  { surface: 'πως', lemma: 'πως', pos: 'indeclinable', gloss: 'somehow (enclitic)', parseLabel: 'Enclitic Adverb', features: {}, isEnclitic: true, accentRule: 'Indefinite enclitic adverb.', smythRef: 'Smyth §181' },
  { surface: 'ποτε', lemma: 'ποτε', pos: 'indeclinable', gloss: 'at some time, ever (enclitic)', parseLabel: 'Disyllabic Enclitic Adverb', features: {}, isEnclitic: true, accentRule: 'Disyllabic enclitic adverb.', smythRef: 'Smyth §181' },
  { surface: 'φησί', lemma: 'φημί', pos: 'verb', gloss: 'say, assert', parseLabel: '3rd Sg. Pres. Ind. Act. (enclitic)', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, isEnclitic: true, accentRule: 'Present indicative of φημί (except 2sg φῄς) is enclitic (Smyth §181b).', smythRef: 'Smyth §181b, §783' },
  { surface: 'φησίν', lemma: 'φημί', pos: 'verb', gloss: 'say, assert', parseLabel: '3rd Sg. Pres. Ind. Act. + movable -ν (enclitic)', features: { tense: 'Pres', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, isEnclitic: true, accentRule: 'Enclitic with movable -ν.', smythRef: 'Smyth §134, §181b' },
  { surface: 'ἔφη', lemma: 'φημί', pos: 'verb', gloss: 'he/she said', parseLabel: '3rd Sg. Impf./Aor. Ind. Act.', features: { tense: 'Impf', voice: 'Act', mood: 'Ind', person: '3', number: 'Sg' }, accentRule: 'Recessive finite accent.', smythRef: 'Smyth §783' },

  // Common particles, conjunctions, prepositions, pronouns
  { surface: 'καί', lemma: 'καί', pos: 'indeclinable', gloss: 'and, also, even', parseLabel: 'Conjunction', features: {}, accentRule: 'Oxytone (turns grave καί → καὶ before accented word; Smyth §154).', smythRef: 'Smyth §154' },
  { surface: 'δέ', lemma: 'δέ', pos: 'indeclinable', gloss: 'but, and (postpositive)', parseLabel: 'Postpositive Particle', features: {}, accentRule: 'Oxytone (turns grave δὲ; frequently elides to δ’ before vowels).', smythRef: 'Smyth §70, §154' },
  { surface: 'μέν', lemma: 'μέν', pos: 'indeclinable', gloss: 'on the one hand, indeed', parseLabel: 'Postpositive Particle', features: {}, accentRule: 'Oxytone (turns grave μὲν before accented word).', smythRef: 'Smyth §154' },
  { surface: 'γάρ', lemma: 'γάρ', pos: 'indeclinable', gloss: 'for, because (postpositive)', parseLabel: 'Postpositive Conjunction', features: {}, accentRule: 'Oxytone (turns grave γὰρ before accented word).', smythRef: 'Smyth §154' },
  { surface: 'οὖν', lemma: 'οὖν', pos: 'indeclinable', gloss: 'therefore, then', parseLabel: 'Postpositive Particle', features: {}, accentRule: 'Perispomenon monosyllable.', smythRef: 'Smyth §2955' },
  { surface: 'ἀλλά', lemma: 'ἀλλά', pos: 'indeclinable', gloss: 'but, rather', parseLabel: 'Conjunction', features: {}, accentRule: 'Oxytone (elides to ἀλλ’ before vowels, losing its accent as an oxytone preposition/conjunction; Smyth §174a).', smythRef: 'Smyth §174a' },
  { surface: 'μή', lemma: 'μή', pos: 'indeclinable', gloss: 'not (modal/prohibitive negation)', parseLabel: 'Negative Adverb', features: {}, accentRule: 'Oxytone (turns grave μὴ before accented word).', smythRef: 'Smyth §154' },
  { surface: 'ὅτι', lemma: 'ὅτι', pos: 'indeclinable', gloss: 'that, because', parseLabel: 'Conjunction', features: {}, accentRule: 'Paroxytone (never elided in Attic prose).', smythRef: 'Smyth §72' },
  { surface: 'ἄν', lemma: 'ἄν', pos: 'indeclinable', gloss: 'modal particle (potential / general)', parseLabel: 'Modal Particle', features: {}, accentRule: 'Oxytone (turns grave ἂν before accented word).', smythRef: 'Smyth §1763' },
  { surface: 'ἐάν', lemma: 'ἐάν', pos: 'indeclinable', gloss: 'if (+ subj.)', parseLabel: 'Conditional Conjunction', features: {}, accentRule: 'Oxytone (< εἰ + ἄν; Attic prose also contracts to ἤν / ἄν).', smythRef: 'Smyth §2284' },
  { surface: 'ὦ', lemma: 'ὦ', pos: 'indeclinable', gloss: 'O (vocative address)', parseLabel: 'Interjection', features: {}, accentRule: 'Perispomenon before vocative.', smythRef: 'Smyth §1284' },
  { surface: 'νῦν', lemma: 'νῦν', pos: 'indeclinable', gloss: 'now', parseLabel: 'Adverb', features: {}, accentRule: 'Perispomenon (long ῡ).', smythRef: 'Smyth §2924' },
  { surface: 'οὕτως', lemma: 'οὕτως', pos: 'indeclinable', gloss: 'thus, in this way', parseLabel: 'Adverb (pre-vocalic / general)', features: {}, accentRule: 'Paroxytone; final -ς regularly retained before vowels and often in Koine before consonants (Smyth §136).', smythRef: 'Smyth §136' },
  { surface: 'οὕτω', lemma: 'οὕτως', pos: 'indeclinable', gloss: 'thus, in this way', parseLabel: 'Adverb (pre-consonantal)', features: {}, accentRule: 'Pre-consonantal form of οὕτως (Smyth §136).', smythRef: 'Smyth §136' },

  // Prepositions
  { surface: 'ἀπό', lemma: 'ἀπό', pos: 'indeclinable', gloss: 'from, away from (+ gen.)', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (anastrophe ἄπο when postpositive; elides to ἀπ’ / ἀφ’; Smyth §175).', smythRef: 'Smyth §175' },
  { surface: 'ἐπί', lemma: 'ἐπί', pos: 'indeclinable', gloss: 'upon, at, against', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to ἐπ’ / ἐφ’).', smythRef: 'Smyth §175' },
  { surface: 'κατά', lemma: 'κατά', pos: 'indeclinable', gloss: 'down, according to', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to κατ’ / καθ’).', smythRef: 'Smyth §175' },
  { surface: 'μετά', lemma: 'μετά', pos: 'indeclinable', gloss: 'with (+ gen.), after (+ acc.)', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to μετ’ / μεθ’).', smythRef: 'Smyth §175' },
  { surface: 'παρά', lemma: 'παρά', pos: 'indeclinable', gloss: 'beside, from, alongside', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to παρ’).', smythRef: 'Smyth §175' },
  { surface: 'ὑπό', lemma: 'ὑπό', pos: 'indeclinable', gloss: 'under, by (+ gen.)', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to ὑπ’ / ὑφ’).', smythRef: 'Smyth §175' },
  { surface: 'διά', lemma: 'διά', pos: 'indeclinable', gloss: 'through (+ gen.), because of (+ acc.)', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (elides to δι’).', smythRef: 'Smyth §175' },
  { surface: 'πρός', lemma: 'πρός', pos: 'indeclinable', gloss: 'toward, to, near', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition.', smythRef: 'Smyth §1695' },
  { surface: 'σύν', lemma: 'σύν', pos: 'indeclinable', gloss: 'with (+ dat.)', parseLabel: 'Preposition (Attic/Koine)', features: {}, accentRule: 'Oxytone preposition.', smythRef: 'Smyth §1696' },
  { surface: 'ξύν', lemma: 'σύν', pos: 'indeclinable', gloss: 'with (+ dat.)', parseLabel: 'Preposition (Old Attic / Thucydidean / poetic)', features: {}, dialect: 'Old Attic / Poetic', accentRule: 'Old Attic / poetic spelling of σύν (Thucydides, tragedy).', smythRef: 'Smyth §1696' },
  { surface: 'περί', lemma: 'περί', pos: 'indeclinable', gloss: 'around, concerning', parseLabel: 'Preposition', features: {}, accentRule: 'Oxytone preposition (never elided in Attic; Smyth §72).', smythRef: 'Smyth §72' },

  // Pronouns & common high-frequency nominals
  { surface: 'ἐγώ', lemma: 'ἐγώ', pos: 'pronoun', gloss: 'I', parseLabel: 'Nom. Sg. 1st Pers.', features: { case: 'Nom', number: 'Sg', person: '1' }, accentRule: 'Oxytone personal pronoun.', smythRef: 'Smyth §325' },
  { surface: 'μου', lemma: 'ἐγώ', pos: 'pronoun', gloss: 'my, of me (enclitic)', parseLabel: 'Gen. Sg. 1st Pers. (enclitic)', features: { case: 'Gen', number: 'Sg', person: '1' }, isEnclitic: true, accentRule: 'Enclitic unemphatic personal pronoun (emphatic ἐμοῦ; Smyth §181a, §325).', smythRef: 'Smyth §181a, §325' },
  { surface: 'μοι', lemma: 'ἐγώ', pos: 'pronoun', gloss: 'to me (enclitic)', parseLabel: 'Dat. Sg. 1st Pers. (enclitic)', features: { case: 'Dat', number: 'Sg', person: '1' }, isEnclitic: true, accentRule: 'Enclitic personal pronoun.', smythRef: 'Smyth §181a, §325' },
  { surface: 'με', lemma: 'ἐγώ', pos: 'pronoun', gloss: 'me (enclitic)', parseLabel: 'Acc. Sg. 1st Pers. (enclitic)', features: { case: 'Acc', number: 'Sg', person: '1' }, isEnclitic: true, accentRule: 'Enclitic personal pronoun.', smythRef: 'Smyth §181a, §325' },
  { surface: 'σύ', lemma: 'σύ', pos: 'pronoun', gloss: 'you (sg.)', parseLabel: 'Nom. Sg. 2nd Pers.', features: { case: 'Nom', number: 'Sg', person: '2' }, accentRule: 'Oxytone personal pronoun.', smythRef: 'Smyth §325' },
  { surface: 'αὐτός', lemma: 'αὐτός', pos: 'pronoun', gloss: 'self, same, him/her/it', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone intensive pronoun.', smythRef: 'Smyth §328' },
  { surface: 'αὐτοῦ', lemma: 'αὐτός', pos: 'pronoun', gloss: 'of him/it', parseLabel: 'Gen. Sg. Masc./Neut.', features: { case: 'Gen', number: 'Sg', gender: 'Masc' }, accentRule: 'Perispomenon genitive.', smythRef: 'Smyth §328' },
  { surface: 'αὐτόν', lemma: 'αὐτός', pos: 'pronoun', gloss: 'him', parseLabel: 'Acc. Sg. Masc.', features: { case: 'Acc', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone accusative.', smythRef: 'Smyth §328' },
  { surface: 'αὐτῷ', lemma: 'αὐτός', pos: 'pronoun', gloss: 'to him/it', parseLabel: 'Dat. Sg. Masc./Neut.', features: { case: 'Dat', number: 'Sg', gender: 'Masc' }, accentRule: 'Perispomenon dative.', smythRef: 'Smyth §328' },
  { surface: 'οὗτος', lemma: 'οὗτος', pos: 'pronoun', gloss: 'this', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Properispomenon demonstrative.', smythRef: 'Smyth §333' },
  { surface: 'τοῦτο', lemma: 'οὗτος', pos: 'pronoun', gloss: 'this', parseLabel: 'Nom./Acc. Sg. Neut.', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, accentRule: 'Properispomenon demonstrative (elides to τοῦτ’).', smythRef: 'Smyth §333' },
  { surface: 'ταῦτα', lemma: 'οὗτος', pos: 'pronoun', gloss: 'these things', parseLabel: 'Nom./Acc. Pl. Neut.', features: { case: 'Nom', number: 'Pl', gender: 'Neut' }, accentRule: 'Properispomenon neuter plural (elides to ταῦτ’).', smythRef: 'Smyth §333' },
  { surface: 'πολλά', lemma: 'πολύς', pos: 'adjective', gloss: 'many things, much', parseLabel: 'Nom./Acc. Pl. Neut.', features: { case: 'Acc', number: 'Pl', gender: 'Neut' }, accentRule: 'Oxytone neuter plural (retracts accent to πόλλ’ when elided! Smyth §174a).', smythRef: 'Smyth §174a, §317' },
  { surface: 'οὐδέ', lemma: 'οὐδέ', pos: 'indeclinable', gloss: 'and not, nor, not even', parseLabel: 'Negative Conjunction', features: {}, accentRule: 'Oxytone (elides to οὐδ’ before vowel; Smyth §70).', smythRef: 'Smyth §70' },
  { surface: 'οὐδείς', lemma: 'οὐδείς', pos: 'pronoun', gloss: 'no one, nothing', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone compound of εἷς (Koine also οὐθείς).', smythRef: 'Smyth §349' },
  { surface: 'οὐθείς', lemma: 'οὐδείς', pos: 'pronoun', gloss: 'no one, nothing (Koine)', parseLabel: 'Nom. Sg. Masc. (Koine aspirated orthography)', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, dialect: 'Koine (general)', koineRegister: 'general', koineShift: 'Aspiration before rough breathing of εἷς (οὐδ’ + εἷς > οὐθείς, standard in Polybius & 3rd–1st c. BCE inscriptions).', accentRule: 'Oxytone compound.', smythRef: 'BDF §33; Horrocks' },
  { surface: 'θεός', lemma: 'θεός', pos: 'noun', gloss: 'god, deity', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone 2nd-decl. noun (voc. θεός in Attic, θεέ in LXX/NT).', smythRef: 'Smyth §232' },
  { surface: 'θεοῦ', lemma: 'θεός', pos: 'noun', gloss: 'god, deity', parseLabel: 'Gen. Sg. Masc.', features: { case: 'Gen', number: 'Sg', gender: 'Masc' }, accentRule: 'Perispomenon genitive.', smythRef: 'Smyth §213' },
  { surface: 'θεῷ', lemma: 'θεός', pos: 'noun', gloss: 'god, deity', parseLabel: 'Dat. Sg. Masc.', features: { case: 'Dat', number: 'Sg', gender: 'Masc' }, accentRule: 'Perispomenon dative.', smythRef: 'Smyth §213' },
  { surface: 'θεόν', lemma: 'θεός', pos: 'noun', gloss: 'god, deity', parseLabel: 'Acc. Sg. Masc.', features: { case: 'Acc', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone accusative.', smythRef: 'Smyth §231' },
  { surface: 'θεοί', lemma: 'θεός', pos: 'noun', gloss: 'gods', parseLabel: 'Nom. Pl. Masc.', features: { case: 'Nom', number: 'Pl', gender: 'Masc' }, accentRule: 'Oxytone plural.', smythRef: 'Smyth §231' },
  { surface: 'ὅς', lemma: 'ὅς', pos: 'pronoun', gloss: 'who, which (relative)', parseLabel: 'Nom. Sg. Masc. Relative', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Oxytone relative pronoun (distinguished by accent from proclitic article ὁ).', smythRef: 'Smyth §338' },
  { surface: 'ἥ', lemma: 'ὅς', pos: 'pronoun', gloss: 'who, which (relative)', parseLabel: 'Nom. Sg. Fem. Relative', features: { case: 'Nom', number: 'Sg', gender: 'Fem' }, accentRule: 'Oxytone relative pronoun.', smythRef: 'Smyth §338' },
  { surface: 'ὅ', lemma: 'ὅς', pos: 'pronoun', gloss: 'which, what (relative)', parseLabel: 'Nom./Acc. Sg. Neut. Relative', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, accentRule: 'Oxytone relative pronoun.', smythRef: 'Smyth §338' },
  { surface: 'ἕτερος', lemma: 'ἕτερος', pos: 'adjective', gloss: 'other (of two)', parseLabel: 'Nom. Sg. Masc.', features: { case: 'Nom', number: 'Sg', gender: 'Masc' }, accentRule: 'Proparoxytone (contracts in crasis: ὁ ἕτερος → ἅτερος).', smythRef: 'Smyth §68' },
  { surface: 'ὄνομα', lemma: 'ὄνομα', pos: 'noun', gloss: 'name', parseLabel: 'Nom./Acc. Sg. Neut.', features: { case: 'Nom', number: 'Sg', gender: 'Neut' }, accentRule: 'Proparoxytone 3rd-decl. neuter (crasis: τὸ ὄνομα → τοὔνομα).', smythRef: 'Smyth §68' },
  { surface: 'ὅπλα', lemma: 'ὅπλον', pos: 'noun', gloss: 'arms, weapons, gear', parseLabel: 'Nom./Acc. Pl. Neut.', features: { case: 'Nom', number: 'Pl', gender: 'Neut' }, accentRule: 'Paroxytone neuter plural (crasis: τὰ ὅπλα → θὤπλα).', smythRef: 'Smyth §68' },
  { surface: 'ἄλλα', lemma: 'ἄλλος', pos: 'adjective', gloss: 'other things', parseLabel: 'Nom./Acc. Pl. Neut.', features: { case: 'Nom', number: 'Pl', gender: 'Neut' }, accentRule: 'Paroxytone (crasis: τὰ ἄλλα → τἄλλα).', smythRef: 'Smyth §68' },
];

interface IndexedFormEntry {
  surface: string;
  lemmaId?: string;
  headword: string;
  macronizedHeadword?: string;
  fullQuantityHeadword?: string;
  uncontractedHeadword?: string;
  koineHeadword?: string;
  defaultAccent: DefaultAccentProfile;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  parseLabel: string;
  features: InflectedFormCell['features'];
  dialect: string;
  koineRegister?: KoineRegister;
  isIrregular: boolean;
  irregularityNote?: string;
  accentAnalysis: AccentAnalysis;
  morphologyTrace: LemmatizationCandidate['morphologyTrace'];
  attestation: AttestationStatus;
  isPoeticOnly: boolean;
  isHypothetical: boolean;
  sources: SourceCitation[];
}

let EXACT_INDEX: Map<string, IndexedFormEntry[]> | null = null;
let BARE_INDEX: Map<string, IndexedFormEntry[]> | null = null;

function expandSurfaceVariants(raw: string): string[] {
  const results = new Set<string>();
  // Split slash alternates like "ἦ / ἦν" or "εἶμεν / εἴημεν"
  const parts = raw.split('/').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const clean = stripQuantityMarks(part).replace(/^\*/, '').trim();
    if (!clean) continue;
    // Expand movable nu like "ἐστί(ν)" -> ["ἐστί", "ἐστίν"]
    if (clean.includes('(ν)')) {
      results.add(clean.replace('(ν)', '').normalize('NFC'));
      results.add(clean.replace('(ν)', 'ν').normalize('NFC'));
    } else {
      results.add(clean.normalize('NFC'));
    }
  }
  return [...results];
}

function formatFeatureLabel(f: InflectedFormCell['features']): string {
  const parts: string[] = [];
  if (f.person) parts.push(`${f.person}${f.person === '1' ? 'st' : f.person === '2' ? 'nd' : 'rd'}`);
  if (f.tense) parts.push(`${f.tense}.`);
  if (f.mood) parts.push(`${f.mood}.`);
  if (f.voice) parts.push(`${f.voice}.`);
  if (f.case) parts.push(`${f.case}.`);
  if (f.number) parts.push(`${f.number}.`);
  if (f.gender) parts.push(`${f.gender}.`);
  if (f.degree && f.degree !== 'Pos') parts.push(`${f.degree}.`);
  return parts.join(' ') || 'Inflected form';
}

function addEntry(exact: Map<string, IndexedFormEntry[]>, bare: Map<string, IndexedFormEntry[]>, entry: IndexedFormEntry) {
  for (const variant of expandSurfaceVariants(entry.surface)) {
    const kExact = variant.toLowerCase().normalize('NFC');
    const kBare = stripDiacritics(variant);
    if (!kBare) continue;

    const exList = exact.get(kExact) ?? [];
    exList.push({ ...entry, surface: variant });
    exact.set(kExact, exList);

    const brList = bare.get(kBare) ?? [];
    brList.push({ ...entry, surface: variant });
    bare.set(kBare, brList);
  }
}

function indexCell(
  exact: Map<string, IndexedFormEntry[]>,
  bare: Map<string, IndexedFormEntry[]>,
  lemma: {
    id: string;
    headword: string;
    macronizedHeadword?: string;
    fullQuantityHeadword?: string;
    uncontractedHeadword?: string;
    koineHeadword?: string;
    defaultAccent: DefaultAccentProfile;
    partOfSpeech: PartOfSpeech;
    gloss: string;
    sources: SourceCitation[];
  },
  cell: InflectedFormCell,
) {
  const label = formatFeatureLabel(cell.features);
  addEntry(exact, bare, {
    surface: cell.form,
    lemmaId: lemma.id,
    headword: lemma.headword,
    macronizedHeadword: lemma.macronizedHeadword,
    fullQuantityHeadword: lemma.fullQuantityHeadword,
    uncontractedHeadword: lemma.uncontractedHeadword,
    koineHeadword: lemma.koineHeadword,
    defaultAccent: lemma.defaultAccent,
    partOfSpeech: lemma.partOfSpeech,
    gloss: lemma.gloss,
    parseLabel: label,
    features: cell.features,
    dialect: cell.dialect,
    isIrregular: cell.isIrregular,
    irregularityNote: cell.regularityNote ?? cell.irregularityType,
    accentAnalysis: cell.accentAnalysis,
    morphologyTrace: {
      vowelQuantityNote: cell.vowelQuantityNotes,
      contraction: cell.contractionApplied,
    },
    attestation: cell.attestation,
    isPoeticOnly: cell.isPoeticOnly,
    isHypothetical: cell.isHypothetical,
    sources: lemma.sources,
  });

  // Uncontracted proto-form
  if (cell.uncontracted) {
    addEntry(exact, bare, {
      surface: cell.uncontracted,
      lemmaId: lemma.id,
      headword: lemma.headword,
      macronizedHeadword: lemma.macronizedHeadword,
      fullQuantityHeadword: lemma.fullQuantityHeadword,
      uncontractedHeadword: lemma.uncontractedHeadword,
      koineHeadword: lemma.koineHeadword,
      defaultAccent: lemma.defaultAccent,
      partOfSpeech: lemma.partOfSpeech,
      gloss: lemma.gloss,
      parseLabel: `${label} (uncontracted / Ionic-Epic)`,
      features: cell.features,
      dialect: 'Uncontracted / Ionic-Epic',
      isIrregular: cell.isIrregular,
      irregularityNote: `Uncontracted proto-form of Attic ${cell.form}.`,
      accentAnalysis: cell.accentAnalysis,
      morphologyTrace: {
        contraction: cell.contractionApplied ? `Uncontracted source of: ${cell.contractionApplied}` : 'Uncontracted stem + ending',
        vowelQuantityNote: cell.vowelQuantityNotes,
      },
      attestation: 'ionic',
      isPoeticOnly: false,
      isHypothetical: false,
      sources: lemma.sources,
    });
  }

  // Koine variants
  for (const kv of cell.koineVariants ?? []) {
    addEntry(exact, bare, {
      surface: kv.form,
      lemmaId: lemma.id,
      headword: lemma.headword,
      macronizedHeadword: lemma.macronizedHeadword,
      fullQuantityHeadword: lemma.fullQuantityHeadword,
      uncontractedHeadword: lemma.uncontractedHeadword,
      koineHeadword: lemma.koineHeadword,
      defaultAccent: lemma.defaultAccent,
      partOfSpeech: lemma.partOfSpeech,
      gloss: lemma.gloss,
      parseLabel: `${label} (Koine · ${kv.register})`,
      features: cell.features,
      dialect: `Koine (${kv.register})`,
      koineRegister: kv.register,
      isIrregular: true,
      irregularityNote: `${kv.shiftType}: ${kv.note}`,
      accentAnalysis: cell.accentAnalysis,
      morphologyTrace: {
        koineShift: `${kv.shiftType} (${kv.register}): ${kv.note}`,
      },
      attestation: 'koine-only',
      isPoeticOnly: false,
      isHypothetical: false,
      sources: kv.source ? [{ authority: kv.source, citation: kv.shiftType, note: kv.note }, ...lemma.sources] : lemma.sources,
    });
  }

  // Poetic / Epic / Ionic alternates
  for (const alt of cell.alternates ?? []) {
    addEntry(exact, bare, {
      surface: alt.form,
      lemmaId: lemma.id,
      headword: lemma.headword,
      macronizedHeadword: lemma.macronizedHeadword,
      fullQuantityHeadword: lemma.fullQuantityHeadword,
      uncontractedHeadword: lemma.uncontractedHeadword,
      koineHeadword: lemma.koineHeadword,
      defaultAccent: lemma.defaultAccent,
      partOfSpeech: lemma.partOfSpeech,
      gloss: lemma.gloss,
      parseLabel: `${label} (${alt.dialect})`,
      features: cell.features,
      dialect: alt.dialect,
      isIrregular: cell.isIrregular,
      irregularityNote: alt.note ?? `${alt.dialect} variant of Attic ${cell.form}.`,
      accentAnalysis: cell.accentAnalysis,
      morphologyTrace: {
        vowelQuantityNote: cell.vowelQuantityNotes,
      },
      attestation: alt.attestation,
      isPoeticOnly: alt.attestation === 'poetic-only' || alt.attestation === 'epic-only',
      isHypothetical: alt.attestation === 'hypothetical',
      sources: lemma.sources,
    });
  }
}

function ensureIndex() {
  if (EXACT_INDEX && BARE_INDEX) return { exact: EXACT_INDEX, bare: BARE_INDEX };
  const exact = new Map<string, IndexedFormEntry[]>();
  const bare = new Map<string, IndexedFormEntry[]>();

  // 1. Index Curated Nominals & Pronouns
  for (const nom of [...CURATED_NOMINALS, ...CURATED_PRONOUNS]) {
    const resp = declineDeterministic(nom.lemma.headword, 'attic');
    if (!resp) continue;
    for (const t of resp.tables) {
      for (const r of t.rows) {
        if (r.singular) indexCell(exact, bare, resp.lemma, r.singular);
        if (r.dual) indexCell(exact, bare, resp.lemma, r.dual);
        if (r.plural) indexCell(exact, bare, resp.lemma, r.plural);
      }
    }
    if (resp.comparisonForms?.comparative) indexCell(exact, bare, resp.lemma, resp.comparisonForms.comparative);
    if (resp.comparisonForms?.superlative) indexCell(exact, bare, resp.lemma, resp.comparisonForms.superlative);
    if (resp.comparisonForms?.adverb) indexCell(exact, bare, resp.lemma, resp.comparisonForms.adverb);
  }

  // 2. Index Curated Verbs
  for (const v of CURATED_VERBS) {
    const resp = conjugateDeterministic(v.lemma.headword, 'attic');
    if (!resp) continue;
    for (const pp of resp.principalParts) {
      if (pp.isDefective || !pp.form || pp.form === '—') continue;
      addEntry(exact, bare, {
        surface: pp.form,
        lemmaId: resp.lemma.id,
        headword: resp.lemma.headword,
        macronizedHeadword: resp.lemma.macronizedHeadword,
        fullQuantityHeadword: resp.lemma.fullQuantityHeadword,
        uncontractedHeadword: resp.lemma.uncontractedHeadword,
        koineHeadword: resp.lemma.koineHeadword,
        defaultAccent: resp.lemma.defaultAccent,
        partOfSpeech: 'verb',
        gloss: resp.lemma.gloss,
        parseLabel: `Principal Part ${pp.index} (${pp.label})`,
        features: {
          tense: pp.index === 1 ? 'Pres' : pp.index === 2 ? 'Fut' : pp.index === 3 ? 'Aor' : pp.index === 6 ? 'Aor' : 'Perf',
          voice: pp.index === 5 ? 'MidPass' : pp.index === 6 ? 'Pass' : 'Act',
          mood: 'Ind',
          person: '1',
          number: 'Sg',
        },
        dialect: pp.attestation === 'poetic-only' ? 'Poetic' : 'Attic',
        isIrregular: pp.isIrregular,
        irregularityNote: pp.irregularityNote ?? pp.rootDerivation,
        accentAnalysis: pp.accentAnalysis,
        morphologyTrace: {
          rootOrStem: pp.rootDerivation,
          vowelQuantityNote: pp.vowelQuantityNotes,
        },
        attestation: pp.attestation,
        isPoeticOnly: pp.isPoeticOnly,
        isHypothetical: pp.isHypothetical,
        sources: pp.sources ?? resp.lemma.sources,
      });
      if (pp.uncontracted) {
        addEntry(exact, bare, {
          surface: pp.uncontracted,
          lemmaId: resp.lemma.id,
          headword: resp.lemma.headword,
          macronizedHeadword: resp.lemma.macronizedHeadword,
          uncontractedHeadword: resp.lemma.uncontractedHeadword,
          koineHeadword: resp.lemma.koineHeadword,
          defaultAccent: resp.lemma.defaultAccent,
          partOfSpeech: 'verb',
          gloss: resp.lemma.gloss,
          parseLabel: `Principal Part ${pp.index} (${pp.label}, uncontracted)`,
          features: { tense: pp.index === 1 ? 'Pres' : 'Fut', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' },
          dialect: 'Uncontracted / Ionic-Epic',
          isIrregular: pp.isIrregular,
          irregularityNote: `Uncontracted headword/principal part of ${pp.form}.`,
          accentAnalysis: pp.accentAnalysis,
          morphologyTrace: { rootOrStem: pp.rootDerivation },
          attestation: 'ionic',
          isPoeticOnly: false,
          isHypothetical: false,
          sources: resp.lemma.sources,
        });
      }
      for (const kv of pp.koineVariants ?? []) {
        addEntry(exact, bare, {
          surface: kv.form,
          lemmaId: resp.lemma.id,
          headword: resp.lemma.headword,
          macronizedHeadword: resp.lemma.macronizedHeadword,
          uncontractedHeadword: resp.lemma.uncontractedHeadword,
          koineHeadword: resp.lemma.koineHeadword,
          defaultAccent: resp.lemma.defaultAccent,
          partOfSpeech: 'verb',
          gloss: resp.lemma.gloss,
          parseLabel: `Principal Part ${pp.index} (${pp.label}, Koine · ${kv.register})`,
          features: { tense: pp.index === 1 ? 'Pres' : pp.index === 2 ? 'Fut' : pp.index === 3 ? 'Aor' : 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' },
          dialect: `Koine (${kv.register})`,
          koineRegister: kv.register,
          isIrregular: true,
          irregularityNote: `${kv.shiftType}: ${kv.note}`,
          accentAnalysis: pp.accentAnalysis,
          morphologyTrace: { koineShift: `${kv.shiftType}: ${kv.note}` },
          attestation: 'koine-only',
          isPoeticOnly: false,
          isHypothetical: false,
          sources: kv.source ? [{ authority: kv.source, citation: kv.shiftType }] : resp.lemma.sources,
        });
      }
    }

    for (const m of resp.matrices) {
      for (const r of m.forms) {
        if (r.singular) indexCell(exact, bare, resp.lemma, r.singular);
        if (r.dual) indexCell(exact, bare, resp.lemma, r.dual);
        if (r.plural) indexCell(exact, bare, resp.lemma, r.plural);
      }
    }
    for (const nf of resp.nonFinite) {
      if (nf.infinitive) indexCell(exact, bare, resp.lemma, nf.infinitive);
      if (nf.participle) {
        indexCell(exact, bare, resp.lemma, nf.participle.masculine);
        indexCell(exact, bare, resp.lemma, nf.participle.feminine);
        indexCell(exact, bare, resp.lemma, nf.participle.neuter);
      }
    }
  }

  // 3. Index High-Frequency Function Words
  for (const fw of FUNCTION_WORDS) {
    const defaultAccent: DefaultAccentProfile = fw.isEnclitic
      ? { position: 'enclitic-default', label: 'Enclitic (atonal)', ruleSummary: fw.accentRule, smythRef: fw.smythRef }
      : fw.isProclitic
        ? { position: 'proclitic-default', label: 'Proclitic (atonal)', ruleSummary: fw.accentRule, smythRef: fw.smythRef }
        : { position: 'persistent-ultima', label: 'Lexical accent', ruleSummary: fw.accentRule, smythRef: fw.smythRef };

    addEntry(exact, bare, {
      surface: fw.surface,
      headword: fw.lemma,
      defaultAccent,
      partOfSpeech: fw.pos,
      gloss: fw.gloss,
      parseLabel: fw.parseLabel,
      features: fw.features,
      dialect: fw.dialect ?? 'Attic / Koine',
      koineRegister: fw.koineRegister,
      isIrregular: false,
      accentAnalysis: {
        positionType: fw.isEnclitic ? 'atonal-enclitic' : fw.isProclitic ? 'atonal-proclitic' : classifyAccentPosition(fw.surface),
        status: fw.isEnclitic ? 'enclitic' : fw.isProclitic ? 'proclitic' : 'default-regular',
        isIrregularAccent: Boolean(fw.isInterrogative),
        ruleApplied: fw.accentRule,
        smythRef: fw.smythRef,
      },
      morphologyTrace: {
        koineShift: fw.koineShift,
      },
      attestation: fw.koineRegister ? 'koine-only' : 'attic-prose',
      isPoeticOnly: false,
      isHypothetical: false,
      sources: [{ authority: 'Smyth', citation: fw.smythRef }],
    });
  }

  // 4. Index Dickinson College Commentaries (DCC) 517-lemma Greek Core Vocabulary (CC BY-SA 3.0)
  const curatedBareSet = new Set<string>([
    ...CURATED_NOMINALS.map((n) => stripDiacritics(n.lemma.headword)),
    ...CURATED_PRONOUNS.map((p) => stripDiacritics(p.lemma.headword)),
    ...CURATED_VERBS.map((v) => stripDiacritics(v.lemma.headword)),
    ...CURATED_VERBS.filter((v) => v.lemma.uncontractedHeadword).map((v) => stripDiacritics(v.lemma.uncontractedHeadword!)),
  ]);

  for (const dcc of DCC_CORE_ENTRIES) {
    const bareHead = stripDiacritics(dcc.headword);
    if (curatedBareSet.has(bareHead)) continue;

    if (dcc.pos === 'indeclinable' || dcc.pos === 'pronoun') {
      if (exact.has(dcc.headword.toLowerCase().normalize('NFC'))) continue;
      addEntry(exact, bare, {
        surface: dcc.headword,
        lemmaId: `dcc-fn-${dcc.rank}-${bareHead}`,
        headword: dcc.headword,
        defaultAccent: {
          position: 'persistent-ultima',
          label: 'Lexical accent',
          ruleSummary: `Core Greek ${dcc.dccClass} (DCC Rank #${dcc.rank}).`,
          smythRef: 'DCC Core',
        },
        partOfSpeech: dcc.pos,
        gloss: dcc.gloss,
        parseLabel: `${dcc.dccClass} (DCC Core)`,
        features: {},
        dialect: 'Attic / Koine',
        isIrregular: false,
        accentAnalysis: {
          positionType: classifyAccentPosition(dcc.headword),
          status: 'default-regular',
          isIrregularAccent: false,
          ruleApplied: `Lexical accent of ${dcc.dccClass}.`,
          smythRef: 'DCC Core',
        },
        morphologyTrace: {},
        attestation: 'attic-prose',
        isPoeticOnly: false,
        isHypothetical: false,
        sources: [DCC_SOURCE_CITATION],
      });
    } else if (dcc.pos === 'noun' || dcc.pos === 'adjective') {
      const resp = declineDeterministic(dcc.headword, 'attic');
      if (!resp) continue;
      for (const t of resp.tables) {
        for (const r of t.rows) {
          if (r.singular) indexCell(exact, bare, resp.lemma, r.singular);
          if (r.plural) indexCell(exact, bare, resp.lemma, r.plural);
        }
      }
      if (resp.comparisonForms?.adverb) indexCell(exact, bare, resp.lemma, resp.comparisonForms.adverb);
    } else if (dcc.pos === 'verb') {
      const resp = conjugateDeterministic(dcc.headword, 'attic');
      if (!resp) continue;
      for (const pp of resp.principalParts) {
        if (pp.isDefective || !pp.form || pp.form === '—') continue;
        addEntry(exact, bare, {
          surface: pp.form,
          lemmaId: resp.lemma.id,
          headword: resp.lemma.headword,
          uncontractedHeadword: resp.lemma.uncontractedHeadword,
          defaultAccent: resp.lemma.defaultAccent,
          partOfSpeech: 'verb',
          gloss: resp.lemma.gloss,
          parseLabel: `Principal Part ${pp.index} (${pp.label})`,
          features: { tense: pp.index === 1 ? 'Pres' : pp.index === 2 ? 'Fut' : pp.index === 3 ? 'Aor' : 'Perf', voice: 'Act', mood: 'Ind', person: '1', number: 'Sg' },
          dialect: 'Attic / Koine',
          isIrregular: pp.isIrregular,
          accentAnalysis: pp.accentAnalysis,
          morphologyTrace: { rootOrStem: pp.rootDerivation },
          attestation: 'attic-prose',
          isPoeticOnly: false,
          isHypothetical: false,
          sources: [DCC_SOURCE_CITATION],
        });
      }
      for (const m of resp.matrices) {
        for (const r of m.forms) {
          if (r.singular) indexCell(exact, bare, resp.lemma, r.singular);
          if (r.plural) indexCell(exact, bare, resp.lemma, r.plural);
        }
      }
      for (const nf of resp.nonFinite) {
        if (nf.infinitive) indexCell(exact, bare, resp.lemma, nf.infinitive);
      }
    }
  }

  EXACT_INDEX = exact;
  BARE_INDEX = bare;
  return { exact, bare };
}

/** Merge multiple hits for the same lemma into clean ranked LemmatizationCandidate entries. */
function groupHitsToCandidates(
  rawToken: string,
  normalizedToken: string,
  hits: IndexedFormEntry[],
  baseConfidence: number,
  dialectMode: DialectMode,
): LemmatizationCandidate[] {
  const byLemma = new Map<string, IndexedFormEntry[]>();
  for (const h of hits) {
    const key = `${h.headword}::${h.partOfSpeech}`;
    const list = byLemma.get(key) ?? [];
    list.push(h);
    byLemma.set(key, list);
  }

  const candidates: LemmatizationCandidate[] = [];
  for (const group of byLemma.values()) {
    // Prefer hit matching dialectMode
    const sorted = [...group].sort((a, b) => {
      const aKoine = a.dialect.toLowerCase().includes('koine') ? 1 : 0;
      const bKoine = b.dialect.toLowerCase().includes('koine') ? 1 : 0;
      if (dialectMode === 'koine') return bKoine - aKoine;
      return aKoine - bKoine;
    });
    const primary = sorted[0];
    const seenLabels = new Set<string>();
    const parses: LemmatizationCandidate['parses'] = [];
    for (const h of sorted) {
      if (!seenLabels.has(h.parseLabel)) {
        seenLabels.add(h.parseLabel);
        parses.push({ label: h.parseLabel, features: h.features });
      }
    }

    candidates.push({
      token: rawToken,
      normalizedToken,
      lemma: {
        id: primary.lemmaId,
        headword: primary.headword,
        macronizedHeadword: primary.macronizedHeadword,
        fullQuantityHeadword: primary.fullQuantityHeadword,
        uncontractedHeadword: primary.uncontractedHeadword,
        koineHeadword: primary.koineHeadword,
        defaultAccent: primary.defaultAccent,
      },
      partOfSpeech: primary.partOfSpeech,
      gloss: primary.gloss,
      parses,
      dialect: primary.dialect,
      koineRegister: primary.koineRegister,
      isIrregular: primary.isIrregular,
      irregularityNote: primary.irregularityNote,
      accentAnalysis: primary.accentAnalysis,
      morphologyTrace: primary.morphologyTrace,
      attestation: primary.attestation,
      isPoeticOnly: primary.isPoeticOnly,
      isHypothetical: primary.isHypothetical,
      confidence: baseConfidence,
      sources: primary.sources,
      provenance: 'curated-lexicon',
    });
  }

  return candidates.sort((a, b) => b.confidence - a.confidence);
}

/** Heuristic morphological suffix/augment stripper for unlisted regular Greek forms. */
function heuristicLemmatize(rawToken: string, citationToken: string): LemmatizationCandidate[] {
  const bare = stripDiacritics(citationToken);
  if (bare.length < 3) return [];

  const results: LemmatizationCandidate[] = [];

  // Common augmented 1st aorist active (-σα, -σας, -σε, -σεν, -σαμεν, -σατε, -σαν)
  const aorMatch = bare.match(/^ε(.+?)(σαμεν|σατε|σας|σαν|σεν|σε|σα)$/);
  if (aorMatch && aorMatch[1].length >= 2) {
    const stem = aorMatch[1];
    const ending = aorMatch[2];
    const guessHeadword = `${stem}ω`;
    results.push({
      token: rawToken,
      normalizedToken: citationToken,
      lemma: {
        headword: guessHeadword,
        defaultAccent: { position: 'recessive', label: 'Recessive finite verb', ruleSummary: 'Finite verb forms take recessive accent (Smyth §424).', smythRef: 'Smyth §424' },
      },
      partOfSpeech: 'verb',
      gloss: 'algorithmically lemmatized 1st-aorist form (enable AI fallback for lexical gloss)',
      parses: [{ label: `Aor. Ind. Act. (ending -${ending})`, features: { tense: 'Aor', voice: 'Act', mood: 'Ind' } }],
      dialect: 'Attic / Koine',
      isIrregular: false,
      accentAnalysis: {
        positionType: classifyAccentPosition(citationToken),
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: 'Recessive finite verb accent.',
        smythRef: 'Smyth §424',
      },
      morphologyTrace: {
        augmentOrReduplication: 'ἐ- (syllabic augment)',
        rootOrStem: stem,
        ending: `-${ending}`,
      },
      attestation: 'attic-prose',
      isPoeticOnly: false,
      isHypothetical: false,
      confidence: 0.68,
      sources: [{ authority: 'Smyth', citation: '§542', note: 'Regular sigmatic 1st aorist morphology.' }],
      provenance: 'deterministic-rules',
    });
  }

  // Common 2nd-declension nominal endings (-ου, -ῳ, -ον, -οι, -ων, -οις, -ους)
  const nom2Match = bare.match(/^(.+?)(ους|οις|ου|ων|ον|οι|ος)$/);
  if (nom2Match && nom2Match[1].length >= 2 && results.length === 0) {
    const stem = nom2Match[1];
    const ending = nom2Match[2];
    results.push({
      token: rawToken,
      normalizedToken: citationToken,
      lemma: {
        headword: `${stem}ος`,
        defaultAccent: { position: 'persistent-penult', label: 'Persistent nominal accent', ruleSummary: '2nd-declension o-stem persistent accent (Smyth §231).', smythRef: 'Smyth §231' },
      },
      partOfSpeech: 'noun',
      gloss: 'algorithmically lemmatized 2nd-declension form',
      parses: [{ label: `2nd Decl. (ending -${ending})`, features: {} }],
      dialect: 'Attic / Koine',
      isIrregular: false,
      accentAnalysis: {
        positionType: classifyAccentPosition(citationToken),
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: 'Nominal persistent accent.',
        smythRef: 'Smyth §231',
      },
      morphologyTrace: {
        rootOrStem: `${stem}-`,
        ending: `-${ending}`,
      },
      attestation: 'attic-prose',
      isPoeticOnly: false,
      isHypothetical: false,
      confidence: 0.62,
      sources: [{ authority: 'Smyth', citation: '§231' }],
      provenance: 'deterministic-rules',
    });
  }

  return results;
}

/** Single-word deterministic lemmatizer (does not recurse into crasis decomposition). */
export function lemmatizeSingleWordDeterministic(rawQuery: string, dialectMode: DialectMode = 'attic'): LemmatizationResponse {
  const converted = normalizeGreekInput(rawQuery);
  const { normalized: ortho } = canonicalizeOrthography(converted);
  const cleanSurface = stripQuantityMarks(ortho).replace(/[.,;·?!«»"()]/g, '').trim();
  const citation = stripEncliticThrowback(graveToAcute(cleanSurface));

  if (!citation) {
    return {
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: '',
      dialectMode,
      tokenKind: 'single-word',
      candidates: [],
    };
  }

  const { exact, bare } = ensureIndex();

  // 1. Exact polytonic match (also try lowercase for sentence-initial capitals)
  const exactKey = citation.toLowerCase().normalize('NFC');
  const exactHits = exact.get(exactKey);
  if (exactHits && exactHits.length > 0) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: citation,
      dialectMode,
      tokenKind: 'single-word',
      candidates: groupHitsToCandidates(rawQuery, citation, exactHits, 0.99, dialectMode),
    });
  }

  // Also test exact original surface before stripping throwback (e.g., ἔστι vs ἐστί)
  const cleanLower = cleanSurface.toLowerCase().normalize('NFC');
  const cleanHits = exact.get(cleanLower);
  if (cleanHits && cleanHits.length > 0) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: citation,
      dialectMode,
      tokenKind: 'single-word',
      candidates: groupHitsToCandidates(rawQuery, citation, cleanHits, 0.97, dialectMode),
    });
  }

  // 2. Diacritic-stripped curated match (catches accentless input, unaccented enclitics, Attic/Koine accent shifts like ἴδε vs ἰδέ)
  const bareKey = stripDiacritics(citation);
  const bareHits = bare.get(bareKey);
  if (bareHits && bareHits.length > 0) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: citation,
      dialectMode,
      tokenKind: 'single-word',
      candidates: groupHitsToCandidates(rawQuery, citation, bareHits, 0.9, dialectMode),
    });
  }

  // 2.5. Deterministic Preverb Compound Decomposition (e.g., κατόψεσθαι → κατ- + ὄψεσθαι → καθορῶ / καθοράω)
  const preverbSplits = findPreverbSplits(citation);
  const compoundHits: IndexedFormEntry[] = [];
  for (const split of preverbSplits) {
    const simplexHits = bare.get(split.bareRemainder);
    if (!simplexHits || simplexHits.length === 0) continue;

    for (const h of simplexHits) {
      if (h.partOfSpeech !== 'verb') continue;
      const simplexOnset = classifyGreekOnset(h.surface);
      if (!onsetMatchesPreverbRequirement(simplexOnset, split.requires)) continue;

      const compHeadword = attachPreverbToGreekForm(split.spec, h.headword);
      const compUncontr = h.uncontractedHeadword ? attachPreverbToGreekForm(split.spec, h.uncontractedHeadword) : undefined;
      const compMacron = h.macronizedHeadword ? attachPreverbToGreekForm(split.spec, h.macronizedHeadword) : undefined;
      const compFullQty = h.fullQuantityHeadword ? attachPreverbToGreekForm(split.spec, h.fullQuantityHeadword) : undefined;
      const compKoine = h.koineHeadword ? attachPreverbToGreekForm(split.spec, h.koineHeadword) : undefined;
      const preverbNote =
        simplexOnset === 'rough'
          ? `${split.spec.canonical}- → ${split.spec.beforeRoughVowel}- (elided & aspirated before rough breathing of ${h.surface})`
          : simplexOnset === 'smooth'
            ? `${split.spec.canonical}- → ${split.spec.beforeSmoothVowel}- (elided, unaspirated before smooth breathing of ${h.surface})`
            : `${split.spec.canonical}- + ${h.surface}`;

      compoundHits.push({
        ...h,
        surface: citation,
        lemmaId: h.lemmaId ? `compound-${stripDiacritics(split.spec.canonical)}-${h.lemmaId}` : undefined,
        headword: compHeadword,
        macronizedHeadword: compMacron,
        fullQuantityHeadword: compFullQty,
        uncontractedHeadword: compUncontr,
        koineHeadword: compKoine,
        gloss: `compound (${split.spec.canonical} + ${h.uncontractedHeadword ?? h.headword}): ${h.gloss}`,
        morphologyTrace: {
          ...h.morphologyTrace,
          preverb: preverbNote,
          rootOrStem: h.morphologyTrace.rootOrStem
            ? `${split.spec.canonical}- + ${h.morphologyTrace.rootOrStem}`
            : `${split.spec.canonical}- + ${h.surface}`,
        },
      });
    }
  }
  if (compoundHits.length > 0) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: citation,
      dialectMode,
      tokenKind: 'single-word',
      candidates: groupHitsToCandidates(rawQuery, citation, compoundHits, 0.94, dialectMode),
    });
  }

  // 3. Heuristic morphological fallback for regular unlisted forms
  const heuristic = heuristicLemmatize(rawQuery, citation);
  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'lemmatize',
    query: rawQuery,
    normalizedQuery: citation,
    dialectMode,
    tokenKind: 'single-word',
    candidates: heuristic,
  });
}

/** Main deterministic lemmatizer entry point (supports both single words and fused crasis tokens). */
export function lemmatizeDeterministic(rawQuery: string, dialectMode: DialectMode = 'attic'): LemmatizationResponse {
  const converted = normalizeGreekInput(rawQuery);
  const { normalized: ortho } = canonicalizeOrthography(converted);
  const cleanSurface = stripQuantityMarks(ortho).replace(/[.,;·?!«»"()]/g, '').trim();
  const citation = stripEncliticThrowback(graveToAcute(cleanSurface));

  if (!citation) {
    return {
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: '',
      dialectMode,
      tokenKind: 'single-word',
      candidates: [],
    };
  }

  // Check curated & productive crasis BEFORE single-word lookup (strict diacritic guards prevent false positives)
  const crasisAnalyses = analyzeCrasisToken(cleanSurface, dialectMode, lemmatizeSingleWordDeterministic);
  if (crasisAnalyses.length > 0) {
    return deepNormalizeCombiningQuantities({
      schemaVersion: '1.2.0',
      operation: 'lemmatize',
      query: rawQuery,
      normalizedQuery: citation,
      dialectMode,
      tokenKind: 'crasis',
      crasisAnalyses,
      candidates: [],
    });
  }

  return lemmatizeSingleWordDeterministic(rawQuery, dialectMode);
}
