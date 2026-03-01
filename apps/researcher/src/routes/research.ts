/**
 * Research API Routes
 *
 * REST endpoints for creating, managing, and reviewing research tasks.
 */

import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { ResearchTaskInputSchema, type ResearchTask, type ResearchTaskStatus, type ReviewPayload } from '../lib/types.js';
import { classifyError } from '../lib/research-error.js';
import type { ReviewQueue } from '../lib/review-queue.js';
import type { ResearchWorkflow } from '../agents/workflow.js';
import { writeApprovedRecords } from '../lib/db-writer.js';
import { TaskRepository } from '../task-repository.js';
import { progressEmitter, type ProgressEvent } from '../lib/progress-emitter.js';

interface RouteContext {
  reviewQueue: ReviewQueue;
  workflow: ResearchWorkflow;
}

const taskRepo = new TaskRepository();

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

    await taskRepo.create(taskId, input);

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
    const allTasks = await taskRepo.findAll();
    return allTasks.map(t => ({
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
    const task = await taskRepo.findById(request.params.id);
    if (!task) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    }
    return task;
  });

  // GET /research/tasks/:id/results — Get extracted results
  fastify.get<{ Params: { id: string } }>('/research/tasks/:id/results', async (request, reply) => {
    const task = await taskRepo.findById(request.params.id);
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
      const task = await taskRepo.findById(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review' && task.status !== 'drafted') {
        return reply.status(400).send({
          error: { code: 'INVALID_STATE', message: `Task is in "${task.status}" state, expected "awaiting_review"` },
        });
      }

      const notes = (request.body as { notes?: string })?.notes;
      const approved = reviewQueue.approve(request.params.id, notes);
      if (!approved) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No review payload found' } });
      }

      // Write to database
      const writeResult = await writeApprovedRecords(approved);

      await taskRepo.approve(request.params.id, notes);

      return {
        taskId: task.id,
        status: 'published',
        writeResult,
      };
    }
  );

  // POST /research/tasks/:id/reject — Reject results
  fastify.post<{ Params: { id: string }; Body: { notes?: string } }>(
    '/research/tasks/:id/reject',
    async (request, reply) => {
      const task = await taskRepo.findById(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review' && task.status !== 'drafted') {
        return reply.status(400).send({
          error: { code: 'INVALID_STATE', message: `Task is in "${task.status}" state, expected "awaiting_review"` },
        });
      }

      const notes = (request.body as { notes?: string })?.notes;
      reviewQueue.reject(request.params.id, notes);
      await taskRepo.decline(request.params.id, notes);

      return { taskId: task.id, status: 'declined' };
    }
  );

  // DELETE /research/tasks/:id — Delete a task
  fastify.delete<{ Params: { id: string } }>(
    '/research/tasks/:id',
    async (request, reply) => {
      const deleted = await taskRepo.delete(request.params.id);
      if (!deleted) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }
      return reply.status(204).send();
    }
  );

  // PUT /research/tasks/:id/results — Edit results before approval
  fastify.put<{ Params: { id: string } }>(
    '/research/tasks/:id/results',
    async (request, reply) => {
      const task = await taskRepo.findById(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      if (task.status !== 'awaiting_review' && task.status !== 'drafted') {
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

      await taskRepo.updateResults(request.params.id, updated.records, task.errors);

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

  // GET /research/tasks/:id/stream — SSE endpoint for live workflow progress
  fastify.get<{ Params: { id: string } }>(
    '/research/tasks/:id/stream',
    async (request, reply) => {
      const task = await taskRepo.findById(request.params.id);
      if (!task) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
      }

      const ACTIVE_STATUSES: ResearchTaskStatus[] = [
        'pending', 'planning', 'researching', 'browsing', 'extracting', 'validating',
      ];

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      reply.hijack();

      // If task is already in a terminal state, send complete immediately
      if (!ACTIVE_STATUSES.includes(task.status)) {
        reply.raw.write(`event: complete\ndata: {}\n\n`);
        reply.raw.end();
        return;
      }

      let closed = false;

      const unsubProgress = progressEmitter.onProgress(request.params.id, (event) => {
        if (closed) return;
        reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
      });

      const unsubComplete = progressEmitter.onComplete(request.params.id, () => {
        if (closed) return;
        reply.raw.write(`event: complete\ndata: {}\n\n`);
        cleanup();
        reply.raw.end();
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        reply.raw.write(':heartbeat\n\n');
      }, 15000);

      function cleanup() {
        if (closed) return;
        closed = true;
        unsubProgress();
        unsubComplete();
        clearInterval(heartbeat);
      }

      request.raw.on('close', cleanup);
    }
  );
}

// Map currentStep values to agent names and error state
type AgentName = ProgressEvent['agent'];
const STEP_TO_AGENT: Record<string, { agent: AgentName; isError: boolean }> = {
  planning_complete:    { agent: 'planner', isError: false },
  planning_failed:      { agent: 'planner', isError: true },
  research_complete:    { agent: 'web_researcher', isError: false },
  research_failed:      { agent: 'web_researcher', isError: true },
  browsing_complete:    { agent: 'browser', isError: false },
  browsing_failed:      { agent: 'browser', isError: true },
  extraction_complete:  { agent: 'extractor', isError: false },
  extraction_failed:    { agent: 'extractor', isError: true },
  extraction_empty:     { agent: 'extractor', isError: true },
  validation_complete:  { agent: 'validator', isError: false },
  validation_failed:    { agent: 'validator', isError: true },
  validation_empty:     { agent: 'validator', isError: true },
};

// The next agent/status to activate after a successful node completion
const NEXT_STEP: Record<AgentName, { agent: AgentName; status: ResearchTaskStatus; label: string } | null> = {
  planner:        { agent: 'web_researcher', status: 'researching', label: 'Searching for data sources...' },
  web_researcher: { agent: 'browser', status: 'browsing', label: 'Browsing discovered sources...' },
  browser:        { agent: 'extractor', status: 'extracting', label: 'Extracting structured records...' },
  extractor:      { agent: 'validator', status: 'validating', label: 'Validating extracted data...' },
  validator:      null,
};

const AGENT_LABELS: Record<AgentName, string> = {
  planner: 'Planner',
  web_researcher: 'Web Researcher',
  browser: 'Browser',
  extractor: 'Extractor',
  validator: 'Validator',
};

function emitProgress(taskId: string, agent: AgentName, step: ProgressEvent['step'], message: string): void {
  progressEmitter.emitProgress(taskId, {
    taskId,
    agent,
    step,
    message,
    timestamp: new Date().toISOString(),
  });
}

// Run the LangGraph workflow with streaming and emit progress events
async function runWorkflow(
  taskId: string,
  input: ResearchTask['input'],
  workflow: ResearchWorkflow,
  reviewQueue: ReviewQueue,
  fastify: FastifyInstance,
): Promise<void> {
  try {
    await taskRepo.updateStatus(taskId, 'planning');
    fastify.log.info(`Task ${taskId}: starting workflow`);

    // Emit initial planner start event
    emitProgress(taskId, 'planner', 'start', 'Planning research strategy...');

    const initialState = {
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
    };

    // Stream workflow to get state after each node completes
    const stream = await workflow.stream(initialState, { streamMode: 'values' as const });

    let prevStep = 'start';
    let result = { ...initialState };

    for await (const state of stream) {
      result = state as typeof result;

      if (state.currentStep !== prevStep) {
        const completed = STEP_TO_AGENT[state.currentStep];
        if (completed) {
          // Emit completion (or error) for the agent that just finished
          emitProgress(
            taskId,
            completed.agent,
            completed.isError ? 'error' : 'complete',
            completed.isError
              ? `${AGENT_LABELS[completed.agent]} encountered an error`
              : `${AGENT_LABELS[completed.agent]} completed`,
          );

          // If successful, emit start event for next agent in pipeline
          if (!completed.isError) {
            const next = NEXT_STEP[completed.agent];
            if (next) {
              await taskRepo.updateStatus(taskId, next.status);
              emitProgress(taskId, next.agent, 'start', next.label);
            }
          }
        }
        prevStep = state.currentStep;
      }
    }

    fastify.log.info(`Task ${taskId}: workflow finished. currentStep=${result.currentStep}, sources=${result.discoveredSources.length}, browserResults=${result.browserResults.length}, records=${result.extractedRecords.length}, errors=${result.errors.length}`);

    // Persist plan and results
    if (result.plan) {
      await taskRepo.updatePlan(taskId, result.plan);
    }
    await taskRepo.updateResults(taskId, result.extractedRecords, result.errors);

    if (result.currentStep === 'failed' || result.errors.length > 0) {
      await taskRepo.updateStatus(taskId, 'failed');
      progressEmitter.emitComplete(taskId);
      return;
    }

    if (result.extractedRecords.length === 0) {
      const errors = [...result.errors, 'No records were extracted from any source'];
      await taskRepo.updateResults(taskId, result.extractedRecords, errors);
      await taskRepo.updateStatus(taskId, 'failed');
      progressEmitter.emitComplete(taskId);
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

    await taskRepo.updateStatus(taskId, 'awaiting_review');
    progressEmitter.emitComplete(taskId);
    fastify.log.info(`Task ${taskId} completed with ${result.extractedRecords.length} records awaiting review`);

  } catch (error) {
    const classifiedErr = classifyError('workflow', error);
    const errStack = error instanceof Error ? error.stack : undefined;

    // Persist the error
    const task = await taskRepo.findById(taskId);
    const errors = [...(task?.errors ?? []), classifiedErr];
    await taskRepo.updateResults(taskId, task?.results ?? [], errors);

    if (errStack) {
      fastify.log.error({ err: error, stack: errStack }, `Task ${taskId} failed: ${classifiedErr}`);
    } else {
      fastify.log.error(`Task ${taskId} failed: ${classifiedErr}`);
    }
    await taskRepo.updateStatus(taskId, 'failed');
    progressEmitter.emitComplete(taskId);
  }
}
