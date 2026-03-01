/**
 * Task Repository
 *
 * Persists research tasks to PostgreSQL via @civitas/db.
 * Replaces the in-memory Map<string, ResearchTask> with durable storage.
 */

import { db, eq, desc } from '@civitas/db';
import { researchTasks, type NewResearchTaskRow } from '@civitas/db';
import type {
  ResearchTask,
  ResearchTaskInput,
  ResearchTaskStatus,
  ResearchPlan,
  ExtractedRecord,
} from './lib/types.js';

/** Convert a DB row to the ResearchTask shape used by the API */
function rowToTask(row: typeof researchTasks.$inferSelect): ResearchTask {
  return {
    id: row.id,
    input: {
      query: row.query,
      entity: row.entityName
        ? { name: row.entityName, type: (row.entityType ?? 'person') as ResearchTaskInput['entity'] extends { type: infer T } ? T : never }
        : undefined,
      domains: (row.domains ?? ['contributions']) as ResearchTaskInput['domains'],
      region: row.region as ResearchTaskInput['region'],
    } as ResearchTaskInput,
    status: row.status as ResearchTaskStatus,
    plan: (row.plan as ResearchPlan | null) ?? null,
    results: (row.results ?? []) as unknown as ExtractedRecord[],
    errors: (row.errors ?? []) as string[],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class TaskRepository {
  /** Create a new research task and return its full object */
  async create(id: string, input: ResearchTaskInput): Promise<ResearchTask> {
    const values: NewResearchTaskRow = {
      id,
      query: input.query,
      entityName: input.entity?.name ?? null,
      entityType: input.entity?.type ?? null,
      domains: input.domains as string[],
      region: input.region ?? null,
      status: 'pending',
      plan: null,
      results: [],
      errors: [],
    };

    const rows = await db.insert(researchTasks).values(values).returning();
    const row = rows[0];
    if (!row) throw new Error('Failed to insert research task');
    return rowToTask(row);
  }

  /** Find a task by ID, or undefined if not found */
  async findById(id: string): Promise<ResearchTask | undefined> {
    try {
      const rows = await db
        .select()
        .from(researchTasks)
        .where(eq(researchTasks.id, id))
        .limit(1);

      const row = rows[0];
      return row ? rowToTask(row) : undefined;
    } catch {
      // Invalid UUID format or other DB error — treat as not found
      return undefined;
    }
  }

  /** List all tasks, newest first */
  async findAll(): Promise<ResearchTask[]> {
    const rows = await db
      .select()
      .from(researchTasks)
      .orderBy(desc(researchTasks.createdAt));

    return rows.map(rowToTask);
  }

  /** Update the status (and updatedAt) */
  async updateStatus(id: string, status: ResearchTaskStatus): Promise<void> {
    await db
      .update(researchTasks)
      .set({ status, updatedAt: new Date() })
      .where(eq(researchTasks.id, id));
  }

  /** Persist the research plan */
  async updatePlan(id: string, plan: ResearchPlan): Promise<void> {
    await db
      .update(researchTasks)
      .set({ plan: plan as unknown as Record<string, unknown>, updatedAt: new Date() })
      .where(eq(researchTasks.id, id));
  }

  /** Persist extracted results and errors */
  async updateResults(
    id: string,
    results: ExtractedRecord[],
    errors: string[],
  ): Promise<void> {
    await db
      .update(researchTasks)
      .set({
        results: results as unknown as Record<string, unknown>[],
        errors,
        updatedAt: new Date(),
      })
      .where(eq(researchTasks.id, id));
  }

  /** Mark a task as published (approved) with optional review notes */
  async approve(id: string, notes?: string): Promise<void> {
    await db
      .update(researchTasks)
      .set({
        status: 'published',
        reviewNotes: notes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(researchTasks.id, id));
  }

  /** Mark a task as declined (rejected) with optional review notes */
  async decline(id: string, notes?: string): Promise<void> {
    await db
      .update(researchTasks)
      .set({
        status: 'declined',
        reviewNotes: notes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(researchTasks.id, id));
  }

  /** Delete a task by ID. Returns true if a row was deleted. */
  async delete(id: string): Promise<boolean> {
    const rows = await db
      .delete(researchTasks)
      .where(eq(researchTasks.id, id))
      .returning({ id: researchTasks.id });
    return rows.length > 0;
  }
}
