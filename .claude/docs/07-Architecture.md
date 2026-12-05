# Carrywell — Architecture

Version 1.0 · 5 Dec 2026 · Protocol assistant v1. Full rationale and detail: `docs/superpowers/specs/2026-12-05-protocol-rag-pipeline-design.md`.

---

## 1. System context

```
                ┌──────────────────────── Australia ────────────────────────┐
 Doctor ──HTTPS─►  Vercel (syd1): Next.js app                               │
 (browser)      │   ├─ React UI (RSC + client components)                   │
                │   └─ Route handlers (BFF, SSE)                            │
                │          │            │               │                   │
                │          ▼            ▼               ▼                   │
                │   Supabase Postgres   Supabase        LangSmith (APAC)    │
                │   + pgvector (Syd)    Storage (Syd)   traces · evals      │
                └──────────┼──────────────────────────────────────────────┘
                           │ (scrubbed text only)
                           ▼
                 OpenAI API (gpt-5, gpt-5-mini, embeddings)    TypeSafe Jev API (jev-1.14.0)

 Laptop: corpus scripts + ingest ──► Supabase (rows + PDFs), OpenAI (vision, headers, embeddings), Jev (scan)
```

## 2. Architectural style and patterns

| Concern | Pattern | Where |
|---|---|---|
| Overall | **Modular monolith** | One Next.js app; modules under `lib/` with clear boundaries; tools 2 and 3 would be sibling modules sharing `lib/{db,ai,tracing,safety,auth}` |
| API | **Backend-for-frontend (serverless)** | Route handlers shaped for the UI |
| Delivery | **Server-sent events with a typed event contract** | `lib/http/sse.ts`, `lib/http/events.ts` |
| Pipeline | **Pipes and filters** | `lib/protocols/pipeline.ts` composes pure-ish stages |
| Swappability | **Ports and adapters** | `Reranker` (Jev / LLM), tracer, storage (local / Supabase) |
| Retrieval | **Hybrid + RRF, retrieve-then-rerank, small-to-big, contextual retrieval** | `retrieve.ts`, `rerank/`, `assemble.ts`, ingest `enrich.ts` |
| Generation | **Grounded generation with citations + deterministic verification** | `answer.ts`, `safety/verify.ts` |
| Safety | **Layered guardrails** | ingest scan → input scrub + intent → prompt isolation → output checks → plain-text rendering |
| Resilience | **Fallback chains, timeouts, jittered retry, kill switch** | `ai/*.ts`, `pipeline.ts` |
| Consistency | **Idempotent requests, append-only event log, resumable streams** | `http/idempotency.ts`, `query_events` |
| Data | **Versioned documents, append-only audit, soft delete, idempotent ETL** | schema + `ingest/` |
| Ops | **Distributed tracing, eval-driven development, versioned config** | `tracing/`, `evals/`, `config/` |

## 3. Module boundaries

```
app/api/*  ──►  lib/protocols/pipeline  ──►  lib/protocols/{rewrite, retrieve, rerank, assemble, answer, conflict, memory, cache}
     │                 │                              │
     │                 ├──► lib/safety/{pii, verify, injection}
     │                 ├──► lib/http/{events, idempotency, rateLimit, sse}
     │                 └──► lib/tracing/langsmith
     ├──► lib/cases/repo           (history)
     └──► lib/auth/session
lib/ai/{openai, jev}   used only by lib/protocols/* and lib/ingest/*
lib/db/*               used by repos and stages, never by components
components/*           talk to the server only via /api/* and hooks/useAskStream
```

**Rules:**
- UI never imports `lib/` server modules.
- `lib/safety` has no network calls, except the Jev support check passed in as a function.
- Stages receive a `Ctx` object (config, tracer, emitter, db, clock) to keep them testable.

## 4. Ask request: sequence

```
Browser            Route /ask          Pipeline                 Postgres          OpenAI        Jev
  │ POST ask ─────────►│                   │                        │                │            │
  │                    │ rateLimit ────────┼───────────────────────►│                │            │
  │                    │ idempotency ──────┼───────────────────────►│ (insert query) │            │
  │◄── SSE open ───────│ run(ctx) ────────►│ scrub (local)          │                │            │
  │◄─ stage ───────────│◄── emit ──────────│ rewrite ───────────────┼───────────────►│ mini       │
  │◄─ interpretation ──│                   │ embed (cache?) ────────┼──────────────► │ emb        │
  │◄─ stage ───────────│                   │ hybrid SQL ───────────►│                │            │
  │◄─ refine_options ──│                   │ rerank (≤8 in flight) ─┼────────────────┼───────────►│
  │◄─ stage ───────────│                   │ assemble ─────────────►│ (sections)     │            │
  │◄─ full_table? ─────│                   │ answerable ────────────┼────────────────┼───────────►│
  │◄─ thinking … ──────│                   │ answer (stream) ───────┼───────────────►│ gpt-5      │
  │◄─ sentence … ──────│                   │  verify each + support ┼────────────────┼───────────►│
  │◄─ done ────────────│                   │ persist audit ────────►│                │            │
  │                    │ after(): flush LangSmith                   │                │            │
(every emitted event is also appended to query_events for resume)
```

## 5. Ingest: data flow

```
facts/*.yaml ─check─► src/*.md ─render─► pdf/*.pdf ─► ingest/run
   register (sha256, version, supersede) ─► extract text per page (pdfjs)
   ─► render page images ─► vision markdown (mini / gpt-5 for diagrams) ─► number guard
   ─► scan: patterns + Jev + hidden text ─► quarantine?  (stop for that page/version)
   ─► sections + chunks (tables whole, page-bounded) ─► align source_text
   ─► context headers (mini) + tags (population, drugs, high_alert) ─► embeddings (1536)
   ─► insert rows, upload PDF ─► bump corpus_state.corpus_version
```

## 6. Deployment

| Component | Platform | Region | Notes |
|---|---|---|---|
| Web + API | Vercel | `syd1` | `/api/protocols/ask` maxDuration 60 s |
| Database | Supabase Postgres + pgvector | Sydney | Pooled URL for the app, direct for migrations and ingest |
| Files | Supabase Storage | Sydney | Private; 10-minute signed URLs |
| Tracing and evals | LangSmith | APAC (Sydney) | Billing data US-only (vendor) |
| LLM | OpenAI | Vendor-hosted | Scrubbed text only; spend cap |
| Decision model | TypeSafe Jev | Vendor-hosted | Pinned 1.14.0 |

## 7. Failure handling

| Failure | Detection | Behaviour |
|---|---|---|
| Rewrite timeout (4 s) | Timeout | Raw scrubbed question for both queries, no filters |
| Embedding timeout (3 s) | Timeout | BM25 only |
| Jev error / 429 / 3 s | Error or timeout | gpt-5-mini rerank (6 s) → RRF order top 8 |
| Answerable check failure | Error or timeout | Skip the gate; rely on `not_covered` |
| Answer failure / 30 s | Error or timeout | `fallback` passages |
| Client disconnect | Stream closed | Pipeline continues; events stored; resume via `Last-Event-ID` |
| Emergency | `ANSWERS_ENABLED=false` | Search-only fallback |

## 8. Key decisions (ADR summary)

| # | Decision | Alternatives rejected | Why |
|---|---|---|---|
| 1 | Custom hybrid RAG in Postgres | OpenAI file_search; long-context stuffing | Control over ranking, version exclusion, verification, audit |
| 2 | One Next.js TypeScript app | Python backend | One codebase; LLM vision removes Python's PDF advantage |
| 3 | OpenAI models + Jev only | Claude, Cohere rerank | User decision; Jev for calibrated decisions |
| 4 | Deterministic verification after generation | Trusting citations | Zero tolerance for wrong numbers |
| 5 | No semantic answer cache | Semantic cache | Clinically different questions look similar |
| 6 | LangSmith APAC | Langfuse | Data stays in Australia without self-hosting |
| 7 | Two texts per chunk (display / source) | One text | Tables readable for the model, quotes exact for verification |
| 8 | Supabase Sydney + Vercel syd1 | Local only | Judges can try it; data residency story |
| 9 | Versioned config and prompts | Inline prompts | Audit "why did it say that?" |

## 9. Extending to tools 2 and 3 (if chosen on 6 Dec)

- **Shared:** `lib/{db,ai,tracing,safety,auth,http}`, the shell UI (top bar, theme, cases menu pattern), the design tokens.
- **New modules:** `lib/transfers/*`, `lib/credentials/*`, with their own routes, under the same patterns (SSE for transfers; a review queue for credentials).
- **New shared core:** a doctor profile (the "stays with the doctor" identity). It would be designed when scoped.
