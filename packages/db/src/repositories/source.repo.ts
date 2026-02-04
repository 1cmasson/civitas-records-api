/**
 * Source Repository
 * Data source CRUD + status management
 */

import { eq, and, ilike, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { dataSources, type DataSource, type NewDataSource } from '../schema/sources.js';
import { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

export interface SourceFilters {
  regionId?: string;
  status?: string;
  dataCategory?: string;
  sourceType?: string;
  search?: string;
}

export interface SourceStatusUpdate {
  status: string;
  lastError?: string | null;
  lastCrawledAt?: Date;
  nextCrawlAt?: Date;
}

export class SourceRepository extends BaseRepository<typeof dataSources, DataSource, NewDataSource> {
  constructor(db: Database) {
    super(db, dataSources);
  }

  async findByFilters(
    filters: SourceFilters = {},
    pagination: PaginationOptions = {},
  ): Promise<PaginatedResult<DataSource>> {
    const { limit = 50, offset = 0 } = pagination;
    const conditions = [];

    if (filters.regionId) {
      conditions.push(eq(dataSources.regionId, filters.regionId));
    }

    if (filters.status) {
      conditions.push(eq(dataSources.status, filters.status));
    }

    if (filters.dataCategory) {
      conditions.push(eq(dataSources.dataCategory, filters.dataCategory));
    }

    if (filters.sourceType) {
      conditions.push(eq(dataSources.sourceType, filters.sourceType));
    }

    if (filters.search) {
      conditions.push(ilike(dataSources.name, `%${filters.search}%`));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(dataSources)
        .where(whereClause)
        .limit(limit)
        .offset(offset)
        .orderBy(dataSources.name),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(dataSources)
        .where(whereClause),
    ]);

    return {
      data,
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    };
  }

  async findByRegion(regionId: string): Promise<DataSource[]> {
    return this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.regionId, regionId))
      .orderBy(dataSources.name);
  }

  async findByStatus(status: string): Promise<DataSource[]> {
    return this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.status, status))
      .orderBy(dataSources.name);
  }

  async updateStatus(id: string, statusUpdate: SourceStatusUpdate): Promise<DataSource | undefined> {
    const results = await this.db
      .update(dataSources)
      .set({
        ...statusUpdate,
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, id))
      .returning();

    return results[0];
  }

  async findDueToCrawl(limit: number = 10): Promise<DataSource[]> {
    return this.db
      .select()
      .from(dataSources)
      .where(
        and(
          eq(dataSources.status, 'active'),
          sql`${dataSources.nextCrawlAt} <= NOW()`,
        ),
      )
      .orderBy(dataSources.nextCrawlAt)
      .limit(limit);
  }

  async markCrawled(id: string, nextCrawlAt: Date): Promise<void> {
    await this.db
      .update(dataSources)
      .set({
        lastCrawledAt: new Date(),
        nextCrawlAt,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, id));
  }

  async markError(id: string, error: string): Promise<void> {
    await this.db
      .update(dataSources)
      .set({
        lastError: error,
        status: 'error',
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, id));
  }
}
