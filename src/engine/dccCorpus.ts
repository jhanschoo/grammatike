/**
 * Dickinson College Commentaries (DCC) Greek Core Vocabulary (517 core Classical Greek lemmas).
 * License: Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0).
 * Source: Dickinson College Commentaries (https://dcc.dickinson.edu/greek-core-list).
 */

import rawDccData from './data/dccGreekCore.json' with { type: 'json' };
import type { PartOfSpeech } from './types.ts';
import { normalizeGreekInput, stripDiacritics, stripQuantityMarks } from './greekUnicode.ts';

export interface DccCoreEntry {
  rank: number;
  headword: string;
  citation: string;
  pos: PartOfSpeech;
  dccClass: string;
  gloss: string;
  semanticGroup: string;
  gender?: string;
  article?: string;
  genitive?: string;
  feminine?: string;
  neuter?: string;
  principalParts?: string[];
}

export const DCC_CORE_ENTRIES: DccCoreEntry[] = rawDccData as DccCoreEntry[];
export const DCC_CORPUS_COUNT = DCC_CORE_ENTRIES.length;

export const DCC_SOURCE_CITATION = {
  authority: 'Dickinson College Commentaries (CC BY-SA 3.0)',
  citation: 'Greek Core Vocabulary',
  note: 'Open-licensed 500-word Classical Greek frequency corpus (https://dcc.dickinson.edu/greek-core-list).',
};

const BY_BARE_HEADWORD = new Map<string, DccCoreEntry[]>();
for (const entry of DCC_CORE_ENTRIES) {
  const bare = stripDiacritics(entry.headword);
  if (!bare) continue;
  const list = BY_BARE_HEADWORD.get(bare) ?? [];
  list.push(entry);
  BY_BARE_HEADWORD.set(bare, list);

  // Also index Attic -ττ- / Koine -σσ- orthographic twin
  if (bare.includes('σσ')) {
    const tt = bare.replace(/σσ/g, 'ττ');
    const ttList = BY_BARE_HEADWORD.get(tt) ?? [];
    ttList.push(entry);
    BY_BARE_HEADWORD.set(tt, ttList);
  } else if (bare.includes('ττ')) {
    const ss = bare.replace(/ττ/g, 'σσ');
    const ssList = BY_BARE_HEADWORD.get(ss) ?? [];
    ssList.push(entry);
    BY_BARE_HEADWORD.set(ss, ssList);
  }

  // Also index contracted headword for contract verbs (ποιέω -> ποιῶ, τιμάω -> τιμῶ, δηλόω -> δηλῶ)
  if (entry.pos === 'verb' && /(αω|εω|οω)$/.test(bare)) {
    const contractedBare = bare.slice(0, -2) + 'ω';
    const cList = BY_BARE_HEADWORD.get(contractedBare) ?? [];
    cList.push(entry);
    BY_BARE_HEADWORD.set(contractedBare, cList);
  }
}

export function findDccNominal(query: string): DccCoreEntry | null {
  const norm = stripQuantityMarks(normalizeGreekInput(query));
  const bare = stripDiacritics(norm);
  if (!bare) return null;
  const hits = BY_BARE_HEADWORD.get(bare);
  if (!hits) return null;
  return hits.find((e) => e.pos === 'noun' || e.pos === 'adjective' || e.pos === 'pronoun') ?? null;
}

export function findDccVerb(query: string): DccCoreEntry | null {
  const norm = stripQuantityMarks(normalizeGreekInput(query));
  const bare = stripDiacritics(norm);
  if (!bare) return null;
  const hits = BY_BARE_HEADWORD.get(bare);
  if (!hits) return null;
  return hits.find((e) => e.pos === 'verb') ?? null;
}

export function findDccEntries(query: string): DccCoreEntry[] {
  const norm = stripQuantityMarks(normalizeGreekInput(query));
  const bare = stripDiacritics(norm);
  if (!bare) return [];
  return BY_BARE_HEADWORD.get(bare) ?? [];
}
