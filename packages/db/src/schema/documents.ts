/**
 * Documents Schema
 * Crawl jobs, raw documents, and extracted records
 */

import { pgTable, uuid, varchar, text, integer, bigint, boolean, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { dataSources } from './sources.js';

// Crawl job history
export const crawlJobs = pgTable(
  'crawl_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceId: uuid('source_id').notNull().references(() => dataSources.id),
    
    // Job execution
    status: varchar('status', { length: 20 }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
    
    // What was fetched
    urlCrawled: text('url_crawled'),
    searchParams: jsonb('search_params').$type<Record<string, unknown>>(),
    pagesCrawled: integer('pages_crawled').default(0),
    
    // Results
    documentsFound: integer('documents_found').default(0),
    documentsNew: integer('documents_new').default(0),
    documentsUpdated: integer('documents_updated').default(0),
    documentsUnchanged: integer('documents_unchanged').default(0),
    recordsExtracted: integer('records_extracted').default(0),
    
    // Errors
    errorType: varchar('error_type', { length: 50 }),
    errorMessage: text('error_message'),
    errorStack: text('error_stack'),
    
    // Resource usage
    bytesDownloaded: bigint('bytes_downloaded', { mode: 'number' }),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    sourceIdx: index('idx_crawl_jobs_source').on(table.sourceId),
    statusIdx: index('idx_crawl_jobs_status').on(table.status),
    startedIdx: index('idx_crawl_jobs_started').on(table.startedAt),
  })
);

// Raw documents
export const rawDocuments = pgTable(
  'raw_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Source tracking
    sourceId: uuid('source_id').notNull().references(() => dataSources.id),
    crawlJobId: uuid('crawl_job_id').references(() => crawlJobs.id),
    
    // Document identification
    url: text('url').notNull(),
    urlHash: varchar('url_hash', { length: 64 }).notNull(),
    
    // Content
    contentType: varchar('content_type', { length: 100 }),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    rawContent: text('raw_content'), // Stored as base64 for binary content
    contentSizeBytes: integer('content_size_bytes'),
    
    // Extracted text
    extractedText: text('extracted_text'),
    
    // Parsing status
    parseStatus: varchar('parse_status', { length: 20 }).default('pending'),
    parseError: text('parse_error'),
    parsedAt: timestamp('parsed_at', { withTimezone: true }),
    
    // Versioning
    version: integer('version').default(1),
    previousVersionId: uuid('previous_version_id'),
    isCurrent: boolean('is_current').default(true),
    
    // Timestamps
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow(),
    documentDate: timestamp('document_date', { mode: 'date' }),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    sourceIdx: index('idx_raw_docs_source').on(table.sourceId),
    urlHashIdx: index('idx_raw_docs_url_hash').on(table.urlHash),
    contentHashIdx: index('idx_raw_docs_content_hash').on(table.contentHash),
  })
);

// Extracted records
export const extractedRecords = pgTable(
  'extracted_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Source provenance
    rawDocumentId: uuid('raw_document_id').notNull().references(() => rawDocuments.id),
    sourceId: uuid('source_id').notNull().references(() => dataSources.id),
    
    // What was extracted
    recordType: varchar('record_type', { length: 50 }).notNull(),
    extractedData: jsonb('extracted_data').notNull().$type<Record<string, unknown>>(),
    
    // Location in document
    extractionMethod: varchar('extraction_method', { length: 50 }),
    locationInDocument: jsonb('location_in_document').$type<Record<string, unknown>>(),
    
    // Processing status
    normalizationStatus: varchar('normalization_status', { length: 20 }).default('pending'),
    normalizedEntityType: varchar('normalized_entity_type', { length: 50 }),
    normalizedEntityId: uuid('normalized_entity_id'),
    
    // Quality
    extractionConfidence: varchar('extraction_confidence', { length: 10 }),
    validationErrors: jsonb('validation_errors').$type<Record<string, unknown>[]>(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    docIdx: index('idx_extracted_records_doc').on(table.rawDocumentId),
    typeIdx: index('idx_extracted_records_type').on(table.recordType),
    normalizedIdx: index('idx_extracted_records_normalized').on(
      table.normalizedEntityType,
      table.normalizedEntityId
    ),
  })
);

export type CrawlJob = typeof crawlJobs.$inferSelect;
export type NewCrawlJob = typeof crawlJobs.$inferInsert;

export type RawDocument = typeof rawDocuments.$inferSelect;
export type NewRawDocument = typeof rawDocuments.$inferInsert;

export type ExtractedRecord = typeof extractedRecords.$inferSelect;
export type NewExtractedRecord = typeof extractedRecords.$inferInsert;

// Research tasks — persistent lifecycle tracking for researcher agent tasks
export const researchTasks = pgTable(
  'research_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    // Input
    query: text('query').notNull(),
    entityName: varchar('entity_name', { length: 255 }),
    entityType: varchar('entity_type', { length: 50 }),
    domains: jsonb('domains').$type<string[]>().default([]),
    region: jsonb('region').$type<{ state?: string; county?: string; city?: string }>(),

    // Lifecycle
    status: varchar('status', { length: 20 }).notNull().default('pending'),

    // Workflow data
    plan: jsonb('plan').$type<Record<string, unknown> | null>(),
    results: jsonb('results').$type<Record<string, unknown>[]>().default([]),
    errors: jsonb('errors').$type<string[]>().default([]),
    reviewNotes: text('review_notes'),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index('idx_research_tasks_status').on(table.status),
    createdIdx: index('idx_research_tasks_created').on(table.createdAt),
  })
);

export type ResearchTaskRow = typeof researchTasks.$inferSelect;
export type NewResearchTaskRow = typeof researchTasks.$inferInsert;
