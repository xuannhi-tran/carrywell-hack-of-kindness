# Carrywell — Technical Requirements Document (TRD)

Version 1.0 · 5 Dec 2026 · Scope: protocol assistant v1
Authoritative detail: `docs/superpowers/specs/2026-12-05-protocol-rag-pipeline-design.md` (the "spec"). This TRD states the binding technical requirements and where each is specified.

---

## 1. Technology stack (fixed)

| Layer | Technology | Notes |
|---|---|---|
| Language | TypeScript (strict) | One language end to end |
| App framework | Next.js, App Router, React | Latest stable at install; route handlers as the backend |
| Styling | Tailwind CSS v4 | Tokens from `.claude/design/tokens.css` |
| Components | shadcn/ui (Radix) | Copied into `components/ui` |
| PDF viewer | react-pdf (PDF.js) | Text layer used for highlighting |
| UI helpers | react-resizable-panels, cmdk, sonner, lucide-react, next-themes | |
| Forms | react-hook-form + zod | |
| SSE client | @microsoft/fetch-event-source | POST + resume with `Last-Event-ID` |
| Partial JSON | partial-json | Parse the streamed structured answer |
| Database | Postgres 15+ with pgvector (Supabase, Sydney) | Local: Docker `pgvector/pgvector:pg16` |
| ORM / migrations | Drizzle ORM + drizzle-kit | Hybrid query written in raw SQL |
| File storage | Supabase Storage (private bucket `protocols`) | Signed URLs |
| LLM | OpenAI Responses API: `gpt-5`, `gpt-5-mini` | `openai` npm SDK |
| Embeddings | OpenAI `text-embedding-3-large`, `dimensions: 1536` | |
| Decision model | TypeSafe Jev, pinned `jev-1.14.0`, `POST https://api.typesafe.ai/v1/systemone` | Only non-OpenAI AI |
| Tracing and evals | LangSmith (US region for the hackathon; APAC before real use), `langsmith` npm | `wrapOpenAI`, `traceable`, `evaluate` |
| Auth (demo) | Passcode → signed cookie via `jose` | One demo user |
| PDF text / render (ingest) | pdfjs-dist, @napi-rs/canvas | Node scripts |
| Corpus PDFs | Playwright `page.pdf()` from an HTML template | |
| Tests | Vitest (unit and integration), Playwright (end to end) | |
| Hosting | Vercel (functions pinned to `syd1`) | |

## 2. Environment variables (all server-side only)

```
OPENAI_API_KEY=
TYPESAFE_API_KEY=
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=
LANGSMITH_ENDPOINT=            # APAC API URL from the LangSmith regions FAQ
LANGSMITH_PROJECT=carrywell-protocols
DATABASE_URL=                  # Supabase pooled connection (transaction mode) for the app
DATABASE_URL_DIRECT=           # direct connection for migrations and ingest
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=     # server only: storage signed URLs
DEMO_PASSCODE=
SESSION_SECRET=                # 32+ bytes, signs the session cookie
ANSWERS_ENABLED=true           # kill switch
CONFIG_VERSION=v1              # selects config/v1.json
HOSPITAL_NAME="Wattle Creek District Hospital"
```

Validated at boot by zod (`lib/config/env.ts`). A missing or invalid value fails fast.

## 3. Model and pipeline configuration (`config/v1.json`)

| Key | Value |
|---|---|
| `models.answer` | `gpt-5`, reasoning `{ effort: "medium", summary: "auto" }` (effort tuned on the eval) |
| `models.small` | `gpt-5-mini` (rewrite, headers, vision pages, fallback rerank, case summary) |
| `models.vision_diagram` | `gpt-5` |
| `models.embedding` | `text-embedding-3-large`, 1536 dims |
| `jev.model` | `jev-1.14.0` |
| `jev.relevance_threshold` | 0.5 (tuned) |
| `jev.answerable_threshold` | 0.5 (tuned) |
| `jev.support_threshold` | 0.5 (tuned) |
| `jev.max_in_flight` | 8 |
| `retrieval.k_each` | 30 (BM25 and vector) |
| `retrieval.rrf_k` | 60 |
| `retrieval.keep` | 8 |
| `retrieval.population_min_hits` | 5 |
| `context.max_tokens` | 12000 |
| `memory.turns` | 5 |
| `memory.max_tokens` | 2000 |
| `answer.max_output_tokens` | 1500 |
| `limits.question_max_chars` | 1000 |
| ~~`limits.rate`~~ | ~~20 per 600 s per session + IP~~ *(dropped 5 Dec)* |
| `timeouts_ms` | rewrite 4000 · embed 3000 · jev_rerank 3000 · llm_rerank 6000 · answerable 2000 · answer 30000 |
| `session.idle_minutes` | 30 |
| `skeleton.show_after_ms` | 300 |

Prompts live in `config/prompts/*.md`. Every query row and trace records `config_version`.

## 4. API (route handlers)

| Method and path | Purpose | Response |
|---|---|---|
| `POST /api/auth/passcode` | Exchange the passcode for a session cookie | 204 / 401 |
| `POST /api/protocols/ask` | Ask; body `{ client_request_id, session_id?, question, clarification?, override?, refines_query_id? }` | SSE stream |
| `GET /api/protocols/ask/:queryId/stream` | Resume with `Last-Event-ID` | SSE stream |
| `GET /api/protocols/:versionId/file` | Protocol PDF (302 to a signed URL) | PDF |
| `GET /api/protocols/search?q=` | Title search for Ctrl+K | JSON |
| `POST /api/protocols/feedback` | `{ query_id, value: "up"\|"down" }` | 204 |
| `GET /api/cases` | List the user's cases | JSON |
| `GET /api/cases/:id` | Read-only case with turns | JSON |
| `DELETE /api/cases/:id` | Soft delete one | 204 |
| `DELETE /api/cases` | Clear all | 204 |

**SSE event types:** `stage`, `thinking`, `interpretation`, `refine_options`, `clarification_needed`, `no_match`, `sentence`, `unverified_sentence_dropped`, `full_table`, `conflict`, `retract`, `documents`, `out_of_scope`, `unverified`, `fallback`, ~~`rate_limited`~~, `done`. Payloads are in spec §9. Each event carries `id: <seq>`.

## 5. Performance requirements

- **p50 targets:**
  - PII scrub < 20 ms;
  - rewrite ≤ 1.5 s;
  - retrieval ≤ 300 ms;
  - rerank ≤ 2 s;
  - **first verified sentence ≤ 5 s**;
  - complete ≤ 12 s.
- **Function `maxDuration`:** 60 s on `/api/protocols/ask`, covering the ~45 s worst case.
- **PDF route:** long `Cache-Control` (immutable per version id).

## 6. Security and privacy requirements

| ID | Requirement |
|---|---|
| SEC-1 | PII scrub runs before any model call, storage or log. No raw question in logs (unit-tested) |
| SEC-2 | All secrets server-only. No `NEXT_PUBLIC_` secrets |
| SEC-3 | Passcode gate, httpOnly + Secure + SameSite=Lax cookie, signed with `SESSION_SECRET` |
| SEC-4 | ~~Rate limit 20 / 10 min per session + IP.~~ *(dropped 5 Dec)* Question ≤ 1,000 chars |
| SEC-5 | Model output rendered as plain text only (no HTML, markdown, links or images) |
| SEC-6 | Ingest injection scan, hidden-text check and quarantine. Nonce-delimited data blocks in prompts |
| SEC-7 | Answer model has no tools. Chunk-id allow-list on citations |
| SEC-8 | Storage bucket private. File access only via the server route |
| SEC-9 | Data stays in Australian regions (Vercel `syd1`, Supabase Sydney). LangSmith runs in the US region for the hackathon *(hackathon: US region, 5 Dec — traces hold only scrubbed questions and synthetic text; APAC before real use)* |
| SEC-10 | OpenAI project spend cap set |

## 7. Observability requirements

- One LangSmith trace per question. Child runs: `pii_scrub`, `rewrite`, `embed_query`, `hybrid_search`, `jev_rerank`, `assemble_context`, `jev_answerable`, `answer`, `verify`. Tags: `session_id`, `turn_no`, `query_id`, `config_version`.
- Flush with `client.awaitPendingTraceBatches()` inside Next.js `after()` and in `finally`.
- The `queries` table is the durable audit trail. Thumbs up/down is written to both.

## 8. Testing requirements

| Level | Tool | Must cover |
|---|---|---|
| Unit | Vitest | PII scrub; number + unit extraction (mg ≠ mcg); quote normalisation; chunk allow-list; RRF; sentence streaming parser; idempotency; event replay; injection patterns; glossary matching (incl. epinephrine → adrenaline) |
| Integration | Vitest + Docker Postgres | Migrations; hybrid search (superseded excluded); ingest of fixture PDFs; pipeline with mocked OpenAI and Jev |
| Evals | LangSmith `evaluate` | §11 metrics; zero-tolerance safety |
| End to end | Playwright | Ask → answer → source highlight; clarification; no-match; New case; delete case; reconnect mid-stream; theme |

CI: `npm run lint && npm run typecheck && npm test` on every push, once the repo exists. The eval runs on demand and before the demo.

## 9. Deployment requirements

- **Vercel project:** root = repo root; region `syd1`; env vars from §2.
- **Supabase project** (Sydney):
  - run migrations;
  - enable the `vector` extension;
  - create the private bucket `protocols`.
- **LangSmith:** APAC organisation; projects `carrywell-protocols`, `-dev`, `-eval`.
- **Ingest:** runs from a laptop with `DATABASE_URL_DIRECT`.
- **After ingest:** `npm run warm` pre-computes the demo example answers.

## 10. Constraints and assumptions

- Synthetic data only. Every PDF page carries "SYNTHETIC: NOT FOR CLINICAL USE".
- Desktop-first (≥ 1280 px), wrapping gracefully down to phone width.
- The team has no clinician, so correctness comes from provenance (spec §10a).
- The GitHub repo and API keys are provided by the user later. Nothing in the plan requires them before Task 1's local setup.
