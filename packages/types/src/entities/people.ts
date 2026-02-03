/**
 * People Entity Types
 * Donors, candidates, officials, employees
 */

export type PersonType =
  | 'candidate'
  | 'official'
  | 'donor'
  | 'vendor_contact'
  | 'employee';

export interface NameParts {
  first?: string;
  middle?: string;
  last?: string;
  suffix?: string;
  prefix?: string;
}

export interface Address {
  street1?: string;
  street2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  raw?: string;
}

export interface Person {
  id: string;
  canonicalName: string;
  nameParts: NameParts | null;
  aliases: string[];
  externalIds: Record<string, string>;
  addresses: Address[];
  personType: PersonType | null;
  metadata: Record<string, unknown>;
  firstSeenSourceId: string | null;
  firstSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePersonInput {
  canonicalName: string;
  nameParts?: NameParts | null;
  aliases?: string[];
  externalIds?: Record<string, string>;
  addresses?: Address[];
  personType?: PersonType | null;
  metadata?: Record<string, unknown>;
  firstSeenSourceId?: string | null;
}

export interface ExtractedPersonData {
  name: string;
  address?: string | Address;
  employer?: string;
  occupation?: string;
  externalId?: string;
}
