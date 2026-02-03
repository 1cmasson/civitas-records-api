/**
 * Data Source Types
 * Configuration for data sources and crawling
 */

export type SourceType =
  | 'government_portal'
  | 'api'
  | 'foia_response'
  | 'manual_entry';

export type DataCategory =
  | 'elections'
  | 'budget'
  | 'contracts'
  | 'salaries'
  | 'meetings';

export type AccessMethod = 'http' | 'browser' | 'api' | 'file_upload';

export type CoverageScope = 'single_city' | 'county' | 'state' | 'national';

export type SourceStatus = 'active' | 'paused' | 'broken' | 'deprecated';

export interface RateLimitConfig {
  requests: number;
  perSeconds: number;
}

export interface CrawlConfig {
  schedule?: string;
  rateLimit?: RateLimitConfig;
  extraction?: ExtractionConfig;
  normalization?: NormalizationConfig;
}

export interface ExtractionConfig {
  type: 'table' | 'search_form' | 'document_list' | 'api' | 'calendar';
  tableSelector?: string;
  formSelectors?: FormSelectors;
  resultExtraction?: ResultExtractionConfig;
  pagination?: PaginationConfig;
}

export interface FormSelectors {
  form: string;
  submit: string;
  results: string;
  searchFields?: SearchField[];
}

export interface SearchField {
  name: string;
  selector: string;
  iterateValues?: string;
}

export interface ResultExtractionConfig {
  rowSelector: string;
  fields: FieldConfig[];
}

export interface FieldConfig {
  name: string;
  selector: string;
  type: FieldType;
  format?: string;
  attribute?: string;
  optional?: boolean;
}

export type FieldType =
  | 'text'
  | 'currency'
  | 'date'
  | 'integer'
  | 'url'
  | 'boolean';

export interface PaginationConfig {
  type: 'click' | 'url' | 'scroll';
  nextButton?: string;
  urlPattern?: string;
  maxPages?: number;
}

export interface NormalizationConfig {
  recordType: string;
  mapping: Record<string, string>;
  regionResolution?: RegionResolutionConfig;
}

export interface RegionResolutionConfig {
  method: 'search_param' | 'url' | 'fixed';
  field?: string;
  value?: string;
}

export interface AuthConfig {
  type: 'none' | 'basic' | 'api_key' | 'oauth';
  credentials?: string; // Reference to secure storage
}

export interface DataSource {
  id: string;
  regionId: string | null;
  coverageScope: CoverageScope;
  name: string;
  description: string | null;
  sourceType: SourceType;
  dataCategory: DataCategory;
  baseUrl: string | null;
  accessMethod: AccessMethod;
  requiresAuth: boolean;
  authConfig: AuthConfig | null;
  crawlConfig: CrawlConfig;
  crawlFrequency: string | null;
  lastCrawledAt: Date | null;
  nextCrawlAt: Date | null;
  status: SourceStatus;
  reliabilityScore: number | null;
  lastError: string | null;
  discoveredAt: Date;
  verifiedBy: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateDataSourceInput {
  regionId?: string | null;
  coverageScope: CoverageScope;
  name: string;
  description?: string | null;
  sourceType: SourceType;
  dataCategory: DataCategory;
  baseUrl?: string | null;
  accessMethod: AccessMethod;
  requiresAuth?: boolean;
  authConfig?: AuthConfig | null;
  crawlConfig?: CrawlConfig;
  crawlFrequency?: string | null;
  status?: SourceStatus;
  verifiedBy?: string | null;
  notes?: string | null;
}
