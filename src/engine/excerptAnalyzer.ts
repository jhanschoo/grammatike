/**
 * Multi-Word Classical Attic & Broad Hellenistic Koine Excerpt Analyzer.
 * Tracks morphological, phonological, accentual/sandhi, and orthographic phenomena
 * across connected Greek text. Syntax, clause structure, and translation are explicitly out of scope.
 */

import type {
  BoundaryPhenomenon,
  DialectMode,
  ExcerptAnalysisResponse,
  ExcerptTokenAnalysis,
} from './types.ts';
import {
  canonicalizeOrthography,
  deepNormalizeCombiningQuantities,
  graveToAcute,
  hasAcuteOnUltima,
  hasDoubleAccent,
  hasGraveOnUltima,
  normalizeGreekInput,
  startsWithRoughBreathing,
  startsWithVowel,
  stripDiacritics,
  stripEncliticThrowback,
  stripQuantityMarks,
} from './greekUnicode.ts';
import { lemmatizeSingleWordDeterministic } from './lemmatizer.ts';
import { analyzeCrasisToken } from './crasis.ts';

export const EXCERPT_SCOPE_NOTE =
  'Morphological, phonological, accentual/sandhi, and orthographic analysis only. Syntax, clause structure, constituent parsing, and translation are explicitly out of scope.';

interface ElisionEntry {
  full: string;
  aspirated?: boolean;
  retractedFrom?: string;
  note: string;
}

const ELISION_MAP: Record<string, ElisionEntry> = {
  'δ': { full: 'δέ', note: 'Elision of short final -ε in postpositive δέ (Smyth §70).' },
  'τ': { full: 'τε', note: 'Elision of short final -ε in enclitic τε (Smyth §70).' },
  'γ': { full: 'γε', note: 'Elision of short final -ε in enclitic γε (Smyth §70).' },
  'αλλ': { full: 'ἀλλά', note: 'Elision of final -α in oxytone conjunction ἀλλά (accent lost; Smyth §70, §174a).' },
  'παρ': { full: 'παρά', note: 'Elision of final -α in oxytone preposition παρά (accent lost; Smyth §174a).' },
  'δι': { full: 'διά', note: 'Elision of final -α in oxytone preposition διά (accent lost; Smyth §174a).' },
  'απ': { full: 'ἀπό', note: 'Elision of final -ο in ἀπό before smooth breathing (Smyth §70).' },
  'αφ': { full: 'ἀπό', aspirated: true, note: 'Elision of ἀπό + regressive aspiration (π → φ) before following rough breathing (Smyth §70, §124).' },
  'επ': { full: 'ἐπί', note: 'Elision of final -ι in ἐπί before smooth breathing (Smyth §70).' },
  'εφ': { full: 'ἐπί', aspirated: true, note: 'Elision of ἐπί + regressive aspiration (π → φ) before following rough breathing (Smyth §70, §124).' },
  'κατ': { full: 'κατά', note: 'Elision of final -α in κατά before smooth breathing (Smyth §70).' },
  'καθ': { full: 'κατά', aspirated: true, note: 'Elision of κατά + regressive aspiration (τ → θ) before following rough breathing (Smyth §70, §124).' },
  'μετ': { full: 'μετά', note: 'Elision of final -α in μετά before smooth breathing (Smyth §70).' },
  'μεθ': { full: 'μετά', aspirated: true, note: 'Elision of μετά + regressive aspiration (τ → θ) before following rough breathing (Smyth §70, §124).' },
  'υπ': { full: 'ὑπό', note: 'Elision of final -ο in ὑπό before smooth breathing (Smyth §70).' },
  'υφ': { full: 'ὑπό', aspirated: true, note: 'Elision of ὑπό + regressive aspiration (π → φ) before following rough breathing (Smyth §70, §124).' },
  'ουδ': { full: 'οὐδέ', note: 'Elision of final -ε in οὐδέ (Smyth §70).' },
  'μηδ': { full: 'μηδέ', note: 'Elision of final -ε in μηδέ (Smyth §70).' },
  'τουτ': { full: 'τοῦτο', note: 'Elision of final -ο in demonstrative τοῦτο (Smyth §70).' },
  'ταυτ': { full: 'ταῦτα', note: 'Elision of final -α in demonstrative ταῦτα (Smyth §70).' },
  'πολλ': { full: 'πολλά', retractedFrom: 'πολλά', note: 'Elision of oxytone declined word πολλά triggers accent retraction to the penult: πολλά → πόλλ’ (Smyth §174a).' },
  'ετ': { full: 'ἔτι', note: 'Elision of final -ι in ἔτι (Smyth §70).' },
  'ιν': { full: 'ἵνα', note: 'Elision of final -α in ἵνα (Smyth §70).' },
  'επιδ': { full: 'ἐπιδέ', note: 'Elision of final -ε.' },
  'επ’': { full: 'ἐπί', note: 'Elision of ἐπί.' },
};

const ENCLITIC_BARE = new Set([
  'τισ', 'τι', 'τινοσ', 'τινι', 'τινα', 'τινεσ', 'τινων', 'τισι', 'τισιν',
  'τε', 'γε', 'που', 'πωσ', 'ποτε', 'πω', 'νυν', 'περ', 'τοι',
  'μου', 'μοι', 'με', 'σου', 'σοι', 'σε',
  'ειμι', 'εστι', 'εστιν', 'εσμεν', 'εστε', 'εισι', 'εισιν', 'εστον',
  'φημι', 'φησι', 'φησιν', 'φαμεν', 'φατε', 'φασι', 'φασιν',
]);

const PROCLITIC_BARE = new Set(['ο', 'η', 'οι', 'αι', 'εν', 'εισ', 'εσ', 'εκ', 'εξ', 'ωσ', 'ει', 'ου', 'ουκ', 'ουχ']);

const MOVABLE_NU_FORMS = new Set([
  'εστιν', 'εισιν', 'φησιν', 'φασιν', 'πασιν', 'ανδρασιν', 'γυναιξιν',
  'ειπεν', 'ηλθεν', 'ελαβεν', 'ειδεν', 'οιδεν', 'ισασιν', 'οιδασιν',
  'λυουσιν', 'τιμωσιν', 'ποιουσιν', 'δηλουσιν', 'κρινουσιν', 'ελυεν', 'ελεγεν',
]);

const DIALECT_ORTHOGRAPHY_NOTES: Record<string, { label: string; underlying: string; explanation: string; ref: string }> = {
  'θαλασσα': { label: 'Pan-Koine / Ionic -σσ- orthography', underlying: 'Attic θάλαττα', explanation: 'Pan-Koine/Ionic -σσ- (θάλασσα) instead of Classical Attic -ττ- (θάλαττα); universal in Polybius, Epictetus, LXX, and NT.', ref: 'BDF §34; Horrocks' },
  'θαλασσησ': { label: 'Pan-Koine / Ionic -σσ- orthography', underlying: 'Attic θαλάττης', explanation: 'Pan-Koine/Ionic -σσ- instead of Attic -ττ-.', ref: 'BDF §34' },
  'θαλασσαν': { label: 'Pan-Koine / Ionic -σσ- orthography', underlying: 'Attic θάλατταν', explanation: 'Pan-Koine/Ionic -σσ- instead of Attic -ττ-.', ref: 'BDF §34' },
  'πρασσω': { label: 'Pan-Koine / Ionic -σσ- orthography', underlying: 'Attic πράττω', explanation: 'Pan-Koine/Ionic -σσ- (πράσσω) instead of Classical Attic -ττ- (πράττω).', ref: 'BDF §34' },
  'πρασσειν': { label: 'Pan-Koine / Ionic -σσ- orthography', underlying: 'Attic πράττειν', explanation: 'Pan-Koine/Ionic -σσ- instead of Attic -ττ-.', ref: 'BDF §34' },
  'γινομαι': { label: 'Pan-Koine simplification γιγν- → γιν-', underlying: 'Attic γίγνομαι', explanation: 'Pan-Koine loss of nasalized palatal γ in γίγνομαι → γίνομαι (with compensatory lengthening of ῑ historically).', ref: 'BDF §34; Horrocks' },
  'γινεται': { label: 'Pan-Koine simplification γιγν- → γιν-', underlying: 'Attic γίγνεται', explanation: 'Pan-Koine γίνομαι spelling (Polybius, Epictetus, LXX, NT).', ref: 'BDF §34' },
  'ναοσ': { label: 'Pan-Koine non-Attic vocalism (ναός)', underlying: 'Attic νεώς', explanation: 'Koine adopts non-Attic 2nd-decl. ναός (< *νᾱϝός) instead of Attic quantitative-metathesis νεώς.', ref: 'BDF §44' },
  'ναον': { label: 'Pan-Koine non-Attic vocalism (ναόν)', underlying: 'Attic νεών', explanation: 'Koine ναόν instead of Attic Declension νεών.', ref: 'BDF §44' },
  'ξυν': { label: 'Old Attic / Thucydidean ξύν', underlying: 'Classical/Koine σύν', explanation: 'Old Attic / Thucydidean / poetic spelling ξύν for standard σύν.', ref: 'Smyth §1696' },
  'εσ': { label: 'Old Attic / Ionic ἐς', underlying: 'Classical/Koine εἰς', explanation: 'Old Attic (Thucydides), Ionic, and poetic spelling ἐς for standard εἰς.', ref: 'Smyth §1686' },
  'ειπα': { label: 'Koine 1st-aorist -α leveling on 2nd aorist', underlying: 'Attic εἶπον', explanation: 'Koine extends 1st-aorist -α endings onto 2nd-aorist stem εἶπ- (LXX, NT, Epictetus).', ref: 'BDF §81' },
  'ηλθαν': { label: 'Koine 1st-aorist -αν leveling (3pl)', underlying: 'Attic ἦλθον', explanation: 'Koine 3pl ἦλθαν replaces Attic 2nd-aorist ἦλθον.', ref: 'BDF §81' },
  'ελαβαν': { label: 'Koine 1st-aorist -αν leveling (3pl)', underlying: 'Attic ἔλαβον', explanation: 'Koine 3pl ἔλαβαν replaces Attic 2nd-aorist ἔλαβον.', ref: 'BDF §81' },
  'οιδαμεν': { label: 'Koine paradigmatic leveling (οἴδαμεν)', underlying: 'Attic ἴσμεν', explanation: 'Koine levels singular οἶδ- stem throughout the plural (οἴδαμεν, οἴδατε, οἴδασι), replacing Attic ablaut ἴσμεν.', ref: 'BDF §99' },
  'οιδασ': { label: 'Koine regularized 2sg οἶδας', underlying: 'Attic οἶσθα', explanation: 'Koine replaces archaic Attic 2sg οἶσθα with regularized οἶδας.', ref: 'BDF §99' },
  'ημην': { label: 'Koine middle imperfect ἤμην', underlying: 'Attic ἦ / ἦν', explanation: 'Koine innovates middle 1sg imperfect ἤμην of εἰμί (Epictetus, LXX, NT).', ref: 'BDF §98' },
  'ουθεισ': { label: 'Hellenistic Koine aspiration οὐθείς', underlying: 'Attic οὐδείς', explanation: 'Aspiration of δ before rough breathing of εἷς (standard in Polybius and 3rd–1st c. BCE Koine inscriptions).', ref: 'BDF §33; Horrocks' },
};

function isEncliticToken(surface: string, bare: string): boolean {
  // Interrogative τίς / τί is NEVER enclitic!
  const nfd = surface.normalize('NFD');
  if ((bare === 'τισ' || bare === 'τι') && nfd.includes('\u0301')) {
    return false;
  }
  // Orthotone ἔστι is not acting as unaccented enclitic
  if (bare === 'εστι' || bare === 'εστιν') {
    const clean = stripQuantityMarks(surface);
    if (clean.startsWith('ἔ')) return false;
  }
  return ENCLITIC_BARE.has(bare);
}

/** Curated multi-word sample excerpts for quick-load in the Workbench UI. */
export const SAMPLE_EXCERPTS: {
  id: string;
  title: string;
  dialect: DialectMode;
  summary: string;
  text: string;
}[] = [
  {
    id: 'attic-sandhi',
    title: 'Attic Sandhi, Crasis & Elision',
    dialect: 'attic',
    summary: 'Enclitic throwback, grave shift, crasis (κἀγώ, τἀγαθά), elision + aspiration (καθ’ ἣν / ἀφ’ ὧν), and οὐχ.',
    text: 'ἄνθρωπός τις ἀγαθὸς κἀγὼ καθ’ ἡμέραν τἀγαθὰ πράττομεν· οὐχ ὁρᾷς δ’ ὅτι πόλλ’ ἐστὶν ἐν τῇ πόλει;',
  },
  {
    id: 'koine-shifts',
    title: 'Broad Hellenistic Koine Shifts',
    dialect: 'koine',
    summary: 'Pan-Koine -σσ- (θάλασσαν), γίνομαι, ναόν, 1st-aorist leveling (εἶπα, ἦλθαν), οἴδαμεν, ἤμην, and pre-consonantal movable -ν.',
    text: 'οἴδαμεν γὰρ ὅτι ἤμην παρὰ τὴν θάλασσαν, καὶ εἶπα ὅτι ἦλθαν εἰς τὸν ναὸν καὶ εἶπεν λόγον.',
  },
  {
    id: 'epigraphic-ortho',
    title: 'Epigraphic Iota Adscript & Lunate Sigma',
    dialect: 'attic',
    summary: 'Normalizes lunate sigma (ϲ/Ϲ) and iota adscript (τῶι, τῆι), plus ἐξ before vowel and enclitic chain.',
    text: 'ἐν τῶι λόγωι εἴ πού τίϲ ἐϲτιν ἐξ ἀνδρῶν ἀγαθῶν, οὔ φηϲι τοῦτ’ εἶναι δῶρον.',
  },
  {
    id: 'elision-interrogative',
    title: 'Interrogative τίς, Proclitics & Crasis',
    dialect: 'attic',
    summary: 'Interrogative τίς retaining acute before accented word, proclitic accent gain, θὤπλα crasis, and clause-final οὔ.',
    text: 'τίς ἀνὴρ θὤπλα λαμβάνει; εἴ τις λέγει, ἀλλ’ οὔ.',
  },
];

/** Analyze a multi-word Classical/Koine Greek excerpt for morphology, sandhi, accent shifts, and orthography. */
export function analyzeExcerptDeterministic(
  rawText: string,
  dialectMode: DialectMode = 'attic',
): ExcerptAnalysisResponse {
  const normalizedInput = normalizeGreekInput(rawText);
  const rawChunks = normalizedInput.trim().split(/\s+/).filter(Boolean);

  const tokens: ExcerptTokenAnalysis[] = [];
  const phenomena: BoundaryPhenomenon[] = [];
  let pCounter = 1;

  const pushPhenomenon = (p: Omit<BoundaryPhenomenon, 'id'>) => {
    const id = `ph-${pCounter++}`;
    phenomena.push({ id, ...p });
    for (const idx of p.tokenIndices) {
      if (tokens[idx] && !tokens[idx].phenomenonIds.includes(id)) {
        tokens[idx].phenomenonIds.push(id);
      }
    }
    return id;
  };

  // Pass 1: Tokenize, normalize orthography, detect single-token phenomena (crasis, elision, dialect spelling, orthography)
  for (let i = 0; i < rawChunks.length; i++) {
    const raw = rawChunks[i];
    const punctMatch = raw.match(/([.,;·?!:»")]+)$/);
    const followingPunctuation = punctMatch ? punctMatch[1] : undefined;
    const core = punctMatch ? raw.slice(0, -punctMatch[1].length) : raw;

    const { normalized: orthoNorm, notes: orthoNotes } = canonicalizeOrthography(core);
    const strippedQty = stripQuantityMarks(orthoNorm);
    const citationSurface = stripEncliticThrowback(graveToAcute(strippedQty));
    const bare = stripDiacritics(citationSurface);

    const tokenObj: ExcerptTokenAnalysis = {
      index: i,
      surface: core,
      orthographicNormalized: orthoNorm,
      citationSurface,
      followingPunctuation,
      orthographicNotes: orthoNotes,
      tokenKind: 'single-word',
      phenomenonIds: [],
      candidates: [],
    };
    tokens.push(tokenObj);

    // Orthographic normalization phenomenon (lunate sigma / iota adscript)
    if (orthoNotes.length > 0) {
      pushPhenomenon({
        type: 'orthographic-variant',
        label: 'Orthographic Normalization',
        tokenIndices: [i],
        surfaceSpan: core,
        underlyingSpan: orthoNorm,
        ruleExplanation: orthoNotes.join(' '),
        smythRef: 'Smyth §5, §150',
      });
    }

    // Check Crasis (curated lexicon + productive medial-coronis decomposer)
    const crasisInput = stripEncliticThrowback(strippedQty);
    const crasisAnalyses = analyzeCrasisToken(crasisInput, dialectMode, lemmatizeSingleWordDeterministic);
    if (crasisAnalyses.length > 0) {
      tokenObj.tokenKind = 'crasis';
      tokenObj.crasisAnalyses = crasisAnalyses;
      const primary = crasisAnalyses[0];
      const allUnderlying = crasisAnalyses.map((a) => a.underlyingSpan).join(' / ');
      const altNote =
        crasisAnalyses.length > 1
          ? ` Alternative decomposition: ${crasisAnalyses.slice(1).map((a) => a.underlyingSpan).join(' / ')}.`
          : '';
      pushPhenomenon({
        type: 'crasis',
        label: primary.roughBreathingAspiration
          ? 'Crasis + Rough-Breathing Aspiration'
          : 'Crasis (vowel coalescence across words)',
        tokenIndices: [i],
        surfaceSpan: orthoNorm,
        underlyingSpan: allUnderlying,
        ruleExplanation: `${primary.phonologicalRule}${altNote}`,
        smythRef: primary.smythRef,
      });
      continue;
    }

    // Check Aphaeresis (prodelision like ’στιν, ’γώ)
    if (orthoNorm.startsWith('’') && orthoNorm.length > 1) {
      const rest = orthoNorm.slice(1);
      const restored = rest.startsWith('στι') ? `ἐ${rest}` : rest.startsWith('γώ') ? `ἐ${rest}` : `ἐ${rest}`;
      pushPhenomenon({
        type: 'aphaeresis',
        label: 'Aphaeresis (Prodelision)',
        tokenIndices: i > 0 ? [i - 1, i] : [i],
        surfaceSpan: i > 0 ? `${tokens[i - 1].surface} ${orthoNorm}` : orthoNorm,
        underlyingSpan: i > 0 ? `${tokens[i - 1].orthographicNormalized} ${restored}` : restored,
        ruleExplanation: 'Initial short vowel elided (aphaeresis / inverse elision) after preceding long vowel or diphthong (common in tragedy and comedy; Smyth §76).',
        smythRef: 'Smyth §76',
      });
      tokenObj.candidates = lemmatizeSingleWordDeterministic(restored, dialectMode).candidates;
      continue;
    }

    // Check Elision (ends with ’)
    if (orthoNorm.endsWith('’')) {
      const stemBare = stripDiacritics(orthoNorm.slice(0, -1));
      const elisionSpec = ELISION_MAP[stemBare];
      if (elisionSpec) {
        tokenObj.candidates = lemmatizeSingleWordDeterministic(elisionSpec.full, dialectMode).candidates;
      } else {
        // Generic vowel-restoration attempt (-ε, -α, -ο, -ι)
        for (const v of ['ε', 'α', 'ο', 'ι']) {
          const attempt = lemmatizeSingleWordDeterministic(orthoNorm.slice(0, -1) + v, dialectMode);
          if (attempt.candidates.length > 0) {
            tokenObj.candidates = attempt.candidates;
            break;
          }
        }
      }
    } else {
      tokenObj.candidates = lemmatizeSingleWordDeterministic(citationSurface, dialectMode).candidates;
    }

    // Check Dialect Orthography shifts
    const dialectNote = DIALECT_ORTHOGRAPHY_NOTES[bare];
    if (dialectNote) {
      pushPhenomenon({
        type: 'dialect-orthography',
        label: dialectNote.label,
        tokenIndices: [i],
        surfaceSpan: orthoNorm,
        underlyingSpan: dialectNote.underlying,
        ruleExplanation: dialectNote.explanation,
        smythRef: dialectNote.ref,
      });
    }
  }

  // Pass 2: Pairwise & contextual sandhi, accent shifts, elision-aspiration, movable-ν, οὐ/οὐκ/οὐχ, ἐκ/ἐξ
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const next = i + 1 < tokens.length ? tokens[i + 1] : undefined;
    const curBare = stripDiacritics(cur.citationSurface);
    const nextBare = next ? stripDiacritics(next.citationSurface) : '';
    const hasPauseAfter = Boolean(cur.followingPunctuation);

    // 1. Elision + Rough-Breathing Aspiration + Accent Retraction
    if (cur.orthographicNormalized.endsWith('’')) {
      const stemBare = stripDiacritics(cur.orthographicNormalized.slice(0, -1));
      const spec = ELISION_MAP[stemBare];
      const nextStartsRough = next ? startsWithRoughBreathing(next.orthographicNormalized) : false;
      const span = next ? `${cur.surface} ${next.surface}` : cur.surface;
      const underlying = spec ? `${spec.full}${next ? ' ' + next.citationSurface : ''}` : `${cur.surface} (elided)`;

      if (spec?.retractedFrom) {
        pushPhenomenon({
          type: 'elision-accent-retraction',
          label: 'Elision with Accent Retraction',
          tokenIndices: next ? [i, i + 1] : [i],
          surfaceSpan: span,
          underlyingSpan: underlying,
          ruleExplanation: spec.note,
          smythRef: 'Smyth §174a',
        });
      } else if (spec?.aspirated || (nextStartsRough && /[φθχ]$/.test(cur.orthographicNormalized.slice(0, -1)))) {
        pushPhenomenon({
          type: 'elision-aspiration',
          label: 'Elision + Regressive Aspiration',
          tokenIndices: next ? [i, i + 1] : [i],
          surfaceSpan: span,
          underlyingSpan: underlying,
          ruleExplanation:
            spec?.note ??
            'Final short vowel elided before a word with rough breathing; the newly final unaspirated stop (π, τ, κ) assimilates to aspirated (φ, θ, χ; Smyth §70, §124).',
          smythRef: 'Smyth §70, §124',
        });
      } else {
        pushPhenomenon({
          type: 'elision',
          label: 'Elision of Final Short Vowel',
          tokenIndices: next ? [i, i + 1] : [i],
          surfaceSpan: span,
          underlyingSpan: underlying,
          ruleExplanation:
            spec?.note ??
            'Final short vowel elided before an initial vowel of the following word (Smyth §70).',
          smythRef: 'Smyth §70',
        });
      }
    }

    // 2. Grave accent shift (oxytone -> grave before non-enclitic word without punctuation)
    if (hasGraveOnUltima(cur.orthographicNormalized)) {
      pushPhenomenon({
        type: 'grave-shift',
        label: 'Oxytone → Grave Accent Shift',
        tokenIndices: next ? [i, i + 1] : [i],
        surfaceSpan: next ? `${cur.surface} ${next.surface}` : cur.surface,
        underlyingSpan: `${cur.citationSurface}${next ? ' ' + next.citationSurface : ''}`,
        ruleExplanation:
          'An oxytone word lowers its acute accent to a grave (`) when immediately followed by another orthotone word in the same clause without intervening punctuation (Smyth §154).',
        smythRef: 'Smyth §154',
      });
    }

    // 3. Interrogative τίς / τί retaining acute before following accented word
    if ((curBare === 'τισ' || curBare === 'τι') && hasAcuteOnUltima(cur.orthographicNormalized) && next && !hasPauseAfter) {
      pushPhenomenon({
        type: 'oxytone-retained-punctuation',
        label: 'Interrogative τίς / τί Retains Acute',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `${cur.citationSurface} ${next.citationSurface}`,
        ruleExplanation:
          'Unlike all other oxytones, the interrogative pronoun τίς / τί ALWAYS retains its acute accent and NEVER changes to a grave before a following word (Smyth §154a, §334).',
        smythRef: 'Smyth §154a, §334',
      });
    }

    // 4. Enclitic double-accent throwback (e.g., ἄνθρωπός τις, δῶρόν ἐστιν)
    if (hasDoubleAccent(cur.orthographicNormalized) && next && isEncliticToken(next.orthographicNormalized, nextBare)) {
      pushPhenomenon({
        type: 'enclitic-throwback',
        label: 'Enclitic Accent Throwback',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `${cur.citationSurface} + enclitic ${next.orthographicNormalized}`,
        ruleExplanation:
          'A proparoxytone or properispomenon host receives a secondary acute accent on its ultima thrown back by the following enclitic, producing two accents on the host while the enclitic loses its accent (Smyth §183a–b).',
        smythRef: 'Smyth §183a–b',
      });
    }

    // 5. Proclitic accent gain before enclitic (e.g., εἴ τις, οὔ φησι) or clause-final οὔ
    if (PROCLITIC_BARE.has(curBare) && hasAcuteOnUltima(cur.orthographicNormalized)) {
      if (next && isEncliticToken(next.orthographicNormalized, nextBare)) {
        pushPhenomenon({
          type: 'proclitic-accent-gain',
          label: 'Proclitic Gains Acute Before Enclitic',
          tokenIndices: [i, i + 1],
          surfaceSpan: `${cur.surface} ${next.surface}`,
          underlyingSpan: `proclitic ${cur.surface.toLowerCase()} + enclitic ${next.surface}`,
          ruleExplanation:
            'A normally atonal proclitic receives an acute accent when immediately followed by an enclitic (Smyth §183e).',
          smythRef: 'Smyth §183e',
        });
      } else if (curBare === 'ου' && (hasPauseAfter || !next)) {
        pushPhenomenon({
          type: 'proclitic-clause-final',
          label: 'Clause-Final Accented Proclitic οὔ',
          tokenIndices: [i],
          surfaceSpan: `${cur.surface}${cur.followingPunctuation ?? ''}`,
          underlyingSpan: 'οὐ (proclitic)',
          ruleExplanation:
            'Proclitic negative οὐ takes an acute accent (οὔ) when standing at the end of a clause or sentence (Smyth §180).',
          smythRef: 'Smyth §180',
        });
      }
    }

    // 6. Enclitic chain (two consecutive enclitics: first receives acute from second, e.g. εἴ πού τίς ἐστιν)
    if (
      next &&
      !hasPauseAfter &&
      isEncliticToken(cur.orthographicNormalized, curBare) &&
      isEncliticToken(next.orthographicNormalized, nextBare)
    ) {
      pushPhenomenon({
        type: 'enclitic-chain',
        label: 'Enclitic Chain Accent Propagation',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `enclitic ${cur.surface} + enclitic ${next.surface}`,
        ruleExplanation:
          'When several enclitics occur in succession, each enclitic throws an acute accent onto the preceding enclitic; only the last remains unaccented (Smyth §185).',
        smythRef: 'Smyth §185',
      });
    }

    // 7. Oxytone retains acute before enclitic (does not turn grave)
    if (
      hasAcuteOnUltima(cur.orthographicNormalized) &&
      !hasDoubleAccent(cur.orthographicNormalized) &&
      !PROCLITIC_BARE.has(curBare) &&
      !(curBare === 'τισ' || curBare === 'τι') &&
      next &&
      !hasPauseAfter &&
      isEncliticToken(next.orthographicNormalized, nextBare)
    ) {
      pushPhenomenon({
        type: 'oxytone-retained-enclitic',
        label: 'Oxytone Retains Acute Before Enclitic',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `${cur.citationSurface} + enclitic ${next.surface}`,
        ruleExplanation:
          'An oxytone word does NOT lower its acute to a grave when followed by an enclitic; the enclitic loses its accent (Smyth §183c).',
        smythRef: 'Smyth §183c',
      });
    }

    // 8. Disyllabic enclitic retains accent after paroxytone (e.g., λόγος ἐστί)
    if (
      next &&
      !hasPauseAfter &&
      isEncliticToken(next.orthographicNormalized, nextBare) &&
      hasAcuteOnUltima(next.orthographicNormalized) &&
      cur.candidates[0]?.accentAnalysis.positionType === 'paroxytone'
    ) {
      pushPhenomenon({
        type: 'enclitic-retention',
        label: 'Disyllabic Enclitic Retains Accent After Paroxytone',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `paroxytone ${cur.surface} + disyllabic enclitic ${next.surface}`,
        ruleExplanation:
          'After a paroxytone host, a disyllabic enclitic cannot throw its accent back and therefore retains its own accent (Smyth §183d).',
        smythRef: 'Smyth §183d',
      });
    }

    // 9. οὐ / οὐκ / οὐχ consonantal & rough-breathing sandhi
    if ((curBare === 'ου' || curBare === 'ουκ' || curBare === 'ουχ') && next && !hasPauseAfter) {
      const nextVowel = startsWithVowel(next.orthographicNormalized);
      const nextRough = startsWithRoughBreathing(next.orthographicNormalized);
      if (curBare === 'ουχ' && nextRough) {
        pushPhenomenon({
          type: 'ou-ouk-ouch',
          label: 'οὐχ Before Rough Breathing',
          tokenIndices: [i, i + 1],
          surfaceSpan: `${cur.surface} ${next.surface}`,
          underlyingSpan: `οὐ + ${next.surface}`,
          ruleExplanation:
            'Negative οὐ appears as οὐχ before a word beginning with a vowel carrying rough breathing (aspiration of -κ → -χ; Smyth §137).',
          smythRef: 'Smyth §137',
        });
      } else if (curBare === 'ουκ' && nextVowel && !nextRough) {
        pushPhenomenon({
          type: 'ou-ouk-ouch',
          label: 'οὐκ Before Smooth Breathing',
          tokenIndices: [i, i + 1],
          surfaceSpan: `${cur.surface} ${next.surface}`,
          underlyingSpan: `οὐ + ${next.surface}`,
          ruleExplanation:
            'Negative οὐ appears as οὐκ before a word beginning with a vowel carrying smooth breathing (Smyth §137).',
          smythRef: 'Smyth §137',
        });
      }
    }

    // 10. ἐκ / ἐξ prevocalic sandhi
    if (curBare === 'εξ' && next && startsWithVowel(next.orthographicNormalized)) {
      pushPhenomenon({
        type: 'ek-ex',
        label: 'Pre-Vocalic ἐξ (< ἐκ)',
        tokenIndices: [i, i + 1],
        surfaceSpan: `${cur.surface} ${next.surface}`,
        underlyingSpan: `ἐκ + ${next.surface}`,
        ruleExplanation:
          'Preposition ἐκ preserves its etymological final -ξ (ἐξ) before a word starting with a vowel, versus ἐκ before consonants (Smyth §136).',
        smythRef: 'Smyth §136',
      });
    }

    // 11. Movable -ν (νῦ ἐφελκυστικόν)
    if (MOVABLE_NU_FORMS.has(curBare)) {
      const nextStartsVowel = next ? startsWithVowel(next.orthographicNormalized) : false;
      const contextDesc = !next || hasPauseAfter
        ? 'before punctuation / clause pause (standard Attic & Koine; Smyth §134)'
        : nextStartsVowel
          ? 'before a following initial vowel to prevent hiatus (standard Attic & Koine; Smyth §134)'
          : 'before a following consonant — rare in strict Classical Attic prose outside inscriptions/poetry, but widespread across Hellenistic Koine (Polybius, LXX, NT; BDF §20)';
      pushPhenomenon({
        type: 'movable-nu',
        label: 'Movable -ν (νῦ ἐφελκυστικόν)',
        tokenIndices: next && !hasPauseAfter ? [i, i + 1] : [i],
        surfaceSpan: next && !hasPauseAfter ? `${cur.surface} ${next.surface}` : `${cur.surface}${cur.followingPunctuation ?? ''}`,
        underlyingSpan: `${cur.citationSurface.slice(0, -1)}(ν)`,
        ruleExplanation: `Final movable -ν appears ${contextDesc}.`,
        smythRef: 'Smyth §134–135; BDF §20',
      });
    }
  }

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'analyze-excerpt',
    inputText: rawText,
    normalizedText: tokens.map((t) => t.orthographicNormalized + (t.followingPunctuation ?? '')).join(' '),
    dialectMode,
    scopeNote: EXCERPT_SCOPE_NOTE,
    tokens,
    boundaryPhenomena: phenomena,
  });
}
