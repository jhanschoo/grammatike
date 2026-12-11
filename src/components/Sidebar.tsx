/**
 * Left Scholarly Index Rail (272px on desktop):
 * Unified server-backed lexicon search across Curated (~600), Open-Corpus SQLite (~38.5k),
 * and Koine / NT entries with debounced query, source scope filters, pagination,
 * curated multi-word sample excerpts, and recent lookups.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { getLexiconIndex } from '../engine/lexiconIndex.ts';
import { SAMPLE_EXCERPTS } from '../engine/excerptAnalyzer.ts';
import type { DialectMode, LexiconIndexItem, PartOfSpeech, QuantityMode } from '../engine/types.ts';
import { GreekText, ProseWithGreek, getDisplayForm } from './GreekText.tsx';

function formatPosShort(pos: PartOfSpeech): string {
  switch (pos) {
    case 'adjective':
      return 'adj.';
    case 'verb':
      return 'verb';
    case 'pronoun':
      return 'pron.';
    case 'participle':
      return 'ptcp.';
    case 'indeclinable':
      return 'indecl.';
    default:
      return 'noun';
  }
}

type SourceScope = 'all' | 'curated' | 'open-corpus' | 'koine';

const SOURCE_SCOPES: { id: SourceScope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'curated', label: 'Curated' },
  { id: 'open-corpus', label: 'Open Corpus' },
  { id: 'koine', label: 'Koine / NT' },
];

const PHENOMENON_FILTERS = [
  'All',
  'Pronouns',
  'Indeclinables',
  'Contract',
  'Athematic',
  'Suppletive',
  'Irregular Accent',
  'Irregular Nouns',
  'Quantity Shifts',
  'Koine Shifts',
  'Poetic / Epic',
  'Gloss-Only',
];

const PAGE_SIZE = 60;

export interface RecentLookup {
  query: string;
  mode: 'lookup' | 'analyze';
  partOfSpeech?: PartOfSpeech;
  label?: string;
}

interface SidebarProps {
  dialectMode: DialectMode;
  quantityMode: QuantityMode;
  activeHeadword?: string;
  recentLookups: RecentLookup[];
  refreshToken?: number;
  onSelectLexiconItem: (item: LexiconIndexItem) => void;
  onSelectSampleExcerpt: (text: string, dialect: DialectMode) => void;
  onSelectRecent: (recent: RecentLookup) => void;
}

export function Sidebar({
  dialectMode,
  quantityMode,
  activeHeadword,
  recentLookups,
  refreshToken = 0,
  onSelectLexiconItem,
  onSelectSampleExcerpt,
  onSelectRecent,
}: SidebarProps) {
  const [searchQ, setSearchQ] = useState('');
  const [sourceScope, setSourceScope] = useState<SourceScope>('all');
  const [phenomenon, setPhenomenon] = useState('All');

  // Instant local fallback so first paint is never empty while server hydrates
  const localFallback = useMemo(
    () => getLexiconIndex({ phenomenon, q: searchQ }),
    [phenomenon, searchQ],
  );

  const [items, setItems] = useState<LexiconIndexItem[]>(localFallback.slice(0, PAGE_SIZE));
  const [total, setTotal] = useState<number>(localFallback.length);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      const params = new URLSearchParams({
        source: sourceScope,
        offset: '0',
        limit: String(PAGE_SIZE),
      });
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (phenomenon !== 'All') params.set('phenomenon', phenomenon);

      fetch(`/api/v1/lexicon?${params.toString()}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data) => {
          if (ctrl.signal.aborted) return;
          setItems(Array.isArray(data.items) ? data.items : []);
          setTotal(typeof data.total === 'number' ? data.total : data.items?.length ?? 0);
          setHasMore(Boolean(data.hasMore));
        })
        .catch((err) => {
          if (ctrl.signal.aborted || err?.name === 'AbortError') return;
          // Graceful fallback to local curated index
          setItems(localFallback.slice(0, PAGE_SIZE));
          setTotal(localFallback.length);
          setHasMore(false);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, searchQ.trim() ? 180 : 0);

    return () => {
      clearTimeout(timer);
    };
  }, [searchQ, sourceScope, phenomenon, refreshToken, localFallback]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        source: sourceScope,
        offset: String(items.length),
        limit: String(PAGE_SIZE),
      });
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (phenomenon !== 'All') params.set('phenomenon', phenomenon);

      const res = await fetch(`/api/v1/lexicon?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length > 0) {
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const fresh = (data.items as LexiconIndexItem[]).filter((x) => !seen.has(x.id));
          return [...prev, ...fresh];
        });
        setHasMore(Boolean(data.hasMore));
      } else {
        setHasMore(false);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <aside className="w-full lg:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-border-subtle bg-surface flex flex-col lg:h-[calc(100vh-3.5rem)] lg:sticky lg:top-14">
      {/* Search + Source Scope + Phenomenon Filter */}
      <div className="p-3.5 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted">
            Lexicon Index
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-ink-subtle">
            {loading && <Loader2 className="w-3 h-3 animate-spin text-attic" />}
            {total.toLocaleString()}
          </span>
        </div>

        {/* Source Scope Switcher */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-sans border-b border-border-subtle/70 pb-2">
          {SOURCE_SCOPES.map((sc) => {
            const active = sourceScope === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSourceScope(sc.id)}
                className={`transition-colors cursor-pointer ${
                  active
                    ? sc.id === 'koine'
                      ? 'text-koine font-semibold underline underline-offset-4 decoration-koine'
                      : sc.id === 'open-corpus'
                        ? 'text-corpus font-semibold underline underline-offset-4 decoration-corpus'
                        : 'text-attic font-semibold underline underline-offset-4 decoration-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {sc.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search 103k+ Greek, Beta Code, gloss…"
            className="w-full pl-8 pr-2.5 py-1.5 text-[12.5px] font-sans bg-canvas border border-border-subtle rounded focus:outline-none focus:border-attic text-ink placeholder:text-ink-subtle"
          />
        </div>

        <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-0.5">
          {PHENOMENON_FILTERS.map((f) => {
            const active = phenomenon === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setPhenomenon(f)}
                className={`text-[11.5px] font-sans transition-colors cursor-pointer ${
                  active
                    ? 'text-attic font-semibold underline underline-offset-4 decoration-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Lexicon + Excerpts + Recents */}
      <div className="overflow-y-auto flex-1 divide-y divide-border-subtle">
        {/* Lexicon List */}
        <div className="divide-y divide-border-subtle/60">
          {items.map((item) => {
            const isSelected = activeHeadword === item.headword;
            const displayHead =
              dialectMode === 'koine' && item.koineHeadword
                ? item.koineHeadword
                : getDisplayForm(item.headword, item.macronizedHeadword, undefined, quantityMode);
            const displayGloss = dialectMode === 'koine' && item.glossKoine ? item.glossKoine : item.gloss;

            const tags: { key: string; label: string; className: string }[] = [];
            if (item.isCuratorOverride) {
              tags.push({ key: 'ov', label: 'override', className: 'text-attic font-medium' });
            } else if (item.provenance === 'open-corpus') {
              tags.push({ key: 'oc', label: 'open-corpus', className: 'text-corpus' });
            }
            if (item.completeness === 'gloss-only') {
              tags.push({ key: 'go', label: 'gloss-only', className: 'text-ink-subtle italic' });
            } else if (item.completeness === 'partial-paradigm') {
              tags.push({ key: 'pp', label: 'partial', className: 'text-ink-subtle italic' });
            }
            if (item.isIrregular) tags.push({ key: 'irreg', label: 'irreg.', className: 'text-irregular' });
            if (item.hasIrregularAccent) {
              tags.push({ key: 'acc', label: 'acc. irreg.', className: 'text-irregular italic' });
            }
            if (item.hasKoineShifts) tags.push({ key: 'koine', label: 'Koine', className: 'text-koine' });
            if (item.hasPoeticOrHypothetical) {
              tags.push({ key: 'poet', label: 'poet./Ep.', className: 'text-poetic italic' });
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectLexiconItem(item)}
                className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                  isSelected ? 'bg-attic-subtle/70' : 'hover:bg-surface-muted/70'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <GreekText
                      text={displayHead}
                      className={`text-[17px] leading-snug ${isSelected ? 'text-attic font-semibold' : 'text-ink font-medium'}`}
                    />
                    {item.uncontractedHeadword && (
                      <GreekText
                        text={`(${item.uncontractedHeadword.split(' ')[0]})`}
                        className="text-[13px] text-contraction truncate"
                      />
                    )}
                  </div>
                  <span className="text-[10.5px] font-sans uppercase tracking-wide text-ink-subtle shrink-0">
                    {formatPosShort(item.partOfSpeech)}
                  </span>
                </div>
                <div className="text-[12px] font-sans text-ink-muted truncate mt-0.5">
                  <ProseWithGreek text={displayGloss} />
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] font-sans mt-0.5">
                    {tags.map((t, idx) => (
                      <span key={t.key} className="inline-flex items-center gap-x-1.5">
                        {idx > 0 && <span className="text-ink-subtle">·</span>}
                        <span className={t.className}>{t.label}</span>
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}

          {hasMore && (
            <div className="p-2.5 text-center bg-canvas/50">
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="text-[12px] font-sans font-medium text-attic hover:underline disabled:opacity-50 cursor-pointer"
              >
                {loadingMore
                  ? 'Loading more…'
                  : `Load more (${items.length.toLocaleString()} of ${total.toLocaleString()})`}
              </button>
            </div>
          )}

          {items.length === 0 && !loading && (
            <div className="px-3.5 py-6 text-center text-[12.5px] font-sans text-ink-subtle">
              No lexicon entries match this filter. Enter any Greek word in the workbench bar to look up or analyze.
            </div>
          )}
        </div>

        {/* Sample Multi-Word Excerpts */}
        <div className="bg-canvas/50">
          <div className="px-3.5 pt-3.5 pb-2 text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted">
            Sample Excerpts
          </div>
          <div className="divide-y divide-border-subtle/60">
            {SAMPLE_EXCERPTS.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectSampleExcerpt(ex.text, ex.dialect)}
                className="w-full text-left px-3.5 py-2.5 hover:bg-surface-muted/70 transition-colors cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-sans font-medium text-ink">{ex.title}</span>
                  <span className={`text-[10px] font-sans uppercase tracking-wider ${ex.dialect === 'koine' ? 'text-koine' : 'text-attic'}`}>
                    {ex.dialect}
                  </span>
                </div>
                <GreekText text={ex.text} className="block text-[13.5px] text-ink-muted truncate mt-0.5" />
              </button>
            ))}
          </div>
        </div>

        {/* Recent Lookups */}
        {recentLookups.length > 0 && (
          <div className="p-3.5 space-y-2">
            <div className="text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted">
              Recent Lookups
            </div>
            <div className="space-y-1">
              {recentLookups.slice(0, 6).map((r, idx) => (
                <button
                  key={`${r.mode}-${r.query}-${idx}`}
                  type="button"
                  onClick={() => onSelectRecent(r)}
                  className="w-full text-left flex items-baseline justify-between gap-2 py-1 text-[13px] hover:text-attic transition-colors cursor-pointer"
                >
                  <GreekText text={r.query} className="truncate text-[15px] text-ink" />
                  <span className="text-[10.5px] font-sans uppercase text-ink-subtle shrink-0">
                    {r.mode}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
