/**
 * Classical Attic & Broad Hellenistic Koine Conjugator View.
 * Renders the 6-Slot Principal Parts Strip (with regularity/derivation classification,
 * uncontracted proto-forms, poetic/hypothetical markers, and Koine register shifts),
 * tabbed finite Tense/Voice/Mood matrices, and Infinitive/Participle tables.
 */

import { useEffect, useMemo, useState } from 'react';
import { PencilLine, Sparkles } from 'lucide-react';
import type {
  ConjugationResponse,
  DialectMode,
  InflectedFormCell,
  QuantityMode,
} from '../engine/types.ts';
import {
  CellAnnotations,
  GreekText,
  ProseWithGreek,
  derivationStatusLabel,
  getCellDisplayForm,
  getDisplayForm,
} from './GreekText.tsx';
import type { InspectedTarget } from './FormInspector.tsx';

interface ConjugatorViewProps {
  data: ConjugationResponse;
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

export function ConjugatorView({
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
}: ConjugatorViewProps) {
  const { lemma, principalParts, matrices, nonFinite, verbalAdjectives } = data;

  const tenseGroups = useMemo(() => {
    const keys: { key: string; label: string }[] = [];
    for (const m of matrices) {
      if (!keys.some((k) => k.key === m.tense)) {
        keys.push({ key: m.tense, label: m.tenseLabel });
      }
    }
    return keys;
  }, [matrices]);

  const [selectedTense, setSelectedTense] = useState<string>('ALL');

  useEffect(() => {
    setSelectedTense('ALL');
  }, [lemma.id]);

  const filteredMatrices = useMemo(
    () => (selectedTense === 'ALL' ? matrices : matrices.filter((m) => m.tense === selectedTense)),
    [matrices, selectedTense],
  );

  const displayHeadword =
    dialectMode === 'koine' && lemma.koineHeadword
      ? lemma.koineHeadword
      : getDisplayForm(lemma.headword, lemma.macronizedHeadword, lemma.fullQuantityHeadword, quantityMode);

  const renderCell = (cell: InflectedFormCell | undefined, cellKey: string, title: string) => {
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
            <GreekText text={`< ${cell.uncontracted}`} className="text-[13.5px] text-contraction" />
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
      {/* Verb Headword Card */}
      <header className="bg-surface border border-border-subtle rounded p-5 space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[30px] leading-tight text-ink">
              <GreekText text={displayHeadword} className="font-semibold" />
            </h1>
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
            <span className="uppercase tracking-wider text-[11px]">Verb</span>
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
                    : lemma.completeness === 'partial-paradigm'
                      ? ' (partial)'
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

        {/* Default Accent & Regularity Summary */}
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
                <span className="font-medium text-ink">Vowel lengths:</span>{' '}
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

      {/* 6-Slot Principal Parts Strip */}
      <section className="bg-surface border border-border-subtle rounded overflow-hidden">
        <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-sans font-semibold text-ink">
            Principal Parts
          </h2>
          <span className="text-[11.5px] font-sans text-ink-subtle">
            Select any part to inspect derivation, accent, and Koine shifts
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-border-subtle">
          {principalParts.map((pp) => {
            const key = `pp-${pp.index}`;
            const isSelected = selectedKey === key;
            const status = derivationStatusLabel(pp.derivationStatus);
            const displayForm = pp.isDefective
              ? '—'
              : getDisplayForm(pp.form, pp.macronizedForm, pp.fullQuantityForm, quantityMode);

            return (
              <button
                key={pp.index}
                type="button"
                onClick={() =>
                  onInspect({ kind: 'principal-part', part: pp, defaultAccent: lemma.defaultAccent }, key)
                }
                className={`text-left p-3.5 transition-colors cursor-pointer ${
                  isSelected ? 'bg-attic-subtle/80' : 'bg-surface hover:bg-surface-muted/60'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 text-[11px] font-sans">
                  <span className="font-mono tabular-nums text-ink-subtle">
                    {pp.index}. <span className="font-sans font-medium text-ink-muted">{pp.label}</span>
                  </span>
                  <span className={status.colorClass}>{status.label}</span>
                </div>

                <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  <GreekText
                    text={displayForm}
                    className={`text-[21px] leading-snug font-medium ${
                      pp.isDefective
                        ? 'text-ink-subtle'
                        : pp.isHypothetical
                          ? 'text-hypothetical'
                          : pp.isPoeticOnly
                            ? 'text-poetic'
                            : 'text-ink'
                    }`}
                  />
                  {showUncontracted && pp.uncontracted && (
                    <GreekText text={`< ${pp.uncontracted}`} className="text-[14px] text-contraction" />
                  )}
                </div>

                {pp.rootDerivation && (
                  <div className="mt-0.5 text-[11.5px] font-sans text-ink-muted truncate" title={pp.rootDerivation}>
                    <ProseWithGreek text={pp.rootDerivation} />
                  </div>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-sans">
                  {pp.isPoeticOnly && <span className="text-poetic italic">poet.</span>}
                  {pp.isHypothetical && <span className="text-hypothetical font-mono">*hyp.</span>}
                  {pp.accentAnalysis.isIrregularAccent && (
                    <span className="text-irregular italic">acc. irreg.</span>
                  )}
                  {showKoineInline && dialectMode === 'attic' && pp.koineVariants && pp.koineVariants.length > 0 && (
                    <span className="text-koine">
                      Koine ({pp.koineVariants[0].register}):{' '}
                      <GreekText text={pp.koineVariants[0].form} className="text-[13px] font-medium" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Partial-Paradigm or Gloss-Only Disclosure */}
      {lemma.completeness === 'partial-paradigm' && matrices.length > 0 && (
        <div className="bg-surface-muted/70 border border-border-subtle rounded px-4 py-2.5 text-[12.5px] font-sans text-ink-muted leading-relaxed">
          <strong className="text-ink font-medium">Attested tense stems only:</strong> Perseus Morpheus records only a subset of tense stems for{' '}
          <GreekText text={lemma.headword} className="text-[15px] text-ink" />. Unattested or defective principal-part slots are intentionally left blank rather than fabricated.
        </div>
      )}

      {matrices.length === 0 && (
        <section className="bg-surface border border-border-subtle rounded p-5 space-y-3 font-sans text-[13px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-[19px] font-semibold text-ink">
              Gloss-Only Open-Corpus Verb Entry
            </h2>
            {lemma.corpusSources && lemma.corpusSources.length > 0 && (
              <span className="text-[11.5px] text-corpus">
                Sources: {lemma.corpusSources.join(' · ')}
              </span>
            )}
          </div>
          <p className="text-ink-muted leading-relaxed">
            <GreekText text={lemma.headword} className="text-[16px] text-ink font-medium" /> is recorded in the
            open-corpus glossaries without verified tense-stem templates in Perseus Morpheus. Rather than guessing
            unattested principal parts, Grammatikē presents its attested lexical entry honestly.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {onRequestAiParadigm && (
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

      {/* Tense Filter Strip */}
      {tenseGroups.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border-subtle pb-2 text-[12.5px] font-sans">
          <button
            type="button"
            onClick={() => setSelectedTense('ALL')}
            className={`cursor-pointer transition-colors ${
              selectedTense === 'ALL'
                ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            All Systems <span className="tabular-nums">({matrices.length})</span>
          </button>
          {tenseGroups.map((tg) => (
            <button
              key={tg.key}
              type="button"
              onClick={() => setSelectedTense(tg.key)}
              className={`cursor-pointer transition-colors ${
                selectedTense === tg.key
                  ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tg.label}
            </button>
          ))}
        </div>
      )}

      {/* Finite Conjugation Matrices */}
      <div className="grid grid-cols-1 gap-5">
        {filteredMatrices.map((matrix, mIdx) => {
          const displayDual =
            showDual && dialectMode === 'attic' && matrix.forms.some((f) => Boolean(f.dual));
          return (
            <section key={`${matrix.tense}-${matrix.voice}-${matrix.mood}-${mIdx}`} className="bg-surface border border-border-subtle rounded overflow-hidden">
              <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-sans font-semibold text-ink">
                  {matrix.tenseLabel} · {matrix.moodLabel} · {matrix.voiceLabel}
                </h3>
                {matrix.koineCategoryNote && (
                  <ProseWithGreek text={matrix.koineCategoryNote} className="text-[11.5px] font-sans text-koine" />
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border-subtle text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted bg-canvas/70">
                      <th className="px-3.5 py-2 w-20">Pers.</th>
                      <th className="px-3.5 py-2">Singular</th>
                      {displayDual && <th className="px-3.5 py-2">Dual</th>}
                      <th className="px-3.5 py-2">Plural</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {matrix.forms.map((row) => (
                      <tr key={row.person} className="divide-x divide-border-subtle/70">
                        <th className="px-3.5 py-2.5 text-[12px] font-sans font-semibold text-ink-muted bg-canvas/40 align-top tabular-nums">
                          {row.person === '1' ? '1st' : row.person === '2' ? '2nd' : '3rd'}
                        </th>
                        {renderCell(
                          row.singular,
                          `m${mIdx}-p${row.person}-sg`,
                          `${matrix.tenseLabel} ${matrix.moodLabel} ${matrix.voiceLabel} · ${row.person} Sg.`,
                        )}
                        {displayDual &&
                          renderCell(
                            row.dual,
                            `m${mIdx}-p${row.person}-du`,
                            `${matrix.tenseLabel} ${matrix.moodLabel} ${matrix.voiceLabel} · ${row.person} Du.`,
                          )}
                        {renderCell(
                          row.plural,
                          `m${mIdx}-p${row.person}-pl`,
                          `${matrix.tenseLabel} ${matrix.moodLabel} ${matrix.voiceLabel} · ${row.person} Pl.`,
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      {/* Non-Finite Forms (Infinitives & Participles) */}
      {nonFinite.length > 0 && (
        <section className="bg-surface border border-border-subtle rounded overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-sans font-semibold text-ink">
              Non-Finite Forms (Infinitives &amp; Participles)
            </h3>
            <span className="text-[11.5px] font-sans text-ink-subtle">
              Note non-recessive accent laws
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border-subtle text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted bg-canvas/70">
                  <th className="px-3.5 py-2">System</th>
                  <th className="px-3.5 py-2">Infinitive</th>
                  <th className="px-3.5 py-2">Participle (Masc. / Fem. / Neut.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {nonFinite.map((nf, idx) => (
                  <tr key={idx} className="divide-x divide-border-subtle/70">
                    <th className="px-3.5 py-2.5 text-[12px] font-sans font-semibold text-ink-muted bg-canvas/40 align-top whitespace-nowrap">
                      {nf.tenseLabel} {nf.voiceLabel}
                    </th>
                    {renderCell(
                      nf.infinitive,
                      `nf-${idx}-inf`,
                      `${nf.tenseLabel} ${nf.voiceLabel} Infinitive`,
                    )}
                    <td className="px-3.5 py-2.5 align-top">
                      {nf.participle ? (
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          {(
                            [
                              { g: 'Masc.', cell: nf.participle.masculine, k: 'm' },
                              { g: 'Fem.', cell: nf.participle.feminine, k: 'f' },
                              { g: 'Neut.', cell: nf.participle.neuter, k: 'n' },
                            ] as const
                          ).map((p, pIdx) => {
                            const key = `nf-${idx}-ptcp-${p.k}`;
                            const active = selectedKey === key;
                            return (
                              <button
                                key={p.k}
                                type="button"
                                onClick={() =>
                                  onInspect(
                                    {
                                      kind: 'cell',
                                      title: `${nf.tenseLabel} ${nf.voiceLabel} Participle (${p.g})`,
                                      cell: p.cell,
                                      defaultAccent: lemma.defaultAccent,
                                    },
                                    key,
                                  )
                                }
                                className={`inline-flex items-baseline gap-1 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                  active ? 'bg-attic-subtle text-attic' : 'hover:bg-surface-muted'
                                }`}
                              >
                                <GreekText text={getCellDisplayForm(p.cell, quantityMode)} className="text-[18px]" />
                                {pIdx < 2 && <span className="text-ink-subtle">,</span>}
                              </button>
                            );
                          })}
                          {nf.participle.genitiveMasc && (
                            <span className="text-[12.5px] font-sans text-ink-subtle">
                              (gen. <GreekText text={nf.participle.genitiveMasc} className="text-[15px] text-ink-muted" />)
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-ink-subtle font-sans text-[13px]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {/* Verbal Adjectives (-τός, -τέος · Smyth §471–473) */}
      {verbalAdjectives && (verbalAdjectives.passivePossible || verbalAdjectives.obligation) && (
        <section className="bg-surface border border-border-subtle rounded overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle">
            <h3 className="text-[13px] font-sans font-semibold text-ink">
              Verbal Adjectives (Smyth §471–473)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle">
            {verbalAdjectives.passivePossible && (
              <button
                type="button"
                onClick={() =>
                  onInspect(
                    {
                      kind: 'cell',
                      title: 'Verbal Adjective (-τός, -ή, -όν · capability / completed passive)',
                      cell: verbalAdjectives.passivePossible!,
                      defaultAccent: lemma.defaultAccent,
                    },
                    'vadj-tos',
                  )
                }
                className={`text-left px-4 py-3 transition-colors cursor-pointer ${
                  selectedKey === 'vadj-tos' ? 'bg-attic-subtle' : 'hover:bg-surface-muted/60'
                }`}
              >
                <div className="text-[10.5px] font-sans font-semibold uppercase tracking-wider text-ink-subtle">
                  Possibility / Passive (<GreekText text="-τός, -ή, -όν" className="normal-case tracking-normal text-[13px] font-normal" />)
                </div>
                <GreekText
                  text={getCellDisplayForm(verbalAdjectives.passivePossible, quantityMode)}
                  className="block text-[20px] font-medium text-ink mt-0.5"
                />
              </button>
            )}
            {verbalAdjectives.obligation && (
              <button
                type="button"
                onClick={() =>
                  onInspect(
                    {
                      kind: 'cell',
                      title: 'Verbal Adjective (-τέος, -ᾱ, -ον · obligation / gerundive)',
                      cell: verbalAdjectives.obligation!,
                      defaultAccent: lemma.defaultAccent,
                    },
                    'vadj-teos',
                  )
                }
                className={`text-left px-4 py-3 transition-colors cursor-pointer ${
                  selectedKey === 'vadj-teos' ? 'bg-attic-subtle/80' : 'hover:bg-surface-muted/60'
                }`}
              >
                <div className="text-[10.5px] font-sans font-semibold uppercase tracking-wider text-ink-subtle">
                  Obligation / Gerundive (<GreekText text="-τέος, -ᾱ, -ον" className="normal-case tracking-normal text-[13px] font-normal" />)
                </div>
                <GreekText
                  text={getCellDisplayForm(verbalAdjectives.obligation, quantityMode)}
                  className="block text-[20px] font-medium text-ink mt-0.5"
                />
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
