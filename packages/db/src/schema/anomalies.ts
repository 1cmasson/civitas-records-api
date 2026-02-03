/**
 * Anomalies Schema
 * Detected anomalies and data quality issues
 */

import { pgTable, uuid, varchar, text, decimal, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';

// Anomalies
export const anomalies = pgTable(
  'anomalies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // What triggered this
    anomalyType: varchar('anomaly_type', { length: 100 }).notNull(),
    
    // Severity
    severity: varchar('severity', { length: 20 }).notNull(),
    confidence: decimal('confidence', { precision: 3, scale: 2 }).notNull(),
    
    // Description
    title: varchar('title', { length: 500 }),
    description: text('description'),
    
    // Related entities
    regionId: uuid('region_id').references(() => regions.id),
    involvedEntities: jsonb('involved_entities').notNull().$type<Array<{
      type: string;
      id: string;
      role: string;
    }>>(),
    
    // Evidence
    evidence: jsonb('evidence').notNull().$type<Record<string, unknown>>(),
    
    // Status
    status: varchar('status', { length: 50 }).default('new'),
    reviewedBy: varchar('reviewed_by', { length: 255 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),
    
    // Detection
    detectedBy: varchar('detected_by', { length: 100 }),
    detectionParams: jsonb('detection_params').$type<Record<string, unknown>>(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    typeIdx: index('idx_anomalies_type').on(table.anomalyType),
    severityIdx: index('idx_anomalies_severity').on(table.severity),
    regionIdx: index('idx_anomalies_region').on(table.regionId),
    statusIdx: index('idx_anomalies_status').on(table.status),
  })
);

// Data quality issues
export const dataQualityIssues = pgTable(
  'data_quality_issues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // What has the issue
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    
    // The issue
    issueType: varchar('issue_type', { length: 50 }).notNull(),
    fieldName: varchar('field_name', { length: 100 }),
    description: text('description'),
    
    // Status
    status: varchar('status', { length: 20 }).default('open'),
    resolution: text('resolution'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => ({
    entityIdx: index('idx_quality_issues_entity').on(table.entityType, table.entityId),
    statusIdx: index('idx_quality_issues_status').on(table.status),
  })
);

// Audit log
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // What changed
    tableName: varchar('table_name', { length: 100 }).notNull(),
    recordId: uuid('record_id').notNull(),
    action: varchar('action', { length: 20 }).notNull(),
    
    // Changes
    oldValues: jsonb('old_values').$type<Record<string, unknown>>(),
    newValues: jsonb('new_values').$type<Record<string, unknown>>(),
    changedFields: jsonb('changed_fields').$type<string[]>(),
    
    // Who/what
    changedBy: varchar('changed_by', { length: 100 }),
    changeReason: text('change_reason'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tableRecordIdx: index('idx_audit_table').on(table.tableName, table.recordId),
    timeIdx: index('idx_audit_time').on(table.createdAt),
  })
);

export type Anomaly = typeof anomalies.$inferSelect;
export type NewAnomaly = typeof anomalies.$inferInsert;

export type DataQualityIssue = typeof dataQualityIssues.$inferSelect;
export type NewDataQualityIssue = typeof dataQualityIssues.$inferInsert;

export type AuditLog = typeof auditLog.$inferSelect;
export type NewAuditLog = typeof auditLog.$inferInsert;
