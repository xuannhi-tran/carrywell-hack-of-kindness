ALTER TABLE "embedding_cache" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "retrieval_cache" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "embedding_cache" CASCADE;--> statement-breakpoint
DROP TABLE "retrieval_cache" CASCADE;--> statement-breakpoint
DROP INDEX "chunks_emb_hnsw";--> statement-breakpoint
ALTER TABLE "chunks" DROP COLUMN "embedding";--> statement-breakpoint
ALTER TABLE "chunks" DROP COLUMN "embed_model";