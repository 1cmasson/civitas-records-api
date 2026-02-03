/**
 * People Schema
 * Donors, candidates, officials, employees
 */

import { pgTable, uuid, varchar, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { dataSources } from './sources.js';

export const people = pgTable(
  'people',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Canonical name
    canonicalName: varchar('canonical_name', { length: 500 }).notNull(),
    nameParts: jsonb('name_parts').$type<{
      first?: string;
      middle?: string;
      last?: string;
      suffix?: string;
      prefix?: string;
    }>(),
    
    // Aliases
    aliases: jsonb('aliases').default([]).$type<string[]>(),
    
    // Identifiers
    externalIds: jsonb('external_ids').default({}).$type<Record<string, string>>(),
    
    // Contact info
    addresses: jsonb('addresses').default([]).$type<Array<{
      street1?: string;
      street2?: string;
      city?: string;
      state?: string;
      zip?: string;
      country?: string;
      raw?: string;
    }>>(),
    
    // Classification
    personType: varchar('person_type', { length: 50 }),
    
    // Metadata
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    // Provenance
    firstSeenSourceId: uuid('first_seen_source_id').references(() => dataSources.id),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    nameIdx: index('idx_people_name').on(table.canonicalName),
    typeIdx: index('idx_people_type').on(table.personType),
  })
);

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
