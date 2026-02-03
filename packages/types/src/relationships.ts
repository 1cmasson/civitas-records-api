/**
 * Entity Relationship Types
 */

export type EntityType = 'person' | 'organization';

export type RelationshipType =
  | 'employed_by'
  | 'owns'
  | 'officer_of'
  | 'related_to'
  | 'affiliated_with'
  | 'subcontractor_of'
  | 'same_address'
  | 'donated_to'
  | 'contracted_with';

export type DiscoveryMethod =
  | 'explicit'
  | 'address_match'
  | 'name_match'
  | 'manual';

export interface RelationshipEvidence {
  type: string;
  source?: string;
  mentionCount?: number;
  address?: string;
  date?: Date;
  details?: Record<string, unknown>;
}

export interface EntityRelationship {
  id: string;
  entityAType: EntityType;
  entityAId: string;
  entityBType: EntityType;
  entityBId: string;
  relationshipType: RelationshipType;
  isDirectional: boolean;
  startDate: Date | null;
  endDate: Date | null;
  confidence: number;
  discoveryMethod: DiscoveryMethod | null;
  evidence: RelationshipEvidence[];
  createdBy: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  sourceExtractedRecordIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEntityRelationshipInput {
  entityAType: EntityType;
  entityAId: string;
  entityBType: EntityType;
  entityBId: string;
  relationshipType: RelationshipType;
  isDirectional?: boolean;
  startDate?: Date | null;
  endDate?: Date | null;
  confidence: number;
  discoveryMethod?: DiscoveryMethod | null;
  evidence?: RelationshipEvidence[];
  createdBy?: string | null;
  sourceExtractedRecordIds?: string[];
}
