# Grammatikē Firestore Security Specification (Phase 0)

## 1. Roles & Authentication Invariants
- **Verified User (`isVerifiedUser`)**: `request.auth != null && request.auth.token.email_verified == true`. Unauthenticated and unverified-email requests are denied on all collections.
- **Curator / Admin (`isAdmin`)**: `isVerifiedUser()` AND (`request.auth.token.email == 'jhanschoo@gmail.com'` OR `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`).
- **Default Deny**: Catch-all `match /{document=**} { allow read, write: if false; }`.

## 2. Collection Data Invariants
1. **`staged_lexicon/{entryId}`**
   - Document ID: `^[a-zA-Z0-9_-]{1,128}$`.
   - Purpose: Compact lexical candidates discovered via AI fallback (headword, inflectionClass, genitive/principalParts, gloss, notes — never bloated paradigm matrices).
   - Creation invariant: Non-admin creators MUST set `status == 'pending-review'`, `provenance == 'ai-assisted'`, `createdByUid == request.auth.uid`, `createdAt == request.time`, `updatedAt == request.time`, and MUST NOT include `reviewedByUid` or `reviewNotes`.
   - Read invariant: Admins can read all entries. Verified non-admins can read ONLY `approved` entries or entries where `resource.data.createdByUid == request.auth.uid`.
   - Update invariant:
     - Non-admin creators may edit only `['gloss', 'inflectionClass', 'genitive', 'gender', 'principalParts', 'notes', 'updatedAt']` while `resource.data.status == 'pending-review'`.
     - Only admins may approve/reject (`status in ['pending-review', 'approved', 'rejected']`), set `reviewedByUid == request.auth.uid`, `reviewNotes`, or upgrade `provenance` to `'curated-lexicon'`.
   - Immutable fields: `createdByUid`, `createdAt`, `normalizedKey`, `headword`, `partOfSpeech`, `dialectMode`.
   - Deletion: Admin, or creator while still `'pending-review'`.

2. **`engine_reports/{reportId}`**
   - Document ID: `^[a-zA-Z0-9_-]{1,128}$`.
   - Purpose: Deduplicated AI morphological gap diagnoses and scholar-submitted correction flags exportable as AI Studio improvement prompts.
   - Creation invariant: Verified users must set `createdByUid == request.auth.uid`, `status == 'open'`, `occurrenceCount == 1`, `createdAt == request.time`, `updatedAt == request.time`, `category in ['missing-lexicon-entry', 'missing-regular-pattern', 'missing-sandhi-or-crasis', 'koine-variant-gap', 'user-correction']`, `source in ['ai-gap', 'user-flag']`.
   - Read invariant: Admins can read all reports; verified non-admins can read ONLY their own reports (`resource.data.createdByUid == request.auth.uid`).
   - Update invariant:
     - Creator may increment `occurrenceCount` by strictly `+1` (up to `10000`) and refresh `updatedAt == request.time` ONLY while `resource.data.status == 'open'` (`affectedKeys().hasOnly(['occurrenceCount', 'updatedAt'])`).
     - Only admins may transition `status` (`'open'`, `'resolved'`, `'wont-fix'`) and write `resolutionNote`.
   - Terminal lock: Non-admins cannot mutate or delete `'resolved'` or `'wont-fix'` reports.

3. **`admins/{uid}`**
   - Strictly admin-managed curator allowlist; non-admins can only read their own document (`request.auth.uid == uid`) to check curator status.

## 3. Dirty Dozen Attack Payloads (Red Team Verification Targets)
1. **Unauthenticated read/write** to `staged_lexicon` or `engine_reports` -> DENIED.
2. **Unverified email token** (`email_verified == false`) attempting create/list -> DENIED.
3. **Self-approval privilege escalation**: Regular user creating `staged_lexicon` with `status: 'approved'` or `provenance: 'curated-lexicon'` -> DENIED.
4. **UID spoofing**: User A creating a report or staged entry with `createdByUid: 'user-B'` -> DENIED.
5. **Cross-user listing/reading**: User A listing User B's `engine_reports` or `pending-review` `staged_lexicon` entries -> DENIED.
6. **Admin privilege injection**: Non-admin writing to `admins/{ownUid}` -> DENIED.
7. **Timestamp backdating**: Client submitting past/future `createdAt` or `updatedAt != request.time` -> DENIED.
8. **Immutability bypass**: Attempting to alter `createdByUid` or `createdAt` during an update -> DENIED.
9. **Counter stuffing**: Creator updating `occurrenceCount` from `1` to `9999` in one write -> DENIED (must equal `resource.data.occurrenceCount + 1`).
10. **Extra/unexpected payload fields**: Adding `isAdmin: true` or huge unbounded text (> 2000 chars) -> DENIED via `.keys().hasOnly(...)` and `.size()` caps.
11. **Terminal-state tampering**: Non-admin editing/deleting an `'approved'` lexicon entry or `'resolved'` report -> DENIED.
12. **Invalid document ID injection**: Path-like or overlong doc IDs failing `^[a-zA-Z0-9_-]{1,128}$` -> DENIED.
