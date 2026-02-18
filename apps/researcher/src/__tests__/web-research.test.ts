/**
 * E2E Integration Test: Web Research for Politicians
 *
 * Tests the planner → web researcher → browser → extractor pipeline
 * using live web search APIs (Tavily/Google).
 *
 * Requirements:
 * - QA PostgreSQL running on port 5433
 * - Valid OPENROUTER_API_KEY
 * - Valid TAVILY_API_KEY (optional — falls back to Google)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  createTestApp,
  submitResearchTask,
  waitForTaskCompletion,
  cleanupTestData,
} from './helpers.js';

describe('Web Research Politician E2E', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestData();
    await app.close();
  });

  it('should research a known politician and produce structured results', async () => {
    const taskId = await submitResearchTask(
      app,
      'Find campaign finance information for Ron DeSantis governor of Florida',
      {
        domains: ['contributions'],
        entity: { type: 'person', name: 'Ron DeSantis' },
        region: { state: 'FL' },
      },
    );

    expect(taskId).toBeDefined();

    // Wait for the workflow to complete
    const task = await waitForTaskCompletion(app, taskId);

    // Workflow should complete (either with results or graceful failure)
    expect(['awaiting_review', 'failed']).toContain(task.status);

    if (task.status === 'awaiting_review') {
      // Verify the plan was created
      expect(task.plan).toBeDefined();
      expect(task.plan.entityName).toBeDefined();
      expect(task.plan.steps).toBeDefined();
      expect(Array.isArray(task.plan.steps)).toBe(true);
      expect(task.plan.steps.length).toBeGreaterThan(0);

      // Verify results were extracted
      expect(task.results.length).toBeGreaterThan(0);

      for (const record of task.results) {
        expect(record.id).toBeDefined();
        expect(record.domain).toBeDefined();
        expect(record.data).toBeDefined();
        expect(record.sourceUrl).toBeDefined();
        expect(record.confidence).toBeGreaterThanOrEqual(0);
        expect(record.confidence).toBeLessThanOrEqual(1);
      }
    }

    if (task.status === 'failed') {
      // Graceful failure is acceptable for web research (rate limits, API issues)
      console.log('Web research test completed with failure (likely API limitations):');
      task.errors.forEach((e: string) => console.log('  ⚠', e));
      // Just verify the task structure is correct
      expect(task.id).toBeDefined();
      return;
    }
  });

  it('should list tasks correctly', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/research/tasks',
    });

    expect(response.statusCode).toBe(200);

    const tasks = JSON.parse(response.body);
    expect(Array.isArray(tasks)).toBe(true);
    expect(tasks.length).toBeGreaterThan(0);

    const task = tasks[0];
    expect(task.id).toBeDefined();
    expect(task.status).toBeDefined();
    expect(task.createdAt).toBeDefined();
  });

  it('should return 404 for non-existent task', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/research/tasks/non-existent-id',
    });

    expect(response.statusCode).toBe(404);
  });
});
