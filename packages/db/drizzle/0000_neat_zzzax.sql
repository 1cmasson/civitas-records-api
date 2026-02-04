CREATE TABLE "regions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"region_type" varchar(50) NOT NULL,
	"parent_id" uuid,
	"iso_code" varchar(10),
	"population" integer,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid,
	"coverage_scope" varchar(50) NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"source_type" varchar(50) NOT NULL,
	"data_category" varchar(50) NOT NULL,
	"base_url" text,
	"access_method" varchar(20) NOT NULL,
	"requires_auth" boolean DEFAULT false,
	"auth_config" jsonb,
	"crawl_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"crawl_frequency" varchar(50),
	"last_crawled_at" timestamp with time zone,
	"next_crawl_at" timestamp with time zone,
	"status" varchar(20) DEFAULT 'active',
	"reliability_score" numeric(3, 2),
	"last_error" text,
	"discovered_at" timestamp with time zone DEFAULT now(),
	"verified_by" varchar(255),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawl_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"status" varchar(20) NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"duration_ms" integer,
	"url_crawled" text,
	"search_params" jsonb,
	"pages_crawled" integer DEFAULT 0,
	"documents_found" integer DEFAULT 0,
	"documents_new" integer DEFAULT 0,
	"documents_updated" integer DEFAULT 0,
	"documents_unchanged" integer DEFAULT 0,
	"records_extracted" integer DEFAULT 0,
	"error_type" varchar(50),
	"error_message" text,
	"error_stack" text,
	"bytes_downloaded" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raw_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"crawl_job_id" uuid,
	"url" text NOT NULL,
	"url_hash" varchar(64) NOT NULL,
	"content_type" varchar(100),
	"content_hash" varchar(64) NOT NULL,
	"raw_content" text,
	"content_size_bytes" integer,
	"extracted_text" text,
	"parse_status" varchar(20) DEFAULT 'pending',
	"parse_error" text,
	"parsed_at" timestamp with time zone,
	"version" integer DEFAULT 1,
	"previous_version_id" uuid,
	"is_current" boolean DEFAULT true,
	"fetched_at" timestamp with time zone DEFAULT now(),
	"document_date" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "extracted_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raw_document_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"record_type" varchar(50) NOT NULL,
	"extracted_data" jsonb NOT NULL,
	"extraction_method" varchar(50),
	"location_in_document" jsonb,
	"normalization_status" varchar(20) DEFAULT 'pending',
	"normalized_entity_type" varchar(50),
	"normalized_entity_id" uuid,
	"extraction_confidence" varchar(10),
	"validation_errors" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canonical_name" varchar(500) NOT NULL,
	"name_parts" jsonb,
	"aliases" jsonb DEFAULT '[]'::jsonb,
	"external_ids" jsonb DEFAULT '{}'::jsonb,
	"addresses" jsonb DEFAULT '[]'::jsonb,
	"person_type" varchar(50),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"first_seen_source_id" uuid,
	"first_seen_at" timestamp with time zone DEFAULT now(),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canonical_name" varchar(500) NOT NULL,
	"aliases" jsonb DEFAULT '[]'::jsonb,
	"org_type" varchar(50) NOT NULL,
	"region_id" uuid,
	"addresses" jsonb DEFAULT '[]'::jsonb,
	"external_ids" jsonb DEFAULT '{}'::jsonb,
	"registration_date" timestamp,
	"dissolution_date" timestamp,
	"status" varchar(50),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"first_seen_source_id" uuid,
	"first_seen_at" timestamp with time zone DEFAULT now(),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "elections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid NOT NULL,
	"election_type" varchar(50) NOT NULL,
	"election_date" date NOT NULL,
	"positions_available" jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"source_extracted_record_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "elections_region_id_election_type_election_date_unique" UNIQUE("region_id","election_type","election_date")
);
--> statement-breakpoint
CREATE TABLE "candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"election_id" uuid NOT NULL,
	"campaign_committee_id" uuid,
	"office_sought" varchar(255) NOT NULL,
	"party_affiliation" varchar(100),
	"incumbent" boolean,
	"status" varchar(50),
	"outcome" varchar(50),
	"votes_received" integer,
	"vote_percentage" numeric(5, 2),
	"source_extracted_record_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid,
	"recipient_committee_id" uuid,
	"donor_person_id" uuid,
	"donor_organization_id" uuid,
	"donor_type" varchar(50) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"contribution_date" date,
	"contribution_type" varchar(50),
	"reported_donor_name" varchar(500),
	"reported_donor_address" text,
	"reported_donor_employer" varchar(255),
	"reported_donor_occupation" varchar(255),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"source_extracted_record_id" uuid NOT NULL,
	"source_document_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid NOT NULL,
	"department" varchar(255),
	"fiscal_year" integer NOT NULL,
	"fiscal_year_start" date,
	"fiscal_year_end" date,
	"budget_type" varchar(50),
	"total_revenue" numeric(15, 2),
	"total_expenditure" numeric(15, 2),
	"source_extracted_record_id" uuid,
	"source_document_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budget_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"budget_id" uuid NOT NULL,
	"fund" varchar(255),
	"department" varchar(255),
	"category" varchar(255),
	"subcategory" varchar(255),
	"line_item_code" varchar(50),
	"description" text,
	"amount" numeric(15, 2) NOT NULL,
	"amount_type" varchar(20),
	"prior_year_amount" numeric(15, 2),
	"prior_year_actual" numeric(15, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid NOT NULL,
	"vendor_id" uuid,
	"contract_number" varchar(100),
	"title" text,
	"description" text,
	"contract_type" varchar(50),
	"procurement_method" varchar(50),
	"amount" numeric(15, 2),
	"amount_type" varchar(20),
	"award_date" date,
	"start_date" date,
	"end_date" date,
	"status" varchar(50),
	"reported_vendor_name" varchar(500),
	"source_extracted_record_id" uuid,
	"source_document_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_modifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"modification_number" varchar(50),
	"modification_type" varchar(50),
	"description" text,
	"amount_change" numeric(15, 2),
	"new_total" numeric(15, 2),
	"new_end_date" date,
	"effective_date" date,
	"source_extracted_record_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "government_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid NOT NULL,
	"department" varchar(255),
	"title" varchar(255) NOT NULL,
	"position_type" varchar(50),
	"pay_grade" varchar(50),
	"job_family" varchar(100),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employment_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"position_id" uuid,
	"region_id" uuid NOT NULL,
	"department" varchar(255),
	"job_title" varchar(255),
	"employment_type" varchar(50),
	"start_date" date,
	"end_date" date,
	"salary" numeric(12, 2),
	"salary_type" varchar(20),
	"total_compensation" numeric(12, 2),
	"as_of_date" date,
	"reported_name" varchar(500),
	"source_extracted_record_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meetings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"region_id" uuid NOT NULL,
	"body_name" varchar(255),
	"meeting_date" date NOT NULL,
	"meeting_time" time,
	"meeting_type" varchar(50),
	"agenda_url" text,
	"minutes_url" text,
	"video_url" text,
	"status" varchar(50),
	"source_extracted_record_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meeting_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meeting_id" uuid NOT NULL,
	"item_number" varchar(50),
	"title" text,
	"description" text,
	"item_type" varchar(50),
	"outcome" varchar(50),
	"vote_tally" jsonb,
	"related_contract_id" uuid,
	"related_budget_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entity_relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_a_type" varchar(50) NOT NULL,
	"entity_a_id" uuid NOT NULL,
	"entity_b_type" varchar(50) NOT NULL,
	"entity_b_id" uuid NOT NULL,
	"relationship_type" varchar(50) NOT NULL,
	"is_directional" boolean DEFAULT true,
	"start_date" date,
	"end_date" date,
	"confidence" numeric(3, 2) NOT NULL,
	"discovery_method" varchar(50),
	"evidence" jsonb DEFAULT '[]'::jsonb,
	"created_by" varchar(50),
	"verified_by" varchar(255),
	"verified_at" timestamp with time zone,
	"source_extracted_record_ids" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entity_relationships_entity_a_type_entity_a_id_entity_b_type_entity_b_id_relationship_type_unique" UNIQUE("entity_a_type","entity_a_id","entity_b_type","entity_b_id","relationship_type")
);
--> statement-breakpoint
CREATE TABLE "anomalies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anomaly_type" varchar(100) NOT NULL,
	"severity" varchar(20) NOT NULL,
	"confidence" numeric(3, 2) NOT NULL,
	"title" varchar(500),
	"description" text,
	"region_id" uuid,
	"involved_entities" jsonb NOT NULL,
	"evidence" jsonb NOT NULL,
	"status" varchar(50) DEFAULT 'new',
	"reviewed_by" varchar(255),
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"detected_by" varchar(100),
	"detection_params" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_quality_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" varchar(50) NOT NULL,
	"entity_id" uuid NOT NULL,
	"issue_type" varchar(50) NOT NULL,
	"field_name" varchar(100),
	"description" text,
	"status" varchar(20) DEFAULT 'open',
	"resolution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"table_name" varchar(100) NOT NULL,
	"record_id" uuid NOT NULL,
	"action" varchar(20) NOT NULL,
	"old_values" jsonb,
	"new_values" jsonb,
	"changed_fields" jsonb,
	"changed_by" varchar(100),
	"change_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crawl_jobs" ADD CONSTRAINT "crawl_jobs_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_documents" ADD CONSTRAINT "raw_documents_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_documents" ADD CONSTRAINT "raw_documents_crawl_job_id_crawl_jobs_id_fk" FOREIGN KEY ("crawl_job_id") REFERENCES "public"."crawl_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracted_records" ADD CONSTRAINT "extracted_records_raw_document_id_raw_documents_id_fk" FOREIGN KEY ("raw_document_id") REFERENCES "public"."raw_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracted_records" ADD CONSTRAINT "extracted_records_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_first_seen_source_id_data_sources_id_fk" FOREIGN KEY ("first_seen_source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_first_seen_source_id_data_sources_id_fk" FOREIGN KEY ("first_seen_source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_election_id_elections_id_fk" FOREIGN KEY ("election_id") REFERENCES "public"."elections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_campaign_committee_id_organizations_id_fk" FOREIGN KEY ("campaign_committee_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_recipient_committee_id_organizations_id_fk" FOREIGN KEY ("recipient_committee_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_donor_person_id_people_id_fk" FOREIGN KEY ("donor_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_donor_organization_id_organizations_id_fk" FOREIGN KEY ("donor_organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_line_items" ADD CONSTRAINT "budget_line_items_budget_id_budgets_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budgets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_vendor_id_organizations_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_modifications" ADD CONSTRAINT "contract_modifications_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_modifications" ADD CONSTRAINT "contract_modifications_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "government_positions" ADD CONSTRAINT "government_positions_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_records" ADD CONSTRAINT "employment_records_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_records" ADD CONSTRAINT "employment_records_position_id_government_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."government_positions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_records" ADD CONSTRAINT "employment_records_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_records" ADD CONSTRAINT "employment_records_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_source_extracted_record_id_extracted_records_id_fk" FOREIGN KEY ("source_extracted_record_id") REFERENCES "public"."extracted_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_items" ADD CONSTRAINT "meeting_items_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_items" ADD CONSTRAINT "meeting_items_related_contract_id_contracts_id_fk" FOREIGN KEY ("related_contract_id") REFERENCES "public"."contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_items" ADD CONSTRAINT "meeting_items_related_budget_id_budgets_id_fk" FOREIGN KEY ("related_budget_id") REFERENCES "public"."budgets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_regions_parent" ON "regions" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_regions_type" ON "regions" USING btree ("region_type");--> statement-breakpoint
CREATE INDEX "idx_regions_name" ON "regions" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_sources_region" ON "data_sources" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_sources_category" ON "data_sources" USING btree ("data_category");--> statement-breakpoint
CREATE INDEX "idx_sources_status" ON "data_sources" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_crawl_jobs_source" ON "crawl_jobs" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "idx_crawl_jobs_status" ON "crawl_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_crawl_jobs_started" ON "crawl_jobs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "idx_raw_docs_source" ON "raw_documents" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "idx_raw_docs_url_hash" ON "raw_documents" USING btree ("url_hash");--> statement-breakpoint
CREATE INDEX "idx_raw_docs_content_hash" ON "raw_documents" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "idx_extracted_records_doc" ON "extracted_records" USING btree ("raw_document_id");--> statement-breakpoint
CREATE INDEX "idx_extracted_records_type" ON "extracted_records" USING btree ("record_type");--> statement-breakpoint
CREATE INDEX "idx_extracted_records_normalized" ON "extracted_records" USING btree ("normalized_entity_type","normalized_entity_id");--> statement-breakpoint
CREATE INDEX "idx_people_name" ON "people" USING btree ("canonical_name");--> statement-breakpoint
CREATE INDEX "idx_people_type" ON "people" USING btree ("person_type");--> statement-breakpoint
CREATE INDEX "idx_orgs_name" ON "organizations" USING btree ("canonical_name");--> statement-breakpoint
CREATE INDEX "idx_orgs_type" ON "organizations" USING btree ("org_type");--> statement-breakpoint
CREATE INDEX "idx_orgs_region" ON "organizations" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_elections_region" ON "elections" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_candidates_person" ON "candidates" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "idx_candidates_election" ON "candidates" USING btree ("election_id");--> statement-breakpoint
CREATE INDEX "idx_contributions_candidate" ON "contributions" USING btree ("candidate_id");--> statement-breakpoint
CREATE INDEX "idx_contributions_donor_person" ON "contributions" USING btree ("donor_person_id");--> statement-breakpoint
CREATE INDEX "idx_contributions_donor_org" ON "contributions" USING btree ("donor_organization_id");--> statement-breakpoint
CREATE INDEX "idx_contributions_date" ON "contributions" USING btree ("contribution_date");--> statement-breakpoint
CREATE INDEX "idx_budgets_region" ON "budgets" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_budgets_year" ON "budgets" USING btree ("fiscal_year");--> statement-breakpoint
CREATE INDEX "idx_budget_items_budget" ON "budget_line_items" USING btree ("budget_id");--> statement-breakpoint
CREATE INDEX "idx_budget_items_dept" ON "budget_line_items" USING btree ("department");--> statement-breakpoint
CREATE INDEX "idx_contracts_region" ON "contracts" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_contracts_vendor" ON "contracts" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_contracts_dates" ON "contracts" USING btree ("award_date","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_contract_mods_contract" ON "contract_modifications" USING btree ("contract_id");--> statement-breakpoint
CREATE INDEX "idx_positions_region" ON "government_positions" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_positions_title" ON "government_positions" USING btree ("title");--> statement-breakpoint
CREATE INDEX "idx_employment_person" ON "employment_records" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "idx_employment_region" ON "employment_records" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_meetings_region" ON "meetings" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_meetings_date" ON "meetings" USING btree ("meeting_date");--> statement-breakpoint
CREATE INDEX "idx_meeting_items_meeting" ON "meeting_items" USING btree ("meeting_id");--> statement-breakpoint
CREATE INDEX "idx_relationships_entity_a" ON "entity_relationships" USING btree ("entity_a_type","entity_a_id");--> statement-breakpoint
CREATE INDEX "idx_relationships_entity_b" ON "entity_relationships" USING btree ("entity_b_type","entity_b_id");--> statement-breakpoint
CREATE INDEX "idx_relationships_type" ON "entity_relationships" USING btree ("relationship_type");--> statement-breakpoint
CREATE INDEX "idx_relationships_confidence" ON "entity_relationships" USING btree ("confidence");--> statement-breakpoint
CREATE INDEX "idx_anomalies_type" ON "anomalies" USING btree ("anomaly_type");--> statement-breakpoint
CREATE INDEX "idx_anomalies_severity" ON "anomalies" USING btree ("severity");--> statement-breakpoint
CREATE INDEX "idx_anomalies_region" ON "anomalies" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "idx_anomalies_status" ON "anomalies" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_quality_issues_entity" ON "data_quality_issues" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_quality_issues_status" ON "data_quality_issues" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_audit_table" ON "audit_log" USING btree ("table_name","record_id");--> statement-breakpoint
CREATE INDEX "idx_audit_time" ON "audit_log" USING btree ("created_at");