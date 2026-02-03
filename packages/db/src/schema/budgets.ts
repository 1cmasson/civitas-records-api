/**
 * Budgets Schema
 * Budgets and line items
 */

import { pgTable, uuid, varchar, text, integer, decimal, jsonb, timestamp, date, index } from 'drizzle-orm/pg-core';
import { regions } from './regions.js';
import { extractedRecords } from './documents.js';

// Budgets
export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    
    // Whose budget
    regionId: uuid('region_id').notNull().references(() => regions.id),
    department: varchar('department', { length: 255 }),
    
    // Period
    fiscalYear: integer('fiscal_year').notNull(),
    fiscalYearStart: date('fiscal_year_start', { mode: 'date' }),
    fiscalYearEnd: date('fiscal_year_end', { mode: 'date' }),
    budgetType: varchar('budget_type', { length: 50 }),
    
    // Totals
    totalRevenue: decimal('total_revenue', { precision: 15, scale: 2 }),
    totalExpenditure: decimal('total_expenditure', { precision: 15, scale: 2 }),
    
    // Provenance
    sourceExtractedRecordId: uuid('source_extracted_record_id').references(() => extractedRecords.id),
    sourceDocumentUrl: text('source_document_url'),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    regionIdx: index('idx_budgets_region').on(table.regionId),
    yearIdx: index('idx_budgets_year').on(table.fiscalYear),
  })
);

// Budget line items
export const budgetLineItems = pgTable(
  'budget_line_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    budgetId: uuid('budget_id').notNull().references(() => budgets.id),
    
    // Categorization
    fund: varchar('fund', { length: 255 }),
    department: varchar('department', { length: 255 }),
    category: varchar('category', { length: 255 }),
    subcategory: varchar('subcategory', { length: 255 }),
    lineItemCode: varchar('line_item_code', { length: 50 }),
    
    // Description
    description: text('description'),
    
    // Amounts
    amount: decimal('amount', { precision: 15, scale: 2 }).notNull(),
    amountType: varchar('amount_type', { length: 20 }),
    
    // Year-over-year
    priorYearAmount: decimal('prior_year_amount', { precision: 15, scale: 2 }),
    priorYearActual: decimal('prior_year_actual', { precision: 15, scale: 2 }),
    
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    budgetIdx: index('idx_budget_items_budget').on(table.budgetId),
    deptIdx: index('idx_budget_items_dept').on(table.department),
  })
);

export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;

export type BudgetLineItem = typeof budgetLineItems.$inferSelect;
export type NewBudgetLineItem = typeof budgetLineItems.$inferInsert;
