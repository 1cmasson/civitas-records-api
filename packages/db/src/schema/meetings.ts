/**
 * Meetings Schema
 * Meetings and agenda items
 */

import { pgTable, uuid, varchar, text, time, jsonb, timestamp, date, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { contracts } from './contracts.js';
import { budgets } from './budgets.js';
import { extractedRecords } from './documents.js';

// Meetings
export const meetings = pgTable(
  'meetings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Where
    regionId: uuid('region_id').notNull().references(() => regions.id),
    bodyName: varchar('body_name', { length: 255 }),
    
    // When
    meetingDate: date('meeting_date', { mode: 'date' }).notNull(),
    meetingTime: time('meeting_time'),
    
    // Type
    meetingType: varchar('meeting_type', { length: 50 }),
    
    // Content
    agendaUrl: text('agenda_url'),
    minutesUrl: text('minutes_url'),
    videoUrl: text('video_url'),
    
    // Status
    status: varchar('status', { length: 50 }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionIdx: index('idx_meetings_region').on(table.regionId),
    dateIdx: index('idx_meetings_date').on(table.meetingDate),
  })
);

// Meeting items
export const meetingItems = pgTable(
  'meeting_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id').notNull().references(() => meetings.id),
    
    // Item info
    itemNumber: varchar('item_number', { length: 50 }),
    title: text('title'),
    description: text('description'),
    itemType: varchar('item_type', { length: 50 }),
    
    // Outcome
    outcome: varchar('outcome', { length: 50 }),
    voteTally: jsonb('vote_tally').$type<{
      yes: number;
      no: number;
      abstain: number;
      absent?: number;
    }>(),
    
    // Related entities
    relatedContractId: uuid('related_contract_id').references(() => contracts.id),
    relatedBudgetId: uuid('related_budget_id').references(() => budgets.id),
    
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    meetingIdx: index('idx_meeting_items_meeting').on(table.meetingId),
  })
);

export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;

export type MeetingItem = typeof meetingItems.$inferSelect;
export type NewMeetingItem = typeof meetingItems.$inferInsert;
