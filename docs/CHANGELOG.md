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
