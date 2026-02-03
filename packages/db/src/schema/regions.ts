/**
 * Regions Schema
 * Geographic hierarchy (state-agnostic design)
 */

import { pgTable, uuid, varchar, integer, jsonb, timestamp, index } from 'drizzle-orm/pg-core';

export const regionTypeEnum = [
  'country',
  'state',
  'province',
  'county',
  'city',
  'district',
  'township',
] as const;

export const regions = pgTable(
  'regions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    regionType: varchar('region_type', { length: 50 }).notNull(),
    parentId: uuid('parent_id'),
    isoCode: varchar('iso_code', { length: 10 }),
    population: integer('population'),
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    parentIdx: index('idx_regions_parent').on(table.parentId),
    typeIdx: index('idx_regions_type').on(table.regionType),
    nameIdx: index('idx_regions_name').on(table.name),
  })
);

export type Region = typeof regions.$inferSelect;
export type NewRegion = typeof regions.$inferInsert;
