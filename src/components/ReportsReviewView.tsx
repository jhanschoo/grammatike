/**
 * Reports & Staged Lexicon Review Dashboard (Firestore-backed).
 * - Manages `engine_reports` (deduplicated AI gap diagnoses + scholar issue flags)
 * - Manages `staged_lexicon` (compact AI-discovered lexical entries awaiting curator approval)
 * - Provides one-click "Copy Prompt for AI Studio" and Markdown/JSON exports
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { DialectMode, EngineGapCategory } from '../engine/types.ts';
import type { User } from '../firebase.ts';
import {
  buildAiStudioPromptExport,
  deleteEngineReport,
  deleteLexiconOverride,
  deleteStagedEntry,
  listEngineReports,
  listLexiconOverrides,
  listStagedLexicon,
  reviewStagedEntry,
  submitUserIssueReport,
  updateReportStatus,
  type EngineReportDoc,
  type LexiconOverrideDoc,
  type StagedLexiconDoc,
} from '../services/firestoreService.ts';
import { GreekText, ProseWithGreek } from './GreekText.tsx';

interface ReportsReviewViewProps {
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOverridesChanged?: () => void;
}

const REPORT_CATEGORIES: { value: EngineGapCategory; label: string }[] = [
  { value: 'missing-lexicon-entry', label: 'Missing lexicon entry' },
  { value: 'missing-regular-pattern', label: 'Missing regular pattern' },
  { value: 'missing-sandhi-or-crasis', label: 'Missing sandhi or crasis rule' },
  { value: 'koine-variant-gap', label: 'Koine variant gap' },
  { value: 'user-correction', label: 'Scholar correction' },
];

const REPORT_FILTER_LABELS: Record<'all' | 'open' | 'resolved' | 'wont-fix', string> = {
  open: 'Open',
  resolved: 'Resolved',
  'wont-fix': "Won't fix",
  all: 'All',
};

const STAGED_FILTER_LABELS: Record<'all' | 'pending-review' | 'approved' | 'rejected', string> = {
  'pending-review': 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  all: 'All',
};

const CATEGORY_LABEL_MAP: Record<EngineGapCategory, string> = Object.fromEntries(
  REPORT_CATEGORIES.map((c) => [c.value, c.label]),
) as Record<EngineGapCategory, string>;

export function ReportsReviewView({
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  onOverridesChanged,
}: ReportsReviewViewProps) {
  const [subTab, setSubTab] = useState<'reports' | 'staged' | 'overrides'>('reports');
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'resolved' | 'wont-fix'>('open');
  const [stagedFilter, setStagedFilter] = useState<'all' | 'pending-review' | 'approved' | 'rejected'>('pending-review');

  const [reports, setReports] = useState<EngineReportDoc[]>([]);
  const [staged, setStaged] = useState<StagedLexiconDoc[]>([]);
  const [overrides, setOverrides] = useState<LexiconOverrideDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);

  // Manual new report form state
  const [newCategory, setNewCategory] = useState<EngineGapCategory>('missing-regular-pattern');
  const [newOperation, setNewOperation] = useState<EngineReportDoc['operation']>('conjugate');
  const [newDialect, setNewDialect] = useState<DialectMode>('attic');
  const [newQuery, setNewQuery] = useState('');
  const [newSurface, setNewSurface] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newFix, setNewFix] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const refreshData = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setLoading(true);
    setError(null);
    try {
      const [repList, stagedList, overrideList] = await Promise.all([
        listEngineReports(user, isAdmin),
        listStagedLexicon(user, isAdmin),
        listLexiconOverrides(),
      ]);
      setReports(repList);
      setStaged(stagedList);
      setOverrides(overrideList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Firestore records.');
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleCopyPrompt = () => {
    const md = buildAiStudioPromptExport(reports, staged);
    navigator.clipboard.writeText(md);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleDownloadMarkdown = () => {
    const md = buildAiStudioPromptExport(reports, staged);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grammatike-ai-studio-improvements.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateManualReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newQuery.trim() || !newSummary.trim()) return;
    setSavingNew(true);
    setError(null);
    try {
      await submitUserIssueReport(user, {
        category: newCategory,
        operation: newOperation,
        query: newQuery,
        surfaceForm: newSurface || undefined,
        summary: newSummary,
        suggestedCodeChange: newFix,
        dialectMode: newDialect,
      });
      setNewQuery('');
      setNewSurface('');
      setNewSummary('');
      setNewFix('');
      setShowNewForm(false);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSavingNew(false);
    }
  };

  const handleReportStatus = async (reportId: string, status: 'open' | 'resolved' | 'wont-fix') => {
    try {
      await updateReportStatus(
        reportId,
        status,
        status === 'resolved' ? 'Resolved in Grammatikē engine.' : status === 'wont-fix' ? 'Marked out of scope.' : 'Reopened for review.',
      );
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update report status.');
    }
  };

  const handleReviewStaged = async (entryId: string, status: 'approved' | 'rejected' | 'pending-review') => {
    if (!user) return;
    try {
      await reviewStagedEntry(
        user,
        entryId,
        status,
        status === 'approved'
          ? 'Verified against Attic/Koine reference grammar; approved for promotion.'
          : status === 'rejected'
            ? 'Rejected during philological review.'
            : 'Returned to pending review.',
      );
      await refreshData();
      if (status === 'approved') {
        onOverridesChanged?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update staged entry.');
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await deleteEngineReport(id);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete report.');
    }
  };

  const handleDeleteStaged = async (id: string) => {
    try {
      await deleteStagedEntry(id);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete staged entry.');
    }
  };

  const handleDeleteOverride = async (id: string) => {
    try {
      await deleteLexiconOverride(id);
      await refreshData();
      onOverridesChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete curator override.');
    }
  };

  const handleSyncServerOverrides = async () => {
    try {
      await fetch('/api/v1/overrides/refresh', { method: 'POST' });
      await refreshData();
      onOverridesChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh server override cache.');
    }
  };

  const filteredReports = reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter);
  const filteredStaged = stagedFilter === 'all' ? staged : staged.filter((s) => s.status === stagedFilter);
  const openReportCount = reports.filter((r) => r.status === 'open').length;
  const pendingStagedCount = staged.filter((s) => s.status === 'pending-review').length;
  const approvedStagedCount = staged.filter((s) => s.status === 'approved').length;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <header className="bg-surface border border-border-subtle rounded p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-serif text-[28px] font-semibold text-ink leading-tight text-balance">
              Curation Queue &amp; Engine Improvement Reports
            </h1>
            <p className="text-[13.5px] font-sans text-ink-muted leading-relaxed mt-1.5 max-w-3xl">
              Review AI-discovered lexical candidates staged in Firestore (<code className="font-mono text-[12px] text-attic">staged_lexicon</code>) before authoritative promotion, triage deduplicated rule gaps and scholar corrections (<code className="font-mono text-[12px] text-attic">engine_reports</code>), and export structured prompts directly for AI Studio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user ? (
              <>
                <span className="text-[12px] font-sans text-ink-muted">
                  {user.email} {isAdmin && <strong className="text-attic font-semibold">(Curator)</strong>}
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-sans rounded border border-border-subtle bg-canvas text-ink-muted hover:text-ink cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-sans font-medium rounded bg-attic text-white hover:bg-attic-hover transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>

        {user && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
            <div className="flex items-center gap-6 font-sans text-[12.5px]">
              <div>
                <span className="text-ink-subtle">Open Reports: </span>
                <strong className="font-mono text-attic tabular-nums">{openReportCount}</strong>
              </div>
              <div>
                <span className="text-ink-subtle">Pending Lexicon: </span>
                <strong className="font-mono text-ink tabular-nums">{pendingStagedCount}</strong>
              </div>
              <div>
                <span className="text-ink-subtle">Approved to Promote: </span>
                <strong className="font-mono text-koine tabular-nums">{approvedStagedCount}</strong>
              </div>
              <div>
                <span className="text-ink-subtle">Live Overrides: </span>
                <strong className="font-mono text-ink tabular-nums">{overrides.length}</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-sans font-medium rounded bg-attic text-white hover:bg-attic-hover transition-colors cursor-pointer"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                <span>{copiedPrompt ? 'Copied AI Studio Prompt' : 'Copy Prompt for AI Studio'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-sans rounded border border-border-strong bg-canvas text-ink hover:bg-surface-muted cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-attic" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                onClick={() => void refreshData()}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-sans rounded border border-border-subtle bg-canvas text-ink-muted hover:text-ink cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {!user ? (
        <section className="bg-surface border border-border-subtle rounded p-6 space-y-3 font-sans text-[13.5px]">
          <h2 className="font-serif text-[20px] font-semibold text-ink">
            Verified Sign-In Required for Database Curation
          </h2>
          <p className="text-ink-muted leading-relaxed max-w-2xl">
            Declining, conjugating, lemmatizing, excerpt analysis, and API inspection remain fully open without an account.
            Signing in with a verified Google account unlocks automatic Firestore staging when AI fallback discovers unlisted lemmas, lets you flag issues directly from any paradigm cell, and enables curator review and AI Studio prompt exports.
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-attic text-white text-[13px] font-medium hover:bg-attic-hover transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Continue with Google</span>
          </button>
        </section>
      ) : (
        <>
          {error && (
            <div className="p-3.5 rounded border border-irregular/30 bg-surface text-[12.5px] font-sans text-irregular">
              {error}
            </div>
          )}

          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-2.5">
            <div className="flex items-center gap-6 text-[13px] font-sans">
              <button
                type="button"
                onClick={() => setSubTab('reports')}
                className={`cursor-pointer ${
                  subTab === 'reports'
                    ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Engine Reports <span className="tabular-nums">({reports.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('staged')}
                className={`cursor-pointer ${
                  subTab === 'staged'
                    ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Staged Lexicon <span className="tabular-nums">({staged.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('overrides')}
                className={`cursor-pointer ${
                  subTab === 'overrides'
                    ? 'text-attic font-semibold underline underline-offset-8 decoration-2 decoration-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Curator Overrides <span className="tabular-nums">({overrides.length})</span>
              </button>
            </div>

            {subTab === 'reports' ? (
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-sans">
                {(['open', 'resolved', 'wont-fix', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReportFilter(f)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      reportFilter === f ? 'bg-attic-subtle text-attic font-medium' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {REPORT_FILTER_LABELS[f]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowNewForm((v) => !v)}
                  className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong bg-surface text-ink hover:bg-surface-muted cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-attic" />
                  <span>New Report</span>
                </button>
              </div>
            ) : subTab === 'staged' ? (
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-sans">
                {(['pending-review', 'approved', 'rejected', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStagedFilter(f)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      stagedFilter === f ? 'bg-attic-subtle text-attic font-medium' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {STAGED_FILTER_LABELS[f]}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[12px] font-sans">
                <button
                  type="button"
                  onClick={() => void handleSyncServerOverrides()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong bg-surface text-ink hover:bg-surface-muted cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-attic" />
                  <span>Sync Server Cache</span>
                </button>
              </div>
            )}
          </div>

          {/* Manual New Report Form */}
          {subTab === 'reports' && showNewForm && (
            <form
              onSubmit={handleCreateManualReport}
              className="bg-surface border border-border-subtle rounded overflow-hidden font-sans text-[13px]"
            >
              <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle">
                <span className="text-[13px] font-semibold text-ink">
                  Log Manual Engine Improvement Report
                </span>
              </div>
              <div className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as EngineGapCategory)}
                  className="px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                >
                  {REPORT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                <select
                  value={newOperation}
                  onChange={(e) => setNewOperation(e.target.value as EngineReportDoc['operation'])}
                  className="px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                >
                  <option value="decline">Decline</option>
                  <option value="conjugate">Conjugate</option>
                  <option value="lemmatize">Lemmatize</option>
                  <option value="analyze-excerpt">Analyze excerpt</option>
                  <option value="general">General</option>
                </select>
                <select
                  value={newDialect}
                  onChange={(e) => setNewDialect(e.target.value as DialectMode)}
                  className="px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                >
                  <option value="attic">Classical Attic</option>
                  <option value="koine">Broad Hellenistic Koine</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newQuery}
                  onChange={(e) => setNewQuery(e.target.value)}
                  placeholder="Lemma, token, or excerpt query (e.g., φέρω, κατ’ ἐμέ)"
                  className="px-3 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                  required
                />
                <input
                  type="text"
                  value={newSurface}
                  onChange={(e) => setNewSurface(e.target.value)}
                  placeholder="Optional surface form / cell (e.g., ἐνήνοχα)"
                  className="px-3 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                />
              </div>
              <textarea
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                rows={2}
                placeholder="Describe the morphological gap, accent issue, or Koine shift…"
                className="w-full px-3 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                required
              />
              <textarea
                value={newFix}
                onChange={(e) => setNewFix(e.target.value)}
                rows={2}
                placeholder="Suggested rule or lexicon code change…"
                className="w-full px-3 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="px-3 py-1 rounded border border-border-subtle text-ink-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="px-3.5 py-1 rounded bg-attic hover:bg-attic-hover text-white font-medium transition-colors cursor-pointer"
                >
                  {savingNew ? 'Saving…' : 'Save Report'}
                </button>
              </div>
              </div>
            </form>
          )}

          {/* ENGINE REPORTS LIST */}
          {subTab === 'reports' && (
            <section className="space-y-3">
              {filteredReports.length === 0 ? (
                <div className="bg-surface border border-border-subtle rounded p-6 text-[13px] font-sans text-ink-subtle leading-relaxed">
                  No engine reports match filter <strong className="text-ink">{REPORT_FILTER_LABELS[reportFilter]}</strong>.
                  Use the <span className="text-ink font-medium">Report issue</span> button inside the Form Inspector or Excerpt Analyzer, or enable AI fallback on an unlisted rare lemma to log gaps automatically.
                </div>
              ) : (
                filteredReports.map((rep) => (
                  <article
                    key={rep.id}
                    className="bg-surface border border-border-subtle rounded p-4 space-y-2.5 font-sans text-[13px]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span className="text-[11px] font-sans uppercase tracking-wider text-attic font-semibold">
                          {CATEGORY_LABEL_MAP[rep.category] ?? rep.category}
                        </span>
                        <GreekText text={rep.query} className="text-[19px] font-medium text-ink" />
                        {rep.surfaceForm && (
                          <span className="text-ink-muted text-[12.5px]">
                            form: <GreekText text={rep.surfaceForm} className="text-[16px] text-irregular" />
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] font-sans text-ink-subtle">
                        <span className="font-mono">{rep.operation} · {rep.dialectMode}</span>
                        <span>· {rep.source}</span>
                        <span className="font-mono tabular-nums">· ×{rep.occurrenceCount}</span>
                        <span>·</span>
                        <span
                          className={
                            rep.status === 'resolved'
                              ? 'text-koine font-semibold'
                              : rep.status === 'wont-fix'
                                ? 'text-ink-subtle'
                                : 'text-attic font-semibold'
                          }
                        >
                          {REPORT_FILTER_LABELS[rep.status]}
                        </span>
                      </div>
                    </div>

                    <ProseWithGreek as="p" text={rep.summary} className="text-ink leading-relaxed" />
                    {rep.suggestedCodeChange && (
                      <p className="text-[12.5px] text-ink-muted leading-relaxed bg-canvas border border-border-subtle rounded px-3 py-2">
                        <strong className="text-ink font-medium">Suggested fix:</strong>{' '}
                        <ProseWithGreek text={rep.suggestedCodeChange} />
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-[12px]">
                      <span className="text-ink-subtle font-mono text-[11px]">{rep.id}</span>
                      <div className="flex items-center gap-2">
                        {isAdmin && rep.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => void handleReportStatus(rep.id, 'resolved')}
                            className="inline-flex items-center gap-1 text-koine hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Resolve</span>
                          </button>
                        )}
                        {isAdmin && rep.status !== 'wont-fix' && (
                          <button
                            type="button"
                            onClick={() => void handleReportStatus(rep.id, 'wont-fix')}
                            className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Won&apos;t fix</span>
                          </button>
                        )}
                        {isAdmin && rep.status !== 'open' && (
                          <button
                            type="button"
                            onClick={() => void handleReportStatus(rep.id, 'open')}
                            className="text-attic hover:underline cursor-pointer"
                          >
                            Reopen
                          </button>
                        )}
                        {(isAdmin || (rep.createdByUid === user.uid && rep.status === 'open')) && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReport(rep.id)}
                            className="inline-flex items-center gap-1 text-ink-subtle hover:text-irregular cursor-pointer ml-2"
                            title="Delete report"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          {/* STAGED LEXICON LIST */}
          {subTab === 'staged' && (
            <section className="space-y-3">
              {filteredStaged.length === 0 ? (
                <div className="bg-surface border border-border-subtle rounded p-6 text-[13px] font-sans text-ink-subtle leading-relaxed">
                  No staged lexical entries match filter <strong className="text-ink">{STAGED_FILTER_LABELS[stagedFilter]}</strong>.
                  When AI fallback resolves an unlisted lemma while you are signed in, its compact lexical definition is staged here with <code className="font-mono text-[12px]">provenance: &quot;ai-assisted&quot;</code> until reviewed.
                </div>
              ) : (
                filteredStaged.map((entry) => (
                  <article
                    key={entry.id}
                    className="bg-surface border border-border-subtle rounded p-4 space-y-2 font-sans text-[13px]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-2.5">
                        <GreekText text={entry.headword} className="text-[22px] font-semibold text-ink" />
                        {entry.genitive && (
                          <GreekText text={entry.genitive} className="text-[16px] text-ink-muted" />
                        )}
                        {entry.gender && (
                          <span className="text-[12px] text-ink-subtle">({entry.gender})</span>
                        )}
                        <span className="text-[12px] text-ink-muted">· {entry.partOfSpeech}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <span className="font-mono text-ink-subtle">{entry.provenance}</span>
                        <span className="text-ink-subtle">·</span>
                        <span
                          className={
                            entry.status === 'approved'
                              ? 'text-koine font-semibold'
                              : entry.status === 'rejected'
                                ? 'text-irregular font-semibold'
                                : 'text-attic font-semibold'
                          }
                        >
                          {STAGED_FILTER_LABELS[entry.status]}
                        </span>
                      </div>
                    </div>

                    <ProseWithGreek as="p" text={entry.gloss} className="text-ink" />
                    <ProseWithGreek as="p" text={entry.inflectionClass} className="text-[12px] text-ink-muted" />
                    {entry.principalParts && entry.principalParts.length > 0 && (
                      <div className="text-[16px] bg-canvas border border-border-subtle rounded px-3 py-1.5">
                        <GreekText text={entry.principalParts.join(', ')} className="text-ink" />
                      </div>
                    )}
                    {entry.notes && (
                      <ProseWithGreek as="p" text={entry.notes} className="text-[12px] text-ink-muted leading-relaxed" />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-[12px]">
                      <span className="text-ink-subtle font-mono text-[11px]">{entry.id}</span>
                      <div className="flex items-center gap-3">
                        {isAdmin && entry.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => void handleReviewStaged(entry.id, 'approved')}
                            className="inline-flex items-center gap-1 text-koine font-medium hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {isAdmin && entry.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => void handleReviewStaged(entry.id, 'rejected')}
                            className="inline-flex items-center gap-1 text-irregular hover:underline cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                        {(isAdmin || (entry.createdByUid === user.uid && entry.status === 'pending-review')) && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteStaged(entry.id)}
                            className="inline-flex items-center gap-1 text-ink-subtle hover:text-irregular cursor-pointer"
                            title="Delete staged entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          {/* LIVE CURATOR OVERRIDES LIST */}
          {subTab === 'overrides' && (
            <section className="space-y-3">
              {overrides.length === 0 ? (
                <div className="bg-surface border border-border-subtle rounded p-6 text-[13px] font-sans text-ink-subtle leading-relaxed">
                  No active curator overrides yet. Approving a staged entry or clicking{' '}
                  <strong className="text-ink">Promote / Edit</strong> on any open-corpus nominal or verb writes a
                  PII-free override into <code className="font-mono text-[12px]">lexicon_overrides</code> that immediately takes precedence over SQLite.
                </div>
              ) : (
                overrides.map((ov) => (
                  <article
                    key={ov.id}
                    className="bg-surface border border-border-subtle rounded p-4 space-y-2 font-sans text-[13px]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-2.5">
                        <GreekText text={ov.headword} className="text-[22px] font-semibold text-ink" />
                        {ov.genitive && <GreekText text={ov.genitive} className="text-[16px] text-ink-muted" />}
                        {ov.gender && <span className="text-[12px] text-ink-subtle">({ov.gender})</span>}
                        <span className="text-[12px] text-ink-muted">· {ov.partOfSpeech}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <span className="text-attic font-medium">curator override</span>
                        <span className="text-ink-subtle">·</span>
                        <span className="font-mono text-ink-subtle">{ov.dialectMode}</span>
                      </div>
                    </div>

                    <ProseWithGreek as="p" text={ov.gloss} className="text-ink" />
                    {ov.glossKoine && (
                      <p className="text-[12.5px] text-koine">
                        Koine gloss: <ProseWithGreek text={ov.glossKoine} />
                      </p>
                    )}
                    <ProseWithGreek as="p" text={ov.inflectionClass} className="text-[12px] text-ink-muted" />
                    {ov.principalParts && ov.principalParts.length > 0 && (
                      <div className="text-[16px] bg-canvas border border-border-subtle rounded px-3 py-1.5">
                        <GreekText text={ov.principalParts.join(', ')} className="text-ink" />
                      </div>
                    )}
                    {ov.notes && (
                      <ProseWithGreek as="p" text={ov.notes} className="text-[12px] text-ink-muted leading-relaxed" />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-[12px]">
                      <span className="text-ink-subtle font-mono text-[11px]">{ov.id}</span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteOverride(ov.id)}
                          className="inline-flex items-center gap-1 text-ink-subtle hover:text-irregular cursor-pointer"
                          title="Delete curator override"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Override</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
