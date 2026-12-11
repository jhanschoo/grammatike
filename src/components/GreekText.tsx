/**
 * Polytonic Greek typography components and inline zero-pill scholarly markers.
 * Uses local unsubsetted EB Garamond (with Gentium Plus fallback) across both unmarked
 * (.greek-text) and quantity-marked (.greek-marked) polytonic Greek so combining
 * macrons/breves (U+0304/U+0306) stack cleanly above tones without font fallback.
 */

import React from 'react';
import {
  hasQuantityMarks,
  selectQuantityForm,
  toCombiningVowelLengths,
} from '../engine/greekUnicode.ts';
import type { InflectedFormCell, PrincipalPartEntry, QuantityMode } from '../engine/types.ts';

interface GreekTextProps {
  text: string;
  className?: string;
  as?: 'span' | 'div' | 'h1' | 'h2' | 'h3';
}

export function GreekText({ text, className = '', as = 'span' }: GreekTextProps) {
  const Tag = as;
  const rendered = toCombiningVowelLengths(text);
  const fontClass = hasQuantityMarks(rendered) ? 'greek-marked' : 'greek-text';
  return (
    <Tag lang="grc" className={`${fontClass} ${className}`}>
      {rendered}
    </Tag>
  );
}

/**
 * Matches polytonic Greek runs embedded inside English scholarly prose,
 * including optional leading morpheme hyphen/asterisk (e.g., -μα, *δηλοῖν),
 * combining diacritics (U+0300–U+036F), elision/coronis apostrophes, and
 * internal slashes/hyphens connecting Greek endings (e.g., -ος/-η/-ον, τῶι).
 */
const EMBEDDED_GREEK_RE =
  /([*-]?[\u0370-\u03FF\u1F00-\u1FFF][\u0300-\u036F\u0370-\u03FF\u1F00-\u1FFF’'-]*(?:\/[*-]?[\u0370-\u03FF\u1F00-\u1FFF][\u0300-\u036F\u0370-\u03FF\u1F00-\u1FFF’'-]*)*)/g;

const CONTAINS_GREEK_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

interface ProseWithGreekProps {
  text: string;
  className?: string;
  greekClassName?: string;
  as?: 'span' | 'p' | 'div' | 'li';
}

/**
 * Renders English scholarly prose in UI sans-serif while seamlessly setting
 * every embedded polytonic Greek word or morpheme in EB Garamond (`lang="grc"`)
 * at an optically matched scale (`text-[1.12em]`) with normalized combining quantities.
 */
export function ProseWithGreek({
  text,
  className = '',
  greekClassName = 'text-[1.12em]',
  as = 'span',
}: ProseWithGreekProps) {
  const Tag = as;
  if (!CONTAINS_GREEK_RE.test(text)) {
    return <Tag className={className}>{text}</Tag>;
  }

  const normalized = toCombiningVowelLengths(text);
  const parts = normalized.split(EMBEDDED_GREEK_RE);

  return (
    <Tag className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (CONTAINS_GREEK_RE.test(part)) {
          const fontClass = hasQuantityMarks(part) ? 'greek-marked' : 'greek-text';
          return (
            <span key={idx} lang="grc" className={`${fontClass} ${greekClassName}`}>
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </Tag>
  );
}

export function getDisplayForm(
  form: string,
  macronizedForm: string | undefined,
  fullQuantityForm: string | undefined,
  quantityMode: QuantityMode,
): string {
  return selectQuantityForm(form, macronizedForm, fullQuantityForm, quantityMode);
}

export function getCellDisplayForm(cell: InflectedFormCell, quantityMode: QuantityMode): string {
  return selectQuantityForm(cell.form, cell.macronizedForm, cell.fullQuantityForm, quantityMode);
}

/** Quiet, unboxed inline typographic markers (zero-pill discipline). */
export function CellAnnotations({
  cell,
  showKoineInline,
}: {
  cell: InflectedFormCell;
  showKoineInline: boolean;
}) {
  const markers: React.ReactNode[] = [];

  if (cell.isIrregular) {
    markers.push(
      <span key="irreg" className="text-irregular font-medium" title={cell.regularityNote || 'Irregular morphology'}>
        irreg.
      </span>,
    );
  }
  if (cell.accentAnalysis.isIrregularAccent) {
    markers.push(
      <span key="acc-irreg" className="text-irregular italic" title={cell.accentAnalysis.ruleApplied}>
        acc. irreg.
      </span>,
    );
  }
  if (cell.isHypothetical) {
    markers.push(
      <span key="hyp" className="text-hypothetical font-mono text-[11px]" title="Reconstructed / hypothetical form">
        *hyp.
      </span>,
    );
  }
  if (cell.isPoeticOnly || cell.attestation === 'epic-only') {
    markers.push(
      <span key="poet" className="text-poetic italic" title="Attested in poetry / Epic">
        {cell.attestation === 'epic-only' ? 'Ep.' : 'poet.'}
      </span>,
    );
  }

  return (
    <div className="mt-0.5 space-y-0.5">
      {markers.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-tight font-sans">
          {markers.map((m, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-ink-subtle">·</span>}
              {m}
            </React.Fragment>
          ))}
        </div>
      )}
      {showKoineInline && cell.koineVariants && cell.koineVariants.length > 0 && (
        <div className="text-[12px] leading-snug text-koine">
          <span className="font-sans text-[10px] uppercase tracking-wider mr-1 opacity-85">
            Koine ({cell.koineVariants[0].register}):
          </span>
          <GreekText text={cell.koineVariants[0].form} className="font-medium" />
        </div>
      )}
    </div>
  );
}

export function derivationStatusLabel(status: PrincipalPartEntry['derivationStatus']): {
  label: string;
  colorClass: string;
} {
  switch (status) {
    case 'expected-regular':
      return { label: 'expected', colorClass: 'text-ink-muted' };
    case 'regular-phonological':
      return { label: 'regular (phon.)', colorClass: 'text-contraction' };
    case 'irregular':
      return { label: 'irreg.', colorClass: 'text-irregular' };
    case 'suppletive':
      return { label: 'suppletive', colorClass: 'text-irregular font-semibold' };
    case 'defective':
      return { label: 'defective', colorClass: 'text-hypothetical italic' };
  }
}
