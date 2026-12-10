// Mirrors .claude/docs/05-Backend-Schema.md §2. The migration in drizzle/ is the
// source of truth for what Postgres has; keep the two in step.
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ── Corpus ──────────────────────────────────────────────────────────────────
export const documents = pgTable("documents", {
  id: id(),
  docNumber: text("doc_number").notNull().unique(),
  title: text("title").notNull(),
  department: text("department").notNull(),
  population: text("population").array().notNull().default(sql`'{}'`),
});

export const documentVersions = pgTable(
  "document_versions",
  {
    id: id(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    status: text("status").notNull(),
    approvedOn: date("approved_on").notNull(),
    reviewDue: date("review_due").notNull(),
    filePath: text("file_path").notNull(),
    sha256: text("sha256").notNull().unique(),
    pageCount: integer("page_count").notNull(),
    sources: jsonb("sources").notNull().default([]),
    trapLabels: text("trap_labels").array().notNull().default(sql`'{}'`),
    ingestedAt: ts("ingested_at").notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.documentId, t.version),
    check("document_versions_status_check", sql`${t.status} IN ('current','superseded','quarantined')`),
    uniqueIndex("one_current_version").on(t.documentId).where(sql`status = 'current'`),
  ],
);

export const pages = pgTable(
  "pages",
  {
    id: id(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => documentVersions.id, { onDelete: "cascade" }),
    pageNo: integer("page_no").notNull(),
    extractedText: text("extracted_text").notNull(),
    markdown: text("markdown").notNull(),
    isDiagram: boolean("is_diagram").notNull().default(false),
    ingestFlags: text("ingest_flags").array().notNull().default(sql`'{}'`),
  },
  (t) => [unique().on(t.versionId, t.pageNo)],
);

export const ingestQuarantine = pgTable(
  "ingest_quarantine",
  {
    id: id(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    detail: jsonb("detail").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    reviewedBy: text("reviewed_by"),
    reviewedAt: ts("reviewed_at"),
  },
  (t) => [
    check("ingest_quarantine_reason_check", sql`${t.reason} IN ('injection_pattern','injection_jev','hidden_text')`),
  ],
);

export const sections = pgTable("sections", {
  id: id(),
  versionId: uuid("version_id")
    .notNull()
    .references(() => documentVersions.id, { onDelete: "cascade" }),
  ord: integer("ord").notNull(),
  headingPath: text("heading_path").notNull(),
  pageStart: integer("page_start").notNull(),
  pageEnd: integer("page_end").notNull(),
  markdown: text("markdown").notNull(),
  /** One line for the contents tree the picker reads; "" until written (spec 2026-12-11 §5.1). */
  summary: text("summary").notNull().default(""),
});

export const chunks = pgTable(
  "chunks",
  {
    id: id(),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "cascade" }),
    versionId: uuid("version_id")
      .notNull()
      .references(() => documentVersions.id, { onDelete: "cascade" }),
    ord: integer("ord").notNull(),
    pageStart: integer("page_start").notNull(),
    pageEnd: integer("page_end").notNull(),
    displayMd: text("display_md").notNull(),
    sourceText: text("source_text").notNull(),
    contextHeader: text("context_header").notNull(),
    isTable: boolean("is_table").notNull().default(false),
    derived: boolean("derived").notNull().default(false),
    highAlert: boolean("high_alert").notNull().default(false),
    drugs: text("drugs").array().notNull().default(sql`'{}'`),
    population: text("population").array().notNull().default(sql`'{}'`),
    tsv: tsvector("tsv").generatedAlwaysAs(
      sql`setweight(to_tsvector('english', context_header), 'A') || setweight(to_tsvector('english', source_text), 'B')`,
    ),
    // Unused since the contents-tree picker; nullable until migration 0003 drops them.
    embedding: vector("embedding", { dimensions: 1536 }),
    embedModel: text("embed_model"),
  },
  (t) => [
    index("chunks_tsv_gin").using("gin", t.tsv),
    index("chunks_emb_hnsw").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("chunks_version").on(t.versionId),
    index("chunks_population").using("gin", t.population),
    index("chunks_drugs").using("gin", t.drugs),
  ],
);

export const glossary = pgTable(
  "glossary",
  {
    term: text("term").primaryKey(),
    kind: text("kind").notNull(),
    expansions: text("expansions").array().notNull(),
    isDangerousAmbiguous: boolean("is_dangerous_ambiguous").notNull().default(false),
    isHighAlertDrug: boolean("is_high_alert_drug").notNull().default(false),
    source: text("source").notNull(),
  },
  (t) => [check("glossary_kind_check", sql`${t.kind} IN ('abbreviation','synonym','drug')`)],
);

export const corpusState = pgTable(
  "corpus_state",
  {
    id: integer("id").primaryKey().default(1),
    corpusVersion: integer("corpus_version").notNull().default(1),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [check("corpus_state_singleton", sql`${t.id} = 1`)],
);

// ── People, cases, audit ────────────────────────────────────────────────────
export const DEMO_USER_NAME = "Dr Demo";
/** Every visitor of the open demo is a private guest (proxy.ts issues the id). */
export const GUEST_NAME = "Guest";

export const users = pgTable("users", {
  id: id(),
  displayName: text("display_name").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    title: text("title"),
    startedAt: ts("started_at").notNull().defaultNow(),
    lastActiveAt: ts("last_active_at").notNull().defaultNow(),
    endedAt: ts("ended_at"),
    endReason: text("end_reason"),
    deletedAt: ts("deleted_at"),
  },
  (t) => [
    check("sessions_end_reason_check", sql`${t.endReason} IN ('new_case','idle','deleted')`),
    index("sessions_user_recent")
      .on(t.userId, t.lastActiveAt.desc())
      .where(sql`deleted_at IS NULL`),
  ],
);

export const queries = pgTable(
  "queries",
  {
    id: id(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id),
    turnNo: integer("turn_no").notNull(),
    clientRequestId: uuid("client_request_id").notNull().unique(),
    refinesQueryId: uuid("refines_query_id").references((): AnyPgColumn => queries.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    status: text("status").notNull().default("running"),
    scrubbedQuestion: text("scrubbed_question"),
    standaloneQuestion: text("standalone_question"),
    rewrite: jsonb("rewrite"),
    retrieved: jsonb("retrieved"),
    reranked: jsonb("reranked"),
    answer: jsonb("answer"),
    verification: jsonb("verification"),
    thinking: text("thinking"),
    cited: jsonb("cited").notNull().default([]),
    versionIds: uuid("version_ids").array().notNull().default(sql`'{}'`),
    guardrailFlags: jsonb("guardrail_flags").notNull().default([]),
    stageLatencyMs: jsonb("stage_latency_ms").notNull().default({}),
    models: jsonb("models").notNull().default({}),
    configVersion: text("config_version").notNull(),
    langsmithRunId: text("langsmith_run_id"),
    feedback: text("feedback"),
  },
  (t) => [
    unique().on(t.sessionId, t.turnNo),
    check("queries_feedback_check", sql`${t.feedback} IN ('up','down')`),
  ],
);

export const queryEvents = pgTable(
  "query_events",
  {
    queryId: uuid("query_id")
      .notNull()
      .references(() => queries.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.queryId, t.seq] })],
);

// ── Operational ─────────────────────────────────────────────────────────────
export const retrievalCache = pgTable("retrieval_cache", {
  key: text("key").primaryKey(),
  corpusVersion: integer("corpus_version").notNull(),
  results: jsonb("results").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const embeddingCache = pgTable(
  "embedding_cache",
  {
    textSha256: text("text_sha256").notNull(),
    model: text("model").notNull(),
    embedding: vector("embedding", { dimensions: 1536 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.textSha256, t.model] })],
);

export const exampleAnswers = pgTable("example_answers", {
  question: text("question").primaryKey(),
  corpusVersion: integer("corpus_version").notNull(),
  events: jsonb("events").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});
