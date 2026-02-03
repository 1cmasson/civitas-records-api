/**
 * Budget Types
 */

export type BudgetType = 'proposed' | 'adopted' | 'amended' | 'actual';

export type AmountType = 'revenue' | 'expenditure' | 'transfer';

export interface Budget {
  id: string;
  regionId: string;
  department: string | null;
  fiscalYear: number;
  fiscalYearStart: Date | null;
  fiscalYearEnd: Date | null;
  budgetType: BudgetType | null;
  totalRevenue: number | null;
  totalExpenditure: number | null;
  sourceExtractedRecordId: string | null;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBudgetInput {
  regionId: string;
  department?: string | null;
  fiscalYear: number;
  fiscalYearStart?: Date | null;
  fiscalYearEnd?: Date | null;
  budgetType?: BudgetType | null;
  totalRevenue?: number | null;
  totalExpenditure?: number | null;
  sourceExtractedRecordId?: string | null;
  sourceDocumentUrl?: string | null;
}

export interface BudgetLineItem {
  id: string;
  budgetId: string;
  fund: string | null;
  department: string | null;
  category: string | null;
  subcategory: string | null;
  lineItemCode: string | null;
  description: string | null;
  amount: number;
  amountType: AmountType | null;
  priorYearAmount: number | null;
  priorYearActual: number | null;
  createdAt: Date;
}

export interface CreateBudgetLineItemInput {
  budgetId: string;
  fund?: string | null;
  department?: string | null;
  category?: string | null;
  subcategory?: string | null;
  lineItemCode?: string | null;
  description?: string | null;
  amount: number;
  amountType?: AmountType | null;
  priorYearAmount?: number | null;
  priorYearActual?: number | null;
}
