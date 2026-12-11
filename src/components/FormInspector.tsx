/**
 * Contextual Form & Principal-Part Philological Inspector.
 * Displays orthographic vs. macronized/full-quantity forms, uncontracted proto-form,
 * Default vs. Form Accent Analysis (flagging irregular accents & Koine isochrony),
 * root derivation, register-tagged Koine variants, and poetic/Epic alternates.
 */

import { Flag, X } from 'lucide-react';
import type {
  DefaultAccentProfile,
  DialectMode,
  InflectedFormCell,
  PrincipalPartEntry,
} from '../engine/types.ts';
import { GreekText, ProseWithGreek, derivationStatusLabel } from './GreekText.tsx';

export type InspectedTarget =
  | { kind: 'cell'; title: string; cell: InflectedFormCell; defaultAccent?: DefaultAccentProfile }
  | { kind: 'principal-part'; part: PrincipalPartEntry; defaultAccent?: DefaultAccentProfile };

interface FormInspectorProps {
  target: InspectedTarget | null;
  dialectMode: DialectMode;
  onClose: () => void;
  onReportIssue?: (surfaceForm: string, defaultSummary: string) => void;
}

export function FormInspector({ target, dialectMode, onClose, onReportIssue }: FormInspectorProps) {
  if (!target) {
    return (
      <aside className="w-full xl:w-[320px] shrink-0 border-t xl:border-t-0 xl:border-l border-border-subtle bg-surface p-5">
        <div className="text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted mb-2">
          Form Inspector
        </div>
        <p className="text-[13px] font-sans text-ink-subtle leading-relaxed">
          Select any inflected cell or principal part in the paradigm to inspect its accentuation rule,
          historical vowel quantities, contraction trace, regularity status, and Broad Hellenistic Koine shifts.
        </p>
      </aside>
    );
  }

  const isCell = target.kind === 'cell';
  const form = isCell ? target.cell.form : target.part.form;
  const macronized = isCell ? target.cell.macronizedForm : target.part.macronizedForm;
  const fullQty = isCell ? target.cell.fullQuantityForm : target.part.fullQuantityForm;
  const uncontracted = isCell ? target.cell.uncontracted : target.part.uncontracted;
  const accent = isCell ? target.cell.accentAnalysis : target.part.accentAnalysis;
  const vowelNotes = isCell ? target.cell.vowelQuantityNotes : target.part.vowelQuantityNotes;
  const koineVariants = isCell ? target.cell.koineVariants : target.part.koineVariants;
  const alternates = isCell ? target.cell.alternates : undefined;
  const defaultAccent = target.defaultAccent;

  return (
    <aside className="w-full xl:w-[336px] shrink-0 border-t xl:border-t-0 xl:border-l border-border-subtle bg-surface p-5 space-y-4">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-border-subtle">
        <div>
          <div className="text-[10.5px] font-sans font-semibold uppercase tracking-wider text-ink-muted">
            {isCell ? (
              <ProseWithGreek text={target.title} greekClassName="normal-case tracking-normal text-[13px] font-normal" />
            ) : (
              `Principal Part ${target.part.index} · ${target.part.label}`
            )}
          </div>
          <GreekText text={macronized || form} className="block text-[26px] font-medium text-ink mt-0.5 leading-snug" />
          <div className="flex flex-wrap items-center gap-x-1.5 text-[11.5px] font-sans mt-1">
            {isCell ? (
              <>
                <span className="text-ink-muted">{target.cell.dialect}</span>
                {target.cell.isIrregular && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-irregular font-medium">irreg.</span>
                  </>
                )}
                {accent.isIrregularAccent && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-irregular italic">acc. irreg.</span>
                  </>
                )}
                {target.cell.isPoeticOnly && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-poetic italic">poetic-only</span>
                  </>
                )}
                {target.cell.isHypothetical && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-hypothetical">*hypothetical</span>
                  </>
                )}
              </>
            ) : (
              <>
                <span className={derivationStatusLabel(target.part.derivationStatus).colorClass}>
                  {derivationStatusLabel(target.part.derivationStatus).label}
                </span>
                {target.part.isPoeticOnly && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-poetic italic">poetic-only</span>
                  </>
                )}
                {target.part.isHypothetical && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="text-hypothetical">*hypothetical</span>
                  </>
                )}
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-ink-subtle hover:text-ink rounded cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Orthography, Quantities & Uncontracted */}
      <div className="space-y-2 text-[12.5px] font-sans">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
          Orthography & Vowel Quantities
        </div>
        <dl className="grid grid-cols-[105px_1fr] gap-y-1.5 gap-x-2">
          <dt className="text-ink-subtle">Standard</dt>
          <dd><GreekText text={form} className="text-[16px] text-ink" /></dd>
          {macronized && (
            <>
              <dt className="text-ink-subtle">Macronized</dt>
              <dd><GreekText text={macronized} className="text-[16px] text-ink" /></dd>
            </>
          )}
          {fullQty && (
            <>
              <dt className="text-ink-subtle">Full Quantities</dt>
              <dd><GreekText text={fullQty} className="text-[16px] text-ink" /></dd>
            </>
          )}
          {uncontracted && (
            <>
              <dt className="text-ink-subtle">Uncontracted</dt>
              <dd><GreekText text={uncontracted} className="text-[16px] text-contraction font-medium" /></dd>
            </>
          )}
          {isCell && target.cell.contractionApplied && (
            <>
              <dt className="text-ink-subtle">Contraction</dt>
              <dd className="text-contraction text-[12px]">
                <ProseWithGreek text={target.cell.contractionApplied} />
              </dd>
            </>
          )}
        </dl>
        {vowelNotes && (
          <ProseWithGreek as="p" text={vowelNotes} className="text-[12px] text-ink-muted leading-relaxed pt-0.5" />
        )}
      </div>

      {/* Accentuation & Isochrony */}
      <div className="space-y-1.5 pt-3 border-t border-border-subtle text-[12.5px] font-sans">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
            Accent Analysis
          </span>
          <span className="font-mono text-[11px] text-ink-subtle">{accent.positionType}</span>
        </div>
        {defaultAccent && (
          <p className="text-[12px] text-ink-muted">
            <span className="font-medium text-ink">Lemma default:</span> {defaultAccent.label} ({defaultAccent.smythRef})
          </p>
        )}
        <ProseWithGreek
          as="p"
          text={accent.ruleApplied}
          className={`text-[12.5px] leading-relaxed ${accent.isIrregularAccent ? 'text-irregular font-medium' : 'text-ink'}`}
        />
        {accent.historicalQuantityBasis && (
          <p className="text-[12px] text-ink-muted leading-relaxed">
            <span className="font-medium text-ink">Historical Attic quantity basis:</span>{' '}
            <ProseWithGreek text={accent.historicalQuantityBasis} />
          </p>
        )}
        {dialectMode === 'koine' && accent.koineIsochronyNote && (
          <ProseWithGreek
            as="p"
            text={accent.koineIsochronyNote}
            className="text-[11.5px] text-koine leading-relaxed bg-surface-muted/70 p-2 rounded border border-border-subtle"
          />
        )}
        {accent.smythRef && (
          <div className="text-[11px] font-mono text-ink-subtle">{accent.smythRef}</div>
        )}
      </div>

      {/* Regularity / Root Derivation */}
      {((isCell && target.cell.regularityNote) || (!isCell && (target.part.rootDerivation || target.part.irregularityNote))) && (
        <div className="space-y-1.5 pt-3 border-t border-border-subtle text-[12.5px] font-sans">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
            Morphology &amp; Derivation
          </div>
          {!isCell && target.part.rootDerivation && (
            <ProseWithGreek as="p" text={target.part.rootDerivation} className="text-[12.5px] text-ink leading-relaxed" />
          )}
          {!isCell && target.part.irregularityNote && (
            <ProseWithGreek as="p" text={target.part.irregularityNote} className="text-[12px] text-irregular leading-relaxed" />
          )}
          {isCell && target.cell.regularityNote && (
            <ProseWithGreek as="p" text={target.cell.regularityNote} className="text-[12px] text-ink-muted leading-relaxed" />
          )}
        </div>
      )}

      {/* Koine Variants */}
      {koineVariants && koineVariants.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-border-subtle text-[12.5px] font-sans">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-koine">
            Broad Hellenistic Koine Variants
          </div>
          <div className="space-y-2">
            {koineVariants.map((kv, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <GreekText text={kv.form} className="text-[16px] font-medium text-koine" />
                  <span className="text-[10.5px] uppercase tracking-wider text-ink-subtle">
                    {kv.register}
                  </span>
                </div>
                <ProseWithGreek as="div" text={kv.shiftType} className="text-[11.5px] font-medium text-ink" />
                <ProseWithGreek as="p" text={kv.note} className="text-[12px] text-ink-muted leading-relaxed" />
                {kv.source && <div className="text-[11px] font-mono text-ink-subtle">{kv.source}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Poetic / Epic / Ionic Alternates */}
      {alternates && alternates.length > 0 && (
        <div className="space-y-1.5 pt-3 border-t border-border-subtle text-[12.5px] font-sans">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-poetic">
            Poetic / Dialectal Alternates
          </div>
          {alternates.map((alt, idx) => (
            <div key={idx} className="flex items-baseline justify-between gap-2">
              <GreekText text={alt.form} className="text-[16px] text-poetic" />
              <span className="text-[11px] text-ink-muted italic">{alt.dialect}</span>
            </div>
          ))}
        </div>
      )}

      {/* Additional Notes */}
      {isCell && target.cell.notes && target.cell.notes.length > 0 && (
        <div className="space-y-1 pt-3 border-t border-border-subtle text-[12px] font-sans text-ink-muted">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
            Philological Notes
          </div>
          <ul className="list-disc pl-4 space-y-1">
            {target.cell.notes.map((n, idx) => (
              <li key={idx}>
                <ProseWithGreek text={n} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Report Issue Action */}
      {onReportIssue && (
        <div className="pt-3 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => {
              const contextLabel = isCell
                ? target.title
                : `Principal Part ${target.part.index} (${target.part.label})`;
              onReportIssue(
                form,
                `Issue with ${contextLabel} form "${form}": `,
              );
            }}
            className="inline-flex items-center gap-1.5 text-[12px] font-sans text-ink-muted hover:text-attic transition-colors cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report issue</span>
          </button>
        </div>
      )}
    </aside>
  );
}
