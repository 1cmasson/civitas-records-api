/**
 * Organization Entity Types
 * Contractors, campaigns, committees, agencies
 */

export type OrganizationType =
  | 'contractor'
  | 'campaign_committee'
  | 'pac'
  | 'government_agency'
  | 'nonprofit'
  | 'business'
  | 'political_party';

export type OrganizationStatus = 'active' | 'inactive' | 'dissolved' | 'unknown';

import type { Address } from './people.js';

export interface Organization {
  id: string;
  canonicalName: string;
  aliases: string[];
  orgType: OrganizationType;
  regionId: string | null;
  addresses: Address[];
  externalIds: Record<string, string>;
  registrationDate: Date | null;
  dissolutionDate: Date | null;
  status: OrganizationStatus | null;
  metadata: Record<string, unknown>;
  firstSeenSourceId: string | null;
  firstSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrganizationInput {
  canonicalName: string;
  aliases?: string[];
  orgType: OrganizationType;
  regionId?: string | null;
  addresses?: Address[];
  externalIds?: Record<string, string>;
  registrationDate?: Date | null;
  dissolutionDate?: Date | null;
  status?: OrganizationStatus | null;
  metadata?: Record<string, unknown>;
  firstSeenSourceId?: string | null;
}

export interface ExtractedOrganizationData {
  name: string;
  address?: string | Address;
  type?: OrganizationType;
  externalId?: string;
}
