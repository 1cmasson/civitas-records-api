/**
 * Data Sources Schema
 * Registry of all data sources
 */

import { pgTable, uuid, varchar, text, boolean, jsonb, timestamp, decimal, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';

export const dataSources = pgTable(
  'data_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Region coverage
    regionId: uuid('region_id').references(() => regions.id),
    coverageScope: varchar('coverage_scope', { length: 50 }).notNull(),
    
    // Identification
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    sourceType: varchar('source_type', { length: 50 }).notNull(),
    dataCategory: varchar('data_category', { length: 50 }).notNull(),
    
    // Access configuration
    baseUrl: text('base_url'),
    accessMethod: varchar('access_method', { length: 20 }).notNull(),
    requiresAuth: boolean('requires_auth').default(false),
    authConfig: jsonb('auth_config').$type<Record<string, unknown>>(),
    
    // Crawl configuration
    crawlConfig: jsonb('crawl_config').default({}).notNull().$type<Record<string, unknown>>(),
    
    // Scheduling
    crawlFrequency: varchar('crawl_frequency', { length: 50 }),
    lastCrawledAt: timestamp('last_crawled_at', { withTimezone: true }),
    nextCrawlAt: timestamp('next_crawl_at', { withTimezone: true }),
    
    // Status & reliability
    status: varchar('status', { length: 20 }).default('active'),
    reliabilityScore: decimal('reliability_score', { precision: 3, scale: 2 }),
    lastError: text('last_error'),
    
    // Metadata
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow(),
    verifiedBy: varchar('verified_by', { length: 255 }),
    notes: text('notes'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionIdx: index('idx_sources_region').on(table.regionId),
    categoryIdx: index('idx_sources_category').on(table.dataCategory),
    statusIdx: index('idx_sources_status').on(table.status),
  })
);

export type DataSource = typeof dataSources.$inferSelect;
export type NewDataSource = typeof dataSources.$inferInsert;
