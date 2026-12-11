/**
 * Server-side Gemini AI fallback for unlisted Classical Attic & Hellenistic Koine Greek lemmas.
 * Uses @google/genai with gemini-4-hydrogen and strict structured JSON schemas.
 * Every AI-assisted result is explicitly tagged provenance: "ai-assisted".
 */

import { GoogleGenAI, Type } from '@google/genai';
import type {
  ConjugationMatrix,
  ConjugationResponse,
  DeclensionResponse,
  DialectMode,
  LemmatizationCandidate,
  LemmatizationResponse,
  QuantityMode,
} from '../src/engine/types.ts';
import {
  classifyAccentPosition,
  deepNormalizeCombiningQuantities,
  normalizeGreekInput,
} from '../src/engine/greekUnicode.ts';
import { KOINE_ISOCHRONY_STANDARD_NOTE } from '../src/engine/phonology.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured for AI-assisted fallback.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const SYSTEM_INSTRUCTION =
  'You are an authoritative Classical Greek philologist citing Smyth, LSJ, Mastronarde, Veitch, Probert, and BDF. ' +
  'Return strictly valid Polytonic Greek. Mark ambiguous dichronous vowels (α, ι, υ) with combining macron (U+0304) or combining breve (U+0306) placed AFTER the base+tone glyph (never precomposed ᾱ/ᾰ/ῑ/ῐ/ῡ/ῠ); never put a macron on η, ω, diphthongs, or circumflexed vowels. ' +
  'Always distinguish Classical Attic prose from poetic-only, Epic, hypothetical (*), and Broad Hellenistic Koine (Polybius, Epictetus, LXX, NT) variants. Never fabricate attestations.';

export async function declineWithGemini(
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): Promise<DeclensionResponse> {
  const ai = getClient();
  const normalized = normalizeGreekInput(rawQuery);

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Decline the Classical Greek nominal "${normalized}" (target dialect mode: ${dialectMode}). Provide headword, macronized headword, uncontracted headword if contract, Koine headword if different, gloss, gender, genitive, inflection class, default accent rule, regularity summary, nuances, and full singular/dual/plural rows for Nom, Gen, Dat, Acc, Voc with accent rule notes and any Koine/poetic variants.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headword: { type: Type.STRING },
          macronizedHeadword: { type: Type.STRING },
          uncontractedHeadword: { type: Type.STRING },
          koineHeadword: { type: Type.STRING },
          partOfSpeech: { type: Type.STRING, enum: ['noun', 'adjective', 'pronoun'] },
          gloss: { type: Type.STRING },
          gender: { type: Type.STRING },
          genitive: { type: Type.STRING },
          article: { type: Type.STRING },
          inflectionClass: { type: Type.STRING },
          isIrregular: { type: Type.BOOLEAN },
          regularitySummary: { type: Type.STRING },
          defaultAccentLabel: { type: Type.STRING },
          defaultAccentRule: { type: Type.STRING },
          defaultAccentSmythRef: { type: Type.STRING },
          vowelQuantityNotes: { type: Type.STRING },
          koineSummary: { type: Type.STRING },
          nuances: { type: Type.ARRAY, items: { type: Type.STRING } },
          gapCategory: {
            type: Type.STRING,
            enum: ['missing-lexicon-entry', 'missing-regular-pattern', 'missing-sandhi-or-crasis', 'koine-variant-gap'],
          },
          gapSummary: { type: Type.STRING },
          suggestedCodeChange: { type: Type.STRING },
          canRepresentAsStandardEntry: { type: Type.BOOLEAN },
          rows: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                case: { type: Type.STRING, enum: ['Nom', 'Gen', 'Dat', 'Acc', 'Voc'] },
                singular: { type: Type.STRING },
                singularMacron: { type: Type.STRING },
                singularUncontracted: { type: Type.STRING },
                singularAccentRule: { type: Type.STRING },
                singularIrregularAccent: { type: Type.BOOLEAN },
                singularIrregular: { type: Type.BOOLEAN },
                singularKoine: { type: Type.STRING },
                dual: { type: Type.STRING },
                plural: { type: Type.STRING },
                pluralMacron: { type: Type.STRING },
                pluralUncontracted: { type: Type.STRING },
                pluralAccentRule: { type: Type.STRING },
                pluralIrregularAccent: { type: Type.BOOLEAN },
                pluralIrregular: { type: Type.BOOLEAN },
                pluralKoine: { type: Type.STRING },
              },
              required: ['case', 'singular', 'plural'],
            },
          },
        },
        required: ['headword', 'partOfSpeech', 'gloss', 'inflectionClass', 'isIrregular', 'regularitySummary', 'defaultAccentLabel', 'defaultAccentRule', 'rows'],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini fallback returned an empty response.');
  }
  const data = JSON.parse(text);
  const g = data.gender === 'Fem' || data.gender === 'Neut' ? data.gender : 'Masc';

  const makeCell = (
    form: string | undefined,
    kase: 'Nom' | 'Gen' | 'Dat' | 'Acc' | 'Voc',
    num: 'Sg' | 'Du' | 'Pl',
    mac?: string,
    uncontr?: string,
    accRule?: string,
    irregAcc?: boolean,
    irreg?: boolean,
    koineForm?: string,
  ) => {
    if (!form) return undefined;
    const f = form.normalize('NFC');
    return {
      form: dialectMode === 'koine' && koineForm ? koineForm.normalize('NFC') : f,
      macronizedForm: mac && mac !== f ? mac.normalize('NFC') : undefined,
      uncontracted: uncontr && uncontr !== f ? uncontr.normalize('NFC') : undefined,
      isIrregular: Boolean(irreg),
      accentAnalysis: {
        positionType: classifyAccentPosition(f),
        status: irregAcc ? ('irregular-exception' as const) : ('default-regular' as const),
        isIrregularAccent: Boolean(irregAcc),
        ruleApplied: accRule || data.defaultAccentRule || 'Standard nominal accentuation.',
        koineIsochronyNote: dialectMode === 'koine' ? KOINE_ISOCHRONY_STANDARD_NOTE : undefined,
        smythRef: data.defaultAccentSmythRef || 'Smyth',
      },
      features: { case: kase, number: num, gender: g as 'Masc' | 'Fem' | 'Neut' },
      attestation: 'attic-prose' as const,
      isHypothetical: f.startsWith('*'),
      isPoeticOnly: false,
      dialect: dialectMode === 'koine' ? 'Koine (AI-assisted)' : 'Attic (AI-assisted)',
      koineVariants:
        koineForm && koineForm !== f
          ? [{ form: koineForm.normalize('NFC'), register: 'general' as const, shiftType: 'Koine variant', note: 'AI-assisted Koine variant; verify against BDF/LSJ.' }]
          : undefined,
    };
  };

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'decline',
    query: rawQuery,
    dialectMode,
    quantityMode,
    lemma: {
      id: `ai-nom-${Date.now()}`,
      headword: (data.headword || normalized).normalize('NFC'),
      macronizedHeadword: data.macronizedHeadword ? data.macronizedHeadword.normalize('NFC') : undefined,
      uncontractedHeadword: data.uncontractedHeadword ? data.uncontractedHeadword.normalize('NFC') : undefined,
      koineHeadword: data.koineHeadword ? data.koineHeadword.normalize('NFC') : undefined,
      partOfSpeech: data.partOfSpeech || 'noun',
      gloss: data.gloss || 'unlisted nominal',
      gender: g,
      genitive: data.genitive,
      article: data.article,
      inflectionClass: data.inflectionClass || 'AI-assisted classification',
      phenomenaTags: ['AI-Assisted'],
      isIrregular: Boolean(data.isIrregular),
      regularitySummary: data.regularitySummary || 'Generated via AI-assisted philological fallback.',
      defaultAccent: {
        position: 'persistent-penult',
        label: data.defaultAccentLabel || 'Persistent lexical accent',
        ruleSummary: data.defaultAccentRule || 'Nominal accent stays on lexical syllable unless restricted by ultima quantity.',
        smythRef: data.defaultAccentSmythRef || 'Smyth §205',
      },
      dialectScope: dialectMode === 'koine' ? 'Broad Hellenistic Koine' : 'Classical Attic',
      attestation: 'attic-prose',
      vowelQuantityNotes: data.vowelQuantityNotes,
      koineSummary: data.koineSummary,
      sources: [{ authority: 'AI-Assisted Fallback (Verify with LSJ / Smyth)', citation: GEMINI_MODEL }],
      nuances: [
        ...(Array.isArray(data.nuances) ? data.nuances : []),
        'This lemma was not in the curated deterministic lexicon and was synthesized via Gemini AI fallback; verify rare forms against LSJ/Smyth.',
      ],
      provenance: 'ai-assisted',
    },
    tables: [
      {
        label: `${data.inflectionClass || 'Nominal'} Paradigm (AI-Assisted)`,
        gender: g as 'Masc' | 'Fem' | 'Neut',
        koineCategoryNote: dialectMode === 'koine' ? 'Koine mode: Dual omitted as obsolete in Hellenistic Koine.' : undefined,
        rows: (data.rows || []).map((r: any) => ({
          case: r.case,
          singular: makeCell(r.singular, r.case, 'Sg', r.singularMacron, r.singularUncontracted, r.singularAccentRule, r.singularIrregularAccent, r.singularIrregular, r.singularKoine),
          dual: dialectMode === 'koine' ? undefined : makeCell(r.dual, r.case, 'Du'),
          plural: makeCell(r.plural, r.case, 'Pl', r.pluralMacron, r.pluralUncontracted, r.pluralAccentRule, r.pluralIrregularAccent, r.pluralIrregular, r.pluralKoine),
        })),
      },
    ],
    aiMetadata: {
      stagingCandidate: {
        headword: (data.headword || normalized).normalize('NFC'),
        partOfSpeech: data.partOfSpeech || 'noun',
        gloss: data.gloss || 'unlisted nominal',
        inflectionClass: data.inflectionClass || 'AI-assisted classification',
        dialectMode,
        genitive: data.genitive,
        gender: g,
        notes: data.regularitySummary || 'Discovered via AI fallback.',
      },
      gapDiagnosis: {
        category: data.gapCategory || 'missing-lexicon-entry',
        summary: data.gapSummary || `Unlisted nominal "${normalized}" required AI fallback (${data.inflectionClass || 'nominal'}).`,
        suggestedCodeChange:
          data.suggestedCodeChange ||
          `Add "${data.headword || normalized}" (${data.genitive ? `gen. ${data.genitive}, ` : ''}${g}) to curated nominals or add a deterministic rule for ${data.inflectionClass || 'this declension pattern'}.`,
        canRepresentAsStandardEntry: data.canRepresentAsStandardEntry !== false,
      },
    },
  });
}

export async function conjugateWithGemini(
  rawQuery: string,
  dialectMode: DialectMode,
  quantityMode: QuantityMode,
): Promise<ConjugationResponse> {
  const ai = getClient();
  const normalized = normalizeGreekInput(rawQuery);

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Conjugate the Classical Greek verb "${normalized}" (target dialect mode: ${dialectMode}). Provide the 6 principal parts with derivation status (expected-regular, regular-phonological, irregular, suppletive, defective), uncontracted forms if contract, poetic-only/hypothetical flags, Koine variants, and Present Indicative Active + Aorist Indicative Active matrices (1sg, 2sg, 3sg, 1pl, 2pl, 3pl).`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headword: { type: Type.STRING },
          macronizedHeadword: { type: Type.STRING },
          uncontractedHeadword: { type: Type.STRING },
          koineHeadword: { type: Type.STRING },
          gloss: { type: Type.STRING },
          inflectionClass: { type: Type.STRING },
          isIrregular: { type: Type.BOOLEAN },
          regularitySummary: { type: Type.STRING },
          vowelQuantityNotes: { type: Type.STRING },
          koineSummary: { type: Type.STRING },
          nuances: { type: Type.ARRAY, items: { type: Type.STRING } },
          gapCategory: {
            type: Type.STRING,
            enum: ['missing-lexicon-entry', 'missing-regular-pattern', 'missing-sandhi-or-crasis', 'koine-variant-gap'],
          },
          gapSummary: { type: Type.STRING },
          suggestedCodeChange: { type: Type.STRING },
          canRepresentAsStandardEntry: { type: Type.BOOLEAN },
          principalParts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                label: { type: Type.STRING },
                form: { type: Type.STRING },
                macronizedForm: { type: Type.STRING },
                uncontracted: { type: Type.STRING },
                derivationStatus: {
                  type: Type.STRING,
                  enum: ['expected-regular', 'regular-phonological', 'irregular', 'suppletive', 'defective'],
                },
                rootDerivation: { type: Type.STRING },
                isIrregular: { type: Type.BOOLEAN },
                irregularityNote: { type: Type.STRING },
                isPoeticOnly: { type: Type.BOOLEAN },
                isHypothetical: { type: Type.BOOLEAN },
                isDefective: { type: Type.BOOLEAN },
                koineVariant: { type: Type.STRING },
              },
              required: ['index', 'label', 'form', 'derivationStatus', 'isIrregular'],
            },
          },
          presentIndAct: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                person: { type: Type.STRING, enum: ['1', '2', '3'] },
                singular: { type: Type.STRING },
                plural: { type: Type.STRING },
                singularUncontracted: { type: Type.STRING },
                pluralUncontracted: { type: Type.STRING },
              },
              required: ['person', 'singular', 'plural'],
            },
          },
          aoristIndAct: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                person: { type: Type.STRING, enum: ['1', '2', '3'] },
                singular: { type: Type.STRING },
                plural: { type: Type.STRING },
              },
              required: ['person', 'singular', 'plural'],
            },
          },
        },
        required: ['headword', 'gloss', 'inflectionClass', 'isIrregular', 'regularitySummary', 'principalParts', 'presentIndAct'],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini fallback returned an empty response.');
  }
  const data = JSON.parse(text);

  const mkVerbCell = (form: string, tense: 'Pres' | 'Aor', person: '1' | '2' | '3', number: 'Sg' | 'Pl', uncontracted?: string) => ({
    form: form.normalize('NFC'),
    uncontracted: uncontracted && uncontracted !== form ? uncontracted.normalize('NFC') : undefined,
    isIrregular: Boolean(data.isIrregular),
    accentAnalysis: {
      positionType: classifyAccentPosition(form),
      status: 'default-regular' as const,
      isIrregularAccent: false,
      ruleApplied: 'Recessive finite verb accentuation (Smyth §424).',
      koineIsochronyNote: dialectMode === 'koine' ? KOINE_ISOCHRONY_STANDARD_NOTE : undefined,
      smythRef: 'Smyth §424',
    },
    features: { tense, voice: 'Act' as const, mood: 'Ind' as const, person, number },
    attestation: 'attic-prose' as const,
    isHypothetical: form.startsWith('*'),
    isPoeticOnly: false,
    dialect: dialectMode === 'koine' ? 'Koine (AI-assisted)' : 'Attic (AI-assisted)',
  });

  const matrices: ConjugationMatrix[] = [
    {
      tense: 'Pres' as const,
      tenseLabel: 'Present',
      voice: 'Act' as const,
      voiceLabel: 'Active',
      mood: 'Ind' as const,
      moodLabel: 'Indicative',
      forms: (data.presentIndAct || []).map((r: any) => ({
        person: r.person,
        singular: mkVerbCell(r.singular, 'Pres', r.person, 'Sg', r.singularUncontracted),
        plural: mkVerbCell(r.plural, 'Pres', r.person, 'Pl', r.pluralUncontracted),
      })),
    },
  ];

  if (Array.isArray(data.aoristIndAct) && data.aoristIndAct.length > 0) {
    matrices.push({
      tense: 'Aor' as const,
      tenseLabel: 'Aorist',
      voice: 'Act' as const,
      voiceLabel: 'Active',
      mood: 'Ind' as const,
      moodLabel: 'Indicative',
      forms: data.aoristIndAct.map((r: any) => ({
        person: r.person,
        singular: mkVerbCell(r.singular, 'Aor', r.person, 'Sg'),
        plural: mkVerbCell(r.plural, 'Aor', r.person, 'Pl'),
      })),
    });
  }

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'conjugate',
    query: rawQuery,
    dialectMode,
    quantityMode,
    lemma: {
      id: `ai-verb-${Date.now()}`,
      headword: (data.headword || normalized).normalize('NFC'),
      macronizedHeadword: data.macronizedHeadword ? data.macronizedHeadword.normalize('NFC') : undefined,
      uncontractedHeadword: data.uncontractedHeadword ? data.uncontractedHeadword.normalize('NFC') : undefined,
      koineHeadword: data.koineHeadword ? data.koineHeadword.normalize('NFC') : undefined,
      partOfSpeech: 'verb',
      gloss: data.gloss || 'unlisted verb',
      inflectionClass: data.inflectionClass || 'AI-assisted verbal classification',
      phenomenaTags: ['AI-Assisted'],
      isIrregular: Boolean(data.isIrregular),
      regularitySummary: data.regularitySummary || 'Generated via AI-assisted philological fallback.',
      defaultAccent: {
        position: 'recessive',
        label: 'Recessive on finite forms',
        ruleSummary: 'Finite Greek verbs take recessive accent as far back as the quantity of the ultima permits (Smyth §424).',
        smythRef: 'Smyth §424',
      },
      dialectScope: dialectMode === 'koine' ? 'Broad Hellenistic Koine' : 'Classical Attic',
      attestation: 'attic-prose',
      vowelQuantityNotes: data.vowelQuantityNotes,
      koineSummary: data.koineSummary,
      sources: [{ authority: 'AI-Assisted Fallback (Verify with Veitch / Smyth / LSJ)', citation: GEMINI_MODEL }],
      nuances: [
        ...(Array.isArray(data.nuances) ? data.nuances : []),
        'Synthesized via Gemini AI fallback for an unlisted verb; cross-check irregular principal parts against Veitch and Smyth.',
      ],
      provenance: 'ai-assisted',
    },
    principalParts: (data.principalParts || []).slice(0, 6).map((pp: any, i: number) => ({
      index: (pp.index >= 1 && pp.index <= 6 ? pp.index : i + 1) as 1 | 2 | 3 | 4 | 5 | 6,
      label: pp.label || `Part ${i + 1}`,
      form: (pp.form || '—').normalize('NFC'),
      macronizedForm: pp.macronizedForm ? pp.macronizedForm.normalize('NFC') : undefined,
      uncontracted: pp.uncontracted ? pp.uncontracted.normalize('NFC') : undefined,
      derivationStatus: pp.derivationStatus || 'irregular',
      rootDerivation: pp.rootDerivation,
      isIrregular: Boolean(pp.isIrregular),
      irregularityNote: pp.irregularityNote,
      accentAnalysis: {
        positionType: classifyAccentPosition(pp.form || ''),
        status: 'default-regular',
        isIrregularAccent: false,
        ruleApplied: 'Recessive finite verb accent.',
        smythRef: 'Smyth §424',
      },
      attestation: pp.isDefective
        ? 'unattested-slot'
        : pp.isHypothetical
          ? 'hypothetical'
          : pp.isPoeticOnly
            ? 'poetic-only'
            : 'attic-prose',
      isHypothetical: Boolean(pp.isHypothetical),
      isPoeticOnly: Boolean(pp.isPoeticOnly),
      isDefective: Boolean(pp.isDefective),
      koineVariants: pp.koineVariant
        ? [{ form: pp.koineVariant.normalize('NFC'), register: 'general', shiftType: 'Koine principal part', note: 'AI-assisted Koine variant.' }]
        : undefined,
    })),
    matrices,
    nonFinite: [],
    aiMetadata: {
      stagingCandidate: {
        headword: (data.headword || normalized).normalize('NFC'),
        partOfSpeech: 'verb',
        gloss: data.gloss || 'unlisted verb',
        inflectionClass: data.inflectionClass || 'AI-assisted verbal classification',
        dialectMode,
        principalParts: (data.principalParts || [])
          .slice(0, 6)
          .map((pp: any) => (pp.form || '—').normalize('NFC'))
          .filter((f: string) => f && f !== '—'),
        notes: data.regularitySummary || 'Discovered via AI fallback.',
      },
      gapDiagnosis: {
        category: data.gapCategory || 'missing-lexicon-entry',
        summary: data.gapSummary || `Unlisted verb "${normalized}" required AI fallback (${data.inflectionClass || 'verb'}).`,
        suggestedCodeChange:
          data.suggestedCodeChange ||
          `Add "${data.headword || normalized}" principal parts to curated verbs or expand verbRules.ts for ${data.inflectionClass || 'this conjugation pattern'}.`,
        canRepresentAsStandardEntry: data.canRepresentAsStandardEntry !== false,
      },
    },
  });
}

export async function lemmatizeWithGemini(
  rawQuery: string,
  dialectMode: DialectMode,
): Promise<LemmatizationResponse> {
  const ai = getClient();
  const normalized = normalizeGreekInput(rawQuery);

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Lemmatize and morphologically parse the Classical/Koine Greek token "${normalized}" (dialect mode: ${dialectMode}). Provide lemma headword, uncontracted headword if contract, part of speech, gloss, inflection class, genitive/gender if nominal, and—if the lemma is a verb—ALL 6 authoritative Classical Attic principal parts (applying exact preverb elision and rough-vs-smooth breathing aspiration per stem on compound verbs, e.g., καθοράω / καθορῶ, κατόψομαι, κατεῖδον, καθεώρακα, καθεώραμαι / κατῶμμαι, κατώφθην; never invent regular futures for suppletive or irregular verbs), morphological parse labels, accent rule, morphology trace (preverb, augment/reduplication, root/stem, contraction, Koine shift, ending), and a concise engine gap diagnosis.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          gapCategory: {
            type: Type.STRING,
            enum: ['missing-lexicon-entry', 'missing-regular-pattern', 'missing-sandhi-or-crasis', 'koine-variant-gap'],
          },
          gapSummary: { type: Type.STRING },
          suggestedCodeChange: { type: Type.STRING },
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                headword: { type: Type.STRING },
                macronizedHeadword: { type: Type.STRING },
                uncontractedHeadword: { type: Type.STRING },
                koineHeadword: { type: Type.STRING },
                partOfSpeech: { type: Type.STRING, enum: ['noun', 'adjective', 'pronoun', 'verb', 'participle', 'indeclinable'] },
                gloss: { type: Type.STRING },
                inflectionClass: { type: Type.STRING },
                genitive: { type: Type.STRING },
                gender: { type: Type.STRING },
                principalParts: { type: Type.ARRAY, items: { type: Type.STRING } },
                parseLabels: { type: Type.ARRAY, items: { type: Type.STRING } },
                dialect: { type: Type.STRING },
                isIrregular: { type: Type.BOOLEAN },
                irregularityNote: { type: Type.STRING },
                accentRule: { type: Type.STRING },
                isIrregularAccent: { type: Type.BOOLEAN },
                preverb: { type: Type.STRING },
                augmentOrReduplication: { type: Type.STRING },
                rootOrStem: { type: Type.STRING },
                contraction: { type: Type.STRING },
                koineShift: { type: Type.STRING },
                ending: { type: Type.STRING },
                isPoeticOnly: { type: Type.BOOLEAN },
                isHypothetical: { type: Type.BOOLEAN },
              },
              required: ['headword', 'partOfSpeech', 'gloss', 'parseLabels'],
            },
          },
        },
        required: ['candidates'],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini fallback returned an empty response.');
  }
  const data = JSON.parse(text);
  const rawCandidates: any[] = Array.isArray(data.candidates) ? data.candidates.slice(0, 4) : [];

  const candidates: LemmatizationCandidate[] = rawCandidates.map((c: any) => ({
    token: rawQuery,
    normalizedToken: normalized,
    lemma: {
      headword: (c.headword || normalized).normalize('NFC'),
      macronizedHeadword: c.macronizedHeadword ? c.macronizedHeadword.normalize('NFC') : undefined,
      uncontractedHeadword: c.uncontractedHeadword ? c.uncontractedHeadword.normalize('NFC') : undefined,
      koineHeadword: c.koineHeadword ? c.koineHeadword.normalize('NFC') : undefined,
      defaultAccent: {
        position: c.partOfSpeech === 'verb' ? 'recessive' : 'persistent-penult',
        label: c.partOfSpeech === 'verb' ? 'Recessive finite verb' : 'Persistent lexical accent',
        ruleSummary: c.accentRule || 'Standard Classical Greek accentuation.',
        smythRef: 'Smyth',
      },
    },
    partOfSpeech: c.partOfSpeech || 'noun',
    gloss: c.gloss || '',
    parses: (c.parseLabels || []).map((label: string) => ({ label, features: {} })),
    dialect: c.dialect || (dialectMode === 'koine' ? 'Koine' : 'Attic'),
    isIrregular: Boolean(c.isIrregular),
    irregularityNote: c.irregularityNote,
    accentAnalysis: {
      positionType: classifyAccentPosition(normalized),
      status: c.isIrregularAccent ? 'irregular-exception' : 'default-regular',
      isIrregularAccent: Boolean(c.isIrregularAccent),
      ruleApplied: c.accentRule || 'Standard Greek accent rule.',
      smythRef: 'Smyth',
    },
    morphologyTrace: {
      preverb: c.preverb || undefined,
      augmentOrReduplication: c.augmentOrReduplication || undefined,
      rootOrStem: c.rootOrStem || undefined,
      contraction: c.contraction || undefined,
      koineShift: c.koineShift || undefined,
      ending: c.ending || undefined,
    },
    attestation: c.isHypothetical ? 'hypothetical' : c.isPoeticOnly ? 'poetic-only' : 'attic-prose',
    isPoeticOnly: Boolean(c.isPoeticOnly),
    isHypothetical: Boolean(c.isHypothetical),
    confidence: 0.78,
    sources: [{ authority: 'AI-Assisted Fallback (Verify with LSJ)', citation: GEMINI_MODEL }],
    provenance: 'ai-assisted',
  }));

  const topCand = candidates[0];
  const rawTop = rawCandidates[0];
  const topPrincipalParts: string[] | undefined =
    topCand?.partOfSpeech === 'verb' && Array.isArray(rawTop?.principalParts)
      ? rawTop.principalParts
          .slice(0, 6)
          .map((p: unknown) => (typeof p === 'string' ? p.trim().normalize('NFC') : ''))
          .filter((p: string) => Boolean(p && p !== '—'))
      : undefined;
  const ppSummary =
    topPrincipalParts && topPrincipalParts.length > 0
      ? ` Principal parts: ${topPrincipalParts.join(', ')}.`
      : '';

  return deepNormalizeCombiningQuantities({
    schemaVersion: '1.2.0',
    operation: 'lemmatize',
    query: rawQuery,
    normalizedQuery: normalized,
    dialectMode,
    tokenKind: 'single-word',
    candidates,
    aiMetadata: topCand
      ? {
          stagingCandidate: {
            headword: topCand.lemma.headword,
            partOfSpeech: topCand.partOfSpeech,
            gloss: topCand.gloss || 'unlisted lemma',
            inflectionClass: rawTop?.inflectionClass || topCand.parses[0]?.label || 'AI-lemmatized form',
            dialectMode,
            genitive: typeof rawTop?.genitive === 'string' && rawTop.genitive.trim() ? rawTop.genitive.trim().normalize('NFC') : undefined,
            gender: typeof rawTop?.gender === 'string' && rawTop.gender.trim() ? rawTop.gender.trim() : undefined,
            principalParts: topPrincipalParts && topPrincipalParts.length > 0 ? topPrincipalParts : undefined,
            notes: topCand.irregularityNote || `Discovered while lemmatizing surface token "${normalized}".${ppSummary}`,
          },
          gapDiagnosis: {
            category: data.gapCategory || 'missing-lexicon-entry',
            summary:
              data.gapSummary ||
              `Token "${normalized}" (lemma ${topCand.lemma.headword}, ${topCand.partOfSpeech}) was not resolved by the deterministic lemmatizer.${ppSummary}`,
            suggestedCodeChange:
              data.suggestedCodeChange ||
              `Add "${topCand.lemma.headword}" (${topCand.partOfSpeech}${ppSummary ? `, ${topPrincipalParts!.join(', ')}` : ''}) to the lexicon or expand deterministic preverb/suffix decomposition for ${topCand.parses[0]?.label || 'this form'}.`,
            canRepresentAsStandardEntry: !topCand.isIrregular,
          },
        }
      : undefined,
  });
}
