/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, X } from 'lucide-react';
import type {
  AiFallbackMetadata,
  ConjugationResponse,
  DeclensionResponse,
  DialectMode,
  ExcerptAnalysisResponse,
  LemmatizationResponse,
  LexiconIndexItem,
  LookupEntry,
  LookupResponse,
  PartOfSpeech,
  QuantityMode,
} from './engine/types.ts';
import { declineDeterministic } from './engine/decliner.ts';
import { conjugateDeterministic } from './engine/conjugator.ts';
import { SAMPLE_EXCERPTS, analyzeExcerptDeterministic } from './engine/excerptAnalyzer.ts';
import { lemmatizeDeterministic } from './engine/lemmatizer.ts';
import { getAboutMetadata } from './engine/aboutMetadata.ts';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  type User,
} from './firebase.ts';
import {
  checkIsCuratorAdmin,
  logOrIncrementGapReport,
  stageAiLexiconCandidate,
} from './services/firestoreService.ts';
import { TopBar, type WorkspaceTab } from './components/TopBar.tsx';
import { Sidebar, type RecentLookup } from './components/Sidebar.tsx';
import { InputBar } from './components/InputBar.tsx';
import { FormInspector, type InspectedTarget } from './components/FormInspector.tsx';
import { DeclinerView } from './components/DeclinerView.tsx';
import { ConjugatorView } from './components/ConjugatorView.tsx';
import { AnalyzeView } from './components/AnalyzeView.tsx';
import { ApiPlaygroundView } from './components/ApiPlaygroundView.tsx';
import { AboutView } from './components/AboutView.tsx';
import { ReportsReviewView } from './components/ReportsReviewView.tsx';
import { ReportIssueModal, type ReportIssueContext } from './components/ReportIssueModal.tsx';
import { EditOverrideModal, type EditOverrideContext } from './components/EditOverrideModal.tsx';
import { GreekText, ProseWithGreek } from './components/GreekText.tsx';

const RECENT_STORAGE_KEY = 'grammatike_recent_lookups_v1';

function loadRecents(): RecentLookup[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 10)
      .map((item: { query?: string; mode?: string; partOfSpeech?: PartOfSpeech; label?: string }): RecentLookup => ({
        query: String(item.query ?? ''),
        mode: item.mode === 'analyze' ? 'analyze' : 'lookup',
        partOfSpeech:
          item.partOfSpeech ??
          (item.mode === 'conjugate' ? 'verb' : undefined),
        label: item.label,
      }))
      .filter((r) => r.query.length > 0);
  } catch {
    return [];
  }
}

function buildInitialLookup(): LookupResponse | null {
  const initialVerb = conjugateDeterministic('ὁράω', 'attic', 'macrons');
  if (!initialVerb) return null;
  return {
    schemaVersion: '1.2.0',
    operation: 'lookup',
    query: 'ὁράω',
    dialectMode: 'attic',
    quantityMode: 'macrons',
    entry: {
      kind: 'verbal',
      lemma: initialVerb.lemma,
      principalParts: initialVerb.principalParts,
      matrices: initialVerb.matrices,
      nonFinite: initialVerb.nonFinite,
      verbalAdjectives: initialVerb.verbalAdjectives,
    },
  };
}

function toDeclensionViewData(resp: LookupResponse, entry: Extract<LookupEntry, { kind: 'nominal' }>): DeclensionResponse {
  return {
    schemaVersion: resp.schemaVersion,
    operation: 'decline',
    query: resp.query,
    dialectMode: resp.dialectMode,
    quantityMode: resp.quantityMode,
    lemma: entry.lemma,
    tables: entry.tables,
    comparisonForms: entry.comparisonForms,
    aiMetadata: entry.aiMetadata,
  };
}

function toConjugationViewData(resp: LookupResponse, entry: Extract<LookupEntry, { kind: 'verbal' }>): ConjugationResponse {
  return {
    schemaVersion: resp.schemaVersion,
    operation: 'conjugate',
    query: resp.query,
    dialectMode: resp.dialectMode,
    quantityMode: resp.quantityMode,
    lemma: entry.lemma,
    principalParts: entry.principalParts,
    matrices: entry.matrices,
    nonFinite: entry.nonFinite,
    verbalAdjectives: entry.verbalAdjectives,
    aiMetadata: entry.aiMetadata,
  };
}

function formatPosLabel(pos: PartOfSpeech): string {
  switch (pos) {
    case 'adjective':
      return 'Adjective';
    case 'verb':
      return 'Verb';
    case 'pronoun':
      return 'Pronoun';
    case 'participle':
      return 'Participle';
    case 'indeclinable':
      return 'Indeclinable';
    default:
      return 'Noun';
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lookup');
  const [analyzeSubMode, setAnalyzeSubMode] = useState<'token' | 'excerpt'>('excerpt');

  // Shared reactive scholarly controls
  const [dialectMode, setDialectMode] = useState<DialectMode>('attic');
  const [quantityMode, setQuantityMode] = useState<QuantityMode>('macrons');
  const [showUncontracted, setShowUncontracted] = useState(true);
  const [showDual, setShowDual] = useState(true);
  const [showKoineInline, setShowKoineInline] = useState(true);
  const [allowAiFallback, setAllowAiFallback] = useState(false);
  const [outputView, setOutputView] = useState<'visual' | 'json'>('visual');

  // Per-tab queries & pre-populated authoritative scholarly defaults
  const [lookupQuery, setLookupQuery] = useState('ὁράω');
  const [tokenQuery, setTokenQuery] = useState('οἴδαμεν');
  const [excerptQuery, setExcerptQuery] = useState(SAMPLE_EXCERPTS[0].text);

  const [lookupData, setLookupData] = useState<LookupResponse | null>(() => buildInitialLookup());
  const [tokenData, setTokenData] = useState<LemmatizationResponse | null>(() =>
    lemmatizeDeterministic('οἴδαμεν', 'attic'),
  );
  const [excerptData, setExcerptData] = useState<ExcerptAnalysisResponse | null>(() =>
    analyzeExcerptDeterministic(SAMPLE_EXCERPTS[0].text, 'attic'),
  );
  const [aboutData, setAboutData] = useState(() => getAboutMetadata());

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stagingNotice, setStagingNotice] = useState<string | null>(null);
  const [inspected, setInspected] = useState<{ target: InspectedTarget; key: string } | null>(null);
  const [recentLookups, setRecentLookups] = useState<RecentLookup[]>(() => loadRecents());
  const [copiedJson, setCopiedJson] = useState(false);
  const [lexiconRefreshToken, setLexiconRefreshToken] = useState(0);

  // Firebase Auth & Curator/Admin State
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reportModalCtx, setReportModalCtx] = useState<ReportIssueContext | null>(null);
  const [overrideModalCtx, setOverrideModalCtx] = useState<EditOverrideContext | null>(null);

  const refreshAboutMetadata = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/about');
      if (res.ok) {
        const json = await res.json();
        setAboutData(json);
      }
    } catch {
      // Keep client-bundled fallback if offline
    }
  }, []);

  useEffect(() => {
    void refreshAboutMetadata();
  }, [refreshAboutMetadata]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        void checkIsCuratorAdmin(nextUser).then(setIsAdmin);
      } else {
        setIsAdmin(false);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const persistAiMetadataIfSignedIn = useCallback(
    async (
      operation: 'decline' | 'conjugate' | 'lemmatize',
      query: string,
      dMode: DialectMode,
      aiMetadata?: AiFallbackMetadata,
    ) => {
      if (!user || !user.emailVerified || !aiMetadata) return;
      const notices: string[] = [];
      try {
        if (aiMetadata.stagingCandidate) {
          const staged = await stageAiLexiconCandidate(user, aiMetadata.stagingCandidate);
          notices.push(
            staged.staged
              ? `Staged "${aiMetadata.stagingCandidate.headword}" for curator review`
              : `"${aiMetadata.stagingCandidate.headword}" already in staged lexicon`,
          );
        }
        if (aiMetadata.gapDiagnosis) {
          const logged = await logOrIncrementGapReport(user, {
            operation,
            query,
            dialectMode: dMode,
            diagnosis: aiMetadata.gapDiagnosis,
          });
          notices.push(
            logged.incremented
              ? 'Incremented existing gap report'
              : 'Logged engine gap report',
          );
        }
        if (notices.length > 0) {
          setStagingNotice(`${notices.join(' · ')} (see Reports tab).`);
        }
      } catch (err) {
        console.warn('Background Firestore staging skipped:', err);
      }
    },
    [user],
  );

  const recordRecent = useCallback((entry: RecentLookup) => {
    setRecentLookups((prev) => {
      const filtered = prev.filter((r) => !(r.mode === entry.mode && r.query === entry.query));
      const next = [entry, ...filtered].slice(0, 10);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
  }, []);

  // Koine mode auto-hides vowel quantities by default (user may still manually override afterward)
  const handleDialectChange = (nextDialect: DialectMode) => {
    setDialectMode(nextDialect);
    const nextQty: QuantityMode = nextDialect === 'koine' ? 'standard' : 'macrons';
    setQuantityMode(nextQty);
    setInspected(null);

    // Re-evaluate active views: use server API so SQLite glosses, homographs & Koine shifts refresh cleanly
    if (lookupData) {
      const currentEntry = lookupData.entry;
      void fetch('/api/v1/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lemma: currentEntry.lemma.headword,
          partOfSpeech: currentEntry.lemma.partOfSpeech,
          dialectMode: nextDialect,
          quantityMode: nextQty,
          allowAiFallback: false,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: LookupResponse | null) => {
          if (d) setLookupData(d);
        })
        .catch(() => {
          if (currentEntry.kind === 'verbal') {
            const refreshed = conjugateDeterministic(currentEntry.lemma.headword, nextDialect, nextQty);
            if (refreshed) {
              setLookupData({
                schemaVersion: '1.2.0',
                operation: 'lookup',
                query: currentEntry.lemma.headword,
                dialectMode: nextDialect,
                quantityMode: nextQty,
                entry: {
                  kind: 'verbal',
                  lemma: refreshed.lemma,
                  principalParts: refreshed.principalParts,
                  matrices: refreshed.matrices,
                  nonFinite: refreshed.nonFinite,
                  verbalAdjectives: refreshed.verbalAdjectives,
                },
              });
            }
          } else {
            const refreshed = declineDeterministic(currentEntry.lemma.headword, nextDialect, nextQty);
            if (refreshed) {
              setLookupData({
                schemaVersion: '1.2.0',
                operation: 'lookup',
                query: currentEntry.lemma.headword,
                dialectMode: nextDialect,
                quantityMode: nextQty,
                entry: {
                  kind: 'nominal',
                  lemma: refreshed.lemma,
                  tables: refreshed.tables,
                  comparisonForms: refreshed.comparisonForms,
                },
              });
            }
          }
        });
    }
    if (excerptData) {
      void fetch('/api/v1/analyze-excerpt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: excerptData.inputText, dialectMode: nextDialect, allowAiFallback: false }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setExcerptData(d);
        })
        .catch(() => setExcerptData(analyzeExcerptDeterministic(excerptData.inputText, nextDialect)));
    }
    if (tokenData) {
      void fetch('/api/v1/lemmatize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenData.query, dialectMode: nextDialect, allowAiFallback: false }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setTokenData(d);
        })
        .catch(() => setTokenData(lemmatizeDeterministic(tokenData.query, nextDialect)));
    }
  };

  // Unified Lookup API request
  const runLookup = useCallback(
    async (
      lemmaStr: string,
      dMode = dialectMode,
      qMode = quantityMode,
      forceAi = false,
      preferredPos?: PartOfSpeech,
    ) => {
      setLoading(true);
      setErrorMsg(null);
      setInspected(null);
      try {
        const res = await fetch('/api/v1/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lemma: lemmaStr,
            ...(preferredPos ? { partOfSpeech: preferredPos } : {}),
            dialectMode: dMode,
            quantityMode: qMode,
            allowAiFallback: forceAi || allowAiFallback,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Lookup request failed.');
        const lookupResp = data as LookupResponse;
        setLookupData(lookupResp);
        recordRecent({
          query: lookupResp.entry.lemma.headword,
          mode: 'lookup',
          partOfSpeech: lookupResp.entry.lemma.partOfSpeech,
        });
        if (lookupResp.entry.lemma.provenance === 'ai-assisted' && lookupResp.entry.aiMetadata) {
          const firestoreOp = lookupResp.entry.kind === 'verbal' ? 'conjugate' : 'decline';
          void persistAiMetadataIfSignedIn(firestoreOp, lemmaStr, dMode, lookupResp.entry.aiMetadata);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to look up lemma.');
      } finally {
        setLoading(false);
      }
    },
    [dialectMode, quantityMode, allowAiFallback, recordRecent, persistAiMetadataIfSignedIn],
  );

  const runLemmatize = useCallback(
    async (tokStr: string, dMode = dialectMode) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/v1/lemmatize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokStr, dialectMode: dMode, allowAiFallback }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Lemmatization failed.');
        setTokenData(data);
        recordRecent({ query: data.normalizedQuery || tokStr, mode: 'analyze' });
        if (data.aiMetadata) {
          void persistAiMetadataIfSignedIn('lemmatize', tokStr, dMode, data.aiMetadata);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to lemmatize token.');
      } finally {
        setLoading(false);
      }
    },
    [dialectMode, allowAiFallback, recordRecent, persistAiMetadataIfSignedIn],
  );

  const runExcerpt = useCallback(
    async (textStr: string, dMode = dialectMode) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/v1/analyze-excerpt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textStr, dialectMode: dMode, allowAiFallback }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Excerpt analysis failed.');
        setExcerptData(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze excerpt.');
      } finally {
        setLoading(false);
      }
    },
    [dialectMode, allowAiFallback],
  );

  const activeQuery =
    activeTab === 'lookup'
      ? lookupQuery
      : analyzeSubMode === 'excerpt'
        ? excerptQuery
        : tokenQuery;

  const setActiveQuery = (val: string) => {
    if (activeTab === 'lookup') setLookupQuery(val);
    else if (analyzeSubMode === 'excerpt') setExcerptQuery(val);
    else {
      setTokenQuery(val);
      // Auto-switch to excerpt mode if user pastes multi-word text into single-token box
      if (val.trim().includes(' ')) {
        setExcerptQuery(val);
        setAnalyzeSubMode('excerpt');
      }
    }
  };

  const handleSubmit = () => {
    const trimmed = activeQuery.trim();
    if (!trimmed) return;
    if (activeTab === 'lookup') {
      void runLookup(trimmed);
    } else if (activeTab === 'analyze') {
      if (analyzeSubMode === 'excerpt' || trimmed.includes(' ')) {
        setAnalyzeSubMode('excerpt');
        setExcerptQuery(trimmed);
        void runExcerpt(trimmed);
      } else {
        void runLemmatize(trimmed);
      }
    }
  };

  const handleSelectLexiconItem = (item: LexiconIndexItem) => {
    setErrorMsg(null);
    setOutputView('visual');
    setActiveTab('lookup');
    setLookupQuery(item.headword);
    void runLookup(item.headword, dialectMode, quantityMode, false, item.partOfSpeech);
  };

  const handleSelectSampleExcerpt = (text: string, sampleDialect: DialectMode) => {
    setActiveTab('analyze');
    setAnalyzeSubMode('excerpt');
    setExcerptQuery(text);
    setOutputView('visual');
    setDialectMode(sampleDialect);
    setQuantityMode(sampleDialect === 'koine' ? 'standard' : 'macrons');
    void runExcerpt(text, sampleDialect);
  };

  const handleJumpToLemma = (headword: string, pos: PartOfSpeech) => {
    setOutputView('visual');
    setActiveTab('lookup');
    setLookupQuery(headword);
    void runLookup(headword, dialectMode, quantityMode, false, pos);
  };

  const handleSelectRecent = (r: RecentLookup) => {
    setOutputView('visual');
    if (r.mode === 'lookup') {
      setActiveTab('lookup');
      setLookupQuery(r.query);
      void runLookup(r.query, dialectMode, quantityMode, false, r.partOfSpeech);
    } else {
      setActiveTab('analyze');
      setAnalyzeSubMode('token');
      setTokenQuery(r.query);
      void runLemmatize(r.query);
    }
  };

  const handleSwapHomograph = (homographIndex: number) => {
    if (!lookupData?.homographs?.[homographIndex]) return;
    const chosen = lookupData.homographs[homographIndex];
    const remaining = [
      lookupData.entry,
      ...lookupData.homographs.filter((_, idx) => idx !== homographIndex),
    ];
    setInspected(null);
    setLookupData({
      ...lookupData,
      entry: chosen,
      homographs: remaining,
    });
  };

  // Current active payload for JSON View & Export JSON button
  const activePayload =
    activeTab === 'lookup'
      ? lookupData
      : activeTab === 'analyze'
        ? analyzeSubMode === 'excerpt'
          ? excerptData
          : tokenData
        : activeTab === 'about'
          ? aboutData
          : null;

  const handleExportJson = () => {
    if (!activePayload) return;
    const blob = new Blob([JSON.stringify(activePayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grammatike-${activePayload.operation}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Reset inspector when switching tabs
  useEffect(() => {
    setInspected(null);
    setErrorMsg(null);
  }, [activeTab]);

  const activeHeadword = activeTab === 'lookup' ? lookupData?.entry.lemma.headword : undefined;
  const showInspector = outputView === 'visual' && activeTab === 'lookup';

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportJson={handleExportJson}
        canExport={Boolean(activePayload)}
      />

      <div className="flex-1 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto">
        <Sidebar
          dialectMode={dialectMode}
          quantityMode={quantityMode}
          activeHeadword={activeHeadword}
          recentLookups={recentLookups}
          refreshToken={lexiconRefreshToken}
          onSelectLexiconItem={handleSelectLexiconItem}
          onSelectSampleExcerpt={handleSelectSampleExcerpt}
          onSelectRecent={handleSelectRecent}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {activeTab !== 'api' && activeTab !== 'about' && activeTab !== 'reports' && (
            <InputBar
              activeTab={activeTab}
              analyzeSubMode={analyzeSubMode}
              query={activeQuery}
              onQueryChange={setActiveQuery}
              onSubmit={handleSubmit}
              loading={loading}
              dialectMode={dialectMode}
              onDialectChange={handleDialectChange}
              quantityMode={quantityMode}
              onQuantityChange={setQuantityMode}
              showUncontracted={showUncontracted}
              onToggleUncontracted={() => setShowUncontracted((v) => !v)}
              showDual={showDual}
              onToggleDual={() => setShowDual((v) => !v)}
              showKoineInline={showKoineInline}
              onToggleKoineInline={() => setShowKoineInline((v) => !v)}
              allowAiFallback={allowAiFallback}
              onToggleAiFallback={() => setAllowAiFallback((v) => !v)}
              outputView={outputView}
              onOutputViewChange={setOutputView}
            />
          )}

          {errorMsg && (
            <div className="mx-4 sm:mx-6 mt-4 flex items-start gap-2.5 p-3.5 rounded border border-irregular/30 bg-surface text-[13px] font-sans text-irregular">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {stagingNotice && (
            <div className="mx-4 sm:mx-6 mt-3 flex items-center justify-between gap-2.5 px-3.5 py-2 rounded border border-border-subtle bg-surface text-[12.5px] font-sans text-ink-muted">
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-koine shrink-0" />
                <ProseWithGreek text={stagingNotice} />
                <button
                  type="button"
                  onClick={() => {
                    setStagingNotice(null);
                    setActiveTab('reports');
                  }}
                  className="text-attic hover:underline font-medium cursor-pointer"
                >
                  Open Reports
                </button>
              </div>
              <button
                type="button"
                onClick={() => setStagingNotice(null)}
                className="p-0.5 text-ink-subtle hover:text-ink cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex-1 flex flex-col xl:flex-row min-w-0">
            <main className="flex-1 min-w-0 p-4 sm:p-6">
              {activeTab === 'api' ? (
                <ApiPlaygroundView />
              ) : activeTab === 'reports' ? (
                <ReportsReviewView
                  user={user}
                  isAdmin={isAdmin}
                  onSignIn={handleSignIn}
                  onSignOut={handleSignOut}
                  onOverridesChanged={() => {
                    setLexiconRefreshToken((v) => v + 1);
                    void refreshAboutMetadata();
                  }}
                />
              ) : activeTab === 'about' ? (
                <AboutView data={aboutData} onOpenApiPlayground={() => setActiveTab('api')} />
              ) : outputView === 'json' && activePayload ? (
                <section className="bg-surface border border-border-subtle rounded overflow-hidden">
                  <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex items-center justify-between text-[12px] font-sans">
                    <span className="text-[13px] font-semibold text-ink">
                      Schema-Validated JSON Output{' '}
                      <span className="font-mono text-[11.5px] font-normal text-ink-subtle">
                        · {activePayload.operation} · v{activePayload.schemaVersion}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(JSON.stringify(activePayload, null, 2));
                        setCopiedJson(true);
                        setTimeout(() => setCopiedJson(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {copiedJson ? <Check className="w-3.5 h-3.5 text-koine" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                    </button>
                  </div>
                  <pre className="p-4 text-[12px] font-mono text-ink overflow-auto max-h-[75vh] leading-relaxed bg-canvas/50">
                    {JSON.stringify(activePayload, null, 2)}
                  </pre>
                </section>
              ) : activeTab === 'lookup' && lookupData ? (
                <div className="space-y-4">
                  {lookupData.homographs && lookupData.homographs.length > 0 && (
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 bg-surface border border-border-subtle rounded text-[12.5px] font-sans">
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-ink-subtle shrink-0">
                        Also attested as:
                      </span>
                      {lookupData.homographs.map((alt, idx) => (
                        <button
                          key={`${alt.lemma.id}-${alt.lemma.partOfSpeech}-${idx}`}
                          type="button"
                          onClick={() => handleSwapHomograph(idx)}
                          className="inline-flex items-baseline gap-1.5 text-attic hover:underline underline-offset-4 cursor-pointer"
                        >
                          <GreekText text={alt.lemma.headword} className="text-[15px] font-medium" />
                          <span className="text-[11.5px] text-ink-muted">
                            ({formatPosLabel(alt.lemma.partOfSpeech)} · {alt.lemma.gloss.slice(0, 42)}{alt.lemma.gloss.length > 42 ? '…' : ''})
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {lookupData.entry.kind === 'verbal' ? (
                    <ConjugatorView
                      data={toConjugationViewData(lookupData, lookupData.entry)}
                      dialectMode={dialectMode}
                      quantityMode={quantityMode}
                      showUncontracted={showUncontracted}
                      showDual={showDual}
                      showKoineInline={showKoineInline}
                      selectedKey={inspected?.key}
                      isAdmin={isAdmin}
                      onInspect={(target, key) => setInspected({ target, key })}
                      onEditOverride={() => {
                        if (lookupData.entry.kind !== 'verbal') return;
                        setOverrideModalCtx({
                          lemma: lookupData.entry.lemma,
                          dialectMode,
                          principalParts: lookupData.entry.principalParts.map((pp) =>
                            pp.isDefective ? '—' : pp.form,
                          ),
                        });
                      }}
                      onRequestAiParadigm={() =>
                        void runLookup(
                          lookupData.entry.lemma.headword,
                          dialectMode,
                          quantityMode,
                          true,
                          lookupData.entry.lemma.partOfSpeech,
                        )
                      }
                    />
                  ) : (
                    <DeclinerView
                      data={toDeclensionViewData(lookupData, lookupData.entry)}
                      dialectMode={dialectMode}
                      quantityMode={quantityMode}
                      showUncontracted={showUncontracted}
                      showDual={showDual}
                      showKoineInline={showKoineInline}
                      selectedKey={inspected?.key}
                      isAdmin={isAdmin}
                      onInspect={(target, key) => setInspected({ target, key })}
                      onEditOverride={() =>
                        setOverrideModalCtx({ lemma: lookupData.entry.lemma, dialectMode })
                      }
                      onRequestAiParadigm={() =>
                        void runLookup(
                          lookupData.entry.lemma.headword,
                          dialectMode,
                          quantityMode,
                          true,
                          lookupData.entry.lemma.partOfSpeech,
                        )
                      }
                    />
                  )}
                </div>
              ) : activeTab === 'analyze' ? (
                <AnalyzeView
                  subMode={analyzeSubMode}
                  onSubModeChange={setAnalyzeSubMode}
                  tokenResult={tokenData}
                  excerptResult={excerptData}
                  onJumpToLemma={handleJumpToLemma}
                  onLoadSampleExcerpt={handleSelectSampleExcerpt}
                  onReportIssue={(ctx) =>
                    setReportModalCtx({
                      operation: ctx.operation,
                      query: ctx.query,
                      surfaceForm: ctx.surfaceForm,
                      dialectMode,
                      defaultSummary: ctx.defaultSummary,
                    })
                  }
                />
              ) : null}
            </main>

            {showInspector && (
              <FormInspector
                target={inspected?.target ?? null}
                dialectMode={dialectMode}
                onClose={() => setInspected(null)}
                onReportIssue={(surfaceForm, defaultSummary) =>
                  setReportModalCtx({
                    operation: lookupData?.entry.kind === 'verbal' ? 'conjugate' : 'decline',
                    query: activeHeadword || activeQuery,
                    surfaceForm,
                    dialectMode,
                    defaultSummary,
                  })
                }
              />
            )}
          </div>
        </div>
      </div>

      {reportModalCtx && (
        <ReportIssueModal
          key={`${reportModalCtx.operation}-${reportModalCtx.query}-${reportModalCtx.surfaceForm ?? ''}`}
          context={reportModalCtx}
          user={user}
          onSignIn={handleSignIn}
          onClose={() => setReportModalCtx(null)}
          onSubmitted={() => setStagingNotice('Issue report saved to the Reports queue.')}
        />
      )}

      {overrideModalCtx && (
        <EditOverrideModal
          key={`${overrideModalCtx.lemma.id}-${overrideModalCtx.dialectMode}`}
          context={overrideModalCtx}
          user={user}
          isAdmin={isAdmin}
          onSignIn={handleSignIn}
          onClose={() => setOverrideModalCtx(null)}
          onSaved={(savedHeadword, savedPos) => {
            setStagingNotice(`Saved curator override for "${savedHeadword}" — active across workbench and API.`);
            setLexiconRefreshToken((v) => v + 1);
            void refreshAboutMetadata();
            void runLookup(savedHeadword, dialectMode, quantityMode, false, savedPos);
          }}
        />
      )}
    </div>
  );
}
