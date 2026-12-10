## 2026-12-11 — Consent gate and audit log

**What changed**

- Versioned consent copy (`src/lib/consent-text.ts`), analysis and research opt-ins kept separate.
  Consumer consent screen under `/consumer/consent` with grant and withdrawal; evidence records
  version, IP, and user agent.
- Database guard: inserting a study now requires an active `ANALYSIS` consent for the same org and
  patient. Withdrawal blocks new studies; existing rows stay readable.
- Audit writer plus append-only DB trigger (UPDATE, DELETE, and TRUNCATE all rejected). Login events
  are written from the Better Auth session hook; consent grant/withdraw events from the action.
- Audit rows no longer have foreign keys, so deleting an org or user cannot alter history.
- Tests: 23 total, including audit immutability, metadata contains no email/phone shapes, and the
  consent guard rejects withdrawn or mismatched consent.

**Why**

- T-004 and T-005. Both are safety invariants that must live in the database, not only in actions.

**Still risky**

- The typed `409 consent_missing` response arrives with the first study-creation endpoint.
- Only login and consent events are written so far; study/report/export/delete/role/API-key events
  land with those features.
- Study consent matching allows a consent with no `patientId` (consumer consent) to cover any
  patient in the same org. Tighten once consumer uploads bind a patient row.

## 2026-12-11 — Auth, sessions, and route guards

**What changed**

- Better Auth email OTP wired end to end: auth route handler, two-step sign-in screen, seeded
  synthetic users, 8-hour database sessions.
- Org and role resolution (`getAuthContext`) plus `requireRoute` guards for `/clinic`, `/lab`,
  `/review`, `/consumer`, `/admin`. Wrong role returns 404, not 403.
- OTP endpoints rate-limited (5 attempts per minute per client).
- Tests: route access per role × route, plus a live smoke test of send OTP → verify → guarded page.

**Why**

- T-003. Route access is separate from the action matrix because a consumer may read their own
  study without being allowed into the clinic workspace.

**Still risky**

- Invitations are not built; adding staff needs a manual DB insert or a seed until an email provider
  is chosen.
- No API routes exist yet, so the API-side policy helper is unexercised.
- OTP delivery is still the dev console. Production throws instead of silently failing.
- Multi-org users resolve to their oldest membership until an org switcher exists.

## 2026-12-11 — Phase 4 foundation

**What changed**

- Repository, strict TypeScript, ESLint/Prettier, Vitest, Tailwind v4 tokens, app shell, CI.
- Prisma schema with org scoping, review decisions, audit rows; initial migration.
- Row-level security on every PHI table, enforced through `app.current_org`; the app role is
  non-superuser so RLS is not bypassed.
- Synthetic seed: two organisations, one patient/consent/study each.
- Policy, consent, wording, and tenancy tests (18 tests).

**Why**

- T-000, T-001 (shell), and T-002. Tenancy and wording are the two failure modes that are expensive
  to retrofit, so they landed with the schema rather than after it.

**Still risky**

- Triage thresholds are not encoded yet; they are placeholders pending clinician sign-off.
- Auth screens and route guards (T-003) are not built. The shell is public and static.
- `withOrg` transactions are the only enforcement at runtime; any new query path that uses the base
  Prisma client will silently see zero rows. That is deliberate (fail closed) but needs review.
- No object storage or queue yet; no OCR or waveform analysis.
