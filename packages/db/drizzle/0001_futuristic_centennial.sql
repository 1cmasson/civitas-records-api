CREATE TABLE "research_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"query" text NOT NULL,
	"entity_name" varchar(255),
	"entity_type" varchar(50),
	"domains" jsonb DEFAULT '[]'::jsonb,
	"region" jsonb,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"plan" jsonb,
	"results" jsonb DEFAULT '[]'::jsonb,
	"errors" jsonb DEFAULT '[]'::jsonb,
	"review_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_research_tasks_status" ON "research_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_research_tasks_created" ON "research_tasks" USING btree ("created_at");