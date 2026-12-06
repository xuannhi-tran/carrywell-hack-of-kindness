# Carrywell — Scaffolding

Version 1.0 · 5 Dec 2026 · Repository layout, dependencies, scripts, environment and setup. Waiting on the user: **GitHub repo URL** and **API keys**. Everything up to the first model call can be built and tested locally without them.

---

## 1. Repository layout

```
carrywell/
├─ app/
│  ├─ layout.tsx                    # fonts (next/font), ThemeProvider, <html data-theme>
│  ├─ globals.css                   # Tailwind v4 + @theme tokens (from .claude/design/tokens.css)
│  ├─ passcode/page.tsx
│  ├─ (workspace)/layout.tsx        # TopBar + CasesRail/CasesMenu
│  ├─ (workspace)/page.tsx          # New case / case in progress (?case=)
│  ├─ (workspace)/cases/[id]/page.tsx   # read-only past case
│  └─ api/
│     ├─ auth/passcode/route.ts
│     ├─ protocols/ask/route.ts                 # POST → SSE
│     ├─ protocols/ask/[queryId]/stream/route.ts # GET resume
│     ├─ protocols/[versionId]/file/route.ts
│     ├─ protocols/search/route.ts
│     ├─ protocols/feedback/route.ts
│     ├─ cases/route.ts                         # GET list, DELETE all
│     └─ cases/[id]/route.ts                    # GET, DELETE
├─ components/
│  ├─ ui/                           # shadcn/ui copies
│  ├─ shell/  TopBar.tsx ThemeSwitch.tsx CasesRail.tsx CasesMenu.tsx DeleteCaseDialog.tsx
│  └─ protocols/
│     Thread.tsx Composer.tsx QuestionBubble.tsx Answer.tsx SourceTag.tsx ThinkingPanel.tsx
│     ReadAs.tsx RefineChips.tsx DroppedNotice.tsx ClarifyCard.tsx NoMatchCard.tsx
│     SafetyStrip.tsx ProtocolTables.tsx ConflictBlock.tsx PassagesList.tsx Skeletons.tsx
│     SourceViewer.tsx PdfPage.tsx highlight.ts QuickOpen.tsx
├─ hooks/  useAskStream.ts  useStickyScroll.ts  useDelayedFlag.ts
├─ lib/
│  ├─ config/  env.ts  config.ts            # zod-validated env; loads config/<CONFIG_VERSION>.json
│  ├─ db/      client.ts  schema.ts  sql.ts # Drizzle + postgres.js
│  ├─ ai/      openai.ts  jev.ts            # wrapped clients, timeouts, retry
│  ├─ tracing/ langsmith.ts                 # shared Client, traceable helpers, flush()
│  ├─ auth/    session.ts                   # jose-signed cookie
│  ├─ http/    sse.ts  idempotency.ts  events.ts
│  ├─ safety/  pii.ts  numbers.ts  quotes.ts  verify.ts  injection.ts
│  ├─ protocols/
│  │  types.ts  glossary.ts  rewrite.ts  retrieve.ts  assemble.ts  answer.ts  sentenceStream.ts
│  │  conflict.ts  memory.ts  cache.ts  pipeline.ts
│  │  rerank/ index.ts  jev.ts  llm.ts
│  ├─ cases/   repo.ts
│  └─ ingest/  register.ts  extract.ts  render.ts  vision.ts  align.ts  chunk.ts  scan.ts  enrich.ts  embed.ts  run.ts
├─ config/
│  ├─ v1.json
│  └─ prompts/ rewrite.md  answer.md  rerank-fallback.md  context-header.md  page-markdown.md
│             flowchart.md  case-summary.md  fact-meaning-check.md  protocol-writer.md
├─ data/protocols/
│  ├─ facts/<id>.yaml      # fact sheets with sources (spec §10a)
│  ├─ src/<id>.md          # generated protocol text
│  ├─ pdf/<id>-v<ver>.pdf  # rendered PDFs
│  ├─ template/protocol.html  template.css
│  ├─ manifest.json        # metadata + trap labels
│  ├─ glossary.json
│  └─ high-alert.json
├─ scripts/
│  ├─ corpus/ check-facts.ts  generate.ts  render.ts
│  ├─ ingest.ts            # npm run ingest
│  ├─ seed.ts              # users, glossary, corpus_state
│  ├─ eval.ts              # npm run eval (LangSmith evaluate)
│  └─ warm-examples.ts     # npm run warm
├─ evals/ protocols.jsonl  evaluators.ts
├─ drizzle/               # generated migrations (+ hand-written 0000 additions)
├─ tests/
│  ├─ unit/…  integration/…  e2e/…
│  └─ fixtures/ mini-protocol.pdf  poisoned.pdf  flowchart.pdf  openai/*.json  jev/*.json
├─ public/  favicon.svg  icon-512.png
├─ docker-compose.yml     # pgvector/pgvector:pg16 for local dev and tests
├─ drizzle.config.ts  next.config.ts  vitest.config.ts  playwright.config.ts
├─ .env.example  .gitignore  README.md
└─ vercel.json            # regions ["syd1"], function maxDuration
```

## 2. Dependencies

**Runtime**

| Package | Why |
|---|---|
| next, react, react-dom | App |
| tailwindcss, @tailwindcss/postcss | Styling (v4) |
| shadcn/ui components (via CLI) + @radix-ui/* | Accessible primitives |
| next-themes | Theme switch, no flash |
| react-pdf | PDF viewer with text layer |
| react-resizable-panels, cmdk, sonner, lucide-react | UI pieces |
| @microsoft/fetch-event-source | SSE over POST + resume |
| partial-json | Streamed structured answer parsing |
| zod | Env, config, API and model schemas |
| drizzle-orm, postgres | Database |
| @supabase/supabase-js | Storage signed URLs |
| openai | OpenAI Responses + embeddings |
| langsmith | Tracing, feedback, evals |
| jose | Signed session cookie |
| p-limit | Jev concurrency cap (8) |

**Dev**

| Package | Why |
|---|---|
| typescript, eslint, eslint-config-next, prettier | Quality |
| vitest, @vitest/coverage-v8 | Unit and integration tests |
| @playwright/test | End to end + corpus PDF rendering |
| drizzle-kit | Migrations |
| tsx | Run TypeScript scripts |
| pdfjs-dist, @napi-rs/canvas | Ingest text extraction + page images |
| yaml | Fact sheets |
| msw | Mock OpenAI / Jev HTTP in tests |

Use the latest stable versions at install time; the lockfile pins them.

## 3. package.json scripts

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:int": "vitest run --project integration",
  "test:e2e": "playwright test",
  "db:up": "docker compose up -d db",
  "db:generate": "drizzle-kit generate",
  "db:migrate": "drizzle-kit migrate",
  "db:seed": "tsx scripts/seed.ts",
  "corpus:check": "tsx scripts/corpus/check-facts.ts",
  "corpus:generate": "tsx scripts/corpus/generate.ts",
  "corpus:render": "tsx scripts/corpus/render.ts",
  "ingest": "tsx scripts/ingest.ts",
  "eval": "tsx scripts/eval.ts",
  "warm": "tsx scripts/warm-examples.ts"
}
```

## 4. .env.example

```
OPENAI_API_KEY=
TYPESAFE_API_KEY=
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=
LANGSMITH_ENDPOINT=
LANGSMITH_PROJECT=carrywell-protocols-dev
DATABASE_URL=postgres://postgres:postgres@localhost:54329/carrywell
DATABASE_URL_DIRECT=postgres://postgres:postgres@localhost:54329/carrywell
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
DEMO_PASSCODE=change-me
SESSION_SECRET=generate-32-bytes-with-openssl-rand-base64-32
ANSWERS_ENABLED=true
CONFIG_VERSION=v1
HOSPITAL_NAME="Wattle Creek District Hospital"
STORAGE_MODE=local            # local = serve PDFs from data/protocols/pdf; supabase = bucket
```

## 5. Local setup (no API keys needed until marked)

1. `npm install`
2. `cp .env.example .env.local`
3. `npm run db:up && npm run db:migrate && npm run db:seed`
4. `npm test` (unit tests run without keys; model calls are mocked)
5. `npm run dev`, then open `http://localhost:3000` and enter `DEMO_PASSCODE`
6. **Needs `OPENAI_API_KEY`:**
   - `npm run corpus:check`
   - `npm run corpus:generate`
   - `npm run corpus:render`
   - `npm run ingest`
7. **Needs `TYPESAFE_API_KEY` and `LANGSMITH_*`:** full pipeline, `npm run eval`

## 6. Hosted setup (once keys and the repo exist)

1. **GitHub:** push to the repo the user provides; protect `main`; PRs from feature branches.
2. **Supabase:**
   - new project in the **Sydney** region;
   - enable the `vector` extension;
   - create the private bucket `protocols`;
   - run `db:migrate` with `DATABASE_URL_DIRECT`, then `db:seed`.
3. **Ingest from a laptop:** `STORAGE_MODE=supabase npm run ingest` (uploads PDFs + rows), then `npm run warm`.
4. **LangSmith:** APAC region organisation; projects `carrywell-protocols`, `carrywell-protocols-dev`, `carrywell-protocols-eval`.
5. **Vercel:**
   - import the repo;
   - `vercel.json` → `"regions": ["syd1"]` and `functions["app/api/protocols/ask/**"].maxDuration = 60`;
   - add the environment variables (production uses the pooled `DATABASE_URL`).
6. **OpenAI:** set a project spend cap, and verify the organisation so reasoning summaries are returned.

## 7. Conventions

- **TypeScript strict.** No `any` in `lib/`. All external data (env, model output, Jev, request bodies) is parsed with zod.
- **Files:** one responsibility per file; server-only modules import `"server-only"`.
- **Naming:** kebab-case routes, PascalCase components, camelCase functions; DB columns in snake_case.
- **Model output** is rendered as text nodes only. No `dangerouslySetInnerHTML` anywhere (lint rule `react/no-danger`).
- **Logging:** `lib/log.ts` wrapper that never accepts a raw question (it takes `query_id`).
- **Commits:** Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`). One task in the plan is one or more commits.
- **Branches:** `feat/<task-slug>`; squash-merge to `main`.
- **Design source of truth:** `.claude/design/`. Copy `tokens.css` into `app/globals.css` at Task 1 and keep them in sync.
