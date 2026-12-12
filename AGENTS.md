# AGENTS.md

Instructions for any AI coding agent working in this repository. Read this before touching code.

Project: **AI-assisted ECG analysis platform for India** (labs, clinics, consumers). Clinical decision support with mandatory human review — never autonomous diagnosis.

Current state: **planning complete, no application code.** Phase 4 has not started. See `docs/ROADMAP.md`.

---

## 1. Read order

1. `docs/PRD.md` — what we are building and what we are not.
2. `docs/COMPLIANCE.md` — the rules that cannot be broken.
3. `docs/ARCHITECTURE.md` — stack, data model, pipelines.
4. `docs/REPORT_SPEC.md` — the report contract and copy rules.
5. `docs/TASKS.md` — current backlog and acceptance criteria.
6. `docs/DECISIONS.md` — why things are the way they are. Do not silently reverse an ADR; add a new one.

---

## 2. Folder structure (target; create only what the current task needs)

```
/
├─ src/
│  ├─ app/                 # Next.js routes: (marketing) (auth) (clinic) (lab) (consumer) (admin) (review)
│  ├─ components/          # ui/ primitives, report/, upload/, review/
│  ├─ lib/
│  │  ├─ db/               # Prisma client, org-scoped query helpers
│  │  ├─ auth/             # session, roles, API keys
│  │  ├─ policy/           # authorisation decisions, one module
│  │  ├─ consent/          # consent checks and versioning
│  │  ├─ audit/            # append-only writer
│  │  ├─ ingest/           # parsers: pdf, image, wfdb, csv, xml, dicom
│  │  ├─ quality/          # blur, skew, glare, resolution gates
│  │  ├─ triage/           # rules table + engine + version
│  │  ├─ wording/          # forbidden/required phrases + scanner
│  │  └─ report/           # payload types, renderers, QR
│  ├─ messages/            # en, hi, bn, ta, te, mr (ICU JSON)
│  └─ styles/
├─ prisma/                 # schema, migrations, seeds (synthetic only)
├─ services/ecg/           # Python: FastAPI, parsers, measurements, model adapters
│  ├─ app/
│  ├─ tests/
│  └─ pyproject.toml
├─ tests/                  # Playwright e2e + fixtures
├─ docs/                   # research, PRD, architecture, compliance, report spec, tasks, decisions
└─ public/                 # fonts, icons, sample images
```

One Next.js app, one Python service, one worker. No monorepo tooling, no shared-types package — duplicate the small contract deliberately (`docs/DECISIONS.md` ADR-003).

---

## 3. Tech stack

| Concern | Use |
|---|---|
| Framework | Next.js App Router, React, TypeScript strict |
| Styling | Tailwind + shadcn/ui (Radix) |
| DB | PostgreSQL + Prisma |
| Auth | Better Auth (email OTP, orgs, API keys) |
| Queue | pg-boss |
| Storage | S3-compatible (SeaweedFS in dev) |
| Analysis | Python 3.12, FastAPI, wfdb, numpy, scipy, onnxruntime |
| PDF | Playwright Chromium print-to-PDF |
| i18n | next-intl, ICU messages |
| Tests | Vitest + Testing Library, Playwright, pytest |
| Lint | ESLint flat config + Prettier, Ruff |

Pin exact versions in `package.json` / `pyproject.toml` when scaffolding and record the choice in `DECISIONS.md`.

---

## 4. Commands

```bash
pnpm install
pnpm dev                 # web app only
pnpm worker              # pg-boss worker (separate process)
pnpm build
pnpm lint                # eslint + prettier --check
pnpm typecheck
pnpm test                # vitest
pnpm test:e2e            # playwright
pnpm db:migrate          # prisma migrate dev
pnpm db:seed             # synthetic data only

docker compose up -d     # postgres + s3

cd services/ecg
uv sync
uv run pytest
uv run ruff check .
uv run uvicorn app.main:app --reload
```

Never commit `.env*`, never put real credentials in examples, never seed real patient data.

---

## 5. Coding conventions

- TypeScript `strict`, no `any`, no non-null assertions on external data. Validate at boundaries with zod.
- Server components by default. `"use client"` only for interaction. No PHI in client props that the page does not need.
- One exported function per file for anything in `lib/`; colocate tests next to the code they test.
- Every DB query goes through an org-scoped helper. A raw `prisma.$queryRaw` needs a comment explaining why.
- Errors: stable `code` + localised message. Never leak stack traces or schema details to a user.
- Business logic in `lib/`, not in route handlers or components.
- No new dependency for something the platform or an installed package already does (`docs/DECISIONS.md` ADR-015).
- A known limitation is left as `// shortcut: <limit>, <when to upgrade>`.
- Python: type hints everywhere, `ruff` clean, no global state in the service.

---

## 6. Testing rules

- Critical paths need tests before the task is done: report rendering, triage rules, critical-finding flow, consent, access control, audit, deletion.
- Access control: parametrised test across every role × every route. A missing role case is a bug.
- Triage: every rule needs a positive and a negative fixture.
- Report: snapshot per locale; changing copy fails the build until the snapshot is reviewed.
- Wording policy: forbidden phrases must fail CI.
- No test may depend on network access or a paid service.
- Fixtures are synthetic or public de-identified data, with the source noted in the fixture file.

---

## 7. Safety rules (non-negotiable)

1. Never write copy that diagnoses. "AI-assisted analysis", never "AI diagnosis".
2. Unverified reports must show "AI-generated, not reviewed by a doctor" on every page.
3. Critical findings route to the emergency screen; sensitivity beats specificity.
4. Poor input yields `cannot_assess`, never a low-confidence guess.
5. Never invent a doctor's name, registration number, hospital, certification, accuracy figure, or validation result.
6. No clinical accuracy claim, ever, until a peer-reviewed Indian validation study exists.
7. Consent must exist before processing. Enforce in the database, not only in code.
8. No PHI in logs, analytics, error trackers, object keys, or third-party prompts by default.
9. India data residency. No PHI egress without a written decision.
10. Public datasets are non-Indian: state this limitation wherever results are discussed.

---

## 8. Never do

- Never show "normal", "healthy", "no abnormality", or a green check as a verdict.
- Never let a report reach `verified` without a recorded clinician decision.
- Never silently correct a number read by OCR.
- Never add a paid service, cloud vendor, LLM provider, or SMS/email vendor without asking.
- Never store, log, or paste real patient data into a prompt, a fixture, or a test.
- Never weaken a test to make a build pass. Fix the code or change the spec.
- Never delete or rewrite an audit row.
- Never bypass tenant scoping "just for an admin view".
- Never add a feature that is not in `docs/PRD.md` without asking first.
- Never commit a generated `graphify-out/` directory without reviewing it for PHI.

---

## 9. Definition of done

A task is done when:

- Acceptance criteria in `docs/TASKS.md` pass.
- `pnpm lint && pnpm typecheck && pnpm test` are green; e2e green if the task touches a flow.
- New logic has a test; new copy has a wording-policy pass; new strings exist in every launched locale or are explicitly marked draft.
- Access control and audit coverage considered and tested for the new surface.
- No new dependency unless justified in the PR description.
- `docs/TASKS.md` updated (task ticked, new tasks added); `docs/DECISIONS.md` updated if a decision was made.
- A short changelog entry: what changed, why, and what is still risky.

---

## 10. Skills available in this workspace

Installed in `.agents/skills` (Anthropic + Vercel packs) and `.opencode/skills` (UI/UX Pro Max pack).

| Skill | Use it when |
|---|---|
| `ponytail` | Always on. Smallest complete change; no speculative abstraction. |
| `graphify` | After Phase 3 and before major reviews: build the code graph, then query it for architecture questions. |
| `ui-ux-pro-max` | Design tokens, style/palette/font selection, UX rules for our medical UI. |
| `frontend-design` | Aesthetic direction that does not look templated. |
| `design-taste-frontend` | Landing page and marketing surface quality. |
| `web-design-guidelines` | Reviewing UI for accessibility and interface conventions. |
| `vercel-react-best-practices` | React/Next.js performance patterns while writing components. |
| `vercel-composition-patterns` | Component API design as the UI grows. |
| `webapp-testing` | Playwright-driven verification of real flows in a browser. |
| `pdf` / `docx` / `pptx` / `xlsx` | Reading or producing those files outside the app's own renderer. |
| `skill-creator` | Adding a project-specific skill later. |
| `theme-factory`, `canvas-design`, `brand-guidelines` | Only for brand/visual work, never for clinical content. |

Rules for skills: a skill is guidance, not authority. It never overrides `docs/COMPLIANCE.md` or the safety rules above. Do not let a design skill introduce decorative animation into a clinical result screen.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
