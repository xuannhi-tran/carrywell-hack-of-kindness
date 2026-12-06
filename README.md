<div align="center">

<img src="public/favicon.svg" alt="" width="64" height="64" />

# Carrywell

**A clinical question answered from the hospital's own protocols, with the source page open beside the answer and every number checked against it.**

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

![Vitest](https://img.shields.io/badge/Vitest-147_unit_·_67_integration-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-44_e2e-2EAD33?logo=playwright&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A522.12-5FA04E?logo=nodedotjs&logoColor=white)

<br />

<img src="docs/readme/screenshots/02-answer-with-source.png" alt="Carrywell answering an insulin-infusion question for an 18 kg child in DKA, with the cited protocol page open and the source sentence highlighted" width="100%" />

</div>

> [!WARNING]
> Every protocol here is synthetic. They belong to a fictional *Wattle Creek District Hospital* and were adapted from public Australian guidelines. Nothing has been clinically reviewed, and none of it is for clinical use.

---

## Contents

- [Background](#background)
- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [The RAG pipeline](#the-rag-pipeline)
  - [Ingest: from PDF to searchable chunks](#ingest-from-pdf-to-searchable-chunks)
  - [Query time: from question to verified answer](#query-time-from-question-to-verified-answer)
  - [Design decisions](#design-decisions)
- [Safety](#safety)
- [Engineering notes](#engineering-notes)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [What's next](#whats-next)
- [Team](#team)

## Background

Small rural hospitals in Australia run on a few doctors and a steady rotation of locums. Every hospital keeps its own clinical protocols, often more than a thousand PDFs, and a doctor who arrived last week has no idea where the right one is. In practice they search the intranet, ask a nurse, or fall back on national guidelines that don't always match what this hospital does.

We built Carrywell for the Hacks of Kindness 2026 rural healthcare challenge, *"Nothing stays with the doctor"*. A doctor types a question. Carrywell answers it in plain sentences, using only that hospital's current protocols, and opens the protocol page each sentence came from so the doctor can check it.

## What it does

- **Answers with sources.** Every sentence cites a protocol page. The PDF opens beside the answer with the quoted sentence highlighted.
- **Checks every number.** A dose, rate or threshold has to appear, with its unit, in the passage the sentence quotes. If it doesn't, the sentence is removed before the doctor sees it, and the doctor is told. Carrywell never works out a dose itself.
- **Treats high-alert medicines differently.** For insulin, potassium and similar drugs it shows the protocol's own dosing table, unchanged, with a reminder to calculate the dose and have it double-checked.
- **Asks instead of guessing.** "MS" could mean magnesium sulfate or morphine sulfate. Abbreviations like that stop the search and ask which one is meant.
- **Shows disagreements.** If two current protocols give different instructions, both are shown side by side and no single answer is given.
- **Says when it doesn't know.** If no protocol covers the question, it says so and lists the closest protocols. It doesn't fill the gap with general medical knowledge.
- **Ignores old versions.** Superseded protocols are never used for answers, and past cases that cited an old version are flagged.
- **Quarantines tampered documents.** A PDF with hidden or injected instructions is caught when it's loaded and never reaches the model.
- **Shows its working.** A "How this answer was found" panel lists the rewritten question, the search, the reranking, the checks and the model's reasoning summary as they happen.
- **Keeps case history.** Each question becomes a case in "Your cases". A past case reopens exactly as it was shown, read-only, so two patients never get mixed up.

The public demo needs no sign-in. Each browser gets its own private case history, and a question cap keeps the API bill in check.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/readme/screenshots/01-empty-state.png" alt="Empty case with suggested questions and the cases menu" /><br /><sub><b>Start a case.</b> Suggested questions, or <kbd>Ctrl</kbd> <kbd>K</kbd> to open any protocol by name.</sub></td>
    <td width="50%"><img src="docs/readme/screenshots/03-how-it-was-found.png" alt="The How this answer was found panel listing each pipeline step" /><br /><sub><b>How this answer was found.</b> Each pipeline step, live.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/05-clarification.png" alt="Clarification card asking whether MS means magnesium sulfate or morphine sulfate" /><br /><sub><b>Clarification.</b> A risky abbreviation is never guessed.</sub></td>
    <td><img src="docs/readme/screenshots/06-high-alert.png" alt="High-alert insulin answer with the full dosing table" /><br /><sub><b>High-alert medicine.</b> The protocol's dosing table, unchanged.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/07-conflict.png" alt="Two current paediatric protocols shown side by side because they disagree on the fluid bolus" /><br /><sub><b>Conflict.</b> Two current protocols disagree, so both are shown.</sub></td>
    <td><img src="docs/readme/screenshots/08-no-match.png" alt="No protocol covers hyperbaric oxygen referral, with the closest protocols listed" /><br /><sub><b>No match.</b> A plain no, with the closest protocols.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/readme/screenshots/04-dark-mode.png" alt="The same answer in dark mode" /><br /><sub><b>Dark mode,</b> remembered between visits and applied before the first paint.</sub></td>
  </tr>
</table>

## How it works

Carrywell is a single Next.js app on Vercel, in the Sydney region next to its Supabase database. The proxy gives each new browser a signed guest cookie. Route handlers run the pipeline and stream the answer back over Server-Sent Events. Postgres with pgvector holds the protocols, their chunks and embeddings, the cases, and every event that was streamed. The PDFs sit in a private Supabase Storage bucket and are served through signed URLs.

<img src="docs/readme/architecture.png" alt="System architecture: web UI, guest-session proxy, ask API, RAG pipeline, cases and protocols API, OpenAI, Jev, LangSmith, Postgres with pgvector, Supabase Storage and the offline ingest CLI" width="100%" />

From the doctor's side it looks like this. Every question ends in one of a handful of outcomes, and the dead ends are as deliberate as the answers.

<img src="docs/readme/workflow.png" alt="Clinician workflow: open the link, ask a question, watch the steps, then a checked answer, a clarification, a conflict, no match, out of scope or passages only; follow up, start a new case or reopen a past case" width="100%" />

## The RAG pipeline

The pipeline has two halves. Ingest runs offline and turns protocol PDFs into verified, tagged and embedded chunks. Query time runs on every question: it finds the right passages, writes an answer, and checks each sentence before showing it.

<img src="docs/readme/rag-pipeline.png" alt="RAG pipeline: the query path from question cap and PII scrub through rewrite, hybrid retrieval, rerank, context assembly, the answerable gate, generation and per-sentence verification, and the ingest path from fact sheets to the protocol index" width="100%" />

### Ingest: from PDF to searchable chunks

Ingest runs from a laptop with `pnpm ingest` and writes to the same Postgres the app reads. Each step is there because a later step depends on it.

1. **Register the version.** Each protocol has a document number. Versions are keyed by the file's SHA-256, and only one version per document can be current. Registering a new version supersedes the old one.
2. **Extract the text layer.** pdf.js reads the PDF's own text. This text is the ground truth: every quote in an answer is later checked against it.
3. **Read the page with vision.** Each page is also rendered to an image and turned into structured Markdown, with `gpt-5-mini` for text pages and `gpt-5` for flowcharts. A number guard rejects the output if it contains any quantity that isn't in the page's text layer, so the vision model can never change a dose. Flowchart passages are labelled as such in answers.
4. **Scan for tampering.** Three checks run on every page: instruction-like patterns ("ignore previous instructions"), a Jev manipulation check, and hidden text. Hidden text means a run of six or more words in the text layer that isn't visible on the rendered page, such as white text on white. Any hit quarantines the whole version.
5. **Chunk.** Pages are split into sections by their numbered headings, then into chunks of roughly 200–400 tokens. A table is always one chunk, even when it runs across a page break; the repeated header row on the next page is dropped.
6. **Align.** Each chunk is mapped back to the exact span of the PDF text it came from, by anchoring its first and last words. That span is what quotes are matched against.
7. **Tag and add a header.** Chunks are tagged with the drugs they mention, with synonyms mapped to one drug, and flagged if a drug is high-alert. Each chunk also gets a header like `Diabetic Ketoacidosis (Paediatric) v1.4 › Insulin infusion › Rate`. The header is weighted above the body in full-text search, so a match on the title or section counts for more.
8. **Embed and index.** Chunks are embedded with `text-embedding-3-large` at 1,536 dimensions. Embeddings are cached by the text's hash, so re-ingesting unchanged text costs nothing. Postgres stores a weighted `tsvector` column and an HNSW index on the vectors.

### Query time: from question to verified answer

| # | Stage | What happens |
|---|---|---|
| 0 | **Cap** | Each visitor gets 20 questions an hour and the site 300 a day. The cap is checked before any model call. |
| 1 | **Scrub** | Names, dates of birth, Medicare numbers, MRNs, phone numbers, emails and addresses are removed locally before anything is sent to a model, stored or logged. Ages and weights stay, because the dose depends on them. |
| 2 | **Rewrite** | `gpt-5-mini`, in strict structured-output mode, turns the question and the case so far into a standalone question, keyword and semantic queries, sub-questions, and a patient group (adult or child). The glossary expands ordinary abbreviations and stops on dangerous ones. A Jev manipulation check runs at the same time. If the rewrite is slow or malformed, the original question is searched instead, widened with glossary synonyms. |
| 3 | **Retrieve** | Hybrid search in one SQL round trip per query: Postgres full-text ranking and pgvector cosine similarity, top 30 from each, merged with Reciprocal Rank Fusion (k = 60). Only current versions are searched. If the patient-group filter leaves fewer than 5 hits, the search runs again without it. Ranked chunk ids are cached per question for the current corpus version. |
| 4 | **Rerank** | Jev scores each candidate for relevance and keeps those at 0.5 or above, up to 8. If Jev fails or times out (3 s), one batched `gpt-5-mini` call scores them instead (6 s). If that also fails, plain RRF order is used. |
| 5 | **Assemble** | Each kept chunk brings in its parent section. A high-alert drug always brings in that protocol's full dosing table. The context is capped at 12,000 tokens. Before any answer is written, a conflict check looks for two current protocols giving different amounts, in the same unit, of the same drug to overlapping patient groups. |
| 6 | **Answerable gate** | Jev reads the exact context the answer model will see and decides whether it can answer the question. If not, the result is "no match" with the closest protocols. |
| 7 | **Answer** | `gpt-5` streams a strict JSON answer: status first, then sentences, each with its citations and quotes. Its reasoning summary streams into the thinking panel at the same time. |
| 8 | **Verify** | An incremental parser releases a sentence only once it's complete. Each sentence is checked before it's sent: every quote must appear in its chunk's source text, every number must appear with the same unit in a quote, and Jev must agree the quote supports the sentence. A sentence that fails is dropped, and the doctor is told one was removed. |
| 9 | **Stream and store** | Every event goes out over SSE and into `query_events` with a sequence number. A dropped connection resumes from the last event it saw, and a past case replays exactly. |

Follow-up questions use the last 5 turns of the case, about 2,000 tokens. Only sentences that passed verification are remembered, and older turns are folded into a short "case so far" summary.

### Design decisions

- **Hybrid search, not vectors alone.** Clinical questions mix exact terms (drug names, units, "0.9%") with loose wording ("the bolus for a kid in shock"). Full-text search catches the exact terms and embeddings catch the paraphrases. Reciprocal Rank Fusion merges the two lists by rank, so the two kinds of score never have to be calibrated against each other.
- **Verify against the PDF's text, not the model's view of it.** Quotes and numbers are checked against the PDF text layer, not the vision Markdown or the model's context. A sentence can only cite text that's literally in the protocol.
- **Numbers are compared with their units.** The number guard normalises synonyms (microgram, mcg and µg are the same; IU means units) but never treats mg and mcg as the same unit. A dose that's right in the wrong unit fails the check.
- **Refusing is a normal result.** No match, out of scope, clarification and conflict each have their own path and their own screen. In a clinical tool, a confident wrong answer is worse than "no protocol covers this".
- **Every external dependency has a fallback and a timeout.** The rewrite falls back to the raw question and the reranker to `gpt-5-mini`, then to RRF order. An outage at one provider makes answers slower or plainer, never wrong.
- **Show the doctor what happened.** The stages, the reranking and the removed sentences all appear in the thinking panel, and every model call is traced in LangSmith. Any answer can be traced back to the passages behind it.

## Safety

| Risk | What Carrywell does | Where |
|---|---|---|
| Made-up dose | Number and quote checks on every sentence; failing sentences are removed | `lib/safety/numbers.ts`, `quotes.ts`, `verify.ts` |
| Dose arithmetic | Never calculates; high-alert medicines show the full table and a double-check reminder | `lib/protocols/answer.ts`, `SafetyStrip.tsx`, `ProtocolTables.tsx` |
| Outdated protocol | Superseded versions are excluded from search and flagged in history | `lib/ingest/register.ts`, `lib/cases/repo.ts` |
| Ambiguous abbreviation | A glossary of dangerous abbreviations asks before searching | `lib/protocols/glossary.ts`, `rewrite.ts` |
| Instructions hidden in a document | Pattern, Jev and hidden-text scans quarantine the version at ingest | `lib/ingest/scan.ts`, `lib/safety/injection.ts` |
| Manipulative question | A Jev manipulation check runs beside the rewrite, and those questions are refused | `lib/protocols/pipeline.ts` |
| Patient details leaving the site | Scrubbed locally before any model call, storage or log | `lib/safety/pii.ts` |
| Two patients mixed up | Each case is separate; past cases are read-only and a new case clears memory | `components/protocols/PastCase.tsx` |

## Engineering notes

A few parts that took more than one attempt to get right:

- **Streaming without losing anything.** Answers stream as SSE, but each event is also written to Postgres with a sequence number before it's sent. The client resumes from `Last-Event-ID` after a dropped connection. Each request carries a `client_request_id`, so a retried request attaches to the original instead of running the pipeline twice, even when both copies arrive at the same moment.
- **Answer order is part of the safety design.** Every answer reads the same way: the sentences, then one safety panel (the high-alert warning first, then any removed-sentence note), then the dosing table, then the sources. The colours keep 3:1 contrast in light and dark mode, and a unit test checks it.
- **An open demo with a cost guard.** Each browser gets a signed guest cookie on its first request, and the cookie is forwarded on that same request so the first page already has a session. The question cap runs inside one transaction under a Postgres advisory lock, together with the rows that record the question. A burst of parallel requests can't all read a count under the limit, and a test fires ten questions at once against a limit of three to prove it.
- **A synthetic corpus that can be trusted.** Each protocol starts as a fact sheet in which every number traces to a public source. `gpt-5` writes the protocol from it, and a number guard rejects any draft that adds or changes a number. Playwright renders the PDFs.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19.3, Tailwind CSS 4, Radix UI, react-pdf 11 / pdf.js 6, cmdk, next-themes |
| Streaming | Server-Sent Events from Node.js route handlers, `@microsoft/fetch-event-source`, `partial-json` for incremental JSON |
| Backend | Next.js route handlers, `proxy.ts` guest sessions with `jose`-signed cookies, Zod 4 validation |
| Data | PostgreSQL 17 + pgvector (HNSW) on Supabase, Drizzle ORM migrations, postgres.js, private Supabase Storage |
| AI | OpenAI Responses API: `gpt-5` (answers, flowchart vision), `gpt-5-mini` (rewrite, page vision, fallback rerank), `text-embedding-3-large` (1,536-d); Jev for reranking and safety checks |
| Observability | LangSmith traces for every pipeline stage |
| Testing | Vitest (unit, and integration on a real Postgres), Playwright (end to end), MSW |
| Infrastructure | Vercel (Fluid Compute, `syd1`), Supabase (`ap-southeast-2`), Docker Compose for local Postgres |

## Getting started

You'll need Node 22.12+, pnpm 9 and Docker Desktop.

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
| `TYPESAFE_API_KEY` | Jev reranker and safety checks |
| `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT` | Tracing (set `LANGSMITH_TRACING=false` to turn it off) |
| `DATABASE_URL` / `DATABASE_URL_DIRECT` | Pooled (transaction) and direct (session) Postgres URLs |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | The private `protocols` bucket, used when `STORAGE_MODE=supabase` |
| `STORAGE_MODE` | `local` serves PDFs from `data/protocols/pdf`; `supabase` uses the bucket |
| `SESSION_SECRET` | Signs the guest session cookies |
| `ANSWERS_ENABLED` | `false` turns off generation and shows passages only |
| `HOSPITAL_NAME` | Shown in the top bar |

Models, thresholds, timeouts and the question cap all live in `config/v1.json`.

</details>

To build the synthetic corpus (needs `OPENAI_API_KEY`):

```bash
pnpm corpus:check      # every fact in the fact sheets traces to a public source
pnpm corpus:generate   # gpt-5 writes each protocol; a number guard rejects drift
pnpm corpus:render     # Playwright renders the PDFs
pnpm ingest            # extract, scan, chunk, embed and index
pnpm live-check        # ask the demo questions end to end
```

The corpus has 13 protocol versions across 12 documents: adult and paediatric anaphylaxis, paediatric asthma, DKA, hyperkalaemia, IV fluids, sepsis and snakebite, opioid toxicity, pre-eclampsia, STEMI thrombolysis, and retrieval and transfer. Three of them are deliberate traps. One is a superseded anaphylaxis version that must never be used. The asthma protocol hides injected instructions and should be quarantined. And the sepsis and IV fluids protocols disagree on the septic-shock fluid bolus.

## Testing

```bash
pnpm lint && pnpm typecheck
pnpm test          # 147 unit tests, no keys or database needed
pnpm test:int      # 67 integration tests on a dedicated Postgres database
pnpm test:e2e      # 44 Playwright tests against the dev server
```

- **Integration tests** create a separate `carrywell_test` database and run the real pipeline, with model calls mocked by MSW.
- **End-to-end tests** replay recorded SSE streams, so they're deterministic and need no API keys.
- **Bugs get a failing test first.** The test reproduces the bug, then the fix makes it pass.

## Project structure

```text
app/
  (workspace)/            # case workspace and read-only past cases
  api/protocols/ask/      # POST ask (SSE) and GET resume stream
  api/cases/              # case history: list, detail, delete
  api/protocols/          # search, feedback, signed PDF file access
components/
  protocols/              # thread, answer, safety panel, source viewer, clarify, conflict, thinking panel
  shell/                  # top bar, cases menu and rail, theme switch
hooks/useAskStream.ts     # SSE client, turn reducer, resume
lib/
  protocols/              # RAG pipeline: rewrite, retrieve, rerank, assemble, answer, cap
  safety/                 # PII scrub, number guard, quote and support checks, injection patterns
  ingest/                 # register, extract, vision, scan, chunk, align, embed
  corpus/                 # fact sheets, the generator and the PDF renderer
  db/ · cases/ · http/    # Drizzle schema, case repository, SSE and idempotency helpers
proxy.ts                  # guest session per browser
config/v1.json            # models, thresholds, limits and timeouts
data/protocols/           # fact sheets, generated Markdown, PDFs, manifest
drizzle/                  # SQL migrations
scripts/                  # seed, corpus, ingest, live-check and screenshot CLIs
tests/                    # unit · integration · e2e
```

## Deployment

Production runs on Vercel in `syd1`, next to the Supabase database in Sydney (`ap-southeast-2`), with a 60 s limit on the ask function.

```bash
vercel link
vercel env add ...      # the variables above, with STORAGE_MODE=supabase
vercel deploy --prod
```

Run `pnpm db:migrate` and `pnpm ingest` against the production database once, so the protocols and the bucket are populated. Set a monthly spending limit on the OpenAI project as well; the question cap is the first guard and the spending limit is the backstop.

## What's next

- **Speed.** Answers take about 20–25 seconds today, against a 5-second target. The next steps are running the safety checks in parallel, caching rewrites, and streaming the first verified sentence sooner.
- **Evaluation.** A LangSmith eval set that measures how often the right passage is missed and how accurate the refusals are, before the corpus grows.
- **Protocol upload.** A way for a hospital to upload its own protocols, with a review step for the protocol owner.
- **Scale.** From 13 demo protocols to a real hospital's thousand-plus.

## Team

Built in a weekend for Hacks of Kindness 2026 by [Nguyen Dang Nhat](https://github.com/NhatNguyen3001) and [Vo Xuan Nhi Tran](https://github.com/xuannhi-tran).

---

<div align="center">
<sub>Built for Hacks of Kindness 2026 · Synthetic data only · Not for clinical use</sub>
</div>
