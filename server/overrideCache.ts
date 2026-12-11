/**
 * In-Memory Server Cache for PII-Free Firestore Curator Overrides (`lexicon_overrides`).
 * Reads public scholarly overrides via the Firestore REST API using `firebase-applet-config.json`
 * (no service-account secrets needed), refreshes on a 5-minute TTL, and supports instant refresh
 * via POST /api/v1/overrides/refresh when a curator approves or saves an entry.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { DialectMode, PartOfSpeech } from '../src/engine/types.ts';
import { stripDiacritics, toCombiningVowelLengths } from '../src/engine/greekUnicode.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '..', 'firebase-applet-config.json');

export interface CachedLexiconOverride {
  id: string;
  headword: string;
  bareHeadword: string;
  normalizedKey: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  glossKoine?: string;
  inflectionClass: string;
  dialectMode: DialectMode;
  genitive?: string;
  gender?: string;
  principalParts?: string[];
  notes: string;
}

interface FirestoreRestValue {
  stringValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

const TTL_MS = 5 * 60 * 1000;

class OverrideCacheService {
  private projectId = '';
  private databaseId = '(default)';
  private apiKey = '';
  private byKey = new Map<string, CachedLexiconOverride>();
  private allList: CachedLexiconOverride[] = [];
  private lastLoadedAt = 0;
  private inflight: Promise<void> | null = null;

  constructor() {
    this.loadConfig();
    void this.refresh(true);
  }

  private loadConfig(): void {
    try {
      if (!fs.existsSync(CONFIG_PATH)) return;
      const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      this.projectId = cfg.projectId || '';
      this.databaseId = cfg.firestoreDatabaseId || '(default)';
      this.apiKey = cfg.apiKey || '';
    } catch (err) {
      console.warn('[overrideCache] Unable to read firebase-applet-config.json:', err);
    }
  }

  private parseDoc(doc: FirestoreRestDocument): CachedLexiconOverride | null {
    const f = doc.fields;
    if (!f) return null;
    const id = doc.name?.split('/').pop() || '';
    const headword = f.headword?.stringValue;
    const partOfSpeech = f.partOfSpeech?.stringValue as PartOfSpeech | undefined;
    const gloss = f.gloss?.stringValue;
    const inflectionClass = f.inflectionClass?.stringValue;
    const dialectMode = (f.dialectMode?.stringValue as DialectMode | undefined) ?? 'attic';
    if (!id || !headword || !partOfSpeech || !gloss || !inflectionClass) return null;

    const bareHeadword = f.bareHeadword?.stringValue || stripDiacritics(headword);
    const principalParts = f.principalParts?.arrayValue?.values
      ?.map((v) => v.stringValue)
      .filter((s): s is string => Boolean(s))
      .map((s) => toCombiningVowelLengths(s));

    return {
      id,
      headword: toCombiningVowelLengths(headword),
      bareHeadword,
      normalizedKey: f.normalizedKey?.stringValue || id,
      partOfSpeech,
      gloss: toCombiningVowelLengths(gloss),
      glossKoine: f.glossKoine?.stringValue ? toCombiningVowelLengths(f.glossKoine.stringValue) : undefined,
      inflectionClass: toCombiningVowelLengths(inflectionClass),
      dialectMode,
      genitive: f.genitive?.stringValue ? toCombiningVowelLengths(f.genitive.stringValue) : undefined,
      gender: f.gender?.stringValue,
      principalParts: principalParts && principalParts.length > 0 ? principalParts : undefined,
      notes: toCombiningVowelLengths(f.notes?.stringValue || ''),
    };
  }

  public async refresh(force = false): Promise<{ count: number; ok: boolean }> {
    if (!this.projectId) return { count: 0, ok: false };
    if (!force && Date.now() - this.lastLoadedAt < TTL_MS) {
      return { count: this.allList.length, ok: true };
    }
    if (this.inflight) {
      await this.inflight;
      return { count: this.allList.length, ok: true };
    }

    this.inflight = (async () => {
      try {
        const nextMap = new Map<string, CachedLexiconOverride>();
        const nextList: CachedLexiconOverride[] = [];
        let pageToken: string | undefined;

        for (let page = 0; page < 5; page++) {
          const url = new URL(
            `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents/lexicon_overrides`,
          );
          url.searchParams.set('pageSize', '200');
          if (this.apiKey) url.searchParams.set('key', this.apiKey);
          if (pageToken) url.searchParams.set('pageToken', pageToken);

          const res = await fetch(url.toString());
          if (!res.ok) {
            if (res.status === 404 || res.status === 403) {
              // Collection may not exist yet or rules not yet deployed
              break;
            }
            throw new Error(`HTTP ${res.status}`);
          }
          const json = (await res.json()) as {
            documents?: FirestoreRestDocument[];
            nextPageToken?: string;
          };
          for (const d of json.documents ?? []) {
            const parsed = this.parseDoc(d);
            if (!parsed) continue;
            nextList.push(parsed);
            nextMap.set(`${parsed.partOfSpeech}:${parsed.bareHeadword}:${parsed.dialectMode}`, parsed);
            // Also index dialect-agnostic fallback if not already set
            const anyKey = `${parsed.partOfSpeech}:${parsed.bareHeadword}:any`;
            if (!nextMap.has(anyKey) || parsed.dialectMode === 'attic') {
              nextMap.set(anyKey, parsed);
            }
          }
          if (!json.nextPageToken) break;
          pageToken = json.nextPageToken;
        }

        this.byKey = nextMap;
        this.allList = nextList;
        this.lastLoadedAt = Date.now();
      } catch (err) {
        console.warn('[overrideCache] Firestore override sync skipped (graceful degradation):', err instanceof Error ? err.message : err);
        this.lastLoadedAt = Date.now();
      } finally {
        this.inflight = null;
      }
    })();

    await this.inflight;
    return { count: this.allList.length, ok: true };
  }

  public getCount(): number {
    return this.allList.length;
  }

  public listAll(): CachedLexiconOverride[] {
    if (Date.now() - this.lastLoadedAt >= TTL_MS) {
      void this.refresh(false);
    }
    return this.allList;
  }

  public findNominalOverride(bareHeadword: string, dialectMode: DialectMode): CachedLexiconOverride | undefined {
    if (Date.now() - this.lastLoadedAt >= TTL_MS) {
      void this.refresh(false);
    }
    for (const pos of ['noun', 'adjective', 'pronoun', 'indeclinable'] as const) {
      const exact = this.byKey.get(`${pos}:${bareHeadword}:${dialectMode}`);
      if (exact) return exact;
      const fallback = this.byKey.get(`${pos}:${bareHeadword}:any`);
      if (fallback) return fallback;
    }
    return undefined;
  }

  public findVerbOverride(bareHeadword: string, dialectMode: DialectMode): CachedLexiconOverride | undefined {
    if (Date.now() - this.lastLoadedAt >= TTL_MS) {
      void this.refresh(false);
    }
    return (
      this.byKey.get(`verb:${bareHeadword}:${dialectMode}`) ??
      this.byKey.get(`verb:${bareHeadword}:any`)
    );
  }
}

export const overrideCache = new OverrideCacheService();
