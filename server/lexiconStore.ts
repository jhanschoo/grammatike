/**
 * Server-Only Read-Only SQLite Open-Corpus Lexicon Store (`data/lexicon.sqlite`).
 * Uses Node 22 built-in `node:sqlite` (`DatabaseSync`) with prepared statements and
 * graceful degradation if the database file is absent.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { normalizeGreekInput, stripDiacritics, stripQuantityMarks } from '../src/engine/greekUnicode.ts';
import type { AttestationStatus, LexiconCompleteness, PartOfSpeech } from '../src/engine/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, '..', 'data', 'lexicon.sqlite');

export interface SqliteLemmaRow {
  id: string;
  headword: string;
  bare_headword: string;
  betacode_key: string;
  part_of_speech: PartOfSpeech;
  completeness: LexiconCompleteness;
  gloss_classical: string | null;
  gloss_koine: string | null;
  inflection_class: string;
  dialect_scope: string;
  attestation: AttestationStatus;
  source_flags: string;
  frequency_rank: number;
  metadata_json: string | null;
}

export interface SqliteNominalSpecRow {
  id: number;
  lemma_id: string;
  stem: string;
  bare_stem: string;
  declension_template: string;
  gender: string | null;
  genitive: string | null;
  accent_profile: string | null;
  is_two_ending: number;
  is_contract: number;
  dialect_notes: string | null;
}

export interface SqliteVerbStemRow {
  id: number;
  lemma_id: string;
  slot: number;
  stem_form: string;
  bare_stem: string;
  stem_class: string;
  is_deponent: number;
  is_contract: number;
  is_athematic: number;
  preverb: string | null;
  simplex_bare: string | null;
  dialect_tag: string | null;
  source: string;
}

export interface SqliteIrregularFormRow {
  id: number;
  bare_form: string;
  accented_form: string;
  lemma_bare: string;
  lemma_id: string | null;
  pos: string;
  morph_label: string;
  morph_features_json: string;
  dialect: string;
  source: string;
}

export interface SqliteCorpusStats {
  available: boolean;
  builtAt?: string;
  totalLemmas: number;
  fullParadigmNominals: number;
  fullParadigmVerbs: number;
  partialParadigmVerbs: number;
  indeclinableLemmas: number;
  glossOnlyLemmas: number;
  koineTaggedLemmas: number;
  nominalSpecs: number;
  verbStems: number;
  irregularForms: number;
}

export interface SqliteNominalLookupResult {
  lemma: SqliteLemmaRow;
  specs: SqliteNominalSpecRow[];
}

export interface SqliteVerbLookupResult {
  lemma: SqliteLemmaRow;
  stems: SqliteVerbStemRow[];
}

export interface SqliteStemNominalHit {
  lemma: SqliteLemmaRow;
  spec: SqliteNominalSpecRow;
}

export interface SqliteStemVerbHit {
  lemma: SqliteLemmaRow;
  stem: SqliteVerbStemRow;
}

class SqliteLexiconStore {
  private db: DatabaseSync | null = null;
  private statsCache: SqliteCorpusStats | null = null;

  private stmtFindByBare!: StatementSync;
  private stmtFindById!: StatementSync;
  private stmtNomSpecsByLemma!: StatementSync;
  private stmtVerbStemsByLemma!: StatementSync;
  private stmtNomByBareStem!: StatementSync;
  private stmtVerbByBareStem!: StatementSync;
  private stmtIrregByBare!: StatementSync;
  private stmtMeta!: StatementSync;

  constructor() {
    this.init();
  }

  private init(): void {
    if (!fs.existsSync(DB_PATH)) {
      console.warn(`[lexiconStore] SQLite database not found at ${DB_PATH}; continuing with curated engine only.`);
      return;
    }
    try {
      this.db = new DatabaseSync(DB_PATH, { open: true, readOnly: true });
      this.stmtFindByBare = this.db.prepare(
        'SELECT * FROM lemmas WHERE bare_headword = ? ORDER BY frequency_rank ASC LIMIT 8',
      );
      this.stmtFindById = this.db.prepare('SELECT * FROM lemmas WHERE id = ? LIMIT 1');
      this.stmtNomSpecsByLemma = this.db.prepare(
        'SELECT * FROM nominal_paradigm_specs WHERE lemma_id = ? ORDER BY id ASC LIMIT 5',
      );
      this.stmtVerbStemsByLemma = this.db.prepare(
        'SELECT * FROM verb_tense_stems WHERE lemma_id = ? ORDER BY slot ASC, id ASC LIMIT 16',
      );
      this.stmtNomByBareStem = this.db.prepare(`
        SELECT l.*,
               s.id AS spec_id, s.stem AS spec_stem, s.bare_stem AS spec_bare_stem,
               s.declension_template AS spec_template, s.gender AS spec_gender,
               s.genitive AS spec_genitive, s.accent_profile AS spec_accent,
               s.is_two_ending AS spec_two_ending, s.is_contract AS spec_contract,
               s.dialect_notes AS spec_dialect_notes
        FROM nominal_paradigm_specs s
        JOIN lemmas l ON l.id = s.lemma_id
        WHERE s.bare_stem = ?
        ORDER BY l.frequency_rank ASC
        LIMIT 16
      `);
      this.stmtVerbByBareStem = this.db.prepare(`
        SELECT l.*,
               v.id AS vst_id, v.slot AS vst_slot, v.stem_form AS vst_stem_form,
               v.bare_stem AS vst_bare_stem, v.stem_class AS vst_stem_class,
               v.is_deponent AS vst_is_deponent, v.is_contract AS vst_is_contract,
               v.is_athematic AS vst_is_athematic, v.preverb AS vst_preverb,
               v.simplex_bare AS vst_simplex_bare, v.dialect_tag AS vst_dialect_tag,
               v.source AS vst_source
        FROM verb_tense_stems v
        JOIN lemmas l ON l.id = v.lemma_id
        WHERE v.bare_stem = ?
        ORDER BY l.frequency_rank ASC
        LIMIT 16
      `);
      this.stmtIrregByBare = this.db.prepare(
        'SELECT * FROM irregular_forms WHERE bare_form = ? LIMIT 16',
      );
      this.stmtMeta = this.db.prepare('SELECT key, value FROM meta');
    } catch (err) {
      console.error('[lexiconStore] Failed to open SQLite lexicon:', err);
      this.db = null;
    }
  }

  public isAvailable(): boolean {
    return this.db !== null;
  }

  public getStats(): SqliteCorpusStats {
    if (this.statsCache) return this.statsCache;
    if (!this.db) {
      return {
        available: false,
        totalLemmas: 0,
        fullParadigmNominals: 0,
        fullParadigmVerbs: 0,
        partialParadigmVerbs: 0,
        indeclinableLemmas: 0,
        glossOnlyLemmas: 0,
        koineTaggedLemmas: 0,
        nominalSpecs: 0,
        verbStems: 0,
        irregularForms: 0,
      };
    }
    const rows = this.stmtMeta.all() as { key: string; value: string }[];
    const meta = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const parsed = meta.stats ? JSON.parse(meta.stats) : {};
    this.statsCache = {
      available: true,
      builtAt: meta.builtAt,
      totalLemmas: parsed.totalLemmas ?? 0,
      fullParadigmNominals: parsed.fullParadigmNominals ?? 0,
      fullParadigmVerbs: parsed.fullParadigmVerbs ?? 0,
      partialParadigmVerbs: parsed.partialParadigmVerbs ?? 0,
      indeclinableLemmas: parsed.indeclinableLemmas ?? 0,
      glossOnlyLemmas: parsed.glossOnlyLemmas ?? 0,
      koineTaggedLemmas: parsed.koineTaggedLemmas ?? 0,
      nominalSpecs: parsed.nominalSpecs ?? 0,
      verbStems: parsed.verbStems ?? 0,
      irregularForms: parsed.irregularForms ?? 0,
    };
    return this.statsCache;
  }

  private pickBestRow(rows: SqliteLemmaRow[], exactDisplay: string): SqliteLemmaRow | undefined {
    if (rows.length === 0) return undefined;
    const cleanExact = stripQuantityMarks(exactDisplay);
    const exactMatch = rows.find((r) => stripQuantityMarks(r.headword) === cleanExact);
    return exactMatch ?? rows[0];
  }

  public findLemmaById(id: string): SqliteLemmaRow | undefined {
    if (!this.db) return undefined;
    return this.stmtFindById.get(id) as SqliteLemmaRow | undefined;
  }

  private toBareLookup(query: string): string {
    const norm = normalizeGreekInput(query).trim();
    const canonical = norm === 'οὕτω(ς)' ? 'οὕτως' : norm.replace(/\([νς]\)/g, '');
    return stripDiacritics(canonical).replace(/[^α-ω]/g, '');
  }

  public findAnyByHeadword(query: string): SqliteLemmaRow[] {
    if (!this.db) return [];
    const bare = this.toBareLookup(query);
    if (!bare) return [];
    return this.stmtFindByBare.all(bare) as unknown as SqliteLemmaRow[];
  }

  public getNominalSpecs(lemmaId: string): SqliteNominalSpecRow[] {
    if (!this.db) return [];
    return this.stmtNomSpecsByLemma.all(lemmaId) as unknown as SqliteNominalSpecRow[];
  }

  public getVerbStems(lemmaId: string): SqliteVerbStemRow[] {
    if (!this.db) return [];
    return this.stmtVerbStemsByLemma.all(lemmaId) as unknown as SqliteVerbStemRow[];
  }

  public findNominalByHeadword(query: string): SqliteNominalLookupResult | null {
    if (!this.db) return null;
    const norm = normalizeGreekInput(query);
    const bare = this.toBareLookup(query);
    if (!bare) return null;

    const all = this.stmtFindByBare.all(bare) as unknown as SqliteLemmaRow[];
    const nomRows = all.filter((r) => r.part_of_speech !== 'verb');
    const best = this.pickBestRow(nomRows, norm);
    if (!best) return null;
    const specs = this.stmtNomSpecsByLemma.all(best.id) as unknown as SqliteNominalSpecRow[];
    return { lemma: best, specs };
  }

  public findVerbByHeadword(query: string): SqliteVerbLookupResult | null {
    if (!this.db) return null;
    const norm = normalizeGreekInput(query);
    const bare = this.toBareLookup(query);
    if (!bare) return null;

    const all = this.stmtFindByBare.all(bare) as unknown as SqliteLemmaRow[];
    const verbRows = all.filter((r) => r.part_of_speech === 'verb');
    const best = this.pickBestRow(verbRows, norm);
    if (!best) return null;
    const stems = this.stmtVerbStemsByLemma.all(best.id) as unknown as SqliteVerbStemRow[];
    return { lemma: best, stems };
  }

  public findNominalsByBareStem(bareStem: string): SqliteStemNominalHit[] {
    if (!this.db || !bareStem) return [];
    const raw = this.stmtNomByBareStem.all(bareStem) as unknown as Record<string, unknown>[];
    return raw.map((r) => ({
      lemma: {
        id: r.id as string,
        headword: r.headword as string,
        bare_headword: r.bare_headword as string,
        betacode_key: r.betacode_key as string,
        part_of_speech: r.part_of_speech as PartOfSpeech,
        completeness: r.completeness as LexiconCompleteness,
        gloss_classical: r.gloss_classical as string | null,
        gloss_koine: r.gloss_koine as string | null,
        inflection_class: r.inflection_class as string,
        dialect_scope: r.dialect_scope as string,
        attestation: r.attestation as AttestationStatus,
        source_flags: r.source_flags as string,
        frequency_rank: r.frequency_rank as number,
        metadata_json: r.metadata_json as string | null,
      },
      spec: {
        id: r.spec_id as number,
        lemma_id: r.id as string,
        stem: r.spec_stem as string,
        bare_stem: r.spec_bare_stem as string,
        declension_template: r.spec_template as string,
        gender: r.spec_gender as string | null,
        genitive: r.spec_genitive as string | null,
        accent_profile: r.spec_accent as string | null,
        is_two_ending: r.spec_two_ending as number,
        is_contract: r.spec_contract as number,
        dialect_notes: r.spec_dialect_notes as string | null,
      },
    }));
  }

  public findVerbsByBareStem(bareStem: string): SqliteStemVerbHit[] {
    if (!this.db || !bareStem) return [];
    const raw = this.stmtVerbByBareStem.all(bareStem) as unknown as Record<string, unknown>[];
    return raw.map((r) => ({
      lemma: {
        id: r.id as string,
        headword: r.headword as string,
        bare_headword: r.bare_headword as string,
        betacode_key: r.betacode_key as string,
        part_of_speech: r.part_of_speech as PartOfSpeech,
        completeness: r.completeness as LexiconCompleteness,
        gloss_classical: r.gloss_classical as string | null,
        gloss_koine: r.gloss_koine as string | null,
        inflection_class: r.inflection_class as string,
        dialect_scope: r.dialect_scope as string,
        attestation: r.attestation as AttestationStatus,
        source_flags: r.source_flags as string,
        frequency_rank: r.frequency_rank as number,
        metadata_json: r.metadata_json as string | null,
      },
      stem: {
        id: r.vst_id as number,
        lemma_id: r.id as string,
        slot: r.vst_slot as number,
        stem_form: r.vst_stem_form as string,
        bare_stem: r.vst_bare_stem as string,
        stem_class: r.vst_stem_class as string,
        is_deponent: r.vst_is_deponent as number,
        is_contract: r.vst_is_contract as number,
        is_athematic: r.vst_is_athematic as number,
        preverb: r.vst_preverb as string | null,
        simplex_bare: r.vst_simplex_bare as string | null,
        dialect_tag: r.vst_dialect_tag as string | null,
        source: r.vst_source as string,
      },
    }));
  }

  public findIrregularForms(bareForm: string): SqliteIrregularFormRow[] {
    if (!this.db || !bareForm) return [];
    return this.stmtIrregByBare.all(bareForm) as unknown as SqliteIrregularFormRow[];
  }

  public searchLexicon(opts: {
    q?: string;
    pos?: PartOfSpeech | 'all';
    sourceScope?: 'all' | 'open-corpus' | 'koine';
    phenomenon?: string;
    excludeBareKeys?: Set<string>;
    offset?: number;
    limit?: number;
  }): { total: number; rows: SqliteLemmaRow[] } {
    if (!this.db) return { total: 0, rows: [] };

    const whereClauses: string[] = [];
    const params: (string | number)[] = [];

    if (opts.pos && opts.pos !== 'all') {
      whereClauses.push('part_of_speech = ?');
      params.push(opts.pos);
    }

    if (opts.sourceScope === 'koine') {
      whereClauses.push("(source_flags LIKE '%morphgnt%' OR source_flags LIKE '%abbott-smith%')");
    }

    if (opts.phenomenon && opts.phenomenon !== 'All') {
      const p = opts.phenomenon.toLowerCase();
      if (p === 'pronouns') {
        whereClauses.push("part_of_speech = 'pronoun'");
      } else if (p === 'indeclinables') {
        whereClauses.push("part_of_speech = 'indeclinable'");
      } else if (p === 'contract') {
        whereClauses.push("LOWER(inflection_class) LIKE '%contract%'");
      } else if (p === 'athematic') {
        whereClauses.push("LOWER(inflection_class) LIKE '%athematic%'");
      } else if (p === 'koine shifts') {
        whereClauses.push("(source_flags LIKE '%morphgnt%' OR source_flags LIKE '%abbott-smith%')");
      } else if (p === 'poetic / epic') {
        whereClauses.push("attestation IN ('poetic-only', 'epic-only')");
      } else if (p === 'gloss-only') {
        whereClauses.push("completeness = 'gloss-only'");
      } else {
        whereClauses.push('LOWER(inflection_class) LIKE ?');
        params.push(`%${p}%`);
      }
    }

    let orderBy = 'frequency_rank ASC, bare_headword ASC';
    if (opts.q && opts.q.trim()) {
      const raw = opts.q.trim();
      const rawLower = raw.toLowerCase();
      const norm = normalizeGreekInput(raw);
      const bareQ = stripDiacritics(norm);
      const isGreekInput = /[\u0370-\u03ff\u1f00-\u1fff]/.test(raw);

      if (isGreekInput && bareQ) {
        whereClauses.push('bare_headword LIKE ?');
        params.push(`${bareQ}%`);
        orderBy = 'CASE WHEN bare_headword = ? THEN 0 ELSE 1 END, frequency_rank ASC, LENGTH(bare_headword) ASC';
      } else {
        // Could be English gloss or Beta Code
        const betaLike = rawLower.replace(/[^a-z]/g, '');
        whereClauses.push(
          '(betacode_key LIKE ? OR LOWER(COALESCE(gloss_classical, \'\')) LIKE ? OR LOWER(COALESCE(gloss_koine, \'\')) LIKE ?)',
        );
        params.push(`${betaLike || rawLower}%`, `%${rawLower}%`, `%${rawLower}%`);
        orderBy =
          'CASE WHEN betacode_key = ? THEN 0 WHEN betacode_key LIKE ? THEN 1 ELSE 2 END, frequency_rank ASC';
      }
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countStmt = this.db.prepare(`SELECT COUNT(*) AS cnt FROM lemmas ${whereSql}`);
    const total = ((countStmt.get(...params) as { cnt?: number })?.cnt ?? 0);

    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 150);
    const offset = Math.max(opts.offset ?? 0, 0);

    const orderParams: (string | number)[] = [];
    if (opts.q && opts.q.trim()) {
      const raw = opts.q.trim();
      const isGreekInput = /[\u0370-\u03ff\u1f00-\u1fff]/.test(raw);
      if (isGreekInput) {
        orderParams.push(stripDiacritics(normalizeGreekInput(raw)));
      } else {
        const betaLike = raw.toLowerCase().replace(/[^a-z]/g, '') || raw.toLowerCase();
        orderParams.push(betaLike, `${betaLike}%`);
      }
    }

    const dataStmt = this.db.prepare(
      `SELECT * FROM lemmas ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    );
    const rows = dataStmt.all(...params, ...orderParams, limit, offset) as unknown as SqliteLemmaRow[];
    return { total, rows };
  }
}

export const sqliteLexicon = new SqliteLexiconStore();
