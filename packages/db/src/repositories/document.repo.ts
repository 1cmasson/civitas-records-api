/**
 * Document Repository
 * Document CRUD + content hash lookups
 */

import { eq, and, gte, lte, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { rawDocuments, type RawDocument, type NewRawDocument } from '../schema/documents.js';
import { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

export interface DocumentFilters {
  sourceId?: string;
  parseStatus?: string;
  dateFrom?: Date;
  dateTo?: Date;
  isCurrent?: boolean;
}

export class DocumentRepository extends BaseRepository<typeof rawDocuments, RawDocument, NewRawDocument> {
  constructor(db: Database) {
    super(db, rawDocuments);
  }

  async findByFilters(
    filters: DocumentFilters = {},
    pagination: PaginationOptions = {},
  ): Promise<PaginatedResult<RawDocument>> {
    const { limit = 50, offset = 0 } = pagination;
    const conditions = [];

    if (filters.sourceId) {
      conditions.push(eq(rawDocuments.sourceId, filters.sourceId));
    }

    if (filters.parseStatus) {
      conditions.push(eq(rawDocuments.parseStatus, filters.parseStatus));
    }

    if (filters.dateFrom) {
      conditions.push(gte(rawDocuments.fetchedAt, filters.dateFrom));
    }

    if (filters.dateTo) {
      conditions.push(lte(rawDocuments.fetchedAt, filters.dateTo));
    }

    if (filters.isCurrent !== undefined) {
      conditions.push(eq(rawDocuments.isCurrent, filters.isCurrent));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(rawDocuments)
        .where(whereClause)
        .limit(limit)
        .offset(offset)
        .orderBy(rawDocuments.fetchedAt),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(rawDocuments)
        .where(whereClause),
    ]);

    return {
      data,
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    };
  }

  async findByContentHash(contentHash: string): Promise<RawDocument | undefined> {
    const results = await this.db
      .select()
      .from(rawDocuments)
      .where(eq(rawDocuments.contentHash, contentHash))
      .limit(1);
    return results[0];
  }

  async findByUrlHash(urlHash: string): Promise<RawDocument | undefined> {
    const results = await this.db
      .select()
      .from(rawDocuments)
      .where(
        and(
          eq(rawDocuments.urlHash, urlHash),
          eq(rawDocuments.isCurrent, true),
        ),
      )
      .limit(1);
    return results[0];
  }

  async findBySource(sourceId: string, currentOnly: boolean = true): Promise<RawDocument[]> {
    const conditions = [eq(rawDocuments.sourceId, sourceId)];
    if (currentOnly) {
      conditions.push(eq(rawDocuments.isCurrent, true));
    }

    return this.db
      .select()
      .from(rawDocuments)
      .where(and(...conditions))
      .orderBy(rawDocuments.fetchedAt);
  }

  async findDuplicateByHash(contentHash: string, sourceId: string): Promise<RawDocument | undefined> {
    const results = await this.db
      .select()
      .from(rawDocuments)
      .where(
        and(
          eq(rawDocuments.contentHash, contentHash),
          eq(rawDocuments.sourceId, sourceId),
          eq(rawDocuments.isCurrent, true),
        ),
      )
      .limit(1);
    return results[0];
  }

  async markSuperseded(id: string): Promise<void> {
    await this.db
      .update(rawDocuments)
      .set({ isCurrent: false })
      .where(eq(rawDocuments.id, id));
  }

  async updateParseStatus(
    id: string,
    status: string,
    error?: string,
  ): Promise<void> {
    await this.db
      .update(rawDocuments)
      .set({
        parseStatus: status,
        parseError: error ?? null,
        parsedAt: status === 'completed' ? new Date() : null,
      })
      .where(eq(rawDocuments.id, id));
  }

  async getStats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    bySource: Record<string, number>;
  }> {
    const [totalResult, statusResult, sourceResult] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(rawDocuments),
      this.db
        .select({
          status: rawDocuments.parseStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(rawDocuments)
        .groupBy(rawDocuments.parseStatus),
      this.db
        .select({
          sourceId: rawDocuments.sourceId,
          count: sql<number>`count(*)::int`,
        })
        .from(rawDocuments)
        .groupBy(rawDocuments.sourceId),
    ]);

    const byStatus: Record<string, number> = {};
    for (const row of statusResult) {
      if (row.status) {
        byStatus[row.status] = row.count;
      }
    }

    const bySource: Record<string, number> = {};
    for (const row of sourceResult) {
      bySource[row.sourceId] = row.count;
    }

    return {
      total: totalResult[0]?.count ?? 0,
      byStatus,
      bySource,
    };
  }
}
