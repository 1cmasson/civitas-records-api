/**
 * Fastify Application Factory for Researcher Service
 */

import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply, type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import { registerResearchRoutes } from './routes/research.js';
import { ReviewQueue } from './lib/review-queue.js';
import { createResearchWorkflow } from './agents/workflow.js';

export interface AppOptions {
  logger?: boolean | object;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: options.logger ?? {
      level: process.env['LOG_LEVEL'] ?? 'info',
      transport:
        process.env['NODE_ENV'] !== 'production'
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await fastify.register(cors as any, {
    origin: process.env['CORS_ORIGIN'] ?? true,
    credentials: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await fastify.register(sensible as any);

  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('x-request-id', request.id);
  });

  fastify.setErrorHandler(async (error: FastifyError, request, reply) => {
    request.log.error(error);

    if (error.validation) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.validation,
        },
        requestId: request.id,
      });
    }

    const statusCode = error.statusCode ?? 500;
    return reply.status(statusCode).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: process.env['NODE_ENV'] === 'production' ? 'Internal server error' : error.message,
      },
      requestId: request.id,
    });
  });

  // Initialize shared services
  const reviewQueue = new ReviewQueue();
  const workflow = createResearchWorkflow();

  // Register routes
  await registerResearchRoutes(fastify, { reviewQueue, workflow });

  // Health check
  fastify.get('/health', async () => ({ status: 'ok', service: 'researcher' }));

  return fastify;
}
