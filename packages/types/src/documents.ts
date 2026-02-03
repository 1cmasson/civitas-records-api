/**
 * Document Types
 * Raw documents, crawl jobs, and extracted records
 */

export type CrawlJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ParseStatus = 'pending' | 'parsed' | 'failed';

export type NormalizationStatus = 'pending' | 'normalized' | 'failed' | 'review';

export type ExtractionMethod =
  | 'css_selector'
  | 'table_row'
  | 'pdf_page'
  | 'regex'
  | 'api_response'
  | 'search_form';

export interface CrawlJob {
  id: string;
  sourceId: string;
  status: CrawlJobStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  durationMs: number | null;
  urlCrawled: string | null;
  searchParams: Record<string, unknown> | null;
  pagesCrawled: number;
  documentsFound: number;
  documentsNew: number;
  documentsUpdated: number;
  documentsUnchanged: number;
  recordsExtracted: number;
  errorType: string | null;
  errorMessage: string | null;
  errorStack: string | null;
  bytesDownloaded: number | null;
  createdAt: Date;
}

export interface CreateCrawlJobInput {
  sourceId: string;
  status?: CrawlJobStatus;
  urlCrawled?: string | null;
  searchParams?: Record<string, unknown> | null;
}

export interface RawDocument {
  id: string;
  sourceId: string;
  crawlJobId: string | null;
  url: string;
  urlHash: string;
  contentType: string | null;
  contentHash: string;
  rawContent: Buffer | null;
  contentSizeBytes: number | null;
  extractedText: string | null;
  parseStatus: ParseStatus;
  parseError: string | null;
  parsedAt: Date | null;
  version: number;
  previousVersionId: string | null;
  isCurrent: boolean;
  fetchedAt: Date;
  documentDate: Date | null;
  createdAt: Date;
}

export interface CreateRawDocumentInput {
  sourceId: string;
  crawlJobId?: string | null;
  url: string;
  urlHash: string;
  contentType?: string | null;
  contentHash: string;
  rawContent?: Buffer | null;
  contentSizeBytes?: number | null;
  extractedText?: string | null;
  documentDate?: Date | null;
}

export interface ExtractedRecord {
  id: string;
  rawDocumentId: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod: ExtractionMethod | null;
  locationInDocument: Record<string, unknown> | null;
  normalizationStatus: NormalizationStatus;
  normalizedEntityType: string | null;
  normalizedEntityId: string | null;
  extractionConfidence: number | null;
  validationErrors: Record<string, unknown>[] | null;
  createdAt: Date;
}

export interface CreateExtractedRecordInput {
  rawDocumentId: string;
  sourceId: string;
  recordType: string;
  extractedData: Record<string, unknown>;
  extractionMethod?: ExtractionMethod | null;
  locationInDocument?: Record<string, unknown> | null;
  extractionConfidence?: number | null;
  validationErrors?: Record<string, unknown>[] | null;
}

export interface CrawlResult {
  success: boolean;
  documentsFound: number;
  documentsNew?: number;
  documentsUpdated?: number;
  documentsUnchanged?: number;
  recordsExtracted: number;
  records: ExtractedRecord[];
  errors?: CrawlError[];
}

export interface CrawlError {
  type: string;
  message: string;
  url?: string;
  stack?: string;
}
