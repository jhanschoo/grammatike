/**
 * Grammatikē Full-Stack Express Server.
 * Exposes versioned Classical & Koine Greek REST API endpoints (/api/v1/*)
 * backed by the curated philological lexicon, Firestore curator overrides,
 * and the server-only SQLite open-corpus lexicon, and serves the Vite React SPA on port 3000.
 */

import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GRAMMATIKE_JSON_SCHEMA } from './src/engine/schema.ts';
import { getAboutMetadata } from './src/engine/aboutMetadata.ts';
import type { DialectMode, LookupResponse, PartOfSpeech, QuantityMode } from './src/engine/types.ts';
import { normalizeGreekInput, stripQuantityMarks } from './src/engine/greekUnicode.ts';
import { conjugateWithGemini, declineWithGemini, lemmatizeWithGemini } from './server/geminiFallback.ts';
import {
  analyzeExcerptWithOpenCorpus,
  lemmatizeWithOpenCorpus,
  lookupWithOpenCorpus,
  queryUnifiedLexicon,
} from './server/openCorpusEngine.ts';
import { sqliteLexicon } from './server/lexiconStore.ts';
import { overrideCache } from './server/overrideCache.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_DIALECTS = new Set<DialectMode>(['attic', 'koine']);
const VALID_QUANTITIES = new Set<QuantityMode>(['macrons', 'full', 'standard']);
const VALID_POS = new Set<PartOfSpeech | 'all'>(['all', 'noun', 'adjective', 'pronoun', 'verb', 'participle', 'indeclinable']);
const VALID_SOURCES = new Set<'all' | 'curated' | 'open-corpus' | 'koine'>(['all', 'curated', 'open-corpus', 'koine']);

function parseDialect(val: unknown): DialectMode {
  return typeof val === 'string' && VALID_DIALECTS.has(val as DialectMode) ? (val as DialectMode) : 'attic';
}

function parseQuantity(val: unknown, dialectMode: DialectMode): QuantityMode {
  if (typeof val === 'string' && VALID_QUANTITIES.has(val as QuantityMode)) {
    return val as QuantityMode;
  }
  return dialectMode === 'koine' ? 'standard' : 'macrons';
}

async function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // 1. Draft 2020-12 JSON Schema (v1.2.0)
  app.get('/api/v1/schema', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/schema+json; charset=utf-8');
    res.json(GRAMMATIKE_JSON_SCHEMA);
  });

  // 1b. Methodology, Accuracy, Provenance & Live Open-Corpus / Override Coverage
  app.get('/api/v1/about', (_req: Request, res: Response) => {
    const sqlStats = sqliteLexicon.getStats();
    res.json(
      getAboutMetadata({
        available: sqlStats.available,
        totalLemmas: sqlStats.totalLemmas,
        fullParadigmNominals: sqlStats.fullParadigmNominals,
        fullParadigmVerbs: sqlStats.fullParadigmVerbs,
        partialParadigmVerbs: sqlStats.partialParadigmVerbs,
        indeclinableLemmas: sqlStats.indeclinableLemmas,
        glossOnlyLemmas: sqlStats.glossOnlyLemmas,
        koineTaggedLemmas: sqlStats.koineTaggedLemmas,
        irregularForms: sqlStats.irregularForms,
        activeOverrides: overrideCache.getCount(),
        builtAt: sqlStats.builtAt,
      }),
    );
  });

  // 1c. Refresh Server-Side Firestore Curator Override Cache
  app.post('/api/v1/overrides/refresh', async (_req: Request, res: Response) => {
    try {
      const result = await overrideCache.refresh(true);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Override refresh failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // 2. Unified Paginated Lexicon Index (Curated + Overrides + Open-Corpus SQLite)
  app.get('/api/v1/lexicon', (req: Request, res: Response) => {
    const rawPos = typeof req.query.pos === 'string' ? req.query.pos : 'all';
    const pos = VALID_POS.has(rawPos as PartOfSpeech | 'all') ? (rawPos as PartOfSpeech | 'all') : 'all';
    const rawSource = typeof req.query.source === 'string' ? req.query.source : 'all';
    const source = VALID_SOURCES.has(rawSource as 'all' | 'curated' | 'open-corpus' | 'koine')
      ? (rawSource as 'all' | 'curated' | 'open-corpus' | 'koine')
      : 'all';
    const phenomenon = typeof req.query.phenomenon === 'string' ? req.query.phenomenon.slice(0, 60) : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : undefined;
    const offset = typeof req.query.offset === 'string' ? Math.max(0, Number.parseInt(req.query.offset, 10) || 0) : 0;
    const limit =
      typeof req.query.limit === 'string'
        ? Math.min(150, Math.max(1, Number.parseInt(req.query.limit, 10) || 60))
        : 60;

    const result = queryUnifiedLexicon({ pos, phenomenon, q, source, offset, limit });
    res.json({
      schemaVersion: '1.2.0',
      count: result.items.length,
      ...result,
    });
  });

  // 3. Unified Lemma Lookup (Curated -> Firestore Override -> Open-Corpus SQLite -> Deterministic Rules -> Opt-In AI)
  app.post('/api/v1/lookup', async (req: Request, res: Response) => {
    try {
      const {
        lemma,
        partOfSpeech: rawPos,
        dialectMode: rawDialect,
        quantityMode: rawQty,
        allowAiFallback = false,
      } = req.body ?? {};
      if (typeof lemma !== 'string' || !lemma.trim() || lemma.trim().length > 120) {
        return res.status(400).json({ error: 'Invalid "lemma": provide a Greek or Beta Code string (1–120 characters).' });
      }
      const preferredPos: PartOfSpeech | undefined =
        typeof rawPos === 'string' && rawPos !== 'all' && VALID_POS.has(rawPos as PartOfSpeech)
          ? (rawPos as PartOfSpeech)
          : undefined;
      const dialectMode = parseDialect(rawDialect);
      const quantityMode = parseQuantity(rawQty, dialectMode);

      const resolved = lookupWithOpenCorpus(lemma.trim(), dialectMode, quantityMode, preferredPos);
      const isGlossOnlyPrimary =
        resolved &&
        resolved.entry.lemma.completeness === 'gloss-only' &&
        resolved.entry.lemma.partOfSpeech !== 'indeclinable' &&
        (resolved.entry.kind === 'verbal'
          ? resolved.entry.matrices.length === 0
          : resolved.entry.tables.length === 0);

      if (resolved && (!isGlossOnlyPrimary || !allowAiFallback)) {
        return res.json(resolved);
      }

      if (!allowAiFallback) {
        return res.status(404).json({
          error: `Lemma "${lemma.trim()}" was not found in the curated, open-corpus, or deterministic engine and AI fallback is disabled.`,
        });
      }

      const normLemma = stripQuantityMarks(normalizeGreekInput(lemma.trim()));
      const treatAsVerb =
        preferredPos === 'verb' ||
        resolved?.entry.kind === 'verbal' ||
        (!preferredPos && /(ω|ῶ|ομαι|οῦμαι|μαι|μι)$/.test(normLemma));

      if (treatAsVerb) {
        const aiVerb = await conjugateWithGemini(lemma.trim(), dialectMode, quantityMode);
        const payload: LookupResponse = {
          schemaVersion: '1.2.0',
          operation: 'lookup',
          query: lemma.trim(),
          dialectMode,
          quantityMode,
          entry: {
            kind: 'verbal',
            lemma: aiVerb.lemma,
            principalParts: aiVerb.principalParts,
            matrices: aiVerb.matrices,
            nonFinite: aiVerb.nonFinite,
            ...(aiVerb.verbalAdjectives ? { verbalAdjectives: aiVerb.verbalAdjectives } : {}),
            ...(aiVerb.aiMetadata ? { aiMetadata: aiVerb.aiMetadata } : {}),
          },
          ...(resolved?.homographs?.length ? { homographs: resolved.homographs } : {}),
        };
        return res.json(payload);
      }

      const aiNom = await declineWithGemini(lemma.trim(), dialectMode, quantityMode);
      const payload: LookupResponse = {
        schemaVersion: '1.2.0',
        operation: 'lookup',
        query: lemma.trim(),
        dialectMode,
        quantityMode,
        entry: {
          kind: 'nominal',
          lemma: aiNom.lemma,
          tables: aiNom.tables,
          ...(aiNom.comparisonForms ? { comparisonForms: aiNom.comparisonForms } : {}),
          ...(aiNom.aiMetadata ? { aiMetadata: aiNom.aiMetadata } : {}),
        },
        ...(resolved?.homographs?.length ? { homographs: resolved.homographs } : {}),
      };
      return res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lookup failed.';
      return res.status(500).json({ error: message });
    }
  });

  // 5. Lemmatize Single Token (Curated/Crasis -> Open-Corpus Irregulars & Stem-Class Analyzer -> Deterministic -> Opt-In AI)
  app.post('/api/v1/lemmatize', async (req: Request, res: Response) => {
    try {
      const { token, dialectMode: rawDialect, allowAiFallback = false } = req.body ?? {};
      if (typeof token !== 'string' || !token.trim() || token.trim().length > 120) {
        return res.status(400).json({ error: 'Invalid "token": provide a single Greek or Beta Code word (1–120 characters).' });
      }
      const dialectMode = parseDialect(rawDialect);

      const resolved = lemmatizeWithOpenCorpus(token.trim(), dialectMode);
      const hasHighConfidence =
        resolved.tokenKind === 'crasis' ||
        resolved.candidates.some((c) => c.provenance === 'curated-lexicon' || c.provenance === 'open-corpus');
      if (hasHighConfidence || !allowAiFallback) {
        return res.json(resolved);
      }

      try {
        const aiResult = await lemmatizeWithGemini(token.trim(), dialectMode);
        if (aiResult.candidates.length > 0) {
          return res.json({
            ...aiResult,
            candidates: [...aiResult.candidates, ...resolved.candidates],
          });
        }
      } catch {
        if (resolved.candidates.length > 0) {
          return res.json(resolved);
        }
        throw new Error('Token not found in curated or open-corpus lexicon and AI-assisted fallback is currently unavailable.');
      }

      return res.json(resolved);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lemmatization failed.';
      return res.status(500).json({ error: message });
    }
  });

  // 6. Multi-Word Excerpt Analysis (Morphology, Phonology, Sandhi, Accent, Orthography — NO Syntax)
  app.post('/api/v1/analyze-excerpt', async (req: Request, res: Response) => {
    try {
      const { text, dialectMode: rawDialect, allowAiFallback = false } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Invalid "text": provide a non-empty Greek or Beta Code excerpt.' });
      }
      if (text.length > 1500) {
        return res.status(400).json({ error: 'Excerpt exceeds maximum length of 1,500 characters.' });
      }
      const tokenCount = text.trim().split(/\s+/).length;
      if (tokenCount > 120) {
        return res.status(400).json({ error: 'Excerpt exceeds maximum limit of 120 whitespace-separated tokens.' });
      }

      const dialectMode = parseDialect(rawDialect);
      const result = analyzeExcerptWithOpenCorpus(text.trim(), dialectMode);

      // Optional bounded Gemini fallback for up to 3 unrecognized content tokens or crasis constituents
      if (allowAiFallback) {
        let aiBudget = 3;
        for (const tok of result.tokens) {
          if (aiBudget <= 0) break;
          if (tok.tokenKind === 'crasis' && tok.crasisAnalyses?.length) {
            for (const analysis of tok.crasisAnalyses) {
              for (const constituent of analysis.constituents) {
                if (aiBudget <= 0) break;
                if (constituent.candidates.length === 0 && constituent.underlyingWord.length >= 2) {
                  aiBudget--;
                  try {
                    const aiLem = await lemmatizeWithGemini(constituent.underlyingWord, dialectMode);
                    if (aiLem.candidates.length > 0) {
                      constituent.candidates = aiLem.candidates;
                    }
                  } catch {
                    // Leave constituent empty rather than failing the entire excerpt analysis
                  }
                }
              }
            }
          } else if (tok.tokenKind === 'single-word' && tok.candidates.length === 0 && tok.citationSurface.length >= 2) {
            aiBudget--;
            try {
              const aiLem = await lemmatizeWithGemini(tok.citationSurface, dialectMode);
              if (aiLem.candidates.length > 0) {
                tok.candidates = aiLem.candidates;
              }
            } catch {
              // Leave unrecognized token empty rather than failing the entire excerpt analysis
            }
          }
        }
      }

      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Excerpt analysis failed.';
      return res.status(500).json({ error: message });
    }
  });

  // Unknown API routes return JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Unknown API endpoint. Inspect GET /api/v1/schema for supported routes.' });
  });

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const stats = sqliteLexicon.getStats();
    console.log(
      `Grammatikē workbench & REST API listening on http://localhost:${PORT} (open-corpus: ${stats.available ? `${stats.totalLemmas.toLocaleString()} lemmas` : 'unavailable'})`,
    );
  });
}

createApp().catch((err) => {
  console.error('Failed to start Grammatikē server:', err);
  process.exit(1);
});
