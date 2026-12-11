/**
 * Unified Polytonic Greek / TLG Beta Code Input Bar and Reactive Scholarly Display Controls.
 * Supports single-word entry (Decline, Conjugate, Lemmatize) and multi-word textarea (Excerpt Analysis),
 * live Beta Code -> Polytonic preview, diacritic quick-insert strip, and Attic/Koine + Quantity controls.
 */

import React, { useRef } from 'react';
import { ArrowRight, Code2, Eye } from 'lucide-react';
import { looksLikeBetaCode, normalizeGreekInput } from '../engine/greekUnicode.ts';
import type { DialectMode, QuantityMode } from '../engine/types.ts';
import type { WorkspaceTab } from './TopBar.tsx';
import { GreekText } from './GreekText.tsx';

const QUICK_GLYPHS = [
  { char: '\u0304', display: '◌\u0304', label: 'Combining macron (U+0304) — appends above preceding vowel/tone' },
  { char: '\u0306', display: '◌\u0306', label: 'Combining breve (U+0306) — appends above preceding vowel/tone' },
  { char: 'α\u0304', display: 'α\u0304', label: 'α + combining macron' },
  { char: 'ι\u0304', display: 'ι\u0304', label: 'ι + combining macron' },
  { char: 'υ\u0304', display: 'υ\u0304', label: 'υ + combining macron' },
  { char: 'α\u0306', display: 'α\u0306', label: 'α + combining breve' },
  { char: 'ι\u0306', display: 'ι\u0306', label: 'ι + combining breve' },
  { char: 'υ\u0306', display: 'υ\u0306', label: 'υ + combining breve' },
  { char: 'ᾳ', display: 'ᾳ', label: 'ᾳ' },
  { char: 'ῃ', display: 'ῃ', label: 'ῃ' },
  { char: 'ῳ', display: 'ῳ', label: 'ῳ' },
  { char: '’', display: '’', label: '’ (elision/coronis)' },
  { char: '·', display: '·', label: '· (ano teleia)' },
  { char: ';', display: ';', label: '; (question)' },
];

interface InputBarProps {
  activeTab: WorkspaceTab;
  analyzeSubMode: 'token' | 'excerpt';
  query: string;
  onQueryChange: (val: string) => void;
  onSubmit: () => void;
  loading: boolean;
  dialectMode: DialectMode;
  onDialectChange: (mode: DialectMode) => void;
  quantityMode: QuantityMode;
  onQuantityChange: (mode: QuantityMode) => void;
  showUncontracted: boolean;
  onToggleUncontracted: () => void;
  showDual: boolean;
  onToggleDual: () => void;
  showKoineInline: boolean;
  onToggleKoineInline: () => void;
  allowAiFallback: boolean;
  onToggleAiFallback: () => void;
  outputView: 'visual' | 'json';
  onOutputViewChange: (v: 'visual' | 'json') => void;
}

export function InputBar({
  activeTab,
  analyzeSubMode,
  query,
  onQueryChange,
  onSubmit,
  loading,
  dialectMode,
  onDialectChange,
  quantityMode,
  onQuantityChange,
  showUncontracted,
  onToggleUncontracted,
  showDual,
  onToggleDual,
  showKoineInline,
  onToggleKoineInline,
  allowAiFallback,
  onToggleAiFallback,
  outputView,
  onOutputViewChange,
}: InputBarProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const isExcerptInput = activeTab === 'analyze' && analyzeSubMode === 'excerpt';
  const showBetaPreview = looksLikeBetaCode(query);
  const betaConverted = showBetaPreview ? normalizeGreekInput(query) : '';

  const insertGlyph = (glyph: string) => {
    const el = inputRef.current;
    if (!el) {
      onQueryChange(query + glyph);
      return;
    }
    const start = el.selectionStart ?? query.length;
    const end = el.selectionEnd ?? query.length;
    const next = query.slice(0, start) + glyph + query.slice(end);
    onQueryChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + glyph.length, start + glyph.length);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (!isExcerptInput || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onSubmit();
    }
  };

  const placeholder =
    activeTab === 'lookup'
      ? 'Enter any Greek lemma or Beta Code (e.g., ὁράω, θάλαττα, ἐγώ, μήν, luvw)…'
      : isExcerptInput
        ? 'Paste or type a multi-word Classical Attic or Koine Greek excerpt (Cmd/Ctrl+Enter to analyze)…'
        : 'Enter any inflected Attic or Koine form to lemmatize (e.g., ἑώρων, εἶπα, οἴδαμεν, γυναικός)…';

  return (
    <section className="bg-surface border-b border-border-subtle px-4 sm:px-6 py-4 space-y-3">
      {/* Input row */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-start">
        <div className="flex-1 min-w-0 space-y-1.5">
          {isExcerptInput ? (
            <textarea
              ref={(node) => {
                inputRef.current = node;
              }}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={3}
              placeholder={placeholder}
              lang="grc"
              className="w-full greek-text text-[19px] leading-relaxed px-3.5 py-2.5 bg-canvas border border-border-strong rounded focus:outline-none focus:border-attic text-ink placeholder:font-sans placeholder:text-[13.5px] placeholder:text-ink-subtle resize-y"
            />
          ) : (
            <input
              ref={(node) => {
                inputRef.current = node;
              }}
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              lang="grc"
              className="w-full greek-text text-[21px] leading-snug px-3.5 py-2 bg-canvas border border-border-strong rounded focus:outline-none focus:border-attic text-ink placeholder:font-sans placeholder:text-[13.5px] placeholder:text-ink-subtle"
            />
          )}

          {/* Live Beta Code preview + Quick-insert polytonic strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10.5px] font-sans uppercase tracking-wider text-ink-subtle mr-1">
                Insert:
              </span>
              {QUICK_GLYPHS.map((g) => (
                <button
                  key={g.label}
                  type="button"
                  onClick={() => insertGlyph(g.char)}
                  title={g.label}
                  className="px-1.5 py-0.5 text-[14px] greek-marked bg-surface-muted hover:bg-attic-subtle text-ink rounded border border-border-subtle transition-colors cursor-pointer leading-none"
                >
                  {g.display}
                </button>
              ))}
            </div>

            {showBetaPreview && betaConverted && (
              <div className="flex items-center gap-1.5 text-attic">
                <span className="font-sans text-[11px] uppercase tracking-wider text-ink-muted">
                  Beta Code →
                </span>
                <GreekText text={betaConverted} className="text-[16px] font-medium" />
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={loading || !query.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 h-[44px] text-[13px] font-sans font-medium bg-attic text-white rounded hover:bg-attic-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
        >
          <span>
            {loading
              ? activeTab === 'lookup'
                ? 'Looking up…'
                : 'Analyzing…'
              : activeTab === 'lookup'
                ? 'Look up'
                : isExcerptInput
                  ? 'Analyze Excerpt'
                  : 'Lemmatize'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Reactive Scholarly Display Controls */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 pt-2 border-t border-border-subtle/80 text-[12px] font-sans">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* Dialect Mode */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-ink-subtle">Dialect</span>
            <div className="inline-flex rounded border border-border-subtle bg-canvas p-0.5">
              {(['attic', 'koine'] as DialectMode[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onDialectChange(d)}
                  className={`px-2 py-0.5 rounded-sm text-[11.5px] font-medium transition-colors cursor-pointer ${
                    dialectMode === d
                      ? d === 'koine'
                        ? 'bg-koine text-white'
                        : 'bg-attic text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {d === 'attic' ? 'Attic' : 'Koine'}
                </button>
              ))}
            </div>
          </div>

          {/* Vowel Quantity Mode */}
          {activeTab === 'lookup' && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider text-ink-subtle">Quantities</span>
              <div className="inline-flex rounded border border-border-subtle bg-canvas p-0.5">
                {(
                  [
                    { id: 'macrons', label: 'Macrons' },
                    { id: 'full', label: 'Both' },
                    { id: 'standard', label: 'Standard' },
                  ] as { id: QuantityMode; label: string }[]
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onQuantityChange(q.id)}
                    className={`px-2 py-0.5 rounded-sm text-[11.5px] font-medium transition-colors cursor-pointer ${
                      quantityMode === q.id
                        ? 'bg-ink text-white'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Scholarly View Checkboxes */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-muted">
            {activeTab === 'lookup' && (
              <>
                <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink">
                  <input
                    type="checkbox"
                    checked={showUncontracted}
                    onChange={onToggleUncontracted}
                    className="accent-attic rounded"
                  />
                  <span>Uncontracted</span>
                </label>
                {dialectMode === 'attic' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink">
                    <input
                      type="checkbox"
                      checked={showDual}
                      onChange={onToggleDual}
                      className="accent-attic rounded"
                    />
                    <span>Dual</span>
                  </label>
                )}
                {dialectMode === 'attic' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink">
                    <input
                      type="checkbox"
                      checked={showKoineInline}
                      onChange={onToggleKoineInline}
                      className="accent-koine rounded"
                    />
                    <span>Inline Koine</span>
                  </label>
                )}
              </>
            )}

            <label
              className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink"
              title="Use Gemini AI fallback only when a lemma is outside the deterministic engine"
            >
              <input
                type="checkbox"
                checked={allowAiFallback}
                onChange={onToggleAiFallback}
                className="accent-attic rounded"
              />
              <span>AI Fallback</span>
            </label>
          </div>
        </div>

        {/* Visual <-> Schema JSON Output Toggle */}
        <div className="inline-flex rounded border border-border-subtle bg-canvas p-0.5">
          <button
            type="button"
            onClick={() => onOutputViewChange('visual')}
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm text-[11.5px] font-medium transition-colors cursor-pointer ${
              outputView === 'visual' ? 'bg-attic text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Visual</span>
          </button>
          <button
            type="button"
            onClick={() => onOutputViewChange('json')}
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm text-[11.5px] font-medium transition-colors cursor-pointer ${
              outputView === 'json' ? 'bg-attic text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span>JSON</span>
          </button>
        </div>
      </div>
    </section>
  );
}
