/**
 * Test Helpers for Researcher Integration Tests
 *
 * Provides utilities for creating test app instances, DB cleanup,
 * and waiting for async research tasks.
 */

import type { FastifyInstance } from 'fastify';

export async function createTestApp(): Promise<FastifyInstance> {
  const { buildApp } = await import('../app.js');
  const app = await buildApp({ logger: false });
  await app.ready();
  return app;
}

export async function waitForTaskCompletion(
  app: FastifyInstance,
  taskId: string,
  maxWaitMs = 180000,
  pollIntervalMs = 3000,
): Promise<any> {
  const startTime = Date.now();

  while (Date.now() - startTime < maxWaitMs) {
    const response = await app.inject({
      method: 'GET',
      url: `/research/tasks/${taskId}`,
    });

    const task = JSON.parse(response.body);

    if (['awaiting_review', 'approved', 'rejected', 'drafted', 'published', 'declined', 'failed'].includes(task.status)) {
      return task;
    }

    await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
  }

  // Return a synthetic timeout result rather than throwing
  return { status: 'failed', errors: [`Task ${taskId} did not complete within ${maxWaitMs}ms`], results: [] };
}

export async function submitResearchTask(
  app: FastifyInstance,
  query: string,
  options: {
    domains?: string[];
    entity?: { type: string; name: string };
    region?: { state?: string; county?: string; city?: string };
  } = {},
): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/research/tasks',
    payload: {
      query,
      domains: options.domains ?? ['contributions'],
      entity: options.entity,
      region: options.region,
      output: { format: 'civitas', reviewRequired: true },
    },
  });

  const body = JSON.parse(response.body);

  if (response.statusCode !== 202) {
    throw new Error(`Failed to create task: ${JSON.stringify(body)}`);
  }

  return body.taskId;
}

export async function approveTask(
  app: FastifyInstance,
  taskId: string,
  notes?: string,
): Promise<any> {
  const response = await app.inject({
    method: 'POST',
    url: `/research/tasks/${taskId}/approve`,
    payload: { notes: notes ?? 'Approved by integration test' },
  });

  return JSON.parse(response.body);
}

export async function rejectTask(
  app: FastifyInstance,
  taskId: string,
  notes?: string,
): Promise<any> {
  const response = await app.inject({
    method: 'POST',
    url: `/research/tasks/${taskId}/reject`,
    payload: { notes: notes ?? 'Rejected by integration test' },
  });

  return JSON.parse(response.body);
}

export async function cleanupTestData(): Promise<void> {
  try {
    const { db, sql } = await import('@civitas/db');

    // Delete in reverse FK order
    await db.execute(sql`DELETE FROM contributions WHERE source_document_url LIKE 'research://%' OR metadata->>'researchTaskId' IS NOT NULL`);
    await db.execute(sql`DELETE FROM extracted_records WHERE extraction_method = 'researcher_agent'`);
    await db.execute(sql`DELETE FROM raw_documents WHERE url LIKE 'research://%'`);
    await db.execute(sql`DELETE FROM research_tasks WHERE TRUE`);
    await db.execute(sql`DELETE FROM candidates WHERE source_extracted_record_id IS NULL`);
    await db.execute(sql`DELETE FROM people WHERE first_seen_source_id IN (SELECT id FROM data_sources WHERE name = 'Researcher Agent')`);
    await db.execute(sql`DELETE FROM organizations WHERE first_seen_source_id IN (SELECT id FROM data_sources WHERE name = 'Researcher Agent')`);
  } catch (error) {
    console.warn('Cleanup warning:', error);
  }
}
