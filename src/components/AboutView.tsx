/**
 * Scholarly Methodology, Accuracy, Provenance & Design Decisions View.
 * Mirrors the programmatic payload served at GET /api/v1/about.
 */

import { useState } from 'react';
import { ArrowUpRight, Check, Code2, Copy, Eye } from 'lucide-react';
import type { AboutResponse } from '../engine/types.ts';
import { GreekText, ProseWithGreek } from './GreekText.tsx';

interface AboutViewProps {
  data: AboutResponse;
  onOpenApiPlayground: () => void;
}

export function AboutView({ data, onOpenApiPlayground }: AboutViewProps) {
  const [viewMode, setViewMode] = useState<'visual' | 'json'>('visual');
  const [copied, setCopied] = useState(false);

  const jsonString = JSON.stringify(data, null, 2);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <header className="bg-surface border border-border-subtle rounded p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-serif text-[28px] font-semibold text-ink leading-tight text-balance">
                Methodology, Accuracy &amp; Provenance
              </h1>
              <GreekText text={data.project.greekTitle} className="text-[18px] italic text-ink-subtle" />
            </div>
            <p className="text-[13.5px] font-sans text-ink-muted leading-relaxed mt-1.5 max-w-3xl">
              {data.project.summary}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenApiPlayground}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-mono text-attic border border-border-subtle rounded bg-canvas hover:bg-attic-subtle/60 transition-colors cursor-pointer"
            >
              <span>GET /api/v1/about</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <div className="inline-flex rounded border border-border-subtle bg-canvas p-0.5 text-[11.5px] font-sans">
              <button
                type="button"
                onClick={() => setViewMode('visual')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-medium cursor-pointer ${
                  viewMode === 'visual' ? 'bg-attic text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Notes</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('json')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-medium cursor-pointer ${
                  viewMode === 'json' ? 'bg-attic text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Code2 className="w-3 h-3" />
                <span>JSON</span>
              </button>
            </div>
          </div>
        </div>

        {/* Corpus Coverage & Scope Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-border-subtle font-sans">
          <div>
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
              Curated Lexicon
            </div>
            <div className="text-[20px] font-serif font-semibold tabular-nums text-ink mt-0.5">
              {(data.corpusCoverage.curatedNominals + data.corpusCoverage.curatedVerbs).toLocaleString()}
            </div>
            <div className="text-[11px] text-ink-subtle">
              {data.corpusCoverage.curatedNominals} nom./pron. · {data.corpusCoverage.curatedVerbs} verbs
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
              Open-Corpus SQLite
            </div>
            <div className="text-[20px] font-serif font-semibold tabular-nums text-corpus mt-0.5">
              {data.corpusCoverage.openCorpus?.available
                ? data.corpusCoverage.openCorpus.totalLemmas.toLocaleString()
                : '—'}
            </div>
            <div className="text-[11px] text-ink-subtle">
              {data.corpusCoverage.openCorpus?.available
                ? `${(data.corpusCoverage.openCorpus.fullParadigmNominals + data.corpusCoverage.openCorpus.fullParadigmVerbs).toLocaleString()} full paradigms`
                : 'server-side lexicon'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
              Koine / NT Tagged
            </div>
            <div className="text-[20px] font-serif font-semibold tabular-nums text-koine mt-0.5">
              {data.corpusCoverage.openCorpus?.available
                ? data.corpusCoverage.openCorpus.koineTaggedLemmas.toLocaleString()
                : data.corpusCoverage.dccCoreEntries}
            </div>
            <div className="text-[11px] text-ink-subtle">
              {data.corpusCoverage.openCorpus?.available
                ? `${data.corpusCoverage.openCorpus.irregularForms.toLocaleString()} Morpheus irreg.`
                : 'DCC Core entries'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
              Curator Overrides
            </div>
            <div className="text-[20px] font-serif font-semibold tabular-nums text-ink mt-0.5">
              {(data.corpusCoverage.openCorpus?.activeOverrides ?? 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-ink-subtle">
              {data.corpusCoverage.openCorpus?.available
                ? `${data.corpusCoverage.openCorpus.glossOnlyLemmas.toLocaleString()} gloss-only · ${data.corpusCoverage.openCorpus.indeclinableLemmas.toLocaleString()} indecl.`
                : `${data.corpusCoverage.curatedFunctionWords} function words`}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-ink-subtle">
              Schema Version
            </div>
            <div className="text-[17px] font-mono tabular-nums text-attic mt-1">
              v{data.schemaVersion}
            </div>
            <div className="text-[11px] text-ink-subtle">
              {data.corpusCoverage.dccCoreEntries} DCC Core
            </div>
          </div>
        </div>
      </header>

      {viewMode === 'json' ? (
        <section className="bg-surface border border-border-subtle rounded overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex items-center justify-between text-[12px] font-sans">
            <span className="text-[13px] font-semibold text-ink">
              GET /api/v1/about <span className="font-mono text-[11.5px] font-normal text-ink-subtle">· Schema v{data.schemaVersion}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(jsonString);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-koine" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
          </div>
          <pre className="p-4 text-[12px] font-mono text-ink overflow-auto max-h-[75vh] leading-relaxed bg-canvas/50">
            {jsonString}
          </pre>
        </section>
      ) : (
        <>
          {/* Dialect Scope & Explicit Non-Goals */}
          <section className="bg-surface border border-border-subtle rounded p-5 space-y-4">
            <h2 className="font-serif text-[21px] font-semibold text-ink">
              Dialect Scope &amp; Boundaries
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-[13px] font-sans">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-attic">
                  Primary: Classical Attic
                </div>
                <p className="text-ink-muted leading-relaxed">{data.project.primaryDialect}</p>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-koine">
                  Secondary: Broad Hellenistic Koine
                </div>
                <p className="text-ink-muted leading-relaxed">{data.project.secondaryDialect}</p>
              </div>
            </div>
            <div className="pt-3 border-t border-border-subtle text-[13px] font-sans space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Explicitly Out of Scope
              </div>
              <ul className="list-disc pl-5 space-y-1 text-ink-muted">
                {data.project.outOfScope.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Three-Tier Provenance Model */}
          <section className="bg-surface border border-border-subtle rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border-subtle space-y-0.5">
              <h2 className="font-serif text-[21px] font-semibold text-ink">
                Provenance Architecture
              </h2>
              <p className="text-[12.5px] font-sans text-ink-muted">
                Every API response and UI record explicitly declares its <code className="font-mono text-[12px] text-attic">provenance</code> tier so scholars and batch scripts never conflate curated grammar data with algorithmic rules or AI-assisted output.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-subtle bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5 w-48">Tier</th>
                    <th className="px-4 py-2.5 w-36">Properties</th>
                    <th className="px-4 py-2.5">Method &amp; Recommended Scholarly Use</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.provenanceTiers.map((t) => (
                    <tr key={t.tier} className="align-top">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-ink">{t.label}</div>
                        <code className="text-[11.5px] font-mono text-attic">{t.tier}</code>
                      </td>
                      <td className="px-4 py-3.5 text-[12px] space-y-0.5">
                        <div className={t.deterministic ? 'text-koine font-medium' : 'text-hypothetical font-medium'}>
                          {t.deterministic ? 'Deterministic' : 'Non-deterministic'}
                        </div>
                        <div className={t.authoritative ? 'text-attic' : 'text-ink-subtle'}>
                          {t.authoritative ? 'Reference-cited' : 'Verify against LSJ'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 space-y-1.5">
                        <ProseWithGreek as="p" text={t.description} className="text-ink leading-relaxed" />
                        <p className="text-[12.5px] text-ink-muted leading-relaxed">
                          <span className="font-medium text-ink">Use guidance:</span>{' '}
                          <ProseWithGreek text={t.recommendedScholarlyUse} />
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Accuracy, Attestation & Limitations */}
          <section className="bg-surface border border-border-subtle rounded p-5 space-y-4 text-[13px] font-sans">
            <h2 className="font-serif text-[21px] font-semibold text-ink">
              Accuracy, Attestation Discipline &amp; Known Limitations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Attestation Discipline
                </div>
                <p className="text-ink-muted leading-relaxed">
                  {data.accuracyAndVerification.attestationDiscipline}
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Regularity &amp; Principal-Part Classification
                </div>
                <p className="text-ink-muted leading-relaxed">
                  {data.accuracyAndVerification.regularityClassification}
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-border-subtle space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Known Limitations
              </div>
              <ul className="list-disc pl-5 space-y-1 text-ink-muted leading-relaxed">
                {data.accuracyAndVerification.knownLimitations.map((lim, idx) => (
                  <li key={idx}>
                    <ProseWithGreek text={lim} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-3 border-t border-border-subtle text-[12.5px] text-ink leading-relaxed">
              <span className="font-semibold text-attic">Reproducible Research Pipelines:</span>{' '}
              <ProseWithGreek text={data.accuracyAndVerification.reproducibilityNote} />
            </div>
          </section>

          {/* Scholarly & Technical Design Choices */}
          <section className="bg-surface border border-border-subtle rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border-subtle space-y-0.5">
              <h2 className="font-serif text-[21px] font-semibold text-ink">
                Scholarly &amp; Technical Design Choices
              </h2>
              <p className="text-[12.5px] font-sans text-ink-muted">
                Key philological, Unicode, phonological, and typographic conventions adopted in Grammatikē.
              </p>
            </div>
            <div className="divide-y divide-border-subtle">
              {data.scholarlyChoices.map((choice) => (
                <article key={choice.id} className="p-5 space-y-2 text-[13px] font-sans">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-serif text-[18px] font-semibold text-ink">{choice.title}</h3>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-attic">
                      {choice.category}
                    </span>
                  </div>
                  <ProseWithGreek as="p" text={choice.decision} className="text-ink leading-relaxed" />
                  <p className="text-ink-muted leading-relaxed">
                    <span className="font-medium text-ink">Rationale:</span>{' '}
                    <ProseWithGreek text={choice.rationale} />
                  </p>
                  {choice.examples && choice.examples.length > 0 && (
                    <ul className="list-disc pl-5 space-y-0.5 text-ink-muted pt-0.5">
                      {choice.examples.map((ex, idx) => (
                        <li key={idx} className="leading-relaxed">
                          <ProseWithGreek text={ex} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {choice.caveats && (
                    <p className="text-[12.5px] text-hypothetical leading-relaxed pt-0.5">
                      <span className="font-medium">Note for downstream tools:</span>{' '}
                      <ProseWithGreek text={choice.caveats} />
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>

          {/* Authoritative Reference Works */}
          <section className="bg-surface border border-border-subtle rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border-subtle">
              <h2 className="font-serif text-[21px] font-semibold text-ink">
                Authoritative Reference Works Cited
              </h2>
            </div>
            <div className="divide-y divide-border-subtle font-sans text-[13px]">
              {data.authoritativeSources.map((src) => (
                <div key={src.shortName} className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2">
                  <div className="font-semibold text-ink">{src.shortName}</div>
                  <div className="space-y-0.5">
                    <div className="text-ink">{src.fullCitation}</div>
                    <ProseWithGreek as="div" text={src.scopeInEngine} className="text-[12.5px] text-ink-muted leading-relaxed" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
