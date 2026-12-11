/**
 * Unified Curated Lexicon Index for browsing & filtering in the Sidebar and GET /api/v1/lexicon.
 */

import type { LexiconIndexItem, PartOfSpeech } from './types.ts';
import { CURATED_NOMINALS } from './lexiconNominals.ts';
import { CURATED_PRONOUNS } from './lexiconPronouns.ts';
import { CURATED_VERBS } from './lexiconVerbs.ts';
import { DCC_CORE_ENTRIES } from './dccCorpus.ts';
import { deepNormalizeCombiningQuantities, normalizeGreekInput, stripDiacritics } from './greekUnicode.ts';

function buildIndex(): LexiconIndexItem[] {
  const nominals: LexiconIndexItem[] = [...CURATED_NOMINALS, ...CURATED_PRONOUNS].map((n) => ({
    id: n.lemma.id,
    headword: n.lemma.headword,
    macronizedHeadword: n.lemma.macronizedHeadword,
    uncontractedHeadword: n.lemma.uncontractedHeadword,
    koineHeadword: n.lemma.koineHeadword,
    partOfSpeech: n.lemma.partOfSpeech,
    gloss: n.lemma.gloss,
    inflectionClass: n.lemma.inflectionClass,
    phenomenaTags: n.lemma.phenomenaTags,
    isIrregular: n.lemma.isIrregular,
    hasIrregularAccent: n.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('irregular accent')),
    hasKoineShifts: Boolean(n.lemma.koineSummary) || n.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('koine')),
    hasPoeticOrHypothetical: n.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('poetic') || t.toLowerCase().includes('epic') || t.toLowerCase().includes('hypothetical')),
  }));

  const verbs: LexiconIndexItem[] = CURATED_VERBS.map((v) => ({
    id: v.lemma.id,
    headword: v.lemma.headword,
    macronizedHeadword: v.lemma.macronizedHeadword,
    uncontractedHeadword: v.lemma.uncontractedHeadword,
    koineHeadword: v.lemma.koineHeadword,
    partOfSpeech: v.lemma.partOfSpeech,
    gloss: v.lemma.gloss,
    inflectionClass: v.lemma.inflectionClass,
    phenomenaTags: v.lemma.phenomenaTags,
    isIrregular: v.lemma.isIrregular,
    hasIrregularAccent: v.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('irregular accent')),
    hasKoineShifts: Boolean(v.lemma.koineSummary) || v.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('koine')),
    hasPoeticOrHypothetical: v.principalParts.some((pp) => pp.isPoeticOnly || pp.isHypothetical) || v.lemma.phenomenaTags.some((t) => t.toLowerCase().includes('poetic') || t.toLowerCase().includes('epic')),
  }));

  const curatedBare = new Set<string>([
    ...nominals.map((i) => stripDiacritics(i.headword)),
    ...verbs.map((i) => stripDiacritics(i.headword)),
    ...verbs.filter((i) => i.uncontractedHeadword).map((i) => stripDiacritics(i.uncontractedHeadword!)),
  ]);

  const dccItems: LexiconIndexItem[] = [];
  for (const d of DCC_CORE_ENTRIES) {
    if (d.pos !== 'noun' && d.pos !== 'adjective' && d.pos !== 'verb') continue;
    const bare = stripDiacritics(d.headword);
    if (curatedBare.has(bare)) continue;
    const isContract = d.pos === 'verb' && /(αω|εω|οω)$/.test(bare);
    dccItems.push({
      id: `dcc-${d.pos}-${d.rank}-${bare}`,
      headword: d.headword,
      uncontractedHeadword: isContract ? d.headword : undefined,
      partOfSpeech: d.pos,
      gloss: d.gloss,
      inflectionClass: `${d.dccClass} · DCC Core`,
      phenomenaTags: ['DCC Core', ...(isContract ? ['Contract'] : []), ...(d.dccClass.includes('irregular') ? ['Irregular'] : [])],
      isIrregular: d.dccClass.includes('irregular'),
      hasIrregularAccent: d.dccClass.includes('ι-stem'),
      hasKoineShifts: bare.includes('σσ') || bare.includes('ττ'),
      hasPoeticOrHypothetical: false,
    });
  }

  return deepNormalizeCombiningQuantities([...nominals, ...verbs, ...dccItems]);
}

const ALL_LEXICON_ITEMS = buildIndex();

export function getLexiconIndex(filters?: {
  pos?: PartOfSpeech | 'all';
  phenomenon?: string;
  q?: string;
}): LexiconIndexItem[] {
  let items = ALL_LEXICON_ITEMS;

  if (filters?.pos && filters.pos !== 'all') {
    items = items.filter((item) => item.partOfSpeech === filters.pos);
  }

  if (filters?.phenomenon && filters.phenomenon !== 'All') {
    const p = filters.phenomenon.toLowerCase();
    items = items.filter((item) => {
      if (p === 'pronouns') return item.partOfSpeech === 'pronoun';
      if (p === 'irregular accent') return item.hasIrregularAccent;
      if (p === 'koine shifts') return item.hasKoineShifts;
      if (p === 'poetic / epic') return item.hasPoeticOrHypothetical;
      if (p === 'irregular nouns') return item.partOfSpeech !== 'verb' && item.partOfSpeech !== 'pronoun' && item.isIrregular;
      return item.phenomenaTags.some((tag) => tag.toLowerCase().includes(p)) || item.inflectionClass.toLowerCase().includes(p);
    });
  }

  if (filters?.q && filters.q.trim()) {
    const rawQ = filters.q.trim().toLowerCase();
    const greekQ = stripDiacritics(normalizeGreekInput(filters.q));
    items = items.filter(
      (item) =>
        stripDiacritics(item.headword).includes(greekQ) ||
        (item.uncontractedHeadword && stripDiacritics(item.uncontractedHeadword).includes(greekQ)) ||
        (item.koineHeadword && stripDiacritics(item.koineHeadword).includes(greekQ)) ||
        item.gloss.toLowerCase().includes(rawQ) ||
        item.inflectionClass.toLowerCase().includes(rawQ),
    );
  }

  return items;
}
