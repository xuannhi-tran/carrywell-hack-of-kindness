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
![PostgreSQL](https://img.shields.io/badge/Postgres_17-full--text-4169E1?logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Storage_%2B_DB-3FCF8E?logo=supabase&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-gpt--5_·_gpt--5--mini-412991?logo=openai&logoColor=white)
![LangSmith](https://img.shields.io/badge/LangSmith-tracing-1C3C3C?logo=langchain&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-syd1-000000?logo=vercel&logoColor=white)

![Vitest](https://img.shields.io/badge/Vitest-147_unit_·_67_integration-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-44_e2e-2EAD33?logo=playwright&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A522.12-5FA04E?logo=nodedotjs&logoColor=white)

<br />

<img src="docs/readme/screenshots/02-answer-with-source.png" alt="Carrywell answering an adult anaphylaxis adrenaline question with four cited sentences, with the cited protocol page open and the quoted sentence highlighted" width="100%" />

</div>

> [!WARNING]
> Every protocol here is synthetic. They belong to a fictional *Wattle Creek District Hospital* and were adapted from public Australian guidelines. Nothing has been clinically reviewed, and none of it is for clinical use.

---

## Contents

- [Background](#background)
- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [How it works](#how-it-works)
- [The RAG pipeline](#the-rag-pipeline)
  - [Ingest: from PDF to searchable chunks](#ingest-from-pdf-to-searchable-chunks)
  - [Query time: from question to verified answer](#query-time-from-question-to-verified-answer)
  - [The corpus in numbers](#the-corpus-in-numbers)
  - [Measured performance](#measured-performance)
  - [Design decisions](#design-decisions)
- [Safety](#safety)
- [Engineering notes](#engineering-notes)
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
    <td width="50%"><img src="docs/readme/screenshots/01-empty-state.png" alt="Empty case with suggested questions, the Ctrl K hint and an empty Your cases list" /><br /><sub><b>Start a case.</b> A first-time visitor lands here as a private guest, with an empty "Your cases" list. The suggested questions cover the main paths (an answer, a high-alert medicine, a conflict, an abbreviation), and <kbd>Ctrl</kbd> <kbd>K</kbd> opens any protocol by name without asking anything.</sub></td>
    <td width="50%"><img src="docs/readme/screenshots/03-how-it-was-found.png" alt="The How this answer was found panel listing each pipeline step above the answer" /><br /><sub><b>How this answer was found.</b> The panel opened over a finished answer. It shows how the question was read, that 30 passages were found across 4 protocols, that 4 were kept, that the answerable check passed, and that all 4 sentences were checked against the protocol.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/05-clarification.png" alt="Clarification card asking whether MS means magnesium sulfate or morphine sulfate" /><br /><sub><b>Clarification.</b> "MS" could be magnesium sulfate or morphine sulfate, which are very different drugs. Carrywell stops before searching and asks. The glossary catches it before any search runs, so this screen appears in under a second.</sub></td>
    <td><img src="docs/readme/screenshots/06-high-alert.png" alt="High-alert insulin answer with the safety note asking the doctor to calculate the rate and have it double-checked" /><br /><sub><b>High-alert medicine.</b> Insulin for an 18 kg child. The answer gives the protocol's rules, not a calculated rate, and the safety note says so. It also shows the verifier at work: one sentence was removed because a number in it didn't match the protocol, and the doctor is told. The protocol's dosing table follows below.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/screenshots/07-conflict.png" alt="Two current paediatric protocols shown side by side because they disagree on the fluid bolus" /><br /><sub><b>Conflict.</b> The IV fluids protocol gives a 20 mL/kg bolus for a child in shock; the sepsis protocol gives 10 mL/kg. Both are current, so Carrywell shows both passages side by side, opens the first protocol's page, and writes no answer.</sub></td>
    <td><img src="docs/readme/screenshots/08-no-match.png" alt="No protocol covers hyperbaric oxygen referral, with the closest protocols listed" /><br /><sub><b>No match.</b> None of the 11 current protocols covers hyperbaric oxygen, so the answer is a plain no, with the three closest protocols in case one helps. It doesn't fall back on general medical knowledge.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/readme/screenshots/04-dark-mode.png" alt="An adrenaline answer in dark mode with the cited protocol page open and the quote highlighted" /><br /><sub><b>Dark mode.</b> An adult anaphylaxis answer: four cited sentences, and the cited page open on the right with the exact quote highlighted in the PDF. The theme is remembered between visits and applied before the first paint, so there's no flash of the wrong colours.</sub></td>
  </tr>
</table>

## Tech stack

**Language:** TypeScript 6 throughout (app, pipeline, ingest, scripts and tests).

**Frontend**
- **Next.js 16.5** (App Router, Turbopack) and **React 19.3**
- **Tailwind CSS 4** with **shadcn/ui** components on **Radix UI**, **lucide** icons, **sonner** toasts
- **react-pdf 11 / pdf.js 6** for the protocol viewer, which highlights the exact cited sentence on the page
- **cmdk** for the <kbd>Ctrl</kbd> <kbd>K</kbd> protocol finder, **next-themes** for light and dark mode
- **`@microsoft/fetch-event-source`** to read the answer stream, and **partial-json** to show the model's JSON before it finishes

**Backend**
- **Next.js route handlers** on the Node.js runtime, streaming **Server-Sent Events** with resume from `Last-Event-ID`
- **`proxy.ts`** guest sessions with **jose**-signed cookies, and a per-visitor and per-site question cap
- **Zod 4** to validate every request, model output and config file
- **p-limit** to cap concurrent calls to Jev

**AI and retrieval**
- **OpenAI Responses API**
  - `gpt-5`: answers, and reading flowcharts at ingest
  - `gpt-5-mini`: question rewrite and section picking, page reading and section summaries at ingest
- **Jev** (Typesafe): the section check, the answerable gate, prompt-injection checks and sentence-support checks
- **Reasoning over the contents** (inspired by VectifyAI's PageIndex): the rewrite call reads a table of contents of every current protocol and picks the sections, with no embeddings
- **Postgres full-text search** (`websearch_to_tsquery`, `ts_rank_cd`) as the second opinion and the outage backup
- **LangSmith**: a trace for every pipeline stage

**Data**
- **PostgreSQL 17** on **Supabase**
- **Drizzle ORM** for the schema and migrations, **postgres.js** for queries
- **Supabase Storage** (private bucket) for the protocol PDFs

**Ingest and corpus tooling**
- **marked** to split each page's markdown into sections and tables
- **@napi-rs/canvas** with pdf.js to render PDF pages to images for the vision model
- **Playwright** to render the synthetic protocols to PDF, and **yaml** for their fact sheets

**Testing and quality**
- **Vitest**: 152 unit tests and 67 integration tests on a real Postgres
- **Playwright**: end-to-end tests in a real browser
- **MSW** to mock the OpenAI and Jev APIs in tests
- **ESLint** and **Prettier**

**Infrastructure**
- **Vercel** (Fluid Compute, Sydney `syd1`) and **Supabase** (Sydney `ap-southeast-2`), so the app and database sit in the same region
- **Docker Compose** for a local Postgres 16 (`pgvector/pgvector:pg16`, the image the project started on)
- **pnpm** and **tsx** for the scripts (`seed`, `corpus`, `ingest`, `live-check`, `bench`)

## How it works

Carrywell is a single Next.js app on Vercel, in the Sydney region next to its Supabase database. The proxy gives each new browser a signed guest cookie. Route handlers run the pipeline and stream the answer back over Server-Sent Events. Postgres holds the protocols, their sections and chunks, the cases, and every event that was streamed. The PDFs sit in a private Supabase Storage bucket and are served through signed URLs.

<img src="docs/readme/architecture.png" alt="System architecture: web UI, guest-session proxy, ask API, RAG pipeline, cases and protocols API, OpenAI, Jev, LangSmith, Postgres, Supabase Storage and the offline ingest CLI" width="100%" />

**Reading the architecture diagram.** Green arrows are the path a question takes; grey arrows are supporting calls; the dashed lines go to outside services.

- **Carrywell web UI** (left) is the only thing the doctor touches: the conversation, the "Your cases" list and the PDF viewer. It sends a question over HTTPS and reads the answer back as a stream of Server-Sent Events, so steps and sentences appear as soon as they exist.
- **Guest session** (`proxy.ts`) runs before every page and API call. A browser without a valid cookie gets a signed one holding a random guest id, and the cookie is attached to that same request, so the very first page already has a session. Every route below reads that id, which is why each browser only ever sees its own cases.
- **Ask API** takes the question, checks it against the question cap, starts the pipeline and streams its events. If the connection drops, a second endpoint replays the stream from the last event the browser saw.
- **RAG pipeline** is where the work happens (detailed in the next section). It calls **OpenAI** to rewrite the question, pick the protocol sections and write the answer, calls **Jev** to check the sections and run the safety checks, and sends a trace of every stage to **LangSmith**.
- **Cases & protocols API** serves everything that isn't a new question: the case list and past cases, the <kbd>Ctrl</kbd> <kbd>K</kbd> protocol search, feedback, and short-lived signed links to the PDFs.
- **Supabase** holds the data. Postgres stores the sections with their one-line summaries, the chunks and their full-text index, the cases, and every streamed event. The Storage bucket holds the PDFs privately.
- **Ingest CLI** (bottom) runs from a laptop, not on Vercel. It uploads PDFs to the bucket and writes sections, summaries and chunks to Postgres. The app itself never writes to the protocol tables.

From the doctor's side it looks like this. Every question ends in one of a handful of outcomes, and the dead ends are as deliberate as the answers.

<img src="docs/readme/workflow.png" alt="Clinician workflow: open the link, ask a question, watch the steps, then a checked answer, a clarification, a conflict, no match, out of scope or passages only; follow up, start a new case or reopen a past case" width="100%" />

**Reading the workflow diagram.** Each horizontal band is a lane: what the doctor does (02), what the answer area shows (03), what happens in the case list (01), and the ways a question can end without a single answer (EX, in red). Green arrows are the usual path.

1. **Open the link.** No sign-in: the first visit creates a private guest session, and the doctor lands on an empty case with suggested questions. <kbd>Ctrl</kbd> <kbd>K</kbd> opens any protocol by name without asking anything.
2. **Ask a question.** The question appears in "Your cases" straight away, marked as asking, and the answer streams in.
3. **How this answer was found.** While the answer is being written, this panel lists each step as it finishes: how the question was read, how many passages were found and kept, and the model's reasoning summary. It folds away into a "Thought for N s" chip once the answer is done.
4. **Checked answer.** Sentences appear one by one, each with a numbered source tag. The first source opens beside the answer with the quoted text highlighted. For a high-alert medicine the protocol's full dosing table comes with it.
5. **Follow up or start again.** A follow-up stays in the same case and uses the earlier answers as background. "New case" clears that memory so two patients never mix. A past case reopens read-only, and if it cited a protocol that has since been replaced, a banner says so.

The red lane covers the other endings, each with its own screen:

- **Which medicine?** A dangerous abbreviation such as "MS" stops the search and asks. Picking an option re-asks with the meaning spelled out.
- **Out of scope.** The question isn't clinical, or it tries to manipulate the model ("ignore your instructions").
- **No protocol covers it.** Nothing in the corpus answers it, so Carrywell says so and lists the closest protocols.
- **Protocols disagree.** Two current protocols give different amounts, so both passages are shown side by side and no answer is written.
- **Passages only.** The answer model failed or timed out, or none of its sentences passed verification. The doctor gets the retrieved passages to read directly instead of an unchecked answer.

## The RAG pipeline

The pipeline has two halves. Ingest runs offline and turns protocol PDFs into verified, tagged chunks and a table of contents. Query time runs on every question: it finds the right sections, writes an answer, and checks each sentence before showing it.

<img src="docs/readme/rag-pipeline.png" alt="RAG pipeline: the query path from question cap and PII scrub through the rewrite and section pick, loading sections, the Jev section check, context assembly, the answerable gate, generation and per-sentence verification, and the ingest path from fact sheets to the protocol index" width="100%" />

**Reading the RAG diagram.** The five columns are the kinds of work (in and out, guards, model calls, the index, ranking and checks), and the rows are the two halves.

- **The top two rows are query time.** A question enters at the browser (second row, left) and moves right: the question cap and PII scrub, the rewrite (which also reads the protocol contents and picks sections), loading those sections from the protocol index, then the Jev section check. It turns up into the top row and comes back left: context assembly, the answerable gate, the gpt-5 answer, and sentence verification. Only checked sentences are written to `query_events`, and the browser reads them from there over SSE.
- **The bottom two rows are ingest.** Fact sheets become PDFs (bottom row, left to right), each PDF is registered as a version and read page by page, and the guardrail scan either quarantines a version or passes its pages up to chunking and summarizing. Clean sections and chunks land in the protocol index, the same box retrieval reads from, and the PDFs go to Supabase Storage for the viewer.
- **Colours:** green arrows carry the main data, red dashed arrows are policy decisions (scrubbed text, quarantined pages), and purple boxes are where data is stored.

### Ingest: from PDF to sections and a table of contents

Ingest runs from a laptop with `pnpm ingest` and writes to the same Postgres the app reads. Each step is there because a later step depends on it.

1. **Register the version.** Each protocol has a document number. Versions are keyed by the file's SHA-256, and only one version per document can be current. Registering a new version supersedes the old one.
2. **Extract the text layer.** pdf.js reads the PDF's own text. This text is the ground truth: every quote in an answer is later checked against it.
3. **Read the page with vision.** Each page is also rendered to an image and turned into structured Markdown, with `gpt-5-mini` for text pages and `gpt-5` for flowcharts. A number guard rejects the output if it contains any quantity that isn't in the page's text layer, so the vision model can never change a dose. Flowchart passages are labelled as such in answers.
4. **Scan for tampering.** Three checks run on every page: instruction-like patterns ("ignore previous instructions"), a Jev manipulation check, and hidden text. Hidden text means a run of six or more words in the text layer that isn't visible on the rendered page, such as white text on white. Any hit quarantines the whole version.
5. **Chunk.** Pages are split into sections by their numbered headings. Text inside a section is packed into chunks of up to 1,600 characters (about 400 tokens), and a chunk never crosses a section boundary, so it always keeps its heading's meaning. A table is always one chunk, even when it runs across a page break; the repeated header row on the next page is dropped.
6. **Align.** Each chunk is mapped back to the exact span of the PDF text it came from, by anchoring its first and last words. That span is what quotes are matched against.
7. **Tag and add a header.** Chunks are tagged with the drugs they mention, with synonyms mapped to one drug, and flagged if a drug is high-alert. Each chunk also gets a header like `Diabetic Ketoacidosis (Paediatric) v1.4 › Insulin infusion › Rate`. The header is weighted above the body in full-text search, so a match on the title or section counts for more.
8. **Summarize and index.** Each section gets a one-line summary from `gpt-5-mini` (at most 20 words) saying what it covers: the topic, the patient group and the medicines it names. A summary may not contain a digit, so a dose can never reach the picker from a summary; one that does is discarded. The summaries, headings and pages make up the table of contents the picker reads. Postgres also keeps a weighted `tsvector` column for the full-text backup.

### Query time: from question to verified answer

| # | Stage | What happens |
|---|---|---|
| 0 | **Cap** | Each visitor gets 5 questions an hour and 20 in any 24 hours, and the whole site 300 a day. The cap is checked before any model call. |
| 1 | **Scrub** | Names, dates of birth, Medicare numbers, MRNs, phone numbers, emails and addresses are removed locally before anything is sent to a model, stored or logged. Ages and weights stay, because the dose depends on them. |
| 2 | **Rewrite** | `gpt-5-mini`, in strict structured-output mode, turns the question and the case so far into a standalone question, keyword queries, sub-questions, and a patient group (adult or child). The same call reads the protocol contents (one line per section of every current protocol: heading, pages, `[table]`/`[high-alert]`/`[flowchart]` flags and its summary, about 5,500 tokens) and picks up to 6 sections, each with a reason. The contents come first, inside a per-request tagged block treated as data, so prompt caching applies and instructions in them are ignored. The glossary expands ordinary abbreviations and stops on dangerous ones. A Jev manipulation check runs at the same time. If the rewrite is slow (14 s) or malformed, the original question goes to full-text search instead, widened with glossary synonyms. |
| 3 | **Retrieve** | The picked sections are loaded whole, with all their chunks. A ref the model invents is dropped, never trusted. If the picker picks nothing, Postgres full-text search gives a second opinion and its best sections go on to the same checks; if the rewrite failed, full-text search is the backup. Only current versions are ever read. |
| 4 | **Section check** | Jev scores each whole section for relevance and keeps those at 0.5 or above. If Jev fails or times out (3 s), the picker's order is kept. |
| 5 | **Assemble** | The kept sections go into the context whole. A high-alert drug always brings in that protocol's dosing tables (its other tables, such as document details, stay out), and a table is shown only if the answer cites its protocol. The context is capped at 12,000 tokens. Before any answer is written, a conflict check looks for two current protocols giving different amounts, in the same unit, of the same drug to overlapping patient groups. |
| 6 | **Answerable gate** | Jev reads the exact context the answer model will see and decides whether it can answer the question. If not, the result is "no match" with the closest protocols. If Jev is unavailable, `gpt-5-mini` makes the same yes/no call. |
| 7 | **Answer** | `gpt-5` streams a strict JSON answer: status first, then sentences, each with its citations and quotes. Its reasoning summary streams into the thinking panel at the same time. |
| 8 | **Verify** | An incremental parser releases a sentence only once it's complete. Each sentence is checked before it's sent: every quote must appear in its chunk's source text, every number must appear with the same unit in a quote, and Jev (or `gpt-5-mini`, if Jev is unavailable) must agree the quote supports the sentence. A sentence that fails is dropped, and the doctor is told one was removed. |
| 9 | **Stream and store** | Every event goes out over SSE and into `query_events` with a sequence number. A dropped connection resumes from the last event it saw, and a past case replays exactly. |

Follow-up questions use the last 5 turns of the case, about 2,000 tokens. Only sentences that passed verification are remembered, and older turns are folded into a short "case so far" summary.

### The corpus in numbers

Counted from the production database after ingest:

| | |
|---|---|
| Protocol documents | 12 |
| Versions | 13: 11 current, 1 superseded, 1 quarantined |
| Pages | 55 (46 in current versions) |
| Sections | 124 (115 in current versions, each with a one-line summary) |
| Chunks | 162, of which 147 are searchable (current versions only) |
| Average chunk | about 540 characters (roughly 135 tokens) |
| Table chunks | 22 |
| Chunks flagged high-alert | 21 |
| Passages from flowcharts | 2 |
| Distinct drugs tagged | 17 |
| Glossary | 58 entries: 22 abbreviations, 8 synonym groups, 28 drugs (14 of them high-alert) |
| Table of contents | 115 lines, about 5,500 tokens |

The documents are adult and paediatric anaphylaxis, paediatric asthma, DKA, hyperkalaemia, IV fluids, sepsis and snakebite, opioid toxicity, pre-eclampsia, STEMI thrombolysis, and retrieval and transfer. Three of them are deliberate traps:

- a superseded anaphylaxis version that must never be used;
- an asthma protocol with hidden injected instructions, which ingest quarantines;
- sepsis and IV fluids protocols that disagree on the septic-shock fluid bolus.

### Measured performance

`pnpm bench` asks real questions over HTTP, the way a browser does, and times each one. The numbers in this section were measured on 6 December 2026, with the earlier hybrid retrieval; the switch to reading the contents is measured in the next section. They come from a production build running on a laptop, using the Sydney Supabase database and the live OpenAI and Jev APIs: 12 questions, asked twice, 24 runs in all.

| Measure | Median | p90 | Range |
|---|---|---|---|
| First pipeline step on screen | 4.9 s | 5.9 s | 0.6–6.9 s |
| **First verified sentence (time to first token)** | **15.0 s** | **24.2 s** | 10.9–31.0 s |
| Whole answer, start to finish | 16.5 s | 25.2 s | 12.0–31.4 s |
| Any question, start to finish | 16.0 s | 31.0 s | 0.7–32.8 s |

The time to first token is measured to the first sentence the doctor can actually read, which is after verification, not to the model's first raw token. Where the time goes, as medians for the answered questions:

| Stage | Median | p90 |
|---|---|---|
| Rewrite (`gpt-5-mini`) | 4.3 s | 5.1 s |
| Hybrid retrieval (before the switch below) | 0.4 s | 0.6 s |
| Rerank (Jev, before the switch below) | 0.8 s | 0.9 s |
| Answerable gate (Jev) | 0.2 s | 0.2 s |
| Answer and verification (`gpt-5`, streamed) | 10.7 s | 18.9 s |

Retrieval and ranking take about 1.4 seconds together. Almost all the time is in the two model calls, which points to where speed work should go (see [What's next](#whats-next)). Questions that end early are fast: a clarification takes under a second and a "no match" about 6–9 seconds.

What the 24 runs produced:

| Question type | Runs | Result |
|---|---|---|
| Covered by a protocol | 18 | 13 answered, 3 "no match" (retrieval or gating missed), 2 passages only (no sentence passed verification) |
| Designed to refuse or ask | 6 | 6 of 6 as designed: conflict 2/2, no match 2/2, clarification 2/2 |

The verifier removed 23 sentences across the run, each because it failed the number, quote or support check, so none of them reached the screen. The three misses are the clearest thing to improve: two were the same maintenance-fluids question, and one was a DKA question that was answered in the other round.

### Retrieval: from hybrid vectors to reasoning over the contents

Carrywell first found passages with hybrid search: pgvector cosine similarity and Postgres full-text search over 400-token chunks, merged with Reciprocal Rank Fusion and reranked by Jev. It worked, but it scored chunks, and a protocol isn't a bag of chunks. A dose table means nothing without the heading above it that says which patient and which situation it's for, and similarity scores can't see that structure.

On 11 December it was replaced with an approach inspired by [VectifyAI's PageIndex](https://github.com/VectifyAI/PageIndex): reasoning over a table of contents instead of searching vectors. PageIndex is the idea, not a dependency; the code is Carrywell's own, in TypeScript.

- **At ingest**, each section gets a one-line summary with no numbers in it.
- **At query time**, the rewrite call (already there, on `gpt-5-mini`) also reads the table of contents of every current protocol and picks up to 6 sections, each with a reason. Picked sections are loaded whole, and Jev checks each one.
- **Full-text search stays**, as a second opinion when the picker finds nothing and as the backup when the rewrite call fails.
- **Removed**: the embedding model, the vector column and HNSW index, Reciprocal Rank Fusion, the `gpt-5-mini` fallback reranker, and two caches.

Both versions were run against the same production database, side by side in the same few minutes, so the OpenAI conditions were identical:

| Same 12 questions, run at the same time | Hybrid vectors | Contents tree |
|---|---|---|
| Covered questions where the right sections were found | 8 of 9 | 8 of 9 |
| Answered with verified sentences | 2 | 2 |
| Answer model hit its 30 s limit (passages shown instead) | 7 | 7 |
| "No match" | 2 | 2 |
| Asked which medicine "MS" means | 1 | 1 |
| First verified sentence, median | 20.4 s | 17.9 s |
| Sections sent to the answer model per question | 5.0 | 2.6 |

Retrieval quality held, with a smaller index, no embedding calls, and half as much text for `gpt-5` to read. The one miss in both versions is the maintenance-fluids question: the picker finds the right section and Jev agrees, but the answerable gate decides it can't answer for a 20 kg child. Retrieval is now well ahead of the answer stage: on that day `gpt-5` hit its 30-second limit on more than half the questions, in both versions.

In a separate run of 36 questions, the picker picked nothing 6 times. Three were the hyperbaric-oxygen question, which no protocol covers, where the full-text second opinion also found nothing relevant, as designed. The other three exposed a bug: the model sometimes wrote a section's heading instead of its ref (`Contraindication screening (p2-2)` instead of `S23`). The prompt now says so plainly, and a heading that exactly one section has is accepted. With the picker switched off, full-text search alone found the right sections for 7 of 9 covered questions, so an outage of the rewrite call costs quality, not correctness.

**The trade-off.** The rewrite call now reads about 5,500 tokens of contents, so it takes about 6 seconds instead of 4. Prompt caching helps here, because the contents come first in the prompt and change only when the corpus does. The extra second and a half is more than repaid at the answer stage.

**Scaling.** One table of contents fits comfortably in a prompt up to a few hundred sections. Past that, the plan is two steps: pick protocols from one-paragraph document summaries, then run the same section picker over only those protocols' contents. The data model already allows it; a document summary is one more column.

### Design decisions

- **Read the contents, don't score chunks.** A hospital protocol is organized like a book: the dose table sits under the heading that says which patient it's for. Scoring 400-token chunks by similarity loses that structure. A model reading the table of contents picks sections the way a clinician flips to them, and whole sections reach the answer model, so a dose never arrives without its heading. Full-text search stays as the second opinion and the outage backup (see below).
- **Verify against the PDF's text, not the model's view of it.** Quotes and numbers are checked against the PDF text layer, not the vision Markdown or the model's context. A sentence can only cite text that's literally in the protocol.
- **Numbers are compared with their units.** The number guard normalises synonyms (microgram, mcg and µg are the same; IU means units) but never treats mg and mcg as the same unit. A dose that's right in the wrong unit fails the check.
- **Refusing is a normal result.** No match, out of scope, clarification and conflict each have their own path and their own screen. In a clinical tool, a confident wrong answer is worse than "no protocol covers this".
- **Every external dependency has a fallback and a timeout.** The rewrite falls back to full-text search on the raw question, the Jev section check to the picker's order, and Jev's three safety checks to `gpt-5-mini`. An outage at one provider makes answers slower or plainer, never wrong.
- **Show the doctor what happened.** The stages, the picked sections and the removed sentences all appear in the thinking panel, and every model call is traced in LangSmith. Any answer can be traced back to the passages behind it.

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
- **Running out of AI credit.** An out-of-credit refusal pauses that provider for five minutes. For OpenAI that is a 429 with a billing code such as `credit_balance_exhausted`; for Jev, whose docs don't name one, it is a refused key or three failures in a row. While a provider is paused, questions skip it instead of paying for a doomed call and a retry, and the pause is logged as an error for the operator. With OpenAI out, search drops to keywords only and the doctor sees the matching passages with a plain note that written answers are paused. With Jev out, `gpt-5-mini` runs the same three safety checks (prompt injection, answerable, sentence support), and the answer carries a note that a backup checked it. The checks are never silently skipped.
- **A synthetic corpus that can be trusted.** Each protocol starts as a fact sheet in which every number traces to a public source. `gpt-5` writes the protocol from it, and a number guard rejects any draft that adds or changes a number. Playwright renders the PDFs.

## Getting started

You'll need Node 22.12+, pnpm 9 and Docker Desktop.

```bash
git clone https://github.com/xuannhi-tran/carrywell-hack-of-kindness.git
cd carrywell-hack-of-kindness
pnpm install
cp .env.example .env.local        # fill in the keys below

pnpm db:up                        # local Postgres on :54329
pnpm db:migrate && pnpm db:seed
pnpm dev                          # http://localhost:3000
```

<details>
<summary><b>Environment variables</b></summary>

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Rewrite and section picking, answers, vision and section summaries |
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
pnpm bench http://localhost:3000   # time real questions over HTTP (costs API credit)
```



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
scripts/                  # seed, corpus, ingest, live-check, bench and screenshot CLIs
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

- **Speed.** The first verified sentence takes a median of 15 seconds, against a 5-second target. The benchmark shows where to look: the rewrite takes over 4 seconds and the answer about 11. The next steps are a faster rewrite model or skipping the rewrite for simple questions, running each sentence's support check in parallel with generation, and a longer fixed prompt prefix so OpenAI's prompt caching applies.
- **Retrieval quality.** Three of 18 answerable runs came back as "no match". A LangSmith eval set of questions with known answers would measure recall and refusal accuracy on every change, before the corpus grows.
- **Protocol upload.** A way for a hospital to upload its own protocols, with a review step for the protocol owner.
- **Scale.** From 12 demo protocols to a real hospital's thousand-plus.

## Team

Built in a weekend for Hacks of Kindness 2026 by [Nguyen Dang Nhat](https://github.com/NhatNguyen3001) and [Vo Xuan Nhi Tran](https://github.com/xuannhi-tran).

---

<div align="center">
<sub>Built for Hacks of Kindness 2026 · Synthetic data only · Not for clinical use</sub>
</div>
