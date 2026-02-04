/**
 * Region Repository
 * Region CRUD + hierarchy queries
 */

import { eq, isNull, and, ilike, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { regions, type Region, type NewRegion } from '../schema/regions.js';
import { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

export interface RegionFilters {
  parentId?: string | null;
  regionType?: string;
  search?: string;
}

export class RegionRepository extends BaseRepository<typeof regions, Region, NewRegion> {
  constructor(db: Database) {
    super(db, regions);
  }

  async findByFilters(
    filters: RegionFilters = {},
    pagination: PaginationOptions = {},
  ): Promise<PaginatedResult<Region>> {
    const { limit = 50, offset = 0 } = pagination;
    const conditions = [];

    if (filters.parentId !== undefined) {
      conditions.push(
        filters.parentId === null
          ? isNull(regions.parentId)
          : eq(regions.parentId, filters.parentId),
      );
    }

    if (filters.regionType) {
      conditions.push(eq(regions.regionType, filters.regionType));
    }

    if (filters.search) {
      conditions.push(ilike(regions.name, `%${filters.search}%`));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(regions)
        .where(whereClause)
        .limit(limit)
        .offset(offset)
        .orderBy(regions.name),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(regions)
        .where(whereClause),
    ]);

    return {
      data,
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    };
  }

  async findChildren(parentId: string): Promise<Region[]> {
    return this.db
      .select()
      .from(regions)
      .where(eq(regions.parentId, parentId))
      .orderBy(regions.name);
  }

  async findRoots(): Promise<Region[]> {
    return this.db
      .select()
      .from(regions)
      .where(isNull(regions.parentId))
      .orderBy(regions.name);
  }

  async findByType(regionType: string): Promise<Region[]> {
    return this.db
      .select()
      .from(regions)
      .where(eq(regions.regionType, regionType))
      .orderBy(regions.name);
  }

  async findAncestors(id: string): Promise<Region[]> {
    const result = await this.db.execute<Region>(sql`
      WITH RECURSIVE ancestors AS (
        SELECT * FROM regions WHERE id = ${id}
        UNION ALL
        SELECT r.* FROM regions r
        INNER JOIN ancestors a ON r.id = a.parent_id
      )
      SELECT * FROM ancestors WHERE id != ${id}
      ORDER BY region_type
    `);
    return result as unknown as Region[];
  }

  async findDescendants(id: string): Promise<Region[]> {
    const result = await this.db.execute<Region>(sql`
      WITH RECURSIVE descendants AS (
        SELECT * FROM regions WHERE parent_id = ${id}
        UNION ALL
        SELECT r.* FROM regions r
        INNER JOIN descendants d ON r.parent_id = d.id
      )
      SELECT * FROM descendants ORDER BY name
    `);
    return result as unknown as Region[];
  }
}
