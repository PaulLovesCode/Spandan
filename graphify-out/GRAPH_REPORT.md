# Graph Report - Spandan  (2026-12-12)

## Corpus Check
- 96 files · ~37,487 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .toml 1)

## Summary
- 596 nodes · 969 edges · 32 communities (29 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `12e99777`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- devDependencies
- Tasks
- web
- session.ts
- compilerOptions
- scope.test.ts
- Decision log
- db
- PRD — AI-assisted ECG analysis platform (India)
- Research: AI-assisted ECG analysis for India
- Roadmap
- scripts
- Report specification
- AGENTS.md
- Compliance
- wording.test.ts
- Architecture
- consent.ts
- Icon
- allowBuilds
- .prettierrc.json
- Spandan
- index.ts
- postcss.config.mjs
- studies/route.ts
- CHANGELOG.md
- pdf.ts
- dependencies
- package.json
- eslint.config.mjs

## God Nodes (most connected - your core abstractions)
1. `Tasks` - 32 edges
2. `withOrg()` - 29 edges
3. `Icon()` - 25 edges
4. `Decision log` - 25 edges
5. `next` - 19 edges
6. `compilerOptions` - 17 edges
7. `vitest` - 16 edges
8. `scripts` - 15 edges
9. `writeAudit()` - 15 edges
10. `requireRoute()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `2026-12-11 — Auth, sessions, and route guards` --references--> `requireRoute()`  [INFERRED]
  docs/CHANGELOG.md → src/lib/guards.ts
- `2026-12-11 — Phase 4 foundation` --references--> `withOrg()`  [INFERRED]
  docs/CHANGELOG.md → src/lib/scope.ts
- `ADR-017 — RLS via a non-superuser role and `app.current_org`` --references--> `withOrg()`  [INFERRED]
  docs/DECISIONS.md → src/lib/scope.ts
- `ADR-019 — Database-enforced consent and audit immutability` --references--> `withOrg()`  [INFERRED]
  docs/DECISIONS.md → src/lib/scope.ts
- `T-030 - PDF metadata sanitiser` --references--> `parsePdfReport()`  [INFERRED]
  docs/TASKS.md → src/lib/ingest/pdf.ts

## Import Cycles
- None detected.

## Communities (32 total, 3 thin omitted)

### Community 0 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, eslint@10.16.0, prettier@3.10.2, tailwindcss@4.3.5, tsx@4.21.1, @types/node@24.10.1, @types/react@19.2.7, @types/react-dom@19.2.4 (+7 more)

### Community 1 - "Tasks"
Cohesion: 0.06
Nodes (31): T-000 — Repository and CI, T-001 — App scaffold and design tokens, T-002 — Database schema and migrations, T-003 — Auth, roles, and sessions, T-004 — Consent gate, T-005 — Audit log, T-006 — Upload UI and validation, T-007 — Object storage and signed URLs (+23 more)

### Community 2 - "web"
Cohesion: 0.07
Nodes (29): BETTER_AUTH_SECRET, BETTER_AUTH_URL, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, jobs, web (+21 more)

### Community 3 - "session.ts"
Cohesion: 0.10
Nodes (25): AppHomePage(), dynamic, ClinicPage(), LabPage(), ReviewPage(), COPY, RoleWorkspace(), Action (+17 more)

### Community 4 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 5 - "scope.test.ts"
Cohesion: 0.11
Nodes (30): better-auth@1.7.30, main(), ORGS, USERS, better-auth, @prisma/client, GET, POST (+22 more)

### Community 6 - "Decision log"
Cohesion: 0.08
Nodes (25): ADR-001 — Clinical decision support, not diagnosis, ADR-002 — Consumer path is OCR-first, waveform analysis later, ADR-003 — Next.js monolith + one Python service, ADR-004 — pg-boss over Redis/BullMQ, ADR-005 — Playwright for PDF rendering, ADR-006 — Better Auth for sessions, orgs, and API keys, ADR-007 — Tenant isolation in the database, not only in code, ADR-008 — Analysis outputs are immutable and versioned (+17 more)

### Community 7 - "db"
Cohesion: 0.08
Nodes (24): environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB, POSTGRES_PASSWORD (+16 more)

### Community 8 - "PRD — AI-assisted ECG analysis platform (India)"
Cohesion: 0.12
Nodes (15): 1. Vision, 2. Personas, 3. User stories (MVP-scoped marked ★), 4. Feature priority, 5. Success metrics, 6. Risks, 7. Assumptions, 8. Open questions (need answers before Phase 4 scope is frozen) (+7 more)

### Community 9 - "Research: AI-assisted ECG analysis for India"
Cohesion: 0.12
Nodes (15): 1.1 Commercial / clinical systems, 1.2 Open-source building blocks, 1.3 Gaps we can actually exploit, 1. Existing products and open-source projects, 2. Digitizing ECGs from photos and PDFs, 3. Public datasets and licenses, 4.1 CDSCO / Medical Device Rules 2017, 4.2 ABDM / ABHA / FHIR (+7 more)

### Community 10 - "Roadmap"
Cohesion: 0.14
Nodes (13): Gate summary, Phase 0 — Environment and skills (done), Phase 1 — Research (done), Phase 2 — Planning documents (done), Phase 3 — Scaffold and foundations (weeks 1–2), Phase 4 — Upload and ingest (weeks 3–4), Phase 5 — Analysis and reports (weeks 5–7), Phase 6 — Human review (week 8) (+5 more)

### Community 11 - "scripts"
Cohesion: 0.13
Nodes (15): scripts, build, db:deploy, db:generate, db:migrate, db:seed, db:studio, dev (+7 more)

### Community 12 - "Report specification"
Cohesion: 0.15
Nodes (12): 1. The report data contract, 2. Field set, 3. Triage mapping, 4.1 Consumer (mobile-first, single column), 4.2 Clinic (screen + A4 print), 4.3 Lab (A4, branded), 4. Layouts, 5. QR verification (+4 more)

### Community 13 - "AGENTS.md"
Cohesion: 0.14
Nodes (12): 10. Skills available in this workspace, 1. Read order, 2. Folder structure (target; create only what the current task needs), 3. Tech stack, 4. Commands, 5. Coding conventions, 6. Testing rules, 7. Safety rules (non-negotiable) (+4 more)

### Community 14 - "Compliance"
Cohesion: 0.17
Nodes (11): 10. What we will never do, 1. Regulatory position (what we are claiming), 2. CDSCO / MDR 2017 checklist, 3. Mandatory disclaimer text, 4. Consent, 5. DPDP Act 2023 — obligations to implementation, 6. ABDM / ABHA / FHIR, 7. Security and privacy engineering requirements (+3 more)

### Community 15 - "wording.test.ts"
Cohesion: 0.29
Nodes (7): DisclaimerKey, DISCLAIMERS, assertHasDisclaimer(), assertNoDiagnosticClaim(), findWordingViolations(), FORBIDDEN, WordingError

### Community 16 - "Architecture"
Cohesion: 0.18
Nodes (10): 1. System context, 2. Tech stack and why, 3. Data model, 4. API design (v1), 5. Processing pipeline, 6. Trust-critical mechanics, 7. Security model, 8. Deployment (+2 more)

### Community 17 - "consent.ts"
Cohesion: 0.24
Nodes (9): assertAnalysable(), ConsentError, ConsentPurpose, ConsentRecord, CURRENT_CONSENT_VERSION, isConsentActive(), base, CONSENT_TEXT (+1 more)

### Community 18 - "Icon"
Cohesion: 0.06
Nodes (44): nextConfig, next, react, ConsentPage(), ERRORS, metadata, ConsumerPage(), metadata (+36 more)

### Community 19 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, prisma, @prisma/client, @prisma/engines

### Community 20 - ".prettierrc.json"
Cohesion: 0.40
Nodes (4): printWidth, semi, singleQuote, trailingComma

### Community 21 - "Spandan"
Cohesion: 0.40
Nodes (4): Branch protection, Checks, Local setup, Spandan

### Community 22 - "index.ts"
Cohesion: 0.11
Nodes (25): pg-boss@12.41.0, pg-boss, sharp, AdminPage(), metadata, assessQuality(), clippedBlockRatio(), estimateSkew() (+17 more)

### Community 25 - "studies/route.ts"
Cohesion: 0.13
Nodes (17): vitest@5.1.2, vitest, fail(), inputTypeFor(), MESSAGES, POST(), DetectedFile, detectFile() (+9 more)

### Community 26 - "CHANGELOG.md"
Cohesion: 0.22
Nodes (8): 2026-12-11 — Auth, sessions, and route guards, 2026-12-11 — Consent gate and audit log, 2026-12-11 — Consumer workspaces on sign-up, 2026-12-11 — Phase 4 foundation, 2026-12-11 — Upload, validation, and object storage, 2026-12-12 — Clinical UI system and page pass, 2026-12-12 — PDF text-layer parser, 2026-12-12 — Queue, worker, and quality gate

### Community 27 - "pdf.ts"
Cohesion: 0.10
Nodes (32): T-030 - PDF metadata sanitiser, pdf-lib@1.17.1, pdf-lib, ALIASES, distinctCodes(), escapeRegExp(), extractImpression(), extractMeasurements() (+24 more)

### Community 29 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, @aws-sdk/client-s3@3.1188.0, @aws-sdk/s3-request-presigner@3.1188.0, next@16.5.1, pdfjs-dist@6.5.438, @prisma/client@6.19.3, react@19.3.1, react-dom@19.3.1 (+7 more)

### Community 30 - "package.json"
Cohesion: 0.15
Nodes (12): prisma@6.19.3, @tailwindcss/postcss@4.3.5, typescript@5.9.3, engines, node, name, packageManager, private (+4 more)

### Community 31 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (6): @eslint/js@9.39.1, globals@16.5.0, typescript-eslint@8.75.0, @eslint/js, globals, typescript-eslint

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `studies/route.ts` to `session.ts`, `scope.test.ts`, `wording.test.ts`, `consent.ts`, `index.ts`, `pdf.ts`, `package.json`?**
  _High betweenness centrality (0.145) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `withOrg()` (e.g. with `2026-12-11 — Phase 4 foundation` and `ADR-017 — RLS via a non-superuser role and `app.current_org``) actually correct?**
  _`withOrg()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Why does `withOrg()` connect `scope.test.ts` to `Decision log`, `Icon`, `index.ts`, `studies/route.ts`, `CHANGELOG.md`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **Should `Tasks` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Icon` to `session.ts`, `scope.test.ts`, `studies/route.ts`, `dependencies`, `package.json`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Should `web` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._