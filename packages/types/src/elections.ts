/**
 * Elections & Contributions Types
 */

export type ElectionType =
  | 'general'
  | 'primary'
  | 'special'
  | 'runoff'
  | 'recall';

export type CandidateStatus =
  | 'filed'
  | 'qualified'
  | 'withdrawn'
  | 'disqualified'
  | 'active';

export type CandidateOutcome = 'won' | 'lost' | 'runoff' | null;

export type ContributionType = 'monetary' | 'in_kind' | 'loan' | 'refund';

export type DonorType =
  | 'individual'
  | 'organization'
  | 'committee'
  | 'self'
  | 'anonymous';

export interface Election {
  id: string;
  regionId: string;
  electionType: ElectionType;
  electionDate: Date;
  positionsAvailable: Record<string, unknown>[] | null;
  metadata: Record<string, unknown>;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateElectionInput {
  regionId: string;
  electionType: ElectionType;
  electionDate: Date;
  positionsAvailable?: Record<string, unknown>[] | null;
  metadata?: Record<string, unknown>;
  sourceExtractedRecordId?: string | null;
}

export interface Candidate {
  id: string;
  personId: string;
  electionId: string;
  campaignCommitteeId: string | null;
  officeSought: string;
  partyAffiliation: string | null;
  incumbent: boolean | null;
  status: CandidateStatus | null;
  outcome: CandidateOutcome;
  votesReceived: number | null;
  votePercentage: number | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCandidateInput {
  personId: string;
  electionId: string;
  campaignCommitteeId?: string | null;
  officeSought: string;
  partyAffiliation?: string | null;
  incumbent?: boolean | null;
  status?: CandidateStatus | null;
  outcome?: CandidateOutcome;
  votesReceived?: number | null;
  votePercentage?: number | null;
  sourceExtractedRecordId?: string | null;
}

export interface Contribution {
  id: string;
  candidateId: string | null;
  recipientCommitteeId: string | null;
  donorPersonId: string | null;
  donorOrganizationId: string | null;
  donorType: DonorType;
  amount: number;
  contributionDate: Date | null;
  contributionType: ContributionType | null;
  reportedDonorName: string | null;
  reportedDonorAddress: string | null;
  reportedDonorEmployer: string | null;
  reportedDonorOccupation: string | null;
  metadata: Record<string, unknown>;
  sourceExtractedRecordId: string;
  sourceDocumentUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateContributionInput {
  candidateId?: string | null;
  recipientCommitteeId?: string | null;
  donorPersonId?: string | null;
  donorOrganizationId?: string | null;
  donorType: DonorType;
  amount: number;
  contributionDate?: Date | null;
  contributionType?: ContributionType | null;
  reportedDonorName?: string | null;
  reportedDonorAddress?: string | null;
  reportedDonorEmployer?: string | null;
  reportedDonorOccupation?: string | null;
  metadata?: Record<string, unknown>;
  sourceExtractedRecordId: string;
  sourceDocumentUrl?: string | null;
}
