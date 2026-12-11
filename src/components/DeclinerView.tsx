/**
 * Classical Attic & Broad Hellenistic Koine Decliner View.
 * Displays lemma headword metadata, Default Accent Profile, vowel-quantity & Koine summaries,
 * and dense interactive Nom/Gen/Dat/Acc/Voc × Sg/Du/Pl paradigm tables.
 */

import { PencilLine, Sparkles } from 'lucide-react';
import type { DeclensionResponse, DialectMode, InflectedFormCell, QuantityMode } from '../engine/types.ts';
import { CellAnnotations, GreekText, ProseWithGreek, getCellDisplayForm, getDisplayForm } from './GreekText.tsx';
import type { InspectedTarget } from './FormInspector.tsx';

interface DeclinerViewProps {
  data: DeclensionResponse;
  dialectMode: DialectMode;
  quantityMode: QuantityMode;
  showUncontracted: boolean;
  showDual: boolean;
  showKoineInline: boolean;
  selectedKey?: string;
  isAdmin?: boolean;
  onInspect: (target: InspectedTarget, key: string) => void;
  onEditOverride?: () => void;
  onRequestAiParadigm?: () => void;
}

export function DeclinerView({
  data,
  dialectMode,
  quantityMode,
  showUncontracted,
  showDual,
  showKoineInline,
  selectedKey,
  isAdmin = false,
  onInspect,
  onEditOverride,
  onRequestAiParadigm,
}: DeclinerViewProps) {
  const { lemma, tables, comparisonForms } = data;
  const displayHeadword =
    dialectMode === 'koine' && lemma.koineHeadword
      ? lemma.koineHeadword
      : getDisplayForm(lemma.headword, lemma.macronizedHeadword, lemma.fullQuantityHeadword, quantityMode);

  const renderCell = (
    cell: InflectedFormCell | undefined,
    cellKey: string,
    title: string,
  ) => {
    if (!cell) {
      return <td className="px-3.5 py-2.5 text-ink-subtle font-sans text-[13px]">—</td>;
    }
    const isSelected = selectedKey === cellKey;
    const surface = getCellDisplayForm(cell, quantityMode);

    return (
      <td
        onClick={() => onInspect({ kind: 'cell', title, cell, defaultAccent: lemma.defaultAccent }, cellKey)}
        className={`px-3.5 py-2.5 align-top cursor-pointer transition-colors ${
          isSelected
            ? 'bg-attic-subtle/80 ring-1 ring-inset ring-attic/40'
            : 'hover:bg-surface-muted/70'
        }`}
      >
        <div className="flex flex-wrap items-baseline gap-x-2">
          <GreekText
            text={surface}
            className={`text-[19px] leading-snug ${
              cell.isHypothetical
                ? 'text-hypothetical'
                : cell.isPoeticOnly
                  ? 'text-poetic'
                  : 'text-ink'
            }`}
          />
          {showUncontracted && cell.uncontracted && (
            <GreekText
              text={`< ${cell.uncontracted}`}
              className="text-[14px] text-contraction"
            />
          )}
        </div>
        <CellAnnotations
          cell={cell}
          showKoineInline={showKoineInline && dialectMode === 'attic'}
        />
      </td>
    );
  };

  return (
    <div className="space-y-6">
      {/* Headword & Philological Profile */}
      <header className="bg-surface border border-border-subtle rounded p-5 space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[30px] leading-tight text-ink">
              <GreekText text={displayHeadword} className="font-semibold" />
            </h1>
            {lemma.genitive && (
              <span className="text-[19px] text-ink-muted">
                <GreekText text={`, ${lemma.genitive}`} />
                {lemma.article && <GreekText text={`, ${lemma.article}`} className="text-ink-subtle" />}
              </span>
            )}
            {lemma.uncontractedHeadword && (
              <span className="text-[14.5px] text-contraction font-sans">
                uncontracted: <GreekText text={lemma.uncontractedHeadword} className="text-[17px] font-medium" />
              </span>
            )}
            {lemma.koineHeadword && dialectMode === 'attic' && (
              <span className="text-[14px] text-koine font-sans">
                Koine: <GreekText text={lemma.koineHeadword} className="text-[17px] font-medium" />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 text-[12px] font-sans text-ink-muted">
            <span className="uppercase tracking-wider text-[11px]">{lemma.partOfSpeech}</span>
            <span className="text-ink-subtle">·</span>
            <ProseWithGreek text={lemma.inflectionClass} />
            {lemma.isIrregular && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-irregular font-medium">irregular</span>
              </>
            )}
            {lemma.isCuratorOverride && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-attic font-medium">curator override</span>
              </>
            )}
            {lemma.provenance === 'open-corpus' && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-corpus font-medium">
                  open-corpus
                  {lemma.completeness === 'gloss-only'
                    ? ' (gloss-only)'
                    : lemma.completeness === 'indeclinable'
                      ? ' (indeclinable)'
                      : ''}
                </span>
              </>
            )}
            {lemma.provenance === 'deterministic-rules' && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-ink-subtle">rule-based</span>
              </>
            )}
            {lemma.provenance === 'ai-assisted' && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-attic font-medium">AI-assisted</span>
              </>
            )}
            {isAdmin && onEditOverride && (
              <>
                <span className="text-ink-subtle">·</span>
                <button
                  type="button"
                  onClick={onEditOverride}
                  className="inline-flex items-center gap-1 text-attic hover:underline cursor-pointer"
                >
                  <PencilLine className="w-3 h-3" />
                  <span>{lemma.provenance === 'open-corpus' ? 'Promote / Edit' : 'Edit Override'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <ProseWithGreek as="p" text={lemma.gloss} className="text-[15px] font-sans text-ink" />

        {/* Structured Philological Metadata Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-border-subtle text-[12.5px] font-sans">
          <div className="space-y-1">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Default Accent &amp; Rules
            </div>
            <div className="font-medium text-ink">
              {lemma.defaultAccent.label}{' '}
              <span className="font-mono text-[11px] text-ink-subtle">({lemma.defaultAccent.smythRef})</span>
            </div>
            <ProseWithGreek as="p" text={lemma.defaultAccent.ruleSummary} className="text-ink-muted leading-relaxed" />
          </div>

          <div className="space-y-1">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Morphology, Quantities &amp; Koine
            </div>
            <ProseWithGreek as="p" text={lemma.regularitySummary} className="text-ink-muted leading-relaxed" />
            {lemma.vowelQuantityNotes && (
              <p className="text-ink-muted leading-relaxed">
                <span className="text-ink font-medium">Vowel lengths:</span>{' '}
                <ProseWithGreek text={lemma.vowelQuantityNotes} />
              </p>
            )}
            {lemma.koineSummary && (
              <p className="text-koine leading-relaxed">
                <span className="font-medium">Koine:</span>{' '}
                <ProseWithGreek text={lemma.koineSummary} />
              </p>
            )}
          </div>
        </div>

        {/* Nuances & Sources */}
        {(lemma.nuances.length > 0 || lemma.sources.length > 0) && (
          <div className="pt-3 border-t border-border-subtle flex flex-col gap-2 text-[12px] font-sans text-ink-muted">
            {lemma.nuances.length > 0 && (
              <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                {lemma.nuances.map((n, idx) => (
                  <li key={idx}>
                    <ProseWithGreek text={n} />
                  </li>
                ))}
              </ul>
            )}
            {lemma.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-ink-subtle">
                <span className="uppercase tracking-wider text-[10.5px] font-semibold">Authorities:</span>
                {lemma.sources.map((s, idx) => (
                  <span key={idx}>
                    {idx > 0 && <span className="mr-2">·</span>}
                    <span className="font-medium text-ink-muted">{s.authority}</span> {s.citation}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Honest Gloss-Only / Indeclinable Lexicon Entry Card */}
      {tables.length === 0 && (
        <section className="bg-surface border border-border-subtle rounded p-5 space-y-3 font-sans text-[13px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-[19px] font-semibold text-ink">
              {lemma.completeness === 'indeclinable' || lemma.partOfSpeech === 'indeclinable'
                ? 'Indeclinable Lexical Entry'
                : 'Gloss-Only Open-Corpus Entry'}
            </h2>
            {lemma.corpusSources && lemma.corpusSources.length > 0 && (
              <span className="text-[11.5px] text-corpus">
                Sources: {lemma.corpusSources.join(' · ')}
              </span>
            )}
          </div>
          <p className="text-ink-muted leading-relaxed">
            {lemma.completeness === 'indeclinable' || lemma.partOfSpeech === 'indeclinable' ? (
              <>
                <GreekText text={lemma.headword} className="text-[16px] text-ink font-medium" /> is classified as an
                invariant / indeclinable entry (
                <span className="text-ink font-medium">{lemma.inflectionClass}</span>) and does not decline across case
                or number.
              </>
            ) : (
              <>
                <GreekText text={lemma.headword} className="text-[16px] text-ink font-medium" /> is attested in the
                open-corpus glossaries (Middle Liddell / Abbott-Smith) without a verified Perseus Morpheus declension stem
                template. Rather than fabricating an unverified paradigm, Grammatikē presents its attested lexical entry
                honestly.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {lemma.completeness === 'gloss-only' &&
              lemma.partOfSpeech !== 'indeclinable' &&
              onRequestAiParadigm && (
                <button
                  type="button"
                  onClick={onRequestAiParadigm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border-strong bg-canvas text-[12.5px] font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-attic" />
                  <span>Generate AI-Assisted Paradigm (Exploratory)</span>
                </button>
              )}
            {isAdmin && onEditOverride && (
              <button
                type="button"
                onClick={onEditOverride}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-attic text-white text-[12.5px] font-medium hover:bg-attic-hover transition-colors cursor-pointer"
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>Promote with Curator Override</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Paradigm Tables */}
      {tables.map((table, tIdx) => {
        const displayDual = showDual && dialectMode === 'attic' && table.rows.some((r) => Boolean(r.dual));
        return (
          <section key={tIdx} className="bg-surface border border-border-subtle rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-sans font-semibold text-ink">
                <ProseWithGreek text={table.label} />
              </h2>
              {table.koineCategoryNote && (
                <ProseWithGreek text={table.koineCategoryNote} className="text-[11.5px] font-sans text-koine" />
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted bg-canvas/70">
                    <th className="px-3.5 py-2 w-24">Case</th>
                    <th className="px-3.5 py-2">Singular</th>
                    {displayDual && <th className="px-3.5 py-2">Dual</th>}
                    <th className="px-3.5 py-2">Plural</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {table.rows.map((row) => (
                    <tr key={row.case} className="divide-x divide-border-subtle/70">
                      <th className="px-3.5 py-2.5 text-[12px] font-sans font-semibold text-ink-muted bg-canvas/40 align-top">
                        {row.case}.
                      </th>
                      {renderCell(
                        row.singular,
                        `t${tIdx}-${row.case}-sg`,
                        `${table.label} · ${row.case}. Sg.`,
                      )}
                      {displayDual &&
                        renderCell(
                          row.dual,
                          `t${tIdx}-${row.case}-du`,
                          `${table.label} · ${row.case}. Du.`,
                        )}
                      {renderCell(
                        row.plural,
                        `t${tIdx}-${row.case}-pl`,
                        `${table.label} · ${row.case}. Pl.`,
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {/* Adjective Comparison & Adverb Strip */}
      {comparisonForms && (
        <section className="bg-surface border border-border-subtle rounded overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle">
            <h2 className="text-[13px] font-sans font-semibold text-ink">
              Degrees of Comparison &amp; Adverb
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle">
            {(
              [
                { key: 'comp', label: 'Comparative', cell: comparisonForms.comparative },
                { key: 'sup', label: 'Superlative', cell: comparisonForms.superlative },
                { key: 'adv', label: 'Adverb', cell: comparisonForms.adverb },
              ] as const
            ).map(
              (item) =>
                item.cell && (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      onInspect(
                        { kind: 'cell', title: item.label, cell: item.cell!, defaultAccent: lemma.defaultAccent },
                        `cmp-${item.key}`,
                      )
                    }
                    className={`text-left px-4 py-3 transition-colors cursor-pointer ${
                      selectedKey === `cmp-${item.key}`
                        ? 'bg-attic-subtle/80'
                        : 'hover:bg-surface-muted/60'
                    }`}
                  >
                    <div className="text-[10.5px] font-sans font-semibold uppercase tracking-wider text-ink-subtle">
                      {item.label}
                    </div>
                    <GreekText
                      text={getCellDisplayForm(item.cell, quantityMode)}
                      className="block text-[20px] font-medium text-ink mt-0.5"
                    />
                    <CellAnnotations
                      cell={item.cell}
                      showKoineInline={showKoineInline && dialectMode === 'attic'}
                    />
                  </button>
                ),
            )}
          </div>
        </section>
      )}
    </div>
  );
}
