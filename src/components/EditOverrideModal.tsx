/**
 * Curator Override & Promotion Modal.
 * Allows signed-in curators (admins) to promote an open-corpus or gloss-only entry
 * or refine any nominal/verbal lemma directly into Firestore `lexicon_overrides`,
 * immediately refreshing the Express server override cache.
 */

import { useState } from 'react';
import { LogIn, Save, X } from 'lucide-react';
import type { DialectMode, LemmaRecord, PartOfSpeech } from '../engine/types.ts';
import type { User } from '../firebase.ts';
import { upsertLexiconOverride } from '../services/firestoreService.ts';
import { GreekText } from './GreekText.tsx';

export interface EditOverrideContext {
  lemma: LemmaRecord;
  dialectMode: DialectMode;
  principalParts?: string[];
}

interface EditOverrideModalProps {
  context: EditOverrideContext;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onSaved: (headword: string, pos: PartOfSpeech) => void;
}

export function EditOverrideModal({
  context,
  user,
  isAdmin,
  onSignIn,
  onClose,
  onSaved,
}: EditOverrideModalProps) {
  const { lemma } = context;

  const [headword, setHeadword] = useState(lemma.headword);
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>(lemma.partOfSpeech);
  const [dialectMode, setDialectMode] = useState<DialectMode>(context.dialectMode);
  const [gloss, setGloss] = useState(lemma.gloss);
  const [glossKoine, setGlossKoine] = useState('');
  const [inflectionClass, setInflectionClass] = useState(lemma.inflectionClass);
  const [genitive, setGenitive] = useState(lemma.genitive ?? '');
  const [gender, setGender] = useState(lemma.gender ?? '');
  const [principalPartsText, setPrincipalPartsText] = useState(
    context.principalParts ? context.principalParts.join(', ') : '',
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    if (!headword.trim() || !gloss.trim() || !inflectionClass.trim()) {
      setError('Headword, English gloss, and inflection class are required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const parsedParts =
        partOfSpeech === 'verb' && principalPartsText.trim()
          ? principalPartsText
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean)
              .slice(0, 6)
          : undefined;

      await upsertLexiconOverride({
        headword: headword.trim(),
        partOfSpeech,
        gloss: gloss.trim(),
        glossKoine: glossKoine.trim() || undefined,
        inflectionClass: inflectionClass.trim(),
        dialectMode,
        genitive: partOfSpeech !== 'verb' && genitive.trim() ? genitive.trim() : undefined,
        gender: partOfSpeech !== 'verb' && gender.trim() ? gender.trim() : undefined,
        principalParts: parsedParts,
        notes: notes.trim(),
      });

      onSaved(headword.trim(), partOfSpeech);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save curator override.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit or promote curator override"
    >
      <div className="bg-surface border border-border-strong rounded shadow-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-3.5 bg-surface-muted/70 border-b border-border-subtle flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-[20px] font-semibold text-ink leading-tight">
              Promote / Edit Curator Override
            </h2>
            <p className="text-[12px] font-sans text-ink-muted mt-0.5">
              Saves a PII-free override in <code className="font-mono text-[11.5px] text-attic">lexicon_overrides</code> that takes precedence over the SQLite open-corpus base.
            </p>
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

        <div className="p-5 font-sans text-[13px] space-y-4">
          {!user ? (
            <div className="space-y-3">
              <p className="text-ink-muted leading-relaxed">
                Sign in with a verified curator Google account to promote or edit lexical overrides for{' '}
                <GreekText text={lemma.headword} className="text-[17px] text-ink font-medium" />.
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
          ) : !isAdmin ? (
            <div className="space-y-2 text-ink-muted leading-relaxed">
              <p>
                Signed in as <strong className="text-ink">{user.email}</strong>. Curator admin privileges are required to write directly to <code className="font-mono text-[12px]">lexicon_overrides</code>.
              </p>
              <p>
                You can still suggest corrections via the <strong className="text-ink">Report issue</strong> button in the Form Inspector or Reports tab.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {error && (
                <div className="p-2.5 rounded border border-irregular/30 bg-canvas text-[12.5px] text-irregular">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Headword
                  </span>
                  <input
                    type="text"
                    value={headword}
                    onChange={(e) => setHeadword(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink font-serif text-[17px]"
                    required
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Part of Speech
                  </span>
                  <select
                    value={partOfSpeech}
                    onChange={(e) => setPartOfSpeech(e.target.value as PartOfSpeech)}
                    className="w-full px-2.5 py-2 rounded border border-border-subtle bg-canvas text-ink"
                  >
                    <option value="noun">Noun</option>
                    <option value="adjective">Adjective</option>
                    <option value="pronoun">Pronoun</option>
                    <option value="verb">Verb</option>
                    <option value="indeclinable">Indeclinable</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Dialect Scope
                  </span>
                  <select
                    value={dialectMode}
                    onChange={(e) => setDialectMode(e.target.value as DialectMode)}
                    className="w-full px-2.5 py-2 rounded border border-border-subtle bg-canvas text-ink"
                  >
                    <option value="attic">Classical Attic</option>
                    <option value="koine">Broad Koine</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    English Gloss (Primary)
                  </span>
                  <input
                    type="text"
                    value={gloss}
                    onChange={(e) => setGloss(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                    required
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Koine / NT Gloss (Optional)
                  </span>
                  <input
                    type="text"
                    value={glossKoine}
                    onChange={(e) => setGlossKoine(e.target.value)}
                    placeholder="Optional Hellenistic gloss"
                    className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Inflection Class
                </span>
                <input
                  type="text"
                  value={inflectionClass}
                  onChange={(e) => setInflectionClass(e.target.value)}
                  placeholder="e.g., 1st Declension (-η, -ης) or Thematic -ω verb"
                  className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                  required
                />
              </label>

              {partOfSpeech !== 'verb' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Genitive Singular
                    </span>
                    <input
                      type="text"
                      value={genitive}
                      onChange={(e) => setGenitive(e.target.value)}
                      placeholder="e.g., δημοκρατίας, -εως"
                      className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink font-serif text-[16px]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Gender
                    </span>
                    <input
                      type="text"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      placeholder="e.g., feminine, masculine, neuter"
                      className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                    />
                  </label>
                </div>
              ) : (
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Principal Parts (comma-separated, up to 6; use — for defective slots)
                  </span>
                  <input
                    type="text"
                    value={principalPartsText}
                    onChange={(e) => setPrincipalPartsText(e.target.value)}
                    placeholder="βαπτίζω, βαπτίσω, ἐβάπτισα, βεβάπτικα, βεβάπτισμαι, ἐβαπτίσθην"
                    className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink font-serif text-[16px]"
                  />
                </label>
              )}

              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Philological Notes / Citations
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Optional LSJ, Smyth, or Veitch reference note…"
                  className="w-full px-2.5 py-1.5 rounded border border-border-subtle bg-canvas text-ink"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded border border-border-subtle text-ink-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-attic hover:bg-attic-hover text-white font-medium disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving…' : 'Save Curator Override'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
