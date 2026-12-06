<div align="center">

<img src="public/favicon.svg" alt="" width="64" height="64" />

# Carrywell

**Answers a rural doctor's clinical question only from the hospital's own protocols, with the source page beside every answer and every number checked against it.**

[![Live demo](https://img.shields.io/badge/demo-carrywell.vercel.app-0E7490?style=for-the-badge&logo=vercel&logoColor=white)](https://carrywell.vercel.app)
[![Hacks of Kindness 2026](https://img.shields.io/badge/Hacks%20of%20Kindness-2026-0F766E?style=for-the-badge)](#background)

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)
![PostgreSQL + pgvector](https://img.shields.io/badge/Postgres_17-pgvector-4169E1?logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Storage_%2B_DB-3FCF8E?logo=supabase&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-gpt--5_·_embeddings-412991?logo=openai&logoColor=white)
![LangSmith](https://img.shields.io/badge/LangSmith-tracing-1C3C3C?logo=langchain&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-syd1-000000?logo=vercel&logoColor=white)

![Vitest](https://img.shields.io/badge/Vitest-131_unit_·_60_integration-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-30_e2e-2EAD33?logo=playwright&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A522.12-5FA04E?logo=nodedotjs&logoColor=white)

<br />

<img src="docs/readme/screenshots/02-answer-with-source.png" alt="Carrywell answering an insulin-infusion question for an 18 kg child in DKA, with the cited protocol page open and the source sentence highlighted" width="100%" />

</div>

> [!WARNING]
> Every protocol in this project is **synthetic**: a fictional *Wattle Creek District Hospital*, adapted from public Australian guidelines. Not clinically reviewed. **Not for clinical use.**

---

## Contents

- [Background](#background)
- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
  - [Clinician workflow](#clinician-workflow)
  - [System architecture](#system-architecture)
  - [RAG pipeline](#rag-pipeline)
- [Safety by design](#safety-by-design)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [Roadmap](#roadmap)

## Background

Rural Australian hospitals run on a handful of doctors and depend on **locums**, who move from site to site. Each hospital has its own protocols, often **1,000+ PDFs**, and a doctor who is new to the site can't find the right one when it matters. The usual fallbacks are searching the intranet, asking a nurse, or using national guidelines that can differ from the hospital's own.

Carrywell was built for the **Hacks of Kindness 2026** rural healthcare challenge, *"Nothing stays with the doctor"*. Version 1 answers clinical questions in seconds, **only from that hospital's current protocols**, and shows exactly where every answer came from.

## What it does

| | |
|---|---|
| 📄 **Grounded answers** | Every sentence cites a protocol page, and the PDF opens beside it with the source sentence highlighted. |
| 🔢 **Numbers are verified** | Each dose, rate and threshold must appear word for word in the quoted passage, or the sentence is removed before the doctor sees it. Carrywell **never calculates a dose**. |
| ⚠️ **High-alert medicines** | Insulin, potassium and similar medicines get the protocol's full dosing table, unchanged, plus a reminder to calculate and double-check the dose. |
| ❓ **Asks instead of guessing** | Dangerous abbreviations ("MS" could be magnesium sulfate or morphine sulfate) prompt a choice before anything is searched. |
| ⚖️ **Shows conflicts** | When two current protocols disagree, both are shown side by side and no single answer is given. |
| 🚫 **Says no plainly** | If no protocol covers the question, it says so and lists the closest protocols. It doesn't fill gaps with general medical knowledge. |
| 🗂️ **Version control** | Superseded protocols are never used for answers. Past cases that cited an old version are flagged. |
| 🛡️ **Poisoned documents are quarantined** | Hidden or injected instructions in a PDF are caught at loading time and never reach the model. |
| 🧠 **Transparent reasoning** | A "How this answer was found" panel shows the rewrite, the search, the reranking, the verification steps and the model's reasoning summary. |
| 💬 **Case history** | Questions appear in "Your cases" the moment they're sent. Past cases reopen exactly as they were shown, read-only, so two patients never mix. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/readme/screenshots/01-empty-state.png" alt="Empty case with suggested questions and the cases menu" /><br /><sub><b>Start a case.</b> Suggested questions, <kbd>Ctrl</kbd> <kbd>K</kbd> to open any protocol by name.</sub></td>
    <td width="50%"><img src="docs/readme/screenshots/03-how-it-was-found.png" alt="The How this answer was found panel listing each pipeline step" /><br /><sub><b>How this answer was found.</b> Each pipeline step, live.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/05-clarification.png" alt="Clarification card asking whether MS means magnesium sulfate or morphine sulfate" /><br /><sub><b>Clarification.</b> A dangerous abbreviation is never guessed.</sub></td>
    <td><img src="docs/readme/screenshots/06-high-alert.png" alt="High-alert insulin answer with the full dosing table" /><br /><sub><b>High-alert medicine.</b> The protocol's dosing table, unchanged.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/07-conflict.png" alt="Two current paediatric protocols shown side by side because they disagree on the fluid bolus" /><br /><sub><b>Conflict.</b> Two current protocols disagree, so both are shown.</sub></td>
    <td><img src="docs/readme/screenshots/08-no-match.png" alt="No protocol covers hyperbaric oxygen referral, with the closest protocols listed" /><br /><sub><b>No match.</b> A plain no, with the closest protocols.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/readme/screenshots/04-dark-mode.png" alt="The same answer in dark mode" /><br /><sub><b>Dark mode,</b> remembered across visits and applied before first paint.</sub></td>
  </tr>
</table>

## How it works

### Clinician workflow

From the first visit to an answer, with every outcome the pipeline can return.

<img src="docs/readme/workflow.png" alt="Clinician workflow: ask a question, watch the steps, then answered, clarification, conflict, no match, out of scope or fallback; follow up, start a new case or reopen a past case" width="100%" />

### System architecture

A single Next.js app on Vercel (Sydney region). Route handlers stream answers over Server-Sent Events. Postgres with pgvector stores protocols, chunks, cases and every streamed event. The protocol PDFs live in a private Supabase Storage bucket.

<img src="docs/readme/architecture.png" alt="System architecture: browser, guest-session proxy, Next.js route handlers, RAG pipeline, OpenAI, Jev, LangSmith, Postgres with pgvector, Supabase Storage, and the offline ingest CLI" width="100%" />

### RAG pipeline

Two lanes. **Offline ingest** turns protocol PDFs into verified, tagged and embedded chunks, quarantining any page with hidden instructions. **Query time** retrieves, reranks, gates, answers and then verifies every sentence before it reaches the screen.

<img src="docs/readme/rag-pipeline.png" alt="RAG pipeline: offline ingest lane and query-time lane from PII scrub to per-sentence verification and SSE" width="100%" />

<details>
<summary><b>Query-time stages in detail</b></summary>

| # | Stage | What happens |
|---|---|---|
| 1 | **Scrub** | Names, dates of birth, Medicare numbers, MRNs, phone numbers, emails and addresses are removed before anything leaves the server. |
| 2 | **Rewrite** | `gpt-5-mini` turns the question and up to 5 turns of case memory into a search query and a population (adult or child). Glossary matches expand abbreviations, and dangerous ones stop for clarification. Jev runs a manipulation check in parallel. |
| 3 | **Retrieve** | Hybrid search: Postgres full-text (BM25-style) and pgvector cosine, top 30 each, fused with Reciprocal Rank Fusion (k = 60). Only current protocol versions are searched. |
| 4 | **Rerank** | The Jev reranker keeps the relevant passages (threshold 0.5). If Jev fails it falls back to `gpt-5-mini`, then to plain RRF order. |
| 5 | **Assemble** | The top 8 passages are packed into a context of at most 12k tokens. Conflicting current protocols are detected here. |
| 6 | **Answerable gate** | If the kept passages can't answer the question, the result is "no match" with the closest protocols. |
| 7 | **Answer** | `gpt-5` streams JSON sentences, each with citations, while its reasoning summary streams into the thinking panel. |
| 8 | **Verify** | Each sentence's numbers and quote are checked against its cited passage, and Jev checks support. Unverified sentences are dropped and the doctor is told. |
| 9 | **Stream and persist** | Every event goes out over SSE and is stored in `query_events`, so a dropped connection resumes and a past case replays exactly. |

</details>

## Safety by design

| Risk | Mitigation | Where |
|---|---|---|
| Hallucinated dose | A number guard plus a quote check on every sentence; failing sentences are removed | `lib/safety/numbers.ts`, `quotes.ts`, `verify.ts` |
| Dose arithmetic errors | The tool never calculates; high-alert medicines show the full table and a double-check rule | `lib/protocols/answer.ts`, `SafetyStrip.tsx`, `ProtocolTables.tsx` |
| Outdated protocol | Superseded versions are excluded from retrieval and flagged in history | `lib/ingest/register.ts`, `lib/cases/repo.ts` |
| Ambiguous abbreviation | A glossary of dangerous abbreviations triggers clarification before any search | `lib/protocols/glossary.ts`, `rewrite.ts` |
| Prompt injection in documents | Pattern, Jev and hidden-text scans quarantine pages at ingest | `lib/ingest/scan.ts`, `lib/safety/injection.ts` |
| Prompt injection in questions | A Jev manipulation check runs alongside the rewrite; manipulative questions are refused | `lib/protocols/pipeline.ts` |
| Patient data leaving the site | PII is scrubbed before any model call | `lib/safety/pii.ts` |
| Mixing patients | Each case is isolated; past cases are read-only and New case clears memory | `components/protocols/PastCase.tsx` |

Every model call is traced in **LangSmith**, so any answer can be audited back to its retrieved passages.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19.3, Tailwind CSS 4, shadcn/ui (Radix), react-pdf 11 / pdf.js 6, cmdk, next-themes |
| Streaming | Server-Sent Events from Node.js route handlers, `@microsoft/fetch-event-source`, `partial-json` for incremental JSON sentences |
| Backend | Next.js route handlers, `proxy.ts` issues a private guest session per browser (`jose` signed cookies), per-visitor and site question caps, Zod 4 validation |
| Data | PostgreSQL 17 + pgvector on Supabase, Drizzle ORM migrations, postgres.js, a private Supabase Storage bucket |
| AI | OpenAI Responses API: `gpt-5` (answers, vision), `gpt-5-mini` (rewrite, fallback rerank), `text-embedding-3-large` (1536-d); Jev for rerank and safety gates |
| Observability | LangSmith traces for every pipeline stage |
| Testing | Vitest (unit + integration on a real Postgres), Playwright (end to end), MSW |
| Infrastructure | Vercel (Fluid Compute, `syd1`), Supabase, Docker Compose for local Postgres |

## Getting started

**Requirements:** Node 22.12+, pnpm 9, Docker Desktop.

```bash
git clone https://github.com/xuannhi-tran/carrywell-hack-of-kindness.git
cd carrywell-hack-of-kindness
pnpm install
cp .env.example .env.local        # fill in the keys below

pnpm db:up                        # local Postgres + pgvector on :54329
pnpm db:migrate && pnpm db:seed
pnpm dev                          # http://localhost:3000
```

<details>
<summary><b>Environment variables</b></summary>

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Rewrite, answers, vision and embeddings |
| `TYPESAFE_API_KEY` | Jev reranker and safety gates |
| `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT` | Tracing (set `LANGSMITH_TRACING=false` to turn it off) |
| `DATABASE_URL` / `DATABASE_URL_DIRECT` | Pooled (transaction) and direct (session) Postgres URLs |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | The private `protocols` bucket, used when `STORAGE_MODE=supabase` |
| `STORAGE_MODE` | `local` serves PDFs from `data/protocols/pdf`; `supabase` uses the bucket |
| `SESSION_SECRET` | Signs the guest session cookies |
| `ANSWERS_ENABLED` | `false` turns off generation; passages only |
| `HOSPITAL_NAME` | Shown in the top bar |

</details>

**Build the synthetic corpus** (needs `OPENAI_API_KEY`):

```bash
pnpm corpus:check      # every fact in the fact sheets traces to a public source
pnpm corpus:generate   # gpt-5 writes each protocol; a number guard rejects drift
pnpm corpus:render     # Playwright renders the PDFs
pnpm ingest            # extract, scan, chunk, embed and index
pnpm live-check        # ask the demo questions end to end
```

The corpus has **7 protocol PDFs**: current adult and paediatric anaphylaxis, paediatric DKA, IV fluids and sepsis, plus three deliberate traps. One is a superseded anaphylaxis version, one is a poisoned asthma protocol with hidden instructions, and two current protocols disagree on the septic-shock fluid bolus.

## Testing

```bash
pnpm lint && pnpm typecheck
pnpm test          # 131 unit tests, no keys or database needed
pnpm test:int      # 60 integration tests on a dedicated Postgres database
pnpm test:e2e      # 30 Playwright tests against the dev server
```

- **Integration tests** create a separate `carrywell_test` database and run the real pipeline with mocked model calls.
- **End-to-end tests** replay recorded SSE streams, so they're deterministic and need no API keys.
- **Bug fixes** are written test-first: a failing test reproduces the bug before the fix.

## Project structure

```text
app/
  (workspace)/            # case workspace and read-only past cases
  api/protocols/ask/      # POST ask (SSE) and GET resume stream
  api/cases/              # case history: list, detail, delete
  api/protocols/          # search, feedback, signed PDF file access
components/
  protocols/              # thread, answer, source viewer, clarify, conflict, thinking panel
  shell/                  # top bar, cases menu and rail, theme switch
hooks/useAskStream.ts     # SSE client, turn reducer, resume
lib/
  protocols/              # RAG pipeline: rewrite, retrieve, rerank, assemble, answer, verify
  safety/                 # PII scrub, number guard, quote and support checks, injection patterns
  ingest/                 # register, extract, vision, scan, chunk, align, embed
  corpus/                 # fact sheets, the generator and the PDF renderer
  db/ · cases/ · http/    # Drizzle schema, case repository, SSE and idempotency helpers
config/v1.json            # models, thresholds, limits and timeouts, all in one place
data/protocols/           # fact sheets, generated Markdown, PDFs, manifest
drizzle/                  # SQL migrations
scripts/                  # seed, corpus, ingest and live-check CLIs
tests/                    # unit · integration · e2e
```

## Deployment

Production runs on **Vercel** in `syd1`, next to the Supabase database in Sydney (`ap-southeast-2`), with a 60 s limit on the ask function.

```bash
vercel link
vercel env add ...      # the variables above, with STORAGE_MODE=supabase
vercel deploy --prod
```

Run `pnpm db:migrate` and `pnpm ingest` against the production database once, so the protocols and the bucket are populated.

## Roadmap

- **Latency:** answers take about 20–25 s today against a 5 s target. Next steps are parallelising the gates, caching rewrites and streaming the first verified sentence sooner.
- **Evals:** a LangSmith eval set (`pnpm eval`) covering missed-rate and refusal accuracy before scaling the corpus.
- **Protocol upload:** a self-serve upload flow for hospitals, with an owner review step.
- **Scale:** from 7 demo protocols to a real hospital's 1,000+, with district-wide licensing.

---

<div align="center">
<sub>Built for Hacks of Kindness 2026 · Synthetic data only · Not for clinical use</sub>
</div>
