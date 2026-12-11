/**
 * Scholarly Methodology, Accuracy, Provenance, and Design Decisions Metadata.
 * Served programmatically at GET /api/v1/about and rendered in the About workspace tab.
 */

import type { AboutResponse } from './types.ts';
import { CURATED_NOMINALS } from './lexiconNominals.ts';
import { CURATED_PRONOUNS } from './lexiconPronouns.ts';
import { CURATED_VERBS } from './lexiconVerbs.ts';
import { FUNCTION_WORDS } from './lemmatizer.ts';
import { SAMPLE_EXCERPTS } from './excerptAnalyzer.ts';
import { DCC_CORPUS_COUNT } from './dccCorpus.ts';
import { deepNormalizeCombiningQuantities } from './greekUnicode.ts';

export type OpenCorpusStatsInput = NonNullable<AboutResponse['corpusCoverage']['openCorpus']>;

export function getAboutMetadata(openCorpusStats?: OpenCorpusStatsInput): AboutResponse {
  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'about',
    project: {
      name: 'Grammatikē',
      greekTitle: 'Γραμματική',
      summary:
        'A Classical Greek decliner, conjugator, lemmatizer, and multi-word phonological/morphological excerpt analyzer designed for transparent philological annotation and reproducible programmatic consumption.',
      primaryDialect:
        'Classical Attic prose (5th–4th c. BCE), with explicit annotations for poetic-only, tragic, Epic, Ionic, and reconstructed/hypothetical forms.',
      secondaryDialect:
        'Broad Hellenistic Koine (Polybius, Epictetus, Septuagint [LXX], and New Testament [NT]), tracked both inline within Attic tables and via a dedicated Koine mode.',
      outOfScope: [
        'Syntactic parsing, dependency trees, and clause-level constituent analysis',
        'Contextual semantic disambiguation and literary translation',
        'Quantitative poetic scansion and metrical colometry',
        'Mycenaean (Linear B), Aeolic/Doric literary paradigms beyond isolated lexical cross-references, and Medieval/Modern Greek',
      ],
    },
    corpusCoverage: {
      curatedNominals: CURATED_NOMINALS.length + CURATED_PRONOUNS.length,
      curatedVerbs: CURATED_VERBS.length,
      curatedFunctionWords: FUNCTION_WORDS.length,
      dccCoreEntries: DCC_CORPUS_COUNT,
      sampleExcerpts: SAMPLE_EXCERPTS.length,
      fallbackModel: 'gemini-4-hydrogen (off by default; opt-in via allowAiFallback: true)',
      ...(openCorpusStats ? { openCorpus: openCorpusStats } : {}),
    },
    provenanceTiers: [
      {
        tier: 'curated-lexicon',
        label: 'Curated Philological Lexicon + Approved Overrides',
        authoritative: true,
        deterministic: true,
        description:
          'Hand-verified nominal, pronominal (article, personal, intensive, reflexive, reciprocal, demonstrative, relative, interrogative, indefinite, and negative), and verbal paradigms, principal parts, accent exceptions, vowel lengths, uncontracted proto-forms, and register-tagged Koine shifts cross-checked against standard reference grammars (Smyth, LSJ, Veitch, Mastronarde, Probert, Allen, BDF, Horrocks), supplemented by the 517-lemma Dickinson College Commentaries (DCC) Greek Core Vocabulary (CC BY-SA 3.0) and approved Firestore curator overrides.',
        recommendedScholarlyUse:
          'Suitable for pedagogical reference, paradigm verification, and deterministic computational pipelines; every entry cites the governing reference sections or curator override.',
      },
      {
        tier: 'open-corpus',
        label: 'Open-Corpus SQLite Lexicon (Perseus Morpheus, Middle Liddell, MorphGNT, Abbott-Smith)',
        authoritative: false,
        deterministic: true,
        description:
          'Server-side read-only SQLite lexical base (103,000+ Classical Attic, LSJ, and Broad Koine lemmas across all parts of speech) compiled from all entries in Middle Liddell, Perseus Morpheus stemlib & irregular-form tables (including LSJ nominals, verbs, compounds, and indeclinables), MorphGNT morphological-lexicon, and Abbott-Smith NT/Koine definitions. Supplies deterministic nominal declension tables (39 Attic/Koine templates), stem- and compound-guided verbal conjugation matrices, honest indeclinable and gloss-only cards, and lightweight stem-class-validated reverse lemmatization.',
        recommendedScholarlyUse:
          'Broad deterministic coverage for Attic and Hellenistic reading and paradigm lookup; clearly separated from hand-curated philology. Verify rare or defective principal parts against LSJ or Veitch and promote corrections via Curator Overrides.',
      },
      {
        tier: 'deterministic-rules',
        label: 'Deterministic Attic Rule Engine',
        authoritative: false,
        deterministic: true,
        description:
          'Algorithmic Attic morphology covering regular 1st/2nd-declension nouns (-η, pure -ᾱ, impure -ᾰ, masc. -ης/-ᾱς, -ος, -ον), productive 3rd-declension stems (-μα/-ματος, -σις/-σεως, neuter -ος/-ους, -εύς/-έως, labial/velar/dental stop-stems), regular adjectives (-ος/-η/-ον, -ής/-ές, -ύς/-εῖα/-ύ, -ων/-ον) with rhythmic comparative/superlative (-ότερος vs. -ώτερος) and -ως adverbs, plus stop-stem, liquid/nasal, contract, -νυμι, vowel-augmented, and preverb-compound verbs with verbal adjectives (-τός, -τέος).',
        recommendedScholarlyUse:
          'Reproducible baseline for unlisted regular stems; verify lexical gender, defective tense systems, deponency, and unexpected stem grades against LSJ or Veitch.',
      },
      {
        tier: 'ai-assisted',
        label: 'Optional Gemini AI Fallback',
        authoritative: false,
        deterministic: false,
        description:
          'Invoked strictly when a query falls outside the curated lexicon, open-corpus SQLite base, and deterministic rules (or on explicit request for a gloss-only lemma) and allowAiFallback is enabled. Output is constrained to the project JSON schema and unconditionally stamped provenance: "ai-assisted".',
        recommendedScholarlyUse:
          'Exploratory triage for unlisted or gloss-only rare lemmas only. Off by default; opt in via allowAiFallback: true only when needed, and verify AI-assisted output against LSJ, Veitch, or TLG attestations before citing as philological evidence.',
      },
    ],
    accuracyAndVerification: {
      attestationDiscipline:
        'Attic prose forms (attic-prose) are strictly separated from forms attested only in poetry (poetic-only), Homer/Epic (epic-only), Ionic (ionic), Broad Hellenistic Koine (koine-only), defective/unattested paradigm slots (unattested-slot), and reconstructed historical or analogical forms prefixed with an asterisk (hypothetical, *).',
      regularityClassification:
        'Rather than collapsing all non-trivial morphology into a single irregular flag, verbal principal parts distinguish expected-regular, regular-phonological (predictable sound-law outcomes with explicit root derivations), irregular, suppletive, and defective stems. Individual inflected cells separately track morphological irregularity (irreg.) and irregular accent placement (acc. irreg.).',
      knownLimitations: [
        'Unlisted third-declension nouns, athematic -μι compounds, and defective/suppletive verbs outside the curated lexicon rely on either rule heuristics or optional AI fallback.',
        'Dichronous vowel quantities (α, ι, υ) are marked only where established by meter, etymology, or grammarian tradition; ambiguous or disputed quantities are left unmarked rather than guessed.',
        'Multi-word excerpt analysis operates strictly at the morphological, phonological, accentual/sandhi, and orthographic levels; homographs (e.g., ambiguous neuter Nom./Acc. or 1sg/3pl Imperfect) are listed as ranked morphological candidates without syntactic disambiguation.',
        'Crasis, elision, and enclitic chains are recognized against curated Attic/Koine inventories and phonological rules; rare poetic crases or manuscript-specific editorial punctuation conventions may require manual review.',
      ],
      reproducibilityNote:
        'All API endpoints (POST /api/v1/lookup, /lemmatize, and /analyze-excerpt) default to allowAiFallback: false for 100% deterministic batch runs; filter responses by schemaVersion ("1.2.0") and provenance ("curated-lexicon", "open-corpus", or "deterministic-rules").',
    },
    scholarlyChoices: [
      {
        id: 'combining-vowel-lengths',
        category: 'Unicode & Orthography',
        title: 'Combining Diacritics for Vowel Lengths (Never Precomposed)',
        decision:
          'All Greek vowel-length annotations are encoded exclusively with trailing combining macron (U+0304) and combining breve (U+0306) placed after the base+breathing+tone+iota-subscript glyph, deliberately avoiding precomposed Greek length characters (U+1FB0/U+1FB1, U+1FD0/U+1FD1, U+1FE0/U+1FE1).',
        rationale:
          'Placing U+0304/U+0306 outside the tone allows the vowel-length indicator to appear visibly above/outside accents and breathings as an explicit analytical layer rather than fusing into precomposed glyphs that break accent stacking in most fonts. It also keeps length marking cleanly separable from standard critical orthography: stripping U+0304/U+0306 yields standard polytonic Unicode.',
        examples: [
          'χώρᾱ = α (U+03B1) + combining macron (U+0304), not precomposed ᾱ (U+1FB1)',
          'λύ̄ω = ύ (U+03CD) + combining macron (U+0304), macron outside/above acute',
          'θά̆λᾰττᾰ = ά (U+03AC) + combining breve (U+0306), breve outside/above acute',
        ],
        caveats:
          'Because this is a deliberate, unconventional Unicode encoding choice, downstream systems expecting NFC-precomposed ᾱ/ᾰ should normalize or read the unmacronized critical-edition form field directly.',
      },
      {
        id: 'dichronous-quantity-policy',
        category: 'Phonology',
        title: 'Non-Redundant Dichronous Vowel Marking & Koine Isochrony',
        decision:
          'Quantity marks appear only on the three ambiguous dichronous vowels (α, ι, υ) where length is known from scholarship; η, ω, diphthongs, and circumflexed vowels never carry redundant macrons. Switching to Koine mode hides quantity marks by default (standard orthography) while preserving the historical Attic quantity basis inside the Form Inspector and JSON metadata.',
        rationale:
          'By the Hellenistic period, phonemic vowel length had collapsed into isochrony (Allen, Vox Graeca; Horrocks), so printing macrons on Koine forms would be anachronistic—yet critical editions of Polybius, Epictetus, the LXX, and the NT retain written accents governed by historical Attic quantities alongside genuine Koine accent shifts (e.g., οἴδαμεν, ἴδε).',
        examples: [
          'Attic λύ̄ω (long ῡ in Present/Future/Aorist, short ῠ in Perfect λέλῠκα)',
          'Koine mode hides macrons on θάλασσα and οἴδαμεν while exposing Attic quantity basis and isochrony notes on inspection',
        ],
      },
      {
        id: 'broad-koine-registers',
        category: 'Dialectology',
        title: 'Broad Hellenistic Koine with Register Stratification',
        decision:
          'Secondary Koine support models broad Hellenistic prose across Polybius, Epictetus, the Septuagint, and the New Testament rather than equating Koine solely with NT Greek, tagging shifts by register: general, literary, lxx-nt, and vernacular.',
        rationale:
          'Hellenistic Greek varies sharply by register: pan-Koine orthography (-σσ-/-ρσ-, γίνομαι, ναός) spans all authors, whereas morphological leveling (εἶπα, ἦλθαν, ἤμην, -οσαν) is concentrated in LXX/NT/vernacular prose, and the optative remains active in Polybius while contracting in LXX/NT (with the future optative extinct and the dual obsolete across living Koine).',
        examples: [
          'general: θάλασσα, γίνομαι, ναός, οἴδαμεν, ἤμην',
          'literary: productive present/aorist optative in Polybius vs. waning formulaic optative in LXX/NT',
          'lxx-nt: εἶπα, ἦλθαν, ἔλαβαν, ἤτω, ἐλάβοσαν',
        ],
      },
      {
        id: 'attic-contraction-uncontracted',
        category: 'Morphology',
        title: 'Dual Contracted & Uncontracted Representation',
        decision:
          'Contract headwords, principal parts, and inflected cells expose both the contracted Attic surface form and the uncontracted proto-form/Ionic-Epic counterpart, alongside the specific contraction rule applied.',
        rationale:
          'Lexica (LSJ) cite contract verbs in uncontracted form (τιμάω, ποιέω, δηλόω), whereas Attic prose uses contracted forms (τιμῶ, ποιῶ, δηλῶ). Exposing both—and distinguishing spurious diphthongs (ει, ου) from genuine diphthongs in forms like τιμᾶν (no iota subscript) and δηλοῦν (not *δηλοῖν)—makes Attic phonology transparent.',
        examples: [
          'τιμάω / τιμῶ (Inf. τιμᾶν < τιμάειν, no iota subscript)',
          'νόος / νοῦς; γένεος / γένους; κρινέω / κρινῶ (liquid future)',
        ],
      },
      {
        id: 'accent-rules-and-exceptions',
        category: 'Accentuation',
        title: 'Default Accent Profiles, Per-Form Rules, and Exception Flagging',
        decision:
          'Every lemma states its default accent pattern (recessive for finite verbs; persistent antepenult/penult/ultima for nominals; enclitic/proclitic defaults), every cell explains the exact law governing its surface accent, and genuine historical exceptions are explicitly flagged acc. irreg.',
        rationale:
          'Distinguishing lawful phonological shifts (three-syllable law, final-trochee/sōtēra law, oxytone gen./dat. circumflex, non-recessive infinitives/participles) from genuine morphological exceptions prevents learners and scripts from conflating regular morphophonemics with true irregularities.',
        examples: [
          'Irregular oxytone 2nd aorist imperatives: εἰπέ, ἐλθέ, εὑρέ, ἰδέ, λαβέ (Attic) vs. Koine ἴδε',
          'Quantitative metathesis exception: πόλεως, πόλεων, νεώς (apparent violation of three-syllable law)',
          'Monosyllabic 3rd-decl. shift exceptions: παίδων, πάντων / πᾶσι',
        ],
      },
      {
        id: 'excerpt-sandhi-no-syntax',
        category: 'Connected Text',
        title: 'Phonology, Accent Sandhi, Multi-Word Crasis & Orthography Without Syntactic Assumptions',
        decision:
          'Multi-word excerpt analysis models word-boundary phonological and accentual phenomena (grave shift, interrogative τίς/τί retention, enclitic throwback/retention/chains, proclitic accent gain, elision with rough-breathing aspiration and accent retraction, crasis, aphaeresis, movable -ν, οὐ/οὐκ/οὐχ, ἐκ/ἐξ) plus epigraphic and editorial orthography (lunate sigma ϲ/Ϲ, iota adscript τῶι → τῷ), while explicitly excluding syntax. Fused crasis tokens (tokenKind: "crasis") carry structured crasisAnalyses[*] with ordered underlying word constituents, each holding its own independent lemmatization candidates rather than flattening distinct words into a single candidate list.',
        rationale:
          'Boundary phonology, multi-word crasis decomposition, and orthography can be analyzed deterministically with high precision, whereas full Classical Greek syntactic parsing introduces substantial ambiguity and theory-dependent assumptions outside a morphological workbench.',
      },
      {
        id: 'unsubsetted-polytonic-typography',
        category: 'Typography & Rendering',
        title: 'Unsubsetted Local Polytonic Fonts (EB Garamond, Noto Sans, Noto Sans Mono)',
        decision:
          'All three font families—EB Garamond (workhorse serif), Noto Sans (UI/commentary), and Noto Sans Mono (JSON/Schema)—plus Gentium Plus fallback are served locally as complete, unsubsetted TTFs with OpenType GPOS/mark/mkmk tables intact.',
        rationale:
          'CDN unicode-range subsetting (such as Google Fonts) splits Greek blocks from combining diacritics, strips U+0306 altogether, and isolates U+0304 in Latin subsets—causing browsers to fail cluster shaping on marked Greek (χώρᾱ, πρά̄ττω, λύ̄ω) and silently fall back to mismatched system fonts. Serving unsubsetted fonts eliminates fallback across serif, sans-serif, and monospace views.',
      },
      {
        id: 'open-corpus-sqlite-and-overrides',
        category: 'Lexicon Architecture',
        title: 'Server-Only Open-Corpus SQLite Base + PII-Free Firestore Curator Overrides',
        decision:
          'The 103k+ open-corpus lexicon lives exclusively in a read-only server-side SQLite database (Node 22 built-in node:sqlite) queried via /api/v1/* rather than inflating the browser bundle. Curator edits and approved promotions live in a PII-free Firestore lexicon_overrides collection cached in Express memory with TTL and instant refresh, taking precedence over SQLite.',
        rationale:
          'Keeping the bulk morphological stem tables server-side preserves instant client load times while enabling full Attic/Koine paradigm generation, honest gloss-only rare-lemma entries, and lightweight stem-driven reverse lemmatization (indexed nominal/verbal stems + compact Morpheus irregular forms without heavy running-text dumps).',
      },
      {
        id: 'staged-lexicon-and-reports-governance',
        category: 'Curation & Governance',
        title: 'Staged AI Candidates, Curator Overrides & Engine Reports (Firestore)',
        decision:
          'AI-assisted discoveries are never silently promoted into the authoritative lexicon. Instead, compact lexical candidates are staged in Firestore (staged_lexicon) with explicit pending-review status until approved—at which point they mirror automatically into lexicon_overrides—while missing morphological rules, sandhi gaps, and scholar-flagged corrections are logged in a deduplicated engine_reports queue.',
        rationale:
          'Separating unverified LLM output and open-corpus bulk imports from hand-curated philology protects provenance discipline while allowing curators to promote or refine any entry live.',
      },
    ],
    authoritativeSources: [
      {
        shortName: 'Smyth',
        fullCitation: 'Herbert Weir Smyth, Greek Grammar, rev. Gordon M. Messing (Harvard University Press, 1956).',
        scopeInEngine: 'Primary citation system for Attic morphology, contraction (§59, §385–394), accentuation (§154–187, §205–216, §424–425), sandhi (§62–76, §124–137), and irregular paradigms.',
      },
      {
        shortName: 'LSJ',
        fullCitation: 'H. G. Liddell, R. Scott, and H. S. Jones, A Greek-English Lexicon, 9th ed. with Revised Supplement (Oxford, 1996).',
        scopeInEngine: 'Headword conventions, dialectal distribution (Attic prose vs. poetic, tragic, Ionic, Epic, Hellenistic), and lexical attestations.',
      },
      {
        shortName: 'Veitch',
        fullCitation: 'William Veitch, Greek Verbs Irregular and Defective (Oxford: Clarendon Press, 1887).',
        scopeInEngine: 'Verification of defective, suppletive, poetic-only, and unattested verbal principal parts.',
      },
      {
        shortName: 'Mastronarde',
        fullCitation: 'Donald J. Mastronarde, Introduction to Attic Greek, 2nd ed. (University of California Press, 2013).',
        scopeInEngine: 'Principal-part stem derivations, Attic prose norms, and dichronous vowel-length markings.',
      },
      {
        shortName: 'Probert',
        fullCitation: 'Philomen Probert, A New Short Guide to the Accentuation of Ancient Greek (Bristol Classical Press, 2003).',
        scopeInEngine: 'Default accent classifications, enclitic/proclitic interactions, and historical explanations of irregular nominal and verbal accents.',
      },
      {
        shortName: 'Allen (Vox Graeca)',
        fullCitation: 'W. Sidney Allen, Vox Graeca: A Guide to the Pronunciation of Classical Greek, 3rd ed. (Cambridge University Press, 1987).',
        scopeInEngine: 'Attic vowel-quantity reconstructions, spurious diphthongs, and the Hellenistic transition to isochrony.',
      },
      {
        shortName: 'BDF',
        fullCitation: 'F. Blass, A. Debrunner, and R. W. Funk, A Greek Grammar of the New Testament and Other Early Christian Literature (University of Chicago Press, 1961).',
        scopeInEngine: 'Koine morphological leveling (εἶπα, ἦλθαν, οἴδαμεν, ἤμην), pan-Koine orthography, movable -ν expansion, and LXX/NT register distinctions.',
      },
      {
        shortName: 'Horrocks',
        fullCitation: 'Geoffrey Horrocks, Greek: A History of the Language and Its Speakers, 2nd ed. (Wiley-Blackwell, 2010).',
        scopeInEngine: 'Diachronic framework for Broad Hellenistic Koine (Polybius, Epictetus, papyri, LXX, NT), loss of vowel-length contrast, dual obsolescence, and optative contraction.',
      },
      {
        shortName: 'Goodwin',
        fullCitation: 'William Watson Goodwin, A Greek Grammar, rev. ed. (Macmillan, 1894).',
        scopeInEngine: 'Cross-reference for Attic verb paradigms, contract rules, and dialectical variants.',
      },
      {
        shortName: 'DCC Greek Core (CC BY-SA 3.0)',
        fullCitation: 'Dickinson College Commentaries, Greek Core Vocabulary (517 highest-frequency Classical Greek lemmas), licensed under CC BY-SA 3.0 (https://dcc.dickinson.edu/greek-core-list).',
        scopeInEngine: 'Open-licensed lexical backbone supplying headwords, genitives, genders, principal parts, and glosses for deterministic Attic/Koine inflection and lemmatization.',
      },
      {
        shortName: 'Perseus Morpheus (CC BY-SA 3.0 US)',
        fullCitation: 'Perseus Digital Library, Morpheus Ancient Greek Morphological Analyzer stemlib & irreg tables (Tufts University / PerseusDL), licensed under CC BY-SA 3.0 US.',
        scopeInEngine: 'Open-corpus nominal declension stem classes, attested verbal tense stems, compound verb links, and compact irregular-form lemmatization table.',
      },
      {
        shortName: 'Middle Liddell (CC BY-SA 3.0 US)',
        fullCitation: 'H. G. Liddell and R. Scott, An Intermediate Greek-English Lexicon (TEI XML edition, Perseus Digital Library), licensed under CC BY-SA 3.0 US.',
        scopeInEngine: 'Classical Greek headword orthography and concise English glosses for the open-corpus SQLite lexicon.',
      },
      {
        shortName: 'MorphGNT Morphological Lexicon (CC BY-SA / MIT)',
        fullCitation: 'James Tauber et al., MorphGNT morphological-lexicon (lexemes.yaml), licensed under CC BY-SA 3.0 / MIT (https://github.com/morphgnt/morphological-lexicon).',
        scopeInEngine: 'Broad Koine / New Testament lemma inventory, part-of-speech classification, and citation-form cross-references.',
      },
      {
        shortName: 'Abbott-Smith (Public Domain / CC0)',
        fullCitation: 'G. Abbott-Smith, A Manual Greek Lexicon of the New Testament (TEI XML edition, public domain / CC0).',
        scopeInEngine: 'Koine and New Testament English glosses and attestation flags for Hellenistic entries in the open-corpus lexicon.',
      },
    ],
  });
}
