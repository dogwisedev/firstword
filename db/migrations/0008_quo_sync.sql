ALTER TABLE "contacts" ADD COLUMN "synced_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "contacts_source_ref_idx" ON "contacts" USING btree ("tenant_id","source","source_ref");