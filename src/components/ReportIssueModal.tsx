/**
 * Lightweight scholarly issue-reporting modal invoked from paradigm cells,
 * principal parts, or excerpt analyses to file a structured `user-correction`
 * report into Firestore `engine_reports`.
 */

import { useState } from 'react';
import { Check, Flag, LogIn, X } from 'lucide-react';
import type { DialectMode, EngineGapCategory } from '../engine/types.ts';
import type { EngineReportDoc } from '../services/firestoreService.ts';
import { submitUserIssueReport } from '../services/firestoreService.ts';
import type { User } from '../firebase.ts';
import { GreekText } from './GreekText.tsx';

export interface ReportIssueContext {
  operation: EngineReportDoc['operation'];
  query: string;
  surfaceForm?: string;
  dialectMode: DialectMode;
  defaultSummary?: string;
}

interface ReportIssueModalProps {
  context: ReportIssueContext | null;
  user: User | null;
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onSubmitted?: (reportId: string) => void;
}

const CATEGORIES: { value: EngineGapCategory; label: string }[] = [
  { value: 'user-correction', label: 'Incorrect form, accent, quantity, or gloss' },
  { value: 'missing-lexicon-entry', label: 'Missing lexicon entry or principal part' },
  { value: 'missing-regular-pattern', label: 'Missing regular declension/conjugation rule' },
  { value: 'missing-sandhi-or-crasis', label: 'Missing sandhi, elision, enclitic, or crasis rule' },
  { value: 'koine-variant-gap', label: 'Missing or inaccurate Koine register variant' },
];

export function ReportIssueModal({
  context,
  user,
  onSignIn,
  onClose,
  onSubmitted,
}: ReportIssueModalProps) {
  const [category, setCategory] = useState<EngineGapCategory>('user-correction');
  const [summary, setSummary] = useState(context?.defaultSummary ?? '');
  const [suggestedCodeChange, setSuggestedCodeChange] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);

  if (!context) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!summary.trim()) {
      setError('Please describe the morphological, accentual, or lexical issue.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const id = await submitUserIssueReport(user, {
        category,
        operation: context.operation,
        query: context.query,
        surfaceForm: context.surfaceForm,
        summary: summary.trim(),
        suggestedCodeChange: suggestedCodeChange.trim(),
        dialectMode: context.dialectMode,
      });
      setDoneId(id);
      onSubmitted?.(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save report to Firestore.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Report engine issue"
    >
      <div className="bg-surface border border-border-strong rounded max-w-lg w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border-subtle flex items-center justify-between bg-surface-muted/60">
          <div className="flex items-center gap-2 text-[13px] font-sans font-semibold text-ink">
            <Flag className="w-4 h-4 text-attic" />
            <span>Report Engine Issue</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-subtle hover:text-ink cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 font-sans text-[13px]">
          <div className="bg-canvas border border-border-subtle rounded p-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] uppercase tracking-wider font-semibold text-ink-subtle mr-2">
                {context.operation} · {context.dialectMode}
              </span>
              <GreekText text={context.query} className="text-[18px] font-medium text-ink" />
              {context.surfaceForm && (
                <span className="ml-2 text-ink-muted">
                  form: <GreekText text={context.surfaceForm} className="text-[17px] text-attic font-medium" />
                </span>
              )}
            </div>
          </div>

          {!user ? (
            <div className="space-y-3 py-2">
              <p className="text-ink-muted leading-relaxed">
                Sign in with a verified Google account to submit issue reports to the Firestore{' '}
                <code className="font-mono text-[12px] text-attic">engine_reports</code> queue and export them for AI Studio fixes.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-attic text-white text-[13px] font-medium hover:bg-attic-hover transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : doneId ? (
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-2 text-koine font-medium">
                <Check className="w-4 h-4" />
                <span>Report logged to Firestore ({doneId}).</span>
              </div>
              <p className="text-ink-muted text-[12.5px] leading-relaxed">
                Open the <span className="font-medium text-ink">Reports</span> tab to review all open reports or copy a structured improvement prompt for AI Studio.
              </p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded border border-border-strong bg-surface hover:bg-surface-muted text-ink font-medium cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Issue Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EngineGapCategory)}
                  className="w-full px-3 py-2 rounded border border-border-subtle bg-canvas text-ink text-[13px]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  What is wrong or missing?
                </label>
                <textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  rows={3}
                  placeholder="e.g., Expected genitive plural παίδων (Smyth §252b exception), or missing Attic liquid aorist stem…"
                  className="w-full px-3 py-2 rounded border border-border-subtle bg-canvas text-ink text-[13px] leading-relaxed"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Suggested Rule or Lexicon Fix (optional)
                </label>
                <textarea
                  value={suggestedCodeChange}
                  onChange={(e) => setSuggestedCodeChange(e.target.value)}
                  rows={2}
                  placeholder="e.g., Add Smyth §252b exception or cite LSJ/BDF reference…"
                  className="w-full px-3 py-2 rounded border border-border-subtle bg-canvas text-ink text-[13px] leading-relaxed"
                />
              </div>

              {error && (
                <p className="text-[12px] text-irregular">{error}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded border border-border-subtle text-ink-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded bg-attic text-white font-medium hover:bg-attic-hover disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Saving…' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
