/**
 * Document Ingestion Service
 * Handles document ingestion with deduplication
 */

import { createHash } from 'crypto';
import { DocumentRepository, type NewRawDocument } from '@civitas/db';

export interface IngestResult {
  id: string;
  status: 'created' | 'duplicate' | 'updated';
  contentHash: string;
  existingId?: string;
}

export interface IngestInput {
  sourceId: string;
  url: string;
  content: string;
  contentType?: string;
  documentDate?: Date | null;
  crawlJobId?: string | null;
}

export class IngestionService {
  constructor(private readonly documentRepo: DocumentRepository) {}

  /**
   * Compute SHA-256 hash of content
   */
  private computeHash(content: string): string {
    return createHash('sha256').update(content, 'utf-8').digest('hex');
  }

  /**
   * Compute hash of URL for lookups
   */
  private computeUrlHash(url: string): string {
    return createHash('sha256').update(url, 'utf-8').digest('hex');
  }

  /**
   * Ingest a document with deduplication
   * 
   * 1. Compute content hash
   * 2. Check if document with same hash exists for this source
   * 3. If exists and content unchanged -> return duplicate status
   * 4. If exists but content changed -> create new version, mark old as superseded
   * 5. If new -> create document
   */
  async ingest(input: IngestInput): Promise<IngestResult> {
    const contentHash = this.computeHash(input.content);
    const urlHash = this.computeUrlHash(input.url);
    const contentSize = Buffer.byteLength(input.content, 'utf-8');

    // Check for duplicate by content hash
    const existingByHash = await this.documentRepo.findDuplicateByHash(
      contentHash,
      input.sourceId,
    );

    if (existingByHash) {
      return {
        id: existingByHash.id,
        status: 'duplicate',
        contentHash,
        existingId: existingByHash.id,
      };
    }

    // Check if this URL was previously fetched
    const existingByUrl = await this.documentRepo.findByUrlHash(urlHash);

    if (existingByUrl && existingByUrl.sourceId === input.sourceId) {
      // Same URL, different content -> new version
      await this.documentRepo.markSuperseded(existingByUrl.id);

      const newDoc = await this.documentRepo.create({
        sourceId: input.sourceId,
        crawlJobId: input.crawlJobId ?? null,
        url: input.url,
        urlHash,
        contentHash,
        contentType: input.contentType ?? null,
        rawContent: input.content,
        contentSizeBytes: contentSize,
        documentDate: input.documentDate ?? null,
        version: (existingByUrl.version ?? 1) + 1,
        previousVersionId: existingByUrl.id,
        isCurrent: true,
        parseStatus: 'pending',
      } as NewRawDocument);

      return {
        id: newDoc.id,
        status: 'updated',
        contentHash,
        existingId: existingByUrl.id,
      };
    }

    // New document
    const newDoc = await this.documentRepo.create({
      sourceId: input.sourceId,
      crawlJobId: input.crawlJobId ?? null,
      url: input.url,
      urlHash,
      contentHash,
      contentType: input.contentType ?? null,
      rawContent: input.content,
      contentSizeBytes: contentSize,
      documentDate: input.documentDate ?? null,
      version: 1,
      previousVersionId: null,
      isCurrent: true,
      parseStatus: 'pending',
    } as NewRawDocument);

    return {
      id: newDoc.id,
      status: 'created',
      contentHash,
    };
  }

  /**
   * Check if content already exists without ingesting
   */
  async checkDuplicate(content: string, sourceId: string): Promise<boolean> {
    const contentHash = this.computeHash(content);
    const existing = await this.documentRepo.findDuplicateByHash(contentHash, sourceId);
    return existing !== undefined;
  }
}
