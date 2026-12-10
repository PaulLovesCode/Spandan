# Spandan

AI-assisted ECG analysis for labs, clinics, and patients in India. Clinical decision support only —
every report requires review by a registered medical practitioner.

Planning documents live in `docs/`. Read `docs/PRD.md`, `docs/COMPLIANCE.md`, and `docs/ARCHITECTURE.md`
before changing code. Coding rules are in `AGENTS.md`.

## Local setup

```bash
pnpm install
docker compose up -d
pnpm prisma migrate deploy
pnpm db:seed
pnpm dev
```

Copy `.env.example` to `.env` first. The seed data is synthetic.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm test` runs a real Postgres tenancy test; start `docker compose` first. CI uses the same
migration path.

## Branch protection

`main` is protected: no direct pushes, one review, and the CI job above must pass before merge.
