/**
 * Region Types
 * Geographic hierarchy (state-agnostic design)
 */

export type RegionType =
  | 'country'
  | 'state'
  | 'province'
  | 'county'
  | 'city'
  | 'district'
  | 'township';

export interface Region {
  id: string;
  name: string;
  regionType: RegionType;
  parentId: string | null;
  isoCode: string | null;
  population: number | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRegionInput {
  name: string;
  regionType: RegionType;
  parentId?: string | null;
  isoCode?: string | null;
  population?: number | null;
  metadata?: Record<string, unknown>;
}

export interface RegionWithAncestors extends Region {
  ancestors: Region[];
}

export interface RegionWithChildren extends Region {
  children: Region[];
}
