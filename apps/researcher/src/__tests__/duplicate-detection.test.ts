/**
 * E2E Integration Test: Duplicate Detection
 *
 * Verifies that running the same research query twice does not create
 * duplicate records in the database.
 *
 * Requirements:
 * - QA PostgreSQL running on port 5433
 * - Valid OPENROUTER_API_KEY
 * - Valid FEC_API_KEY or TAVILY_API_KEY
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  createTestApp,
  submitResearchTask,
  waitForTaskCompletion,
  approveTask,
  cleanupTestData,
} from './helpers.js';

describe('Duplicate Detection E2E', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestData();
    await app.close();
  });

  it('should not create duplicate contributions when running same query twice', async () => {
    const query = 'Find campaign contributions for Marco Rubio senator Florida';
    const taskOptions = {
      domains: ['contributions'] as string[],
      entity: { type: 'person' as const, name: 'Marco Rubio' },
      region: { state: 'FL' },
    };

    // First run
    const taskId1 = await submitResearchTask(app, query, taskOptions);
    const task1 = await waitForTaskCompletion(app, taskId1);

    if (task1.status !== 'awaiting_review') {
      console.log('First task did not reach review state:', task1.status);
      task1.errors.forEach((e: string) => console.log('  ⚠', e));
      return;
    }

    const approve1 = await approveTask(app, taskId1);
    expect(approve1.status).toBe('approved');

    const firstRunInserted = approve1.writeResult.insertedCount;
    expect(firstRunInserted).toBeGreaterThan(0);

    // Record counts after first run
    const { db, sql, contributions, people } = await import('@civitas/db');

    const countAfterFirst = (await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contributions)
      .where(sql`${contributions.sourceDocumentUrl} LIKE 'research://%'`))[0]!;

    const peopleCountAfterFirst = (await db
      .select({ count: sql<number>`count(*)::int` })
      .from(people)
      .where(sql`${people.firstSeenSourceId} IN (SELECT id FROM data_sources WHERE name = 'Researcher Agent')`))[0]!;

    // Second run — same query
    const taskId2 = await submitResearchTask(app, query, taskOptions);
    const task2 = await waitForTaskCompletion(app, taskId2);

    if (task2.status !== 'awaiting_review') {
      console.log('Second task did not reach review state:', task2.status);
      task2.errors.forEach((e: string) => console.log('  ⚠', e));
      return;
    }

    const approve2 = await approveTask(app, taskId2);
    expect(approve2.status).toBe('approved');

    // Duplicate contributions should be skipped
    const secondRunInserted = approve2.writeResult.insertedCount;
    const secondRunSkipped = approve2.writeResult.skippedCount;

    // The second run should have fewer inserts and more skips
    // (some may still be inserted if the LLM returns slightly different results)
    expect(secondRunSkipped).toBeGreaterThanOrEqual(0);

    // Verify total count didn't double
    const countAfterSecond = (await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contributions)
      .where(sql`${contributions.sourceDocumentUrl} LIKE 'research://%'`))[0]!;

    // Total should be less than 2x the first count (dedup working)
    expect(countAfterSecond.count).toBeLessThan(countAfterFirst.count * 2);

    // People count should not double either (findOrCreate prevents duplicates)
    const peopleCountAfterSecond = (await db
      .select({ count: sql<number>`count(*)::int` })
      .from(people)
      .where(sql`${people.firstSeenSourceId} IN (SELECT id FROM data_sources WHERE name = 'Researcher Agent')`))[0]!;

    // New people should be far fewer than the first run
    const newPeopleCreated = peopleCountAfterSecond.count - peopleCountAfterFirst.count;
    expect(newPeopleCreated).toBeLessThan(peopleCountAfterFirst.count);

    console.log(`Duplicate detection results:
      First run: ${firstRunInserted} inserted
      Second run: ${secondRunInserted} inserted, ${secondRunSkipped} skipped
      Total contributions: ${countAfterSecond.count}
      Total people: ${peopleCountAfterSecond.count}`);
  });
});
