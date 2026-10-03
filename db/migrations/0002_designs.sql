CREATE TYPE "public"."design_source" AS ENUM('builder', 'html');--> statement-breakpoint
CREATE TYPE "public"."step_format" AS ENUM('plain', 'design');--> statement-breakpoint
CREATE TABLE "designs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"project" jsonb,
	"html" text DEFAULT '' NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"source" "design_source" DEFAULT 'builder' NOT NULL,
	"score" integer,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_steps" ADD COLUMN "format" "step_format" DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_steps" ADD COLUMN "design_id" text;--> statement-breakpoint
ALTER TABLE "designs" ADD CONSTRAINT "designs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "designs_tenant_idx" ON "designs" USING btree ("tenant_id","updated_at");--> statement-breakpoint
ALTER TABLE "campaign_steps" ADD CONSTRAINT "campaign_steps_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE no action ON UPDATE no action;