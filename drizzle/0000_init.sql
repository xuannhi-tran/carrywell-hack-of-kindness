-- Hand-added (05-Backend-Schema §2): extensions must exist before vector columns.
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pgcrypto;--> statement-breakpoint
CREATE TABLE "chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"section_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"ord" integer NOT NULL,
	"page_start" integer NOT NULL,
	"page_end" integer NOT NULL,
	"display_md" text NOT NULL,
	"source_text" text NOT NULL,
	"context_header" text NOT NULL,
	"is_table" boolean DEFAULT false NOT NULL,
	"derived" boolean DEFAULT false NOT NULL,
	"high_alert" boolean DEFAULT false NOT NULL,
	"drugs" text[] DEFAULT '{}' NOT NULL,
	"population" text[] DEFAULT '{}' NOT NULL,
	"tsv" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', context_header), 'A') || setweight(to_tsvector('english', source_text), 'B')) STORED,
	"embedding" vector(1536) NOT NULL,
	"embed_model" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "corpus_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"corpus_version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "corpus_state_singleton" CHECK ("corpus_state"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "document_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"version" text NOT NULL,
	"status" text NOT NULL,
	"approved_on" date NOT NULL,
	"review_due" date NOT NULL,
	"file_path" text NOT NULL,
	"sha256" text NOT NULL,
	"page_count" integer NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trap_labels" text[] DEFAULT '{}' NOT NULL,
	"ingested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_versions_sha256_unique" UNIQUE("sha256"),
	CONSTRAINT "document_versions_document_id_version_unique" UNIQUE("document_id","version"),
	CONSTRAINT "document_versions_status_check" CHECK ("document_versions"."status" IN ('current','superseded','quarantined'))
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_number" text NOT NULL,
	"title" text NOT NULL,
	"department" text NOT NULL,
	"population" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "documents_doc_number_unique" UNIQUE("doc_number")
);
--> statement-breakpoint
CREATE TABLE "embedding_cache" (
	"text_sha256" text NOT NULL,
	"model" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	CONSTRAINT "embedding_cache_text_sha256_model_pk" PRIMARY KEY("text_sha256","model")
);
--> statement-breakpoint
CREATE TABLE "example_answers" (
	"question" text PRIMARY KEY NOT NULL,
	"corpus_version" integer NOT NULL,
	"events" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "glossary" (
	"term" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"expansions" text[] NOT NULL,
	"is_dangerous_ambiguous" boolean DEFAULT false NOT NULL,
	"is_high_alert_drug" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "glossary_kind_check" CHECK ("glossary"."kind" IN ('abbreviation','synonym','drug'))
);
--> statement-breakpoint
CREATE TABLE "ingest_quarantine" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"detail" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "ingest_quarantine_reason_check" CHECK ("ingest_quarantine"."reason" IN ('injection_pattern','injection_jev','hidden_text'))
);
--> statement-breakpoint
CREATE TABLE "pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"page_no" integer NOT NULL,
	"extracted_text" text NOT NULL,
	"markdown" text NOT NULL,
	"is_diagram" boolean DEFAULT false NOT NULL,
	"ingest_flags" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "pages_version_id_page_no_unique" UNIQUE("version_id","page_no")
);
--> statement-breakpoint
CREATE TABLE "queries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"turn_no" integer NOT NULL,
	"client_request_id" uuid NOT NULL,
	"refines_query_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"scrubbed_question" text,
	"standalone_question" text,
	"rewrite" jsonb,
	"retrieved" jsonb,
	"reranked" jsonb,
	"answer" jsonb,
	"verification" jsonb,
	"thinking" text,
	"cited" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version_ids" uuid[] DEFAULT '{}' NOT NULL,
	"guardrail_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stage_latency_ms" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"models" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"config_version" text NOT NULL,
	"langsmith_run_id" text,
	"feedback" text,
	CONSTRAINT "queries_client_request_id_unique" UNIQUE("client_request_id"),
	CONSTRAINT "queries_session_id_turn_no_unique" UNIQUE("session_id","turn_no"),
	CONSTRAINT "queries_feedback_check" CHECK ("queries"."feedback" IN ('up','down'))
);
--> statement-breakpoint
CREATE TABLE "query_events" (
	"query_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "query_events_query_id_seq_pk" PRIMARY KEY("query_id","seq")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "retrieval_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"corpus_version" integer NOT NULL,
	"results" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"ord" integer NOT NULL,
	"heading_path" text NOT NULL,
	"page_start" integer NOT NULL,
	"page_end" integer NOT NULL,
	"markdown" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "sessions_end_reason_check" CHECK ("sessions"."end_reason" IN ('new_case','idle','deleted'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_version_id_document_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."document_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingest_quarantine" ADD CONSTRAINT "ingest_quarantine_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_version_id_document_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."document_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queries" ADD CONSTRAINT "queries_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queries" ADD CONSTRAINT "queries_refines_query_id_queries_id_fk" FOREIGN KEY ("refines_query_id") REFERENCES "public"."queries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "query_events" ADD CONSTRAINT "query_events_query_id_queries_id_fk" FOREIGN KEY ("query_id") REFERENCES "public"."queries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_version_id_document_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."document_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chunks_tsv_gin" ON "chunks" USING gin ("tsv");--> statement-breakpoint
CREATE INDEX "chunks_emb_hnsw" ON "chunks" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "chunks_version" ON "chunks" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "chunks_population" ON "chunks" USING gin ("population");--> statement-breakpoint
CREATE INDEX "chunks_drugs" ON "chunks" USING gin ("drugs");--> statement-breakpoint
CREATE UNIQUE INDEX "one_current_version" ON "document_versions" USING btree ("document_id") WHERE status = 'current';--> statement-breakpoint
CREATE INDEX "sessions_user_recent" ON "sessions" USING btree ("user_id","last_active_at" DESC NULLS LAST) WHERE deleted_at IS NULL;