/**
 * Base Repository
 * Common CRUD operations for all entities
 */

import { eq, sql } from 'drizzle-orm';
import type { PgTable, TableConfig } from 'drizzle-orm/pg-core';
import type { Database } from '../client.js';

export interface PaginationOptions {
  limit?: number;
  offset?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

export abstract class BaseRepository<
  TTable extends PgTable<TableConfig>,
  TSelect,
  TInsert,
> {
  constructor(
    protected readonly db: Database,
    protected readonly table: TTable,
  ) {}

  async findById(id: string): Promise<TSelect | undefined> {
    const idColumn = (this.table as any).id;
    const results = await this.db
      .select()
      .from(this.table as any)
      .where(eq(idColumn, id))
      .limit(1);
    return results[0] as TSelect | undefined;
  }

  async findAll(options: PaginationOptions = {}): Promise<PaginatedResult<TSelect>> {
    const { limit = 50, offset = 0 } = options;

    const [data, countResult] = await Promise.all([
      this.db.select().from(this.table as any).limit(limit).offset(offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(this.table as any),
    ]);

    return {
      data: data as TSelect[],
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    };
  }

  async create(data: TInsert): Promise<TSelect> {
    const results = await this.db.insert(this.table).values(data as any).returning();
    return results[0] as TSelect;
  }

  async createMany(data: TInsert[]): Promise<TSelect[]> {
    if (data.length === 0) return [];
    const results = await this.db.insert(this.table).values(data as any[]).returning();
    return results as TSelect[];
  }

  async update(id: string, data: Partial<TInsert>): Promise<TSelect | undefined> {
    const idColumn = (this.table as any).id;
    const updatedAtColumn = (this.table as any).updatedAt;

    const updateData = updatedAtColumn
      ? { ...data, updatedAt: new Date() }
      : data;

    const results = await this.db
      .update(this.table)
      .set(updateData as any)
      .where(eq(idColumn, id))
      .returning();

    return results[0] as TSelect | undefined;
  }

  async delete(id: string): Promise<boolean> {
    const idColumn = (this.table as any).id;
    const result = await this.db
      .delete(this.table)
      .where(eq(idColumn, id))
      .returning({ id: idColumn });
    return result.length > 0;
  }

  async exists(id: string): Promise<boolean> {
    const idColumn = (this.table as any).id;
    const result = await this.db
      .select({ id: idColumn })
      .from(this.table as any)
      .where(eq(idColumn, id))
      .limit(1);
    return result.length > 0;
  }
}
