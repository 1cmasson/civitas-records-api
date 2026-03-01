/**
 * Fastify Application Factory
 */

import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply, type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import { db, RegionRepository, SourceRepository, DocumentRepository } from '@civitas/db';
import { registerRoutes } from './routes/index.js';
import { AppError } from './errors/index.js';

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

  // Register plugins
  await fastify.register(cors, {
    origin: process.env['CORS_ORIGIN'] ?? true,
    credentials: true,
  });

  await fastify.register(sensible);

  // Add request ID to all responses
  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('x-request-id', request.id);
  });

  // Global error handler
  fastify.setErrorHandler(async (error: FastifyError, request, reply) => {
    request.log.error(error);

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
        requestId: request.id,
      });
    }

    // Fastify validation errors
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

    // Unknown errors
    const statusCode = error.statusCode ?? 500;
    return reply.status(statusCode).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: process.env['NODE_ENV'] === 'production' ? 'Internal server error' : error.message,
      },
      requestId: request.id,
    });
  });

  // Create repositories
  const regionRepo = new RegionRepository(db);
  const sourceRepo = new SourceRepository(db);
  const documentRepo = new DocumentRepository(db);

  // Register routes
  await registerRoutes(fastify, {
    db,
    regionRepo,
    sourceRepo,
    documentRepo,
  });

  return fastify;
}
