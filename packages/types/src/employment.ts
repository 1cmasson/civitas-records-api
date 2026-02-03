/**
 * Employment & Personnel Types
 */

export type PositionType =
  | 'elected'
  | 'appointed'
  | 'civil_service'
  | 'contractor';

export type EmploymentType =
  | 'full_time'
  | 'part_time'
  | 'contractor'
  | 'elected';

export type SalaryType = 'annual' | 'hourly' | 'daily';

export interface GovernmentPosition {
  id: string;
  regionId: string;
  department: string | null;
  title: string;
  positionType: PositionType | null;
  payGrade: string | null;
  jobFamily: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateGovernmentPositionInput {
  regionId: string;
  department?: string | null;
  title: string;
  positionType?: PositionType | null;
  payGrade?: string | null;
  jobFamily?: string | null;
  metadata?: Record<string, unknown>;
}

export interface EmploymentRecord {
  id: string;
  personId: string;
  positionId: string | null;
  regionId: string;
  department: string | null;
  jobTitle: string | null;
  employmentType: EmploymentType | null;
  startDate: Date | null;
  endDate: Date | null;
  salary: number | null;
  salaryType: SalaryType | null;
  totalCompensation: number | null;
  asOfDate: Date | null;
  reportedName: string | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
}

export interface CreateEmploymentRecordInput {
  personId: string;
  positionId?: string | null;
  regionId: string;
  department?: string | null;
  jobTitle?: string | null;
  employmentType?: EmploymentType | null;
  startDate?: Date | null;
  endDate?: Date | null;
  salary?: number | null;
  salaryType?: SalaryType | null;
  totalCompensation?: number | null;
  asOfDate?: Date | null;
  reportedName?: string | null;
  sourceExtractedRecordId?: string | null;
}
