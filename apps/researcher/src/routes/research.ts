/**
 * Research API Routes
 *
 * REST endpoints for creating, managing, and reviewing research tasks.
 */

import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { ResearchTaskInputSchema, type ResearchTask, type ResearchTaskStatus, type ReviewPayload } from '../lib/types.js';
import type { ReviewQueue } from '../lib/review-queue.js';
import type { ResearchWorkflow } from '../agents/workflow.js';
import { writeApprovedRecords } from '../lib/db-writer.js';

interface RouteContext {
  reviewQueue: ReviewQueue;
  workflow: ResearchWorkflow;
}

// In-memory task store
const tasks = new Map<string, ResearchTask>();

export async function registerResearchRoutes(
  fastify: FastifyInstance,
  { reviewQueue, workflow }: RouteContext,
): Promise<void> {

  // POST /research/tasks — Create a new research task
  fastify.post('/research/tasks', async (request, reply) => {
    const parseResult = ResearchTaskInputSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid research task input',
          details: parseResult.error.flatten(),
        },
      });
    }

    const input = parseResult.data;
    const taskId = randomUUID();

    const task: ResearchTask = {
      id: taskId,
      input,
      status: 'pending',
      plan: null,
      results: [],
      errors: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    tasks.set(taskId, task);

    // Run the workflow asynchronously
    runWorkflow(taskId, input, workflow, reviewQueue, fastify).catch(error => {
      fastify.log.error(error, `Workflow failed for task ${taskId}`);
    });

    return reply.status(202).send({
      taskId,
      status: 'pending',
      message: 'Research task created. Use GET /research/tasks/:id to check progress.',
    });
  });

  // GET /research/tasks — List all tasks
  fastify.get('/research/tasks', async () => {
    return Array.from(tasks.values()).map(t => ({
      id: t.id,
      query: t.input.query,
      status: t.status,
      resultCount: t.results.length,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
  });

  // GET /research/tasks/:id — Get task details
  fastify.get<{ Params: { id: string } }>('/research/tasks/:id', async (request, reply) => {
    const task = tasks.get(request.params.id);
    if (!task) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    }
    return task;
  });

  // GET /research/tasks/:id/results — Get extracted results
  fastify.get<{ Params: { id: string } }>('/research/tasks/:id/results', async (request, reply) => {
    const task = tasks.get(request.params.id);
    if (!task) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    }

    const review = reviewQueue.get(request.params.id);
    return {
      taskId: task.id,
      status: task.status,
      results: task.results,
      review: review ? {
        summary: review.summary,
        sourcesUsed: review.sourcesUsed,
        recordCount: review.records.length,
        reviewAction: review.reviewAction,
        reviewedAt: review.reviewedAt,
      } : null,
    };
  });

  // POST /research/tasks/:id/approve — Approve results for DB insertion
  fastify.post<{ Params: { id: string }; Body: { notes?: string } }>(
    '/research/tasks/:id/approve',
    async (request, reply) => {
      const task = tasks.get(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review') {
        return reply.status(400).send({
          error: { code: 'INVALID_STATE', message: `Task is in "${task.status}" state, expected "awaiting_review"` },
        });
      }

      const approved = reviewQueue.approve(request.params.id, (request.body as { notes?: string })?.notes);
      if (!approved) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No review payload found' } });
      }

      // Write to database
      const writeResult = await writeApprovedRecords(approved);

      task.status = 'approved';
      task.updatedAt = new Date();

      return {
        taskId: task.id,
        status: 'approved',
        writeResult,
      };
    }
  );

  // POST /research/tasks/:id/reject — Reject results
  fastify.post<{ Params: { id: string }; Body: { notes?: string } }>(
    '/research/tasks/:id/reject',
    async (request, reply) => {
      const task = tasks.get(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review') {
        return reply.status(400).send({
          error: { code: 'INVALID_STATE', message: `Task is in "${task.status}" state, expected "awaiting_review"` },
        });
      }

      reviewQueue.reject(request.params.id, (request.body as { notes?: string })?.notes);
      task.status = 'rejected';
      task.updatedAt = new Date();

      return { taskId: task.id, status: 'rejected' };
    }
  );

  // PUT /research/tasks/:id/results — Edit results before approval
  fastify.put<{ Params: { id: string } }>(
    '/research/tasks/:id/results',
    async (request, reply) => {
      const task = tasks.get(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review') {
        return reply.status(400).send({
          error: { code: 'INVALID_STATE', message: `Task is in "${task.status}" state, expected "awaiting_review"` },
        });
      }

      const body = request.body as { records?: unknown[] };
      if (!body.records || !Array.isArray(body.records)) {
        return reply.status(400).send({
          error: { code: 'VALIDATION_ERROR', message: 'Body must contain a "records" array' },
        });
      }

      // Type assertion — records should match ExtractedRecord[]
      const updated = reviewQueue.updateRecords(request.params.id, body.records as any);
      if (!updated) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No review payload found' } });
      }

      task.results = updated.records;
      task.updatedAt = new Date();

      return { taskId: task.id, status: 'awaiting_review', recordCount: updated.records.length };
    }
  );

  // GET /research/reviews — List pending reviews
  fastify.get('/research/reviews', async () => {
    return reviewQueue.listPending().map(r => ({
      taskId: r.taskId,
      summary: r.summary,
      recordCount: r.records.length,
      sourcesUsed: r.sourcesUsed.length,
    }));
  });
}

// Run the LangGraph workflow and update task state
async function runWorkflow(
  taskId: string,
  input: ResearchTask['input'],
  workflow: ResearchWorkflow,
  reviewQueue: ReviewQueue,
  fastify: FastifyInstance,
): Promise<void> {
  const task = tasks.get(taskId);
  if (!task) return;

  try {
    updateStatus(task, 'planning');
    fastify.log.info(`Task ${taskId}: starting workflow`);

    const result = await workflow.invoke({
      input,
      taskId,
      plan: null,
      discoveredSources: [],
      browserResults: [],
      extractedRecords: [],
      validationIssues: [],
      currentStep: 'start',
      errors: [],
      messages: [],
    });

    fastify.log.info(`Task ${taskId}: workflow finished. currentStep=${result.currentStep}, sources=${result.discoveredSources.length}, browserResults=${result.browserResults.length}, records=${result.extractedRecords.length}, errors=${result.errors.length}`);

    task.plan = result.plan;
    task.results = result.extractedRecords;
    task.errors = result.errors;

    if (result.currentStep === 'failed' || result.errors.length > 0) {
      updateStatus(task, 'failed');
      return;
    }

    if (result.extractedRecords.length === 0) {
      updateStatus(task, 'failed');
      task.errors.push('No records were extracted from any source');
      return;
    }

    // Find the review payload from the validator's messages
    const reviewMsg = result.messages.find(
      (m: any) => m && typeof m === 'object' && 'type' in m && m.type === 'review_payload'
    ) as { type: string; data: ReviewPayload } | undefined;

    if (reviewMsg) {
      reviewQueue.add(reviewMsg.data);
    } else {
      // Build review payload from results
      reviewQueue.add({
        taskId,
        records: result.extractedRecords,
        summary: `Found ${result.extractedRecords.length} records from ${result.discoveredSources.length} sources`,
        sourcesUsed: result.discoveredSources,
      });
    }

    updateStatus(task, 'awaiting_review');
    fastify.log.info(`Task ${taskId} completed with ${result.extractedRecords.length} records awaiting review`);

  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const errStack = error instanceof Error ? error.stack : undefined;
    task.errors.push(errMsg);
    if (errStack) {
      fastify.log.error({ err: error, stack: errStack }, `Task ${taskId} failed`);
    } else {
      fastify.log.error(`Task ${taskId} failed: ${errMsg}`);
    }
    updateStatus(task, 'failed');
  }
}

function updateStatus(task: ResearchTask, status: ResearchTaskStatus): void {
  task.status = status;
  task.updatedAt = new Date();
}
