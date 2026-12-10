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
