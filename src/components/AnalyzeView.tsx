/**
 * Lemmatizer & Multi-Word Excerpt Analyzer View.
 * Handles both Single-Token Lemmatization and Multi-Word Text Excerpt Analysis
 * (morphology, phonology, accent sandhi, crasis, elision/aspiration, movable-ν, and orthography — NO syntax).
 */

import { useState } from 'react';
import { ArrowUpRight, Flag, Info } from 'lucide-react';
import type {
  CrasisAnalysis,
  DialectMode,
  ExcerptAnalysisResponse,
  LemmatizationCandidate,
  LemmatizationResponse,
  PartOfSpeech,
} from '../engine/types.ts';
import { SAMPLE_EXCERPTS } from '../engine/excerptAnalyzer.ts';
import { GreekText, ProseWithGreek } from './GreekText.tsx';

interface AnalyzeViewProps {
  subMode: 'token' | 'excerpt';
  onSubModeChange: (m: 'token' | 'excerpt') => void;
  tokenResult: LemmatizationResponse | null;
  excerptResult: ExcerptAnalysisResponse | null;
  onJumpToLemma: (headword: string, pos: PartOfSpeech) => void;
  onLoadSampleExcerpt: (text: string, dialect: DialectMode) => void;
  onReportIssue?: (ctx: {
    operation: 'lemmatize' | 'analyze-excerpt';
    query: string;
    surfaceForm?: string;
    defaultSummary?: string;
  }) => void;
}

export function AnalyzeView({
  subMode,
  onSubModeChange,
  tokenResult,
  excerptResult,
  onJumpToLemma,
  onLoadSampleExcerpt,
  onReportIssue,
}: AnalyzeViewProps) {
  const [selectedTokenIdx, setSelectedTokenIdx] = useState<number | null>(null);
  const [selectedPhenomenonId, setSelectedPhenomenonId] = useState<string | null>(null);

  const isJumpablePos = (pos: PartOfSpeech) =>
    pos === 'noun' || pos === 'adjective' || pos === 'pronoun' || pos === 'verb';

  const renderCandidateBody = (c: LemmatizationCandidate) => {
    const jumpable = isJumpablePos(c.partOfSpeech);
    return (
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <GreekText
              text={c.lemma.macronizedHeadword || c.lemma.headword}
              className="text-[24px] font-semibold text-ink"
            />
            {c.lemma.uncontractedHeadword && (
              <span className="text-[13.5px] font-sans text-contraction">
                uncontracted: <GreekText text={c.lemma.uncontractedHeadword} className="text-[16px]" />
              </span>
            )}
            {c.lemma.koineHeadword && (
              <span className="text-[13px] font-sans text-koine">
                Koine: <GreekText text={c.lemma.koineHeadword} className="text-[15.5px]" />
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11.5px] font-sans text-ink-muted">
              {c.partOfSpeech} · {c.dialect}
              {c.provenance === 'open-corpus' && (
                <>
                  {' · '}
                  <span className="text-corpus font-medium">open-corpus</span>
                </>
              )}
              {c.provenance === 'deterministic-rules' && ' · rule-based'}
              {c.provenance === 'ai-assisted' && ' · AI-assisted'}
            </span>
            {jumpable && (
              <button
                type="button"
                onClick={() => onJumpToLemma(c.lemma.headword, c.partOfSpeech)}
                className="inline-flex items-center gap-1 text-[12px] font-sans font-medium text-attic hover:underline cursor-pointer"
              >
                <span>{c.partOfSpeech === 'verb' ? 'Conjugate' : 'Decline'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <ProseWithGreek as="p" text={c.gloss} className="text-[14px] font-sans text-ink" />

        {/* Morphological Parses */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-sans">
          <span className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
            Parses:
          </span>
          {c.parses.map((p, pIdx) => (
            <span key={pIdx} className="text-ink font-medium">
              {pIdx > 0 && <span className="text-ink-subtle mr-2">·</span>}
              {p.label}
            </span>
          ))}
        </div>

        {/* Accent & Morphology Trace */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-border-subtle text-[12px] font-sans text-ink-muted">
          <div className="space-y-0.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
              Accent Analysis ({c.accentAnalysis.positionType})
            </div>
            <ProseWithGreek
              as="p"
              text={c.accentAnalysis.ruleApplied}
              className={c.accentAnalysis.isIrregularAccent ? 'text-irregular font-medium leading-relaxed' : 'text-ink-muted leading-relaxed'}
            />
          </div>
          <div className="space-y-0.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
              Morphological &amp; Dialect Trace
            </div>
            {c.irregularityNote && (
              <ProseWithGreek as="p" text={c.irregularityNote} className="text-irregular leading-relaxed" />
            )}
            {c.morphologyTrace.koineShift && (
              <ProseWithGreek as="p" text={c.morphologyTrace.koineShift} className="text-koine leading-relaxed" />
            )}
            {c.morphologyTrace.contraction && (
              <ProseWithGreek as="p" text={c.morphologyTrace.contraction} className="text-contraction leading-relaxed" />
            )}
            {c.morphologyTrace.preverb && (
              <p className="leading-relaxed">
                Preverb: <ProseWithGreek text={c.morphologyTrace.preverb} className="text-ink" />
              </p>
            )}
            {c.morphologyTrace.rootOrStem && (
              <p className="leading-relaxed">
                Stem/root: <ProseWithGreek text={c.morphologyTrace.rootOrStem} className="text-ink" />
              </p>
            )}
            {c.morphologyTrace.augmentOrReduplication && (
              <p className="leading-relaxed">
                Augment/redup.: <ProseWithGreek text={c.morphologyTrace.augmentOrReduplication} className="text-ink" />
              </p>
            )}
            {c.morphologyTrace.vowelQuantityNote && (
              <p className="leading-relaxed">
                Quantities: <ProseWithGreek text={c.morphologyTrace.vowelQuantityNote} />
              </p>
            )}
          </div>
        </div>
      </>
    );
  };

  const renderCandidateCard = (c: LemmatizationCandidate, idx: number) => (
    <article
      key={`${c.lemma.headword}-${idx}`}
      className="bg-surface border border-border-subtle rounded p-4 space-y-2.5"
    >
      {renderCandidateBody(c)}
    </article>
  );

  const renderCrasisBlock = (analysis: CrasisAnalysis, idx: number, total: number) => (
    <section
      key={`${analysis.underlyingSpan}-${idx}`}
      className="bg-surface border border-border-subtle rounded overflow-hidden"
    >
      <div className="px-4 py-3 bg-surface-muted/70 border-b border-border-subtle space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="text-[12px] font-sans font-semibold text-contraction">
              {total > 1 ? `Crasis Analysis ${idx + 1}` : 'Crasis Decomposition'}
            </span>
            <GreekText text={analysis.canonicalSurface} className="text-[20px] font-semibold text-ink" />
            <span className="text-[12px] font-sans text-ink-subtle">←</span>
            <GreekText text={analysis.underlyingSpan} className="text-[18px] text-ink-muted font-medium" />
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-mono text-ink-subtle">
            <span>{analysis.smythRef}</span>
            <span>·</span>
            <span>{analysis.provenance === 'curated-lexicon' ? 'curated' : 'rule-based'}</span>
          </div>
        </div>
        <ProseWithGreek
          as="p"
          text={analysis.phonologicalRule}
          className="text-[12.5px] font-sans text-ink-muted leading-relaxed"
        />
      </div>

      <div className="divide-y divide-border-subtle">
        {analysis.constituents.map((constituent) => (
          <div key={constituent.index} className="p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] font-sans">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-ink-subtle">
                  Word {constituent.index + 1}
                </span>
                <GreekText text={constituent.surfacePart} className="text-[15px] text-contraction" />
                <span className="text-ink-subtle">→</span>
                <GreekText text={constituent.underlyingWord} className="text-[18px] font-semibold text-ink" />
                <ProseWithGreek text={`— ${constituent.gloss}`} className="text-ink-muted" />
              </div>
            </div>

            {constituent.candidates.length === 0 ? (
              <div className="text-[12.5px] font-sans text-ink-subtle italic">
                Underlying word <GreekText text={constituent.underlyingWord} className="text-[15px] not-italic text-ink" /> is unlisted in the deterministic lexicon.
              </div>
            ) : (
              <div className="divide-y divide-border-subtle/70">
                {constituent.candidates.map((cand, cIdx) => (
                  <div key={`${cand.lemma.headword}-${cIdx}`} className={cIdx > 0 ? 'pt-3 mt-3 space-y-2.5' : 'space-y-2.5'}>
                    {renderCandidateBody(cand)}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Sub-mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-2.5">
        <div className="flex items-center gap-5 text-[13px] font-sans">
          <button
            type="button"
            onClick={() => onSubModeChange('token')}
            className={`cursor-pointer transition-colors ${
              subMode === 'token'
                ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Single Token Lemmatizer
          </button>
          <button
            type="button"
            onClick={() => onSubModeChange('excerpt')}
            className={`cursor-pointer transition-colors ${
              subMode === 'excerpt'
                ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Multi-Word Excerpt Analysis
          </button>
        </div>

        {subMode === 'excerpt' && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-sans">
            <span className="text-ink-subtle uppercase tracking-wider text-[10.5px]">Load sample:</span>
            {SAMPLE_EXCERPTS.map((ex, idx) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setSelectedTokenIdx(null);
                  setSelectedPhenomenonId(null);
                  onLoadSampleExcerpt(ex.text, ex.dialect);
                }}
                className="text-attic hover:underline cursor-pointer"
              >
                {idx > 0 && <span className="text-ink-subtle mr-2 no-underline">·</span>}
                {ex.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SINGLE TOKEN MODE */}
      {subMode === 'token' && (
        <div className="space-y-4">
          {!tokenResult ? (
            <div className="bg-surface border border-border-subtle rounded p-6 text-[13.5px] font-sans text-ink-muted">
              Enter any inflected Attic or Broad Hellenistic Koine form, fused crasis token (e.g.,{' '}
              <GreekText text="κἀγώ" className="text-[16px] text-ink" />,{' '}
              <GreekText text="θὤπλα" className="text-[16px] text-ink" />,{' '}
              <GreekText text="ταὐτά" className="text-[16px] text-ink" />), or TLG Beta Code above to resolve its
              lemma, principal-part stem, accentuation rule, contraction trace, and dialectal register.
            </div>
          ) : tokenResult.tokenKind === 'crasis' && tokenResult.crasisAnalyses && tokenResult.crasisAnalyses.length > 0 ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12.5px] font-sans text-ink-muted">
                <span>
                  Analyzed crasis token:{' '}
                  <GreekText text={tokenResult.normalizedQuery} className="text-[19px] text-ink font-semibold" />
                </span>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-contraction font-medium">
                    {tokenResult.crasisAnalyses.length}{' '}
                    {tokenResult.crasisAnalyses.length === 1 ? 'decomposition' : 'decompositions'}
                  </span>
                  {onReportIssue && (
                    <button
                      type="button"
                      onClick={() =>
                        onReportIssue({
                          operation: 'lemmatize',
                          query: tokenResult.normalizedQuery || tokenResult.query,
                          surfaceForm: tokenResult.normalizedQuery || tokenResult.query,
                          defaultSummary: `Crasis lemmatization issue for "${tokenResult.normalizedQuery || tokenResult.query}": `,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted hover:text-attic cursor-pointer"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Report issue</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-4">
                {tokenResult.crasisAnalyses.map((a, idx) =>
                  renderCrasisBlock(a, idx, tokenResult.crasisAnalyses!.length),
                )}
              </div>
            </>
          ) : tokenResult.candidates.length === 0 ? (
            <div className="bg-surface border border-border-subtle rounded p-6 text-[13.5px] font-sans text-ink-muted">
              No morphological candidates were found for{' '}
              <GreekText text={tokenResult.normalizedQuery || tokenResult.query} className="text-[18px] text-ink font-medium" />.
              Enable <span className="font-medium text-ink">AI Fallback</span> in the control bar for rare or unlisted lemmas.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12.5px] font-sans text-ink-muted">
                <span>
                  Analyzed token:{' '}
                  <GreekText text={tokenResult.normalizedQuery} className="text-[19px] text-ink font-semibold" />
                </span>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums">
                    {tokenResult.candidates.length}{' '}
                    {tokenResult.candidates.length === 1 ? 'candidate' : 'candidates'}
                  </span>
                  {onReportIssue && (
                    <button
                      type="button"
                      onClick={() =>
                        onReportIssue({
                          operation: 'lemmatize',
                          query: tokenResult.normalizedQuery || tokenResult.query,
                          surfaceForm: tokenResult.normalizedQuery || tokenResult.query,
                          defaultSummary: `Lemmatization issue for "${tokenResult.normalizedQuery || tokenResult.query}": `,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted hover:text-attic cursor-pointer"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Report issue</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-3">
                {tokenResult.candidates.map((c, idx) => renderCandidateCard(c, idx))}
              </div>
            </>
          )}
        </div>
      )}

      {/* MULTI-WORD EXCERPT MODE */}
      {subMode === 'excerpt' && (
        <div className="space-y-5">
          {/* Explicit Scope Banner */}
          <div className="flex items-start gap-2.5 bg-surface-muted/70 border border-border-subtle rounded px-3.5 py-2.5 text-[12.5px] font-sans text-ink-muted">
            <Info className="w-4 h-4 text-attic shrink-0 mt-0.5" />
            <span>
              <strong className="text-ink font-medium">Scope:</strong>{' '}
              <ProseWithGreek
                text={
                  excerptResult?.scopeNote ||
                  'Morphological, phonological, accentual/sandhi, and orthographic analysis only. Syntax, clause structure, constituent parsing, and translation are explicitly out of scope.'
                }
              />
            </span>
          </div>

          {!excerptResult ? (
            <div className="bg-surface border border-border-subtle rounded p-6 text-[13.5px] font-sans text-ink-muted leading-relaxed">
              <ProseWithGreek text="Paste a multi-word Classical Attic or Broad Hellenistic Koine passage above, or select a sample excerpt, to inspect word-boundary sandhi, grave accent shifts, enclitic throwback, elision with aspiration, crasis, movable -ν, and orthographic variants." />
            </div>
          ) : (
            <>
              {/* 1. Interactive Annotated Text Ribbon */}
              <section className="bg-surface border border-border-subtle rounded overflow-hidden">
                <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="text-[13px] font-sans font-semibold text-ink">
                      Interactive Annotated Excerpt
                    </h2>
                    <span className="text-[11.5px] font-sans text-ink-subtle">
                      Select any word to cross-highlight linked phenomena
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11.5px] font-mono text-ink-subtle tabular-nums">
                      {excerptResult.tokens.length}{' '}
                      {excerptResult.tokens.length === 1 ? 'token' : 'tokens'} ·{' '}
                      {excerptResult.boundaryPhenomena.length}{' '}
                      {excerptResult.boundaryPhenomena.length === 1 ? 'phenomenon' : 'phenomena'}
                    </span>
                    {onReportIssue && (
                      <button
                        type="button"
                        onClick={() =>
                          onReportIssue({
                            operation: 'analyze-excerpt',
                            query: excerptResult.inputText.slice(0, 120),
                            defaultSummary: 'Excerpt sandhi, accent, or morphological issue: ',
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11.5px] font-sans text-ink-muted hover:text-attic cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report issue</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-5 flex flex-wrap items-baseline gap-x-2 gap-y-2 leading-loose">
                  {excerptResult.tokens.map((tok) => {
                    const hasPhenomena = tok.phenomenonIds.length > 0;
                    const isTokenSelected = selectedTokenIdx === tok.index;
                    const isLinkedToPhenom =
                      selectedPhenomenonId !== null && tok.phenomenonIds.includes(selectedPhenomenonId);

                    return (
                      <button
                        key={tok.index}
                        type="button"
                        onClick={() => {
                          setSelectedTokenIdx(isTokenSelected ? null : tok.index);
                          setSelectedPhenomenonId(null);
                        }}
                        className={`inline-flex items-baseline px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                          isTokenSelected || isLinkedToPhenom
                            ? 'bg-attic-subtle text-attic ring-1 ring-attic/40'
                            : hasPhenomena
                              ? 'underline decoration-dotted decoration-attic/60 underline-offset-4 hover:bg-surface-muted'
                              : 'hover:bg-surface-muted'
                        }`}
                      >
                        <GreekText text={tok.surface} className="text-[23px] leading-snug" />
                        {tok.followingPunctuation && (
                          <GreekText text={tok.followingPunctuation} className="text-[22px] text-ink-muted" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Word-Boundary Sound, Accent & Orthography Phenomena Ledger */}
              <section className="bg-surface border border-border-subtle rounded overflow-hidden">
                <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex items-baseline justify-between">
                  <h2 className="text-[13px] font-sans font-semibold text-ink">
                    Phonological, Accentual &amp; Orthographic Phenomena
                  </h2>
                  {(selectedTokenIdx !== null || selectedPhenomenonId !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTokenIdx(null);
                        setSelectedPhenomenonId(null);
                      }}
                      className="text-[11.5px] font-sans text-attic hover:underline cursor-pointer"
                    >
                      Clear highlight
                    </button>
                  )}
                </div>

                {excerptResult.boundaryPhenomena.length === 0 ? (
                  <div className="p-4 text-[13px] font-sans text-ink-subtle">
                    No word-boundary sandhi, enclitic/grave shifts, crasis, elision, or orthographic variants detected in this passage.
                  </div>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {excerptResult.boundaryPhenomena.map((ph) => {
                      const highlighted =
                        selectedPhenomenonId === ph.id ||
                        (selectedTokenIdx !== null && ph.tokenIndices.includes(selectedTokenIdx));
                      const isKoine = ph.type === 'dialect-orthography' || ph.type === 'movable-nu';
                      const isContr = ph.type === 'crasis' || ph.type === 'elision' || ph.type === 'elision-aspiration' || ph.type === 'elision-accent-retraction';
                      return (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => {
                            setSelectedPhenomenonId(selectedPhenomenonId === ph.id ? null : ph.id);
                            setSelectedTokenIdx(null);
                          }}
                          className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                            highlighted ? 'bg-attic-subtle/70' : 'hover:bg-surface-muted/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-x-2.5">
                              <span
                                className={`text-[12px] font-sans font-semibold ${
                                  isKoine ? 'text-koine' : isContr ? 'text-contraction' : 'text-attic'
                                }`}
                              >
                                {ph.label}
                              </span>
                              <GreekText text={ph.surfaceSpan} className="text-[18px] text-ink font-medium" />
                              <span className="text-[12px] font-sans text-ink-subtle">←</span>
                              <GreekText text={ph.underlyingSpan} className="text-[16px] text-ink-muted" />
                            </div>
                            {ph.smythRef && (
                              <span className="text-[11px] font-mono text-ink-subtle">{ph.smythRef}</span>
                            )}
                          </div>
                          <ProseWithGreek
                            as="p"
                            text={ph.ruleExplanation}
                            className="text-[12.5px] font-sans text-ink-muted leading-relaxed mt-1"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 3. Token-by-Token Morphological Ledger */}
              <section className="bg-surface border border-border-subtle rounded overflow-hidden">
                <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle">
                  <h2 className="text-[13px] font-sans font-semibold text-ink">
                    Token-by-Token Morphological Ledger
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border-subtle text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted bg-canvas/70">
                        <th className="px-3.5 py-2 w-10">#</th>
                        <th className="px-3.5 py-2">Surface → Citation</th>
                        <th className="px-3.5 py-2">Lemma</th>
                        <th className="px-3.5 py-2">Morphological Parse(s)</th>
                        <th className="px-3.5 py-2">Phenomena & Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle text-[13px] font-sans">
                      {excerptResult.tokens.map((tok) => {
                        const isCrasis =
                          tok.tokenKind === 'crasis' &&
                          Boolean(tok.crasisAnalyses && tok.crasisAnalyses.length > 0);
                        const primaryCrasis = isCrasis ? tok.crasisAnalyses![0] : undefined;
                        const altCrases = isCrasis ? tok.crasisAnalyses!.slice(1) : [];
                        const top = tok.candidates[0];
                        const highlighted =
                          selectedTokenIdx === tok.index ||
                          (selectedPhenomenonId !== null && tok.phenomenonIds.includes(selectedPhenomenonId));
                        const linkedPhenomena = excerptResult.boundaryPhenomena.filter((p) =>
                          tok.phenomenonIds.includes(p.id),
                        );
                        const canJump = top && isJumpablePos(top.partOfSpeech);

                        return (
                          <tr
                            key={tok.index}
                            onClick={() => {
                              setSelectedTokenIdx(tok.index);
                              setSelectedPhenomenonId(null);
                            }}
                            className={`cursor-pointer transition-colors ${
                              highlighted ? 'bg-attic-subtle/60' : 'hover:bg-surface-muted/50'
                            }`}
                          >
                            <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-ink-subtle tabular-nums align-top">
                              {tok.index + 1}
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              <GreekText text={tok.surface} className="text-[18px] text-ink font-medium" />
                              {tok.citationSurface !== tok.surface && (
                                <span className="ml-1.5 text-[12px] text-ink-subtle">
                                  → <GreekText text={tok.citationSurface} className="text-[16px] text-ink-muted" />
                                </span>
                              )}
                              {primaryCrasis && (
                                <div className="text-[11.5px] text-contraction mt-0.5 space-y-0.5">
                                  <div>
                                    crasis:{' '}
                                    <GreekText
                                      text={primaryCrasis.constituents.map((cc) => cc.underlyingWord).join(' + ')}
                                      className="text-[13.5px]"
                                    />
                                  </div>
                                  {altCrases.length > 0 && (
                                    <div className="text-[11px] text-ink-subtle">
                                      or{' '}
                                      <GreekText
                                        text={altCrases
                                          .map((ac) => ac.constituents.map((cc) => cc.underlyingWord).join(' + '))
                                          .join(' / ')}
                                        className="text-[12.5px] text-ink-muted"
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              {primaryCrasis ? (
                                <div className="space-y-2">
                                  {primaryCrasis.constituents.map((cc) => {
                                    const cTop = cc.candidates[0];
                                    const cJump = cTop && isJumpablePos(cTop.partOfSpeech);
                                    return (
                                      <div key={cc.index} className="space-y-0.5">
                                        <div className="flex items-baseline gap-1.5">
                                          <span className="font-mono text-[10.5px] text-ink-subtle tabular-nums">
                                            {cc.index + 1}.
                                          </span>
                                          <GreekText
                                            text={cTop ? cTop.lemma.headword : cc.underlyingWord}
                                            className="text-[17px] font-medium text-ink"
                                          />
                                          {cTop && cJump && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onJumpToLemma(cTop.lemma.headword, cTop.partOfSpeech);
                                              }}
                                              className="text-attic hover:underline text-[11px] inline-flex items-center cursor-pointer"
                                              title={`Open ${cTop.lemma.headword} paradigm`}
                                            >
                                              <ArrowUpRight className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <ProseWithGreek
                                          as="div"
                                          text={cTop ? cTop.gloss : cc.gloss}
                                          className="text-[11.5px] text-ink-muted pl-4"
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : top ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-baseline gap-1.5">
                                    <GreekText text={top.lemma.headword} className="text-[17px] font-medium text-ink" />
                                    {canJump && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onJumpToLemma(top.lemma.headword, top.partOfSpeech);
                                        }}
                                        className="text-attic hover:underline text-[11px] inline-flex items-center cursor-pointer"
                                        title={`Open ${top.lemma.headword} paradigm`}
                                      >
                                        <ArrowUpRight className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                  <ProseWithGreek as="div" text={top.gloss} className="text-[11.5px] text-ink-muted" />
                                </div>
                              ) : (
                                <span className="text-ink-subtle italic text-[12px]">unlisted</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              {primaryCrasis ? (
                                <div className="space-y-2">
                                  {primaryCrasis.constituents.map((cc) => {
                                    const cTop = cc.candidates[0];
                                    return (
                                      <div key={cc.index} className="space-y-0.5">
                                        {cTop ? (
                                          <>
                                            <div className="text-[12.5px] text-ink">
                                              <span className="font-mono text-[10.5px] text-ink-subtle mr-1.5 tabular-nums">
                                                {cc.index + 1}.
                                              </span>
                                              {cTop.parses.slice(0, 2).map((p) => p.label).join(' · ')}
                                            </div>
                                            <div className="text-[11px] text-ink-subtle pl-4">
                                              {cTop.partOfSpeech} · {cTop.dialect}
                                              {cTop.provenance === 'open-corpus' && (
                                                <span className="text-corpus ml-1">· open-corpus</span>
                                              )}
                                              {cTop.isIrregular && <span className="text-irregular ml-1">· irreg.</span>}
                                            </div>
                                          </>
                                        ) : (
                                          <div className="text-[12px] text-ink-subtle italic">
                                            <span className="font-mono text-[10.5px] not-italic mr-1.5 tabular-nums">
                                              {cc.index + 1}.
                                            </span>
                                            unlisted (<GreekText text={cc.underlyingWord} className="text-[13.5px] not-italic" />)
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                  {altCrases.length > 0 && (
                                    <div className="text-[11px] text-ink-subtle pt-1 border-t border-border-subtle/60">
                                      Alt. crasis:{' '}
                                      {altCrases.map((ac, aIdx) => (
                                        <span key={aIdx}>
                                          {aIdx > 0 && ' · '}
                                          <GreekText text={ac.underlyingSpan} className="text-[13px] text-ink-muted" />
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : top ? (
                                <div className="space-y-0.5">
                                  <div className="text-[12.5px] text-ink">
                                    {top.parses.slice(0, 2).map((p) => p.label).join(' · ')}
                                  </div>
                                  <div className="text-[11px] text-ink-subtle">
                                    {top.partOfSpeech} · {top.dialect}
                                    {top.provenance === 'open-corpus' && (
                                      <span className="text-corpus ml-1">· open-corpus</span>
                                    )}
                                    {top.isIrregular && <span className="text-irregular ml-1">· irreg.</span>}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-ink-subtle">—</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="space-y-0.5 text-[11.5px]">
                                {linkedPhenomena.map((lp) => (
                                  <div key={lp.id} className="text-attic">
                                    {lp.label}
                                  </div>
                                ))}
                                {tok.orthographicNotes.map((on, oIdx) => (
                                  <ProseWithGreek key={oIdx} as="div" text={on} className="text-contraction" />
                                ))}
                                {linkedPhenomena.length === 0 && tok.orthographicNotes.length === 0 && (
                                  <span className="text-ink-subtle">—</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
