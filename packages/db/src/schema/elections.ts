/**
 * Elections Schema
 * Elections, candidates, and contributions
 */

import { pgTable, uuid, varchar, text, boolean, integer, decimal, jsonb, timestamp, date, index, unique } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { people } from './people.js';
import { organizations } from './organizations.js';
import { extractedRecords } from './documents.js';

// Elections
export const elections = pgTable(
  'elections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Where
    regionId: uuid('region_id').notNull().references(() => regions.id),
    
    // What
    electionType: varchar('election_type', { length: 50 }).notNull(),
    electionDate: date('election_date', { mode: 'date' }).notNull(),
    
    // Positions
    positionsAvailable: jsonb('positions_available').$type<Record<string, unknown>[]>(),
    
    // Metadata
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionDateTypeUnique: unique().on(table.regionId, table.electionType, table.electionDate),
    regionIdx: index('idx_elections_region').on(table.regionId),
  })
);

// Candidates
export const candidates = pgTable(
  'candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Who
    personId: uuid('person_id').notNull().references(() => people.id),
    electionId: uuid('election_id').notNull().references(() => elections.id),
    
    // Campaign
    campaignCommitteeId: uuid('campaign_committee_id').references(() => organizations.id),
    
    // Position
    officeSought: varchar('office_sought', { length: 255 }).notNull(),
    partyAffiliation: varchar('party_affiliation', { length: 100 }),
    incumbent: boolean('incumbent'),
    
    // Status
    status: varchar('status', { length: 50 }),
    outcome: varchar('outcome', { length: 50 }),
    votesReceived: integer('votes_received'),
    votePercentage: decimal('vote_percentage', { precision: 5, scale: 2 }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    personIdx: index('idx_candidates_person').on(table.personId),
    electionIdx: index('idx_candidates_election').on(table.electionId),
  })
);

// Contributions
export const contributions = pgTable(
  'contributions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Recipient
    candidateId: uuid('candidate_id').references(() => candidates.id),
    recipientCommitteeId: uuid('recipient_committee_id').references(() => organizations.id),
    
    // Donor
    donorPersonId: uuid('donor_person_id').references(() => people.id),
    donorOrganizationId: uuid('donor_organization_id').references(() => organizations.id),
    donorType: varchar('donor_type', { length: 50 }).notNull(),
    
    // Contribution details
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    contributionDate: date('contribution_date', { mode: 'date' }),
    contributionType: varchar('contribution_type', { length: 50 }),
    
    // As reported
    reportedDonorName: varchar('reported_donor_name', { length: 500 }),
    reportedDonorAddress: text('reported_donor_address'),
    reportedDonorEmployer: varchar('reported_donor_employer', { length: 255 }),
    reportedDonorOccupation: varchar('reported_donor_occupation', { length: 255 }),
    
    // Metadata
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>(),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').notNull().references(() => extractedRecords.id),
    sourceDocumentUrl: text('source_document_url'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    candidateIdx: index('idx_contributions_candidate').on(table.candidateId),
    donorPersonIdx: index('idx_contributions_donor_person').on(table.donorPersonId),
    donorOrgIdx: index('idx_contributions_donor_org').on(table.donorOrganizationId),
    dateIdx: index('idx_contributions_date').on(table.contributionDate),
  })
);

export type Election = typeof elections.$inferSelect;
export type NewElection = typeof elections.$inferInsert;

export type Candidate = typeof candidates.$inferSelect;
export type NewCandidate = typeof candidates.$inferInsert;

export type Contribution = typeof contributions.$inferSelect;
export type NewContribution = typeof contributions.$inferInsert;
