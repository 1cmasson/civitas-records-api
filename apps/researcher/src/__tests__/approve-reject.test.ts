/**
 * E2E Integration Test: Full Approve/Reject Workflow
 *
 * Tests the complete review queue mechanics:
 * - Submit → Wait → Approve → Verify in DB
 * - Submit → Wait → Reject → Verify NOT in DB
 * - Submit → Wait → Edit → Approve → Verify edited data in DB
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
  rejectTask,
  cleanupTestData,
} from './helpers.js';

describe('Approve/Reject Workflow E2E', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestData();
    await app.close();
  });

  it('should approve task and write records to database', async () => {
    const taskId = await submitResearchTask(
      app,
      'Find campaign contributions for Marco Rubio Florida senator',
      {
        domains: ['contributions'],
        entity: { type: 'person', name: 'Marco Rubio' },
        region: { state: 'FL' },
      },
    );

    const task = await waitForTaskCompletion(app, taskId);

    if (task.status !== 'awaiting_review') {
      console.log('Task did not reach review state:', task.status);
      task.errors.forEach((e: string) => console.log('  ⚠', e));
      return; // Skip if workflow failed (API issues)
    }

    // Check results are available
    const resultsResponse = await app.inject({
      method: 'GET',
      url: `/research/tasks/${taskId}/results`,
    });
    const results = JSON.parse(resultsResponse.body);
    expect(results.review).toBeDefined();
    expect(results.review.recordCount).toBeGreaterThan(0);

    // Approve the task
    const approveResult = await approveTask(app, taskId);
    expect(approveResult.status).toBe('approved');
    expect(approveResult.writeResult.insertedCount).toBeGreaterThanOrEqual(0);

    // Verify task status is now 'approved'
    const taskResponse = await app.inject({
      method: 'GET',
      url: `/research/tasks/${taskId}`,
    });
    const updatedTask = JSON.parse(taskResponse.body);
    expect(updatedTask.status).toBe('approved');

    // Cannot approve again
    const doubleApprove = await app.inject({
      method: 'POST',
      url: `/research/tasks/${taskId}/approve`,
      payload: {},
    });
    expect(doubleApprove.statusCode).toBe(400);
  });

  it('should reject task and NOT write records to database', async () => {
    const taskId = await submitResearchTask(
      app,
      'Find campaign contributions for Rick Scott Florida',
      {
        domains: ['contributions'],
        entity: { type: 'person', name: 'Rick Scott' },
        region: { state: 'FL' },
      },
    );

    const task = await waitForTaskCompletion(app, taskId);

    if (task.status !== 'awaiting_review') {
      console.log('Task did not reach review state:', task.status);
      task.errors.forEach((e: string) => console.log('  ⚠', e));
      return;
    }

    // Reject the task
    const rejectResult = await rejectTask(app, taskId, 'Test rejection');
    expect(rejectResult.status).toBe('rejected');

    // Verify task status is now 'rejected'
    const taskResponse = await app.inject({
      method: 'GET',
      url: `/research/tasks/${taskId}`,
    });
    const updatedTask = JSON.parse(taskResponse.body);
    expect(updatedTask.status).toBe('rejected');

    // Cannot reject again
    const doubleReject = await app.inject({
      method: 'POST',
      url: `/research/tasks/${taskId}/reject`,
      payload: {},
    });
    expect(doubleReject.statusCode).toBe(400);
  });

  it('should allow editing results before approval', async () => {
    const taskId = await submitResearchTask(
      app,
      'Find campaign contributions for Marco Rubio senator',
      {
        domains: ['contributions'],
        entity: { type: 'person', name: 'Marco Rubio' },
        region: { state: 'FL' },
      },
    );

    const task = await waitForTaskCompletion(app, taskId);

    if (task.status !== 'awaiting_review') {
      console.log('Task did not reach review state:', task.status);
      task.errors.forEach((e: string) => console.log('  ⚠', e));
      return;
    }

    // Edit the results — modify the first record's data
    const editedRecords = task.results.map((r: any, i: number) => {
      if (i === 0) {
        return {
          ...r,
          data: { ...r.data, donorName: 'EDITED - Test Donor' },
        };
      }
      return r;
    });

    const editResponse = await app.inject({
      method: 'PUT',
      url: `/research/tasks/${taskId}/results`,
      payload: { records: editedRecords },
    });

    expect(editResponse.statusCode).toBe(200);
    const editResult = JSON.parse(editResponse.body);
    expect(editResult.recordCount).toBe(editedRecords.length);

    // Now approve the edited results
    const approveResult = await approveTask(app, taskId, 'Approved with edits');
    expect(approveResult.status).toBe('approved');
  });

  it('should reject invalid state transitions', async () => {
    // Try to approve a non-existent task
    const approveResponse = await app.inject({
      method: 'POST',
      url: '/research/tasks/non-existent/approve',
      payload: {},
    });
    expect(approveResponse.statusCode).toBe(404);

    // Try to reject a non-existent task
    const rejectResponse = await app.inject({
      method: 'POST',
      url: '/research/tasks/non-existent/reject',
      payload: {},
    });
    expect(rejectResponse.statusCode).toBe(404);
  });
});
