ALTER TABLE "chunks" ALTER COLUMN "embedding" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "chunks" ALTER COLUMN "embed_model" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "summary" text DEFAULT '' NOT NULL;