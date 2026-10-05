CREATE TYPE "public"."contact_source" AS ENUM('hubspot', 'firstword');--> statement-breakpoint
ALTER TYPE "public"."field_scope" ADD VALUE 'contact';--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"email" text,
	"phone" text,
	"first_name" text,
	"last_name" text,
	"owner_sender_id" text,
	"timezone" text,
	"fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_ref" text,
	"consent_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "senders" ALTER COLUMN "hubspot_owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "senders" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contact_source" "contact_source";--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_owner_sender_id_senders_id_fk" FOREIGN KEY ("owner_sender_id") REFERENCES "public"."senders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_email_uq" ON "contacts" USING btree ("tenant_id","email") WHERE email is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_phone_uq" ON "contacts" USING btree ("tenant_id","phone") WHERE phone is not null;--> statement-breakpoint
CREATE INDEX "contacts_updated_idx" ON "contacts" USING btree ("tenant_id","updated_at");--> statement-breakpoint
-- Workspaces already connected to HubSpot are in HubSpot mode.
UPDATE "tenants" SET "contact_source" = 'hubspot' WHERE "hubspot_portal_id" IS NOT NULL;
