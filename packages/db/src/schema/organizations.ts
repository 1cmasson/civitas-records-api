/**
 * Organizations Schema
 * Contractors, campaigns, committees, agencies
 */

import { pgTable, uuid, varchar, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { dataSources } from './sources.js';

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Identification
    canonicalName: varchar('canonical_name', { length: 500 }).notNull(),
    aliases: jsonb('aliases').default([]).$type<string[]>(),
    
    // Classification
    orgType: varchar('org_type', { length: 50 }).notNull(),
    
    // Location
    regionId: uuid('region_id').references(() => regions.id),
    addresses: jsonb('addresses').default([]).$type<Array<{
      street1?: string;
      street2?: string;
      city?: string;
      state?: string;
      zip?: string;
      country?: string;
      raw?: string;
    }>>(),
    
    // External IDs
    externalIds: jsonb('external_ids').default({}).$type<Record<string, string>>(),
    
    // Business info
    registrationDate: timestamp('registration_date', { mode: 'date' }),
    dissolutionDate: timestamp('dissolution_date', { mode: 'date' }),
    status: varchar('status', { length: 50 }),
    
    // Metadata
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    // Provenance
    firstSeenSourceId: uuid('first_seen_source_id').references(() => dataSources.id),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    nameIdx: index('idx_orgs_name').on(table.canonicalName),
    typeIdx: index('idx_orgs_type').on(table.orgType),
    regionIdx: index('idx_orgs_region').on(table.regionId),
  })
);

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
