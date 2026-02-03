/**
 * Contracts Schema
 * Contracts and modifications
 */

import { pgTable, uuid, varchar, text, decimal, timestamp, date, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { organizations } from './organizations.js';
import { extractedRecords } from './documents.js';

// Contracts
export const contracts = pgTable(
  'contracts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Parties
    regionId: uuid('region_id').notNull().references(() => regions.id),
    vendorId: uuid('vendor_id').references(() => organizations.id),
    
    // Contract info
    contractNumber: varchar('contract_number', { length: 100 }),
    title: text('title'),
    description: text('description'),
    
    // Type
    contractType: varchar('contract_type', { length: 50 }),
    procurementMethod: varchar('procurement_method', { length: 50 }),
    
    // Financials
    amount: decimal('amount', { precision: 15, scale: 2 }),
    amountType: varchar('amount_type', { length: 20 }),
    
    // Timeline
    awardDate: date('award_date', { mode: 'date' }),
    startDate: date('start_date', { mode: 'date' }),
    endDate: date('end_date', { mode: 'date' }),
    
    // Status
    status: varchar('status', { length: 50 }),
    
    // As reported
    reportedVendorName: varchar('reported_vendor_name', { length: 500 }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    sourceDocumentUrl: text('source_document_url'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionIdx: index('idx_contracts_region').on(table.regionId),
    vendorIdx: index('idx_contracts_vendor').on(table.vendorId),
    datesIdx: index('idx_contracts_dates').on(table.awardDate, table.startDate, table.endDate),
  })
);

// Contract modifications
export const contractModifications = pgTable(
  'contract_modifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contractId: uuid('contract_id').notNull().references(() => contracts.id),
    
    modificationNumber: varchar('modification_number', { length: 50 }),
    modificationType: varchar('modification_type', { length: 50 }),
    description: text('description'),
    
    amountChange: decimal('amount_change', { precision: 15, scale: 2 }),
    newTotal: decimal('new_total', { precision: 15, scale: 2 }),
    newEndDate: date('new_end_date', { mode: 'date' }),
    
    effectiveDate: date('effective_date', { mode: 'date' }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    contractIdx: index('idx_contract_mods_contract').on(table.contractId),
  })
);

export type Contract = typeof contracts.$inferSelect;
export type NewContract = typeof contracts.$inferInsert;

export type ContractModification = typeof contractModifications.$inferSelect;
export type NewContractModification = typeof contractModifications.$inferInsert;
