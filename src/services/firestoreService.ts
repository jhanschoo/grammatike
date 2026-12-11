/**
 * Firestore service for Grammatikē staged_lexicon and engine_reports collections.
 * Enforces compact lexical staging (no pre-expanded paradigm bloat), deduplicated
 * AI gap reports, human scholar issue flagging, curator review actions, and
 * one-click AI Studio prompt export.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  type User,
} from '../firebase.ts';
import type {
  AiGapDiagnosis,
  DialectMode,
  EngineGapCategory,
  PartOfSpeech,
  ProvenanceSource,
  StagedLexiconCandidate,
} from '../engine/types.ts';
import { stripDiacritics, toCombiningVowelLengths } from '../engine/greekUnicode.ts';

export interface StagedLexiconDoc {
  id: string;
  headword: string;
  normalizedKey: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  inflectionClass: string;
  dialectMode: DialectMode;
  genitive?: string;
  gender?: string;
  principalParts?: string[];
  notes: string;
  provenance: ProvenanceSource;
  status: 'pending-review' | 'approved' | 'rejected';
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  reviewedByUid?: string;
  reviewNotes?: string;
}

export interface EngineReportDoc {
  id: string;
  category: EngineGapCategory;
  source: 'ai-gap' | 'user-flag';
  operation: 'decline' | 'conjugate' | 'lemmatize' | 'analyze-excerpt' | 'general';
  query: string;
  surfaceForm?: string;
  summary: string;
  suggestedCodeChange: string;
  dialectMode: DialectMode;
  status: 'open' | 'resolved' | 'wont-fix';
  occurrenceCount: number;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  resolutionNote?: string;
}

/** Deterministic ASCII-safe Firestore doc ID (strictly ^[a-zA-Z0-9_-]{1,128}$). */
export function makeAsciiDocKey(prefix: string, greekOrText: string): string {
  const bare = stripDiacritics(greekOrText);
  const translitMap: Record<string, string> = {
    α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'h', θ: 'th',
    ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
    ρ: 'r', σ: 's', τ: 't', υ: 'u', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'w',
  };
  let ascii = '';
  for (const ch of bare) {
    if (translitMap[ch]) ascii += translitMap[ch];
    else if (/[a-z0-9]/.test(ch)) ascii += ch;
    else if (/\s/.test(ch) && !ascii.endsWith('_')) ascii += '_';
  }
  // Short deterministic hash suffix to prevent transliteration collisions
  let hash = 2166136261;
  for (let i = 0; i < bare.length; i++) {
    hash ^= bare.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hashHex = (hash >>> 0).toString(16).slice(0, 8);
  const slug = (ascii.replace(/^_+|_+$/g, '').slice(0, 48) || 'item');
  return `${prefix}_${slug}_${hashHex}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

/** Check whether the signed-in user has curator/admin privileges (bootstrapped email or /admins/{uid}). */
export async function checkIsCuratorAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

/**
 * Stage a compact AI-discovered lexical candidate in `staged_lexicon`.
 * Never overwrites an already approved entry; keeps status `pending-review` and provenance `ai-assisted`.
 */
export async function stageAiLexiconCandidate(
  user: User,
  candidate: StagedLexiconCandidate,
): Promise<{ staged: boolean; entryId: string; skippedReason?: string }> {
  if (!user.emailVerified) {
    return { staged: false, entryId: '', skippedReason: 'Email verification required.' };
  }
  const normalizedKey = makeAsciiDocKey(candidate.partOfSpeech, candidate.headword);
  const entryId = `${normalizedKey}_${candidate.dialectMode}`;
  const ref = doc(db, 'staged_lexicon', entryId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const data = existing.data();
      if (data.status === 'approved' || data.status === 'pending-review') {
        return { staged: false, entryId, skippedReason: `Already staged (${data.status}).` };
      }
    }

    const payload: Record<string, unknown> = {
      headword: toCombiningVowelLengths(candidate.headword).slice(0, 120),
      normalizedKey,
      partOfSpeech: candidate.partOfSpeech,
      gloss: toCombiningVowelLengths(candidate.gloss || 'unlisted lemma').slice(0, 300),
      inflectionClass: toCombiningVowelLengths(candidate.inflectionClass || 'unclassified').slice(0, 160),
      dialectMode: candidate.dialectMode,
      notes: toCombiningVowelLengths(candidate.notes || '').slice(0, 1200),
      provenance: 'ai-assisted',
      status: 'pending-review',
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (candidate.genitive) payload.genitive = toCombiningVowelLengths(candidate.genitive).slice(0, 120);
    if (candidate.gender) payload.gender = candidate.gender.slice(0, 40);
    if (Array.isArray(candidate.principalParts) && candidate.principalParts.length > 0) {
      payload.principalParts = candidate.principalParts.slice(0, 6).map((p) => toCombiningVowelLengths(p).slice(0, 80));
    }

    await setDoc(ref, payload);
    return { staged: true, entryId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staged_lexicon/${entryId}`);
  }
}

/**
 * Deduplicated AI gap report logger: creates an `open` report or increments `occurrenceCount` if already logged.
 */
export async function logOrIncrementGapReport(
  user: User,
  input: {
    operation: EngineReportDoc['operation'];
    query: string;
    dialectMode: DialectMode;
    diagnosis: AiGapDiagnosis;
    surfaceForm?: string;
  },
): Promise<{ reportId: string; incremented: boolean }> {
  const reportId = makeAsciiDocKey(`gap_${input.diagnosis.category.slice(0, 12)}`, `${input.operation}_${input.query}_${user.uid.slice(0, 6)}`);
  const ref = doc(db, 'engine_reports', reportId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const data = existing.data();
      if (data.status === 'open' && typeof data.occurrenceCount === 'number' && data.occurrenceCount < 10000) {
        await updateDoc(ref, {
          occurrenceCount: data.occurrenceCount + 1,
          updatedAt: serverTimestamp(),
        });
        return { reportId, incremented: true };
      }
      return { reportId, incremented: false };
    }

    const payload: Record<string, unknown> = {
      category: input.diagnosis.category,
      source: 'ai-gap',
      operation: input.operation,
      query: toCombiningVowelLengths(input.query).slice(0, 400),
      summary: toCombiningVowelLengths(input.diagnosis.summary).slice(0, 1200),
      suggestedCodeChange: toCombiningVowelLengths(input.diagnosis.suggestedCodeChange).slice(0, 1600),
      dialectMode: input.dialectMode,
      status: 'open',
      occurrenceCount: 1,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.surfaceForm) {
      payload.surfaceForm = toCombiningVowelLengths(input.surfaceForm).slice(0, 160);
    }

    await setDoc(ref, payload);
    return { reportId, incremented: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `engine_reports/${reportId}`);
  }
}

/** Submit a scholar-authored issue report (from a paradigm cell, principal part, excerpt, or Reports tab). */
export async function submitUserIssueReport(
  user: User,
  input: {
    category: EngineGapCategory;
    operation: EngineReportDoc['operation'];
    query: string;
    surfaceForm?: string;
    summary: string;
    suggestedCodeChange: string;
    dialectMode: DialectMode;
  },
): Promise<string> {
  const reportId = makeAsciiDocKey(`usr_${Date.now().toString(36)}`, `${input.operation}_${input.query}`);
  const ref = doc(db, 'engine_reports', reportId);
  try {
    const payload: Record<string, unknown> = {
      category: input.category,
      source: 'user-flag',
      operation: input.operation,
      query: toCombiningVowelLengths(input.query.trim()).slice(0, 400),
      summary: toCombiningVowelLengths(input.summary.trim()).slice(0, 1200),
      suggestedCodeChange: toCombiningVowelLengths(input.suggestedCodeChange.trim()).slice(0, 1600),
      dialectMode: input.dialectMode,
      status: 'open',
      occurrenceCount: 1,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.surfaceForm?.trim()) {
      payload.surfaceForm = toCombiningVowelLengths(input.surfaceForm.trim()).slice(0, 160);
    }
    await setDoc(ref, payload);
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `engine_reports/${reportId}`);
  }
}

/** List staged lexicon entries respecting Firestore security rules (admins see all; users see approved + own). */
export async function listStagedLexicon(user: User, isAdmin: boolean): Promise<StagedLexiconDoc[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'staged_lexicon'), orderBy('updatedAt', 'desc')));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StagedLexiconDoc, 'id'>) }));
    }

    const [ownSnap, approvedSnap] = await Promise.all([
      getDocs(query(collection(db, 'staged_lexicon'), where('createdByUid', '==', user.uid))),
      getDocs(query(collection(db, 'staged_lexicon'), where('status', '==', 'approved'))),
    ]);

    const merged = new Map<string, StagedLexiconDoc>();
    for (const d of [...ownSnap.docs, ...approvedSnap.docs]) {
      merged.set(d.id, { id: d.id, ...(d.data() as Omit<StagedLexiconDoc, 'id'>) });
    }
    return [...merged.values()].sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staged_lexicon');
  }
}

export interface LexiconOverrideDoc {
  id: string;
  headword: string;
  bareHeadword: string;
  normalizedKey: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  glossKoine?: string;
  inflectionClass: string;
  dialectMode: DialectMode;
  genitive?: string;
  gender?: string;
  principalParts?: string[];
  notes: string;
  updatedAt?: Timestamp;
}

async function notifyServerOverridesRefresh(): Promise<void> {
  try {
    await fetch('/api/v1/overrides/refresh', { method: 'POST' });
  } catch {
    // Server cache will still pick up overrides on next TTL cycle
  }
}

/** Save or update a PII-free public curator override in `lexicon_overrides` (admin-only per firestore.rules). */
export async function upsertLexiconOverride(input: {
  headword: string;
  partOfSpeech: PartOfSpeech;
  gloss: string;
  glossKoine?: string;
  inflectionClass: string;
  dialectMode: DialectMode;
  genitive?: string;
  gender?: string;
  principalParts?: string[];
  notes?: string;
}): Promise<string> {
  const cleanHead = toCombiningVowelLengths(input.headword.trim()).slice(0, 120);
  const bareHeadword = stripDiacritics(cleanHead).slice(0, 120);
  const normalizedKey = makeAsciiDocKey(input.partOfSpeech, cleanHead);
  const entryId = `${normalizedKey}_${input.dialectMode}`;
  const ref = doc(db, 'lexicon_overrides', entryId);

  const payload: Record<string, unknown> = {
    headword: cleanHead,
    bareHeadword,
    normalizedKey,
    partOfSpeech: input.partOfSpeech,
    gloss: toCombiningVowelLengths(input.gloss.trim()).slice(0, 300),
    inflectionClass: toCombiningVowelLengths(input.inflectionClass.trim() || 'Curated override').slice(0, 160),
    dialectMode: input.dialectMode,
    notes: toCombiningVowelLengths((input.notes || '').trim()).slice(0, 1200),
    updatedAt: serverTimestamp(),
  };
  if (input.glossKoine?.trim()) {
    payload.glossKoine = toCombiningVowelLengths(input.glossKoine.trim()).slice(0, 300);
  }
  if (input.genitive?.trim()) {
    payload.genitive = toCombiningVowelLengths(input.genitive.trim()).slice(0, 120);
  }
  if (input.gender?.trim()) {
    payload.gender = input.gender.trim().slice(0, 40);
  }
  if (Array.isArray(input.principalParts) && input.principalParts.length > 0) {
    const cleanedPps = input.principalParts
      .map((p) => toCombiningVowelLengths(p.trim()).slice(0, 80))
      .filter(Boolean)
      .slice(0, 6);
    if (cleanedPps.length > 0) {
      payload.principalParts = cleanedPps;
    }
  }

  try {
    await setDoc(ref, payload);
    void notifyServerOverridesRefresh();
    return entryId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `lexicon_overrides/${entryId}`);
  }
}

/** List public curator overrides (ordered by updatedAt desc). */
export async function listLexiconOverrides(): Promise<LexiconOverrideDoc[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'lexicon_overrides'), where('dialectMode', 'in', ['attic', 'koine'])),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LexiconOverrideDoc, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'lexicon_overrides');
  }
}

/** Delete a curator override (admin-only). */
export async function deleteLexiconOverride(entryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lexicon_overrides', entryId));
    void notifyServerOverridesRefresh();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `lexicon_overrides/${entryId}`);
  }
}

/** Curator approval or rejection of a staged lexicon entry (mirrors approved entries into PII-free `lexicon_overrides`). */
export async function reviewStagedEntry(
  curator: User,
  entryId: string,
  status: 'approved' | 'rejected' | 'pending-review',
  reviewNotes: string,
): Promise<void> {
  const ref = doc(db, 'staged_lexicon', entryId);
  try {
    const snap = await getDoc(ref);
    await updateDoc(ref, {
      status,
      provenance: status === 'approved' ? 'curated-lexicon' : 'ai-assisted',
      reviewedByUid: curator.uid,
      reviewNotes: toCombiningVowelLengths(reviewNotes.trim()).slice(0, 800),
      updatedAt: serverTimestamp(),
    });

    if (status === 'approved' && snap.exists()) {
      const d = snap.data() as Omit<StagedLexiconDoc, 'id'>;
      await upsertLexiconOverride({
        headword: d.headword,
        partOfSpeech: d.partOfSpeech,
        gloss: d.gloss,
        inflectionClass: d.inflectionClass,
        dialectMode: d.dialectMode,
        genitive: d.genitive,
        gender: d.gender,
        principalParts: d.principalParts,
        notes: [d.notes, reviewNotes.trim()].filter(Boolean).join(' · '),
      });
    } else if (status === 'rejected') {
      try {
        await deleteDoc(doc(db, 'lexicon_overrides', entryId));
        void notifyServerOverridesRefresh();
      } catch {
        // Override may not have existed
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staged_lexicon/${entryId}`);
  }
}

/** Delete a staged lexicon entry (admin or creator while pending). */
export async function deleteStagedEntry(entryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staged_lexicon', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staged_lexicon/${entryId}`);
  }
}

/** List engine improvement reports (admins see all; users see their own). */
export async function listEngineReports(user: User, isAdmin: boolean): Promise<EngineReportDoc[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'engine_reports'), orderBy('updatedAt', 'desc'))
      : query(collection(db, 'engine_reports'), where('createdByUid', '==', user.uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EngineReportDoc, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'engine_reports');
  }
}

/** Curator triage/resolution of an engine report. */
export async function updateReportStatus(
  reportId: string,
  status: 'open' | 'resolved' | 'wont-fix',
  resolutionNote: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'engine_reports', reportId), {
      status,
      resolutionNote: toCombiningVowelLengths(resolutionNote.trim()).slice(0, 800),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `engine_reports/${reportId}`);
  }
}

/** Delete an engine report (admin or owner while open). */
export async function deleteEngineReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'engine_reports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `engine_reports/${reportId}`);
  }
}

/** Build a clean, ready-to-paste Markdown prompt for AI Studio summarizing open engine reports & approved staged lexicon entries. */
export function buildAiStudioPromptExport(
  reports: EngineReportDoc[],
  stagedEntries: StagedLexiconDoc[],
): string {
  const openReports = reports.filter((r) => r.status === 'open');
  const approvedStaged = stagedEntries.filter((s) => s.status === 'approved');

  const lines: string[] = [
    '# Grammatikē Engine Improvement Batch (Exported for AI Studio)',
    '',
    'Please implement the following deterministic morphological improvements and curated lexicon additions in the Grammatikē codebase while preserving combining-diacritic vowel-length encoding (`U+0304`/`U+0306`, never precomposed `ᾱ/ᾰ/ῑ/ῐ/ῡ/ῠ`).',
    '',
  ];

  if (openReports.length > 0) {
    lines.push(`## Open Engine Reports (${openReports.length})`);
    lines.push('');
    openReports.forEach((r, idx) => {
      lines.push(`### ${idx + 1}. [${r.category}] ${r.query}${r.surfaceForm ? ` — form: ${r.surfaceForm}` : ''} (${r.operation}, ${r.dialectMode}, seen ×${r.occurrenceCount})`);
      lines.push(`- **Source**: ${r.source === 'user-flag' ? 'Scholar correction flag' : 'AI fallback gap diagnosis'}`);
      lines.push(`- **Issue**: ${r.summary}`);
      if (r.suggestedCodeChange) {
        lines.push(`- **Suggested engine change**: ${r.suggestedCodeChange}`);
      }
      lines.push('');
    });
  }

  if (approvedStaged.length > 0) {
    lines.push(`## Approved Staged Lexicon Entries to Promote into Code (${approvedStaged.length})`);
    lines.push('');
    for (const s of approvedStaged) {
      const details = [
        s.partOfSpeech,
        s.inflectionClass,
        s.genitive ? `gen. ${s.genitive}` : null,
        s.gender ? `(${s.gender})` : null,
        s.principalParts?.length ? `PPs: ${s.principalParts.join(', ')}` : null,
      ].filter(Boolean).join(' · ');
      lines.push(`- **${s.headword}** — "${s.gloss}" [${details}]${s.notes ? ` — Note: ${s.notes}` : ''}`);
    }
    lines.push('');
  }

  if (openReports.length === 0 && approvedStaged.length === 0) {
    lines.push('_No open engine reports or approved staged lexicon entries selected._');
  }

  return lines.join('\n');
}
