/**
 * Employment Schema
 * Government positions and employment records
 */

import { pgTable, uuid, varchar, decimal, jsonb, timestamp, date, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { people } from './people.js';
import { extractedRecords } from './documents.js';

// Government positions
export const governmentPositions = pgTable(
  'government_positions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Where
    regionId: uuid('region_id').notNull().references(() => regions.id),
    department: varchar('department', { length: 255 }),
    
    // Position info
    title: varchar('title', { length: 255 }).notNull(),
    positionType: varchar('position_type', { length: 50 }),
    
    // Classification
    payGrade: varchar('pay_grade', { length: 50 }),
    jobFamily: varchar('job_family', { length: 100 }),
    
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionIdx: index('idx_positions_region').on(table.regionId),
    titleIdx: index('idx_positions_title').on(table.title),
  })
);

// Employment records
export const employmentRecords = pgTable(
  'employment_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Who
    personId: uuid('person_id').notNull().references(() => people.id),
    positionId: uuid('position_id').references(() => governmentPositions.id),
    
    // Where (denormalized)
    regionId: uuid('region_id').notNull().references(() => regions.id),
    department: varchar('department', { length: 255 }),
    jobTitle: varchar('job_title', { length: 255 }),
    
    // Employment details
    employmentType: varchar('employment_type', { length: 50 }),
    startDate: date('start_date', { mode: 'date' }),
    endDate: date('end_date', { mode: 'date' }),
    
    // Compensation
    salary: decimal('salary', { precision: 12, scale: 2 }),
    salaryType: varchar('salary_type', { length: 20 }),
    totalCompensation: decimal('total_compensation', { precision: 12, scale: 2 }),
    
    // Point-in-time
    asOfDate: date('as_of_date', { mode: 'date' }),
    
    // As reported
    reportedName: varchar('reported_name', { length: 500 }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    personIdx: index('idx_employment_person').on(table.personId),
    regionIdx: index('idx_employment_region').on(table.regionId),
  })
);

export type GovernmentPosition = typeof governmentPositions.$inferSelect;
export type NewGovernmentPosition = typeof governmentPositions.$inferInsert;

export type EmploymentRecord = typeof employmentRecords.$inferSelect;
export type NewEmploymentRecord = typeof employmentRecords.$inferInsert;
