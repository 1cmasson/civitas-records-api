/**
 * Anomaly Detection Types
 */

export type AnomalyType =
  | 'donor_contractor_match'
  | 'contract_after_donation'
  | 'unusual_contract_amount'
  | 'sole_source_pattern'
  | 'budget_spike'
  | 'salary_outlier'
  | 'related_party_contract';

export type AnomalySeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export type AnomalyStatus = 'new' | 'reviewing' | 'confirmed' | 'dismissed' | 'resolved';

export type DataQualityIssueType =
  | 'missing_required_field'
  | 'invalid_format'
  | 'duplicate_record'
  | 'inconsistent_data'
  | 'stale_data';

export type DataQualityIssueStatus = 'open' | 'resolved' | 'ignored';

export interface InvolvedEntity {
  type: 'person' | 'organization' | 'candidate' | 'contract' | 'contribution';
  id: string;
  role: string;
}

export interface AnomalyEvidence {
  contributions?: Array<{ id: string; amount: number; date?: Date }>;
  contracts?: Array<{ id: string; amount: number; title?: string; awardDate?: Date }>;
  timeline?: { daysBetween: number; electionDate?: Date; electionOutcome?: string };
  [key: string]: unknown;
}

export interface Anomaly {
  id: string;
  anomalyType: AnomalyType;
  severity: AnomalySeverity;
  confidence: number;
  title: string | null;
  description: string | null;
  regionId: string | null;
  involvedEntities: InvolvedEntity[];
  evidence: AnomalyEvidence;
  status: AnomalyStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reviewNotes: string | null;
  detectedBy: string | null;
  detectionParams: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAnomalyInput {
  anomalyType: AnomalyType;
  severity: AnomalySeverity;
  confidence: number;
  title?: string | null;
  description?: string | null;
  regionId?: string | null;
  involvedEntities: InvolvedEntity[];
  evidence: AnomalyEvidence;
  status?: AnomalyStatus;
  detectedBy?: string | null;
  detectionParams?: Record<string, unknown> | null;
}

export interface DataQualityIssue {
  id: string;
  entityType: string;
  entityId: string;
  issueType: DataQualityIssueType;
  fieldName: string | null;
  description: string | null;
  status: DataQualityIssueStatus;
  resolution: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface CreateDataQualityIssueInput {
  entityType: string;
  entityId: string;
  issueType: DataQualityIssueType;
  fieldName?: string | null;
  description?: string | null;
  status?: DataQualityIssueStatus;
}

export interface AnomalyRule {
  id: string;
  name: string;
  detect(regionId: string): Promise<Anomaly[]>;
}

export interface AnomalyResult {
  id: string;
  anomalyType: string;
  severity: AnomalySeverity;
  confidence: number;
  title: string;
  description: string;
  regionId: string;
  involvedEntities: InvolvedEntity[];
  evidence: AnomalyEvidence;
  status: AnomalyStatus;
  detectedBy: string;
}
