# Carrywell — Backend Schema

Version 1.0 · 5 Dec 2026 · Postgres 15+ with `pgvector` (Supabase, Sydney). Source of truth in code: `lib/db/schema.ts` (Drizzle), which generates `drizzle/0000_init.sql`. The SQL below is the intended result. The tsvector generated column, HNSW index and partial unique index are added by hand in the same migration.

---

## 1. Entity overview

```
documents 1─* document_versions 1─* pages 1─* (ingest_quarantine)
                       │ 1─* sections 1─* chunks
users 1─* sessions 1─* queries 1─* query_events
glossary · corpus_state · ~~rate_limits~~ · retrieval_cache · embedding_cache · example_answers
```

## 2. DDL

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Corpus ───────────────────────────────────────────────────────────────
CREATE TABLE documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_number    text NOT NULL UNIQUE,                 -- e.g. WCDH-CLIN-014
  title         text NOT NULL,
  department    text NOT NULL,
  population    text[] NOT NULL DEFAULT '{}'          -- adult | paediatric | obstetric | neonatal
);

CREATE TABLE document_versions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id   uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version       text NOT NULL,                        -- "3.2"
  status        text NOT NULL CHECK (status IN ('current','superseded','quarantined')),
  approved_on   date NOT NULL,
  review_due    date NOT NULL,
  file_path     text NOT NULL,                        -- storage key in bucket "protocols"
  sha256        text NOT NULL UNIQUE,
  page_count    int  NOT NULL,
  sources       jsonb NOT NULL DEFAULT '[]',          -- [{title,url}] "Adapted from"
  trap_labels   text[] NOT NULL DEFAULT '{}',         -- superseded|conflict|high_alert|flowchart|poisoned|overdue
  ingested_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version)
);
-- at most one current version per document
CREATE UNIQUE INDEX one_current_version ON document_versions(document_id) WHERE status = 'current';

CREATE TABLE pages (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id     uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  page_no        int  NOT NULL,
  extracted_text text NOT NULL,                       -- PDF text layer: ground truth for quotes
  markdown       text NOT NULL,                       -- vision rewrite
  is_diagram     boolean NOT NULL DEFAULT false,
  ingest_flags   text[] NOT NULL DEFAULT '{}',        -- number_mismatch|low_text|hidden_text|injection
  UNIQUE (version_id, page_no)
);

CREATE TABLE ingest_quarantine (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      uuid NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  reason       text NOT NULL CHECK (reason IN ('injection_pattern','injection_jev','hidden_text')),
  detail       jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  reviewed_by  text,
  reviewed_at  timestamptz
);

CREATE TABLE sections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id    uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  ord           int  NOT NULL,
  heading_path  text NOT NULL,                        -- "3. Immediate management"
  page_start    int  NOT NULL,
  page_end      int  NOT NULL,
  markdown      text NOT NULL
);

CREATE TABLE chunks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id      uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  version_id      uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  ord             int  NOT NULL,
  page_start      int  NOT NULL,
  page_end        int  NOT NULL,
  display_md      text NOT NULL,
  source_text     text NOT NULL,                      -- quotes must match this
  context_header  text NOT NULL,
  is_table        boolean NOT NULL DEFAULT false,
  derived         boolean NOT NULL DEFAULT false,     -- from a flowchart
  high_alert      boolean NOT NULL DEFAULT false,
  drugs           text[] NOT NULL DEFAULT '{}',
  population      text[] NOT NULL DEFAULT '{}',
  tsv             tsvector GENERATED ALWAYS AS (
                    setweight(to_tsvector('english', context_header), 'A') ||
                    setweight(to_tsvector('english', source_text), 'B')) STORED,
  embedding       vector(1536) NOT NULL,
  embed_model     text NOT NULL                        -- "text-embedding-3-large@1536"
);
CREATE INDEX chunks_tsv_gin     ON chunks USING gin (tsv);
CREATE INDEX chunks_emb_hnsw    ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX chunks_version     ON chunks (version_id);
CREATE INDEX chunks_population  ON chunks USING gin (population);
CREATE INDEX chunks_drugs       ON chunks USING gin (drugs);

CREATE TABLE glossary (
  term                    text PRIMARY KEY,           -- lower-case: "ms", "af", "epinephrine"
  expansions              text[] NOT NULL,
  is_dangerous_ambiguous  boolean NOT NULL DEFAULT false,
  is_high_alert_drug      boolean NOT NULL DEFAULT false,
  source                  text NOT NULL
);

CREATE TABLE corpus_state (
  id              int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  corpus_version  int NOT NULL DEFAULT 1,             -- bumped by every ingest run
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- ── People, cases, audit ─────────────────────────────────────────────────
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name  text NOT NULL,                        -- demo: "Dr Demo"
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (                                -- a "case"
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id),
  title           text,                               -- first question, scrubbed, ≤ 80 chars
  started_at      timestamptz NOT NULL DEFAULT now(),
  last_active_at  timestamptz NOT NULL DEFAULT now(),
  ended_at        timestamptz,
  end_reason      text CHECK (end_reason IN ('new_case','idle','deleted')),
  deleted_at      timestamptz
);
CREATE INDEX sessions_user_recent ON sessions (user_id, last_active_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE queries (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id           uuid NOT NULL REFERENCES sessions(id),
  turn_no              int  NOT NULL,
  client_request_id    uuid NOT NULL UNIQUE,          -- idempotency
  refines_query_id     uuid REFERENCES queries(id),
  created_at           timestamptz NOT NULL DEFAULT now(),
  status               text NOT NULL DEFAULT 'running', -- running|answered|not_covered|no_match|conflict|
                                                         -- unverified|fallback|clarification_needed|documents|
                                                         -- out_of_scope|rate_limited|error
  -- content (erased when the case is deleted)
  scrubbed_question    text,
  standalone_question  text,
  rewrite              jsonb,
  retrieved            jsonb,
  reranked             jsonb,
  answer               jsonb,                          -- verified sentences + citations
  verification         jsonb,
  thinking             text,
  -- minimal audit (kept after delete)
  cited                jsonb NOT NULL DEFAULT '[]',    -- [{chunk_id, version_id, page_start}]
  version_ids          uuid[] NOT NULL DEFAULT '{}',
  guardrail_flags      jsonb NOT NULL DEFAULT '[]',
  stage_latency_ms     jsonb NOT NULL DEFAULT '{}',
  models               jsonb NOT NULL DEFAULT '{}',
  config_version       text NOT NULL,
  langsmith_run_id     text,
  feedback             text CHECK (feedback IN ('up','down')),
  UNIQUE (session_id, turn_no)
);

CREATE TABLE query_events (                            -- SSE replay for resume
  query_id    uuid NOT NULL REFERENCES queries(id) ON DELETE CASCADE,
  seq         int  NOT NULL,
  type        text NOT NULL,
  payload     jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (query_id, seq)
);

-- ── Operational ──────────────────────────────────────────────────────────
-- DROPPED 5 Dec (migration 0001_drop_rate_limits): rate limiting removed from scope.
CREATE TABLE rate_limits (
  key           text NOT NULL,                        -- "<session_cookie_id>:<ip>"
  window_start  timestamptz NOT NULL,                 -- floored to 10 minutes
  count         int NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE retrieval_cache (
  key             text PRIMARY KEY,                   -- sha256(standalone_question|filters)
  corpus_version  int  NOT NULL,
  results         jsonb NOT NULL,                     -- ranked chunk ids + scores, NOT answers
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE embedding_cache (
  text_sha256  text NOT NULL,
  model        text NOT NULL,
  embedding    vector(1536) NOT NULL,
  PRIMARY KEY (text_sha256, model)
);

CREATE TABLE example_answers (                         -- demo: 3 example questions, exact match only
  question        text PRIMARY KEY,
  corpus_version  int  NOT NULL,
  events          jsonb NOT NULL,                      -- recorded SSE events to replay
  created_at      timestamptz NOT NULL DEFAULT now()
);
```

Row-level security is not enabled in v1: there's one demo user, and the server uses the service role. Per-hospital RLS is listed in spec §14a.

## 3. Key queries

**Hybrid search with RRF** (`lib/protocols/retrieve.ts`). Parameters: `$1` keyword query, `$2` query embedding, `$3` population or NULL, `$4` k (30), `$5` boosted section ids (uuid[], may be empty).

```sql
WITH q AS (SELECT websearch_to_tsquery('english', $1) AS tsq),
kw AS (
  SELECT c.id, row_number() OVER (ORDER BY ts_rank_cd(c.tsv, q.tsq) DESC) AS r
  FROM chunks c JOIN document_versions v ON v.id = c.version_id, q
  WHERE v.status = 'current' AND c.tsv @@ q.tsq
    AND ($3::text IS NULL OR $3 = ANY (c.population))
  ORDER BY ts_rank_cd(c.tsv, q.tsq) DESC LIMIT $4
),
vec AS (
  SELECT c.id, row_number() OVER (ORDER BY c.embedding <=> $2) AS r
  FROM chunks c JOIN document_versions v ON v.id = c.version_id
  WHERE v.status = 'current'
    AND ($3::text IS NULL OR $3 = ANY (c.population))
  ORDER BY c.embedding <=> $2 LIMIT $4
),
fused AS (
  SELECT id, SUM(1.0 / (60 + r)) AS rrf
  FROM (SELECT id, r FROM kw UNION ALL SELECT id, r FROM vec) u
  GROUP BY id
)
SELECT c.id, c.section_id, c.version_id, c.page_start, c.page_end, c.context_header,
       c.source_text, c.display_md, c.is_table, c.derived, c.high_alert, c.drugs, c.population,
       f.rrf + CASE WHEN c.section_id = ANY ($5) THEN 1.0 / 61 ELSE 0 END AS score
FROM fused f JOIN chunks c ON c.id = f.id
ORDER BY score DESC
LIMIT $4;
```

If the population filter returns fewer than 5 rows, re-run with `$3 = NULL` (spec §8.3).

**Supersede on ingest**

```sql
UPDATE document_versions SET status = 'superseded'
WHERE document_id = $1 AND status = 'current' AND id <> $2;
```

**Delete a case** (one transaction)

```sql
UPDATE sessions SET deleted_at = now(), ended_at = COALESCE(ended_at, now()), end_reason = 'deleted', title = NULL
WHERE id = $1 AND user_id = $2;
UPDATE queries SET scrubbed_question = NULL, standalone_question = NULL, rewrite = NULL, retrieved = NULL,
       reranked = NULL, answer = NULL, verification = NULL, thinking = NULL
WHERE session_id = $1;
DELETE FROM query_events WHERE query_id IN (SELECT id FROM queries WHERE session_id = $1);
```

Kept after delete: `cited`, `version_ids`, `status`, timestamps, `config_version`, `guardrail_flags`, `models`, `stage_latency_ms`.

~~**Rate limit** (atomic)~~ *(dropped 5 Dec)* Table removed by migration 0001.

```sql
INSERT INTO rate_limits (key, window_start, count) VALUES ($1, $2, 1)
ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
RETURNING count;
```

**Event append and replay**

```sql
INSERT INTO query_events (query_id, seq, type, payload) VALUES ($1, $2, $3, $4);
SELECT seq, type, payload FROM query_events WHERE query_id = $1 AND seq > $2 ORDER BY seq;
```

## 4. Seeds

- `users`: one row, "Dr Demo".
- `glossary`: from `data/protocols/glossary.json`. It covers dangerous ambiguous terms (MS, MSO4, MgSO4, U, IU, cc, QD), synonyms (epinephrine → adrenaline, adrenalin → adrenaline, paracetamol ↔ acetaminophen) and high-alert drugs (insulin, heparin, potassium chloride, opioids, …).
- `corpus_state`: one row.
- **Corpus:** loaded by `npm run ingest`, never by migrations.

## 5. Storage

- **Bucket:** `protocols`, private.
- **Keys:** `<doc_number>/v<version>/<sha256>.pdf`. Files are immutable; a new version gets a new key.
- **Access:** only through `GET /api/protocols/:versionId/file`, which returns a 302 to a 10-minute signed URL. The cache header lives on our route.

## 6. Retention (demo)

- Cases and audit rows are kept until deleted.
- `query_events` are deleted 24 h after `done` by a cleanup in the ask route (cheap) or a cron later.
- `retrieval_cache` and `example_answers` are invalidated by `corpus_version`.
- ~~`rate_limits` older than 1 day are deleted opportunistically.~~ *(dropped 5 Dec)*
