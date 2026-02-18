/**
 * Extracted Records Repository
 * Provenance tracking for extracted data
 */

import { eq, and, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { extractedRecords, type ExtractedRecord, type NewExtractedRecord } from '../schema/documents.js';
import { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

export class ExtractedRecordsRepository extends BaseRepository<typeof extractedRecords, ExtractedRecord, NewExtractedRecord> {
  constructor(db: Database) {
    super(db, extractedRecords);
  }

  async findByDocument(rawDocumentId: string, pagination: PaginationOptions = {}): Promise<PaginatedResult<ExtractedRecord>> {
    const { limit = 50, offset = 0 } = pagination;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(extractedRecords)
        .where(eq(extractedRecords.rawDocumentId, rawDocumentId))
        .limit(limit)
        .offset(offset)
        .orderBy(extractedRecords.createdAt),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(extractedRecords)
        .where(eq(extractedRecords.rawDocumentId, rawDocumentId)),
    ]);

    return { data, total: countResult[0]?.count ?? 0, limit, offset };
  }

  async findBySource(sourceId: string, pagination: PaginationOptions = {}): Promise<PaginatedResult<ExtractedRecord>> {
    const { limit = 50, offset = 0 } = pagination;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(extractedRecords)
        .where(eq(extractedRecords.sourceId, sourceId))
        .limit(limit)
        .offset(offset)
        .orderBy(extractedRecords.createdAt),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(extractedRecords)
        .where(eq(extractedRecords.sourceId, sourceId)),
    ]);

    return { data, total: countResult[0]?.count ?? 0, limit, offset };
  }

  async findByType(recordType: string): Promise<ExtractedRecord[]> {
    return this.db
      .select()
      .from(extractedRecords)
      .where(eq(extractedRecords.recordType, recordType))
      .orderBy(extractedRecords.createdAt);
  }

  async findByNormalizedEntity(entityType: string, entityId: string): Promise<ExtractedRecord[]> {
    return this.db
      .select()
      .from(extractedRecords)
      .where(
        and(
          eq(extractedRecords.normalizedEntityType, entityType),
          eq(extractedRecords.normalizedEntityId, entityId),
        )
      )
      .orderBy(extractedRecords.createdAt);
  }

  async updateNormalization(
    id: string,
    entityType: string,
    entityId: string,
  ): Promise<ExtractedRecord | undefined> {
    const results = await this.db
      .update(extractedRecords)
      .set({
        normalizationStatus: 'completed',
        normalizedEntityType: entityType,
        normalizedEntityId: entityId,
      })
      .where(eq(extractedRecords.id, id))
      .returning();
    return results[0];
  }
}
