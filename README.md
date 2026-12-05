# Carrywell

Answers a rural doctor's question only from the hospital's own protocols, with the source page beside every answer. Built for the MLAI Hacks of Kindness challenge "Nothing stays with the doctor". All protocol data is synthetic (fictional Wattle Creek District Hospital): **not for clinical use**.

Project documents: `.claude/docs/` (start with `00-README.md`). Design: `.claude/design/`.

## Local setup

Requires Node 22.12+, pnpm 9, Docker Desktop.

```bash
pnpm install
cp .env.example .env.local
pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm test        # unit tests, no API keys needed
pnpm dev         # http://localhost:3000
```

| Command | What it does |
|---|---|
| `pnpm lint` / `pnpm typecheck` | ESLint, TypeScript |
| `pnpm test` / `pnpm test:int` / `pnpm test:e2e` | Unit, integration (Docker Postgres), end to end (Playwright) |
| `pnpm corpus:check` → `corpus:generate` → `corpus:render` → `ingest` | Build the synthetic protocol corpus (needs `OPENAI_API_KEY`) |
| `pnpm eval` | LangSmith evaluation (needs all keys) |
