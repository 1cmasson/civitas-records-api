/**
 * Contract Types
 */

export type ContractType =
  | 'goods'
  | 'services'
  | 'construction'
  | 'consulting'
  | 'lease';

export type ProcurementMethod =
  | 'competitive_bid'
  | 'sole_source'
  | 'rfp'
  | 'emergency'
  | 'piggyback'
  | 'cooperative';

export type ContractAmountType =
  | 'fixed'
  | 'not_to_exceed'
  | 'estimated'
  | 'unit_price';

export type ContractStatus =
  | 'pending'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type ModificationType =
  | 'amendment'
  | 'renewal'
  | 'extension'
  | 'change_order';

export interface Contract {
  id: string;
  regionId: string;
  vendorId: string | null;
  contractNumber: string | null;
  title: string | null;
  description: string | null;
  contractType: ContractType | null;
  procurementMethod: ProcurementMethod | null;
  amount: number | null;
  amountType: ContractAmountType | null;
  awardDate: Date | null;
  startDate: Date | null;
  endDate: Date | null;
  status: ContractStatus | null;
  reportedVendorName: string | null;
  sourceExtractedRecordId: string | null;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateContractInput {
  regionId: string;
  vendorId?: string | null;
  contractNumber?: string | null;
  title?: string | null;
  description?: string | null;
  contractType?: ContractType | null;
  procurementMethod?: ProcurementMethod | null;
  amount?: number | null;
  amountType?: ContractAmountType | null;
  awardDate?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
  status?: ContractStatus | null;
  reportedVendorName?: string | null;
  sourceExtractedRecordId?: string | null;
  sourceDocumentUrl?: string | null;
}

export interface ContractModification {
  id: string;
  contractId: string;
  modificationNumber: number | null;
  modificationType: ModificationType | null;
  description: string | null;
  amountChange: number | null;
  newTotal: number | null;
  newEndDate: Date | null;
  effectiveDate: Date | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
}

export interface CreateContractModificationInput {
  contractId: string;
  modificationNumber?: number | null;
  modificationType?: ModificationType | null;
  description?: string | null;
  amountChange?: number | null;
  newTotal?: number | null;
  newEndDate?: Date | null;
  effectiveDate?: Date | null;
  sourceExtractedRecordId?: string | null;
}
