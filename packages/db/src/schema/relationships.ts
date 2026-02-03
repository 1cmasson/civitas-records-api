/**
 * Relationships Schema
 * Entity relationships
 */

import { pgTable, uuid, varchar, boolean, decimal, jsonb, timestamp, date, index, unique } from 'drizzle-orm/pg-core';

export const entityRelationships = pgTable(
  'entity_relationships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Entities being linked
    entityAType: varchar('entity_a_type', { length: 50 }).notNull(),
    entityAId: uuid('entity_a_id').notNull(),
    entityBType: varchar('entity_b_type', { length: 50 }).notNull(),
    entityBId: uuid('entity_b_id').notNull(),
    
    // Relationship type
    relationshipType: varchar('relationship_type', { length: 50 }).notNull(),
    
    // Directionality
    isDirectional: boolean('is_directional').default(true),
    
    // Time bounds
    startDate: date('start_date', { mode: 'date' }),
    endDate: date('end_date', { mode: 'date' }),
    
    // Confidence
    confidence: decimal('confidence', { precision: 3, scale: 2 }).notNull(),
    discoveryMethod: varchar('discovery_method', { length: 50 }),
    
    // Evidence
    evidence: jsonb('evidence').default([]).$type<Array<{
      type: string;
      source?: string;
      mentionCount?: number;
      address?: string;
      date?: Date;
      details?: Record<string, unknown>;
    }>>(),
    
    // Who created this
    createdBy: varchar('created_by', { length: 50 }),
    verifiedBy: varchar('verified_by', { length: 255 }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    
    // Provenance
    sourceExtractedRecordIds: jsonb('source_extracted_record_ids').default([]).$type<string[]>(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    entityAIdx: index('idx_relationships_entity_a').on(table.entityAType, table.entityAId),
    entityBIdx: index('idx_relationships_entity_b').on(table.entityBType, table.entityBId),
    typeIdx: index('idx_relationships_type').on(table.relationshipType),
    confidenceIdx: index('idx_relationships_confidence').on(table.confidence),
    uniqueRelationship: unique().on(
      table.entityAType,
      table.entityAId,
      table.entityBType,
      table.entityBId,
      table.relationshipType
    ),
  })
);

export type EntityRelationship = typeof entityRelationships.$inferSelect;
export type NewEntityRelationship = typeof entityRelationships.$inferInsert;
