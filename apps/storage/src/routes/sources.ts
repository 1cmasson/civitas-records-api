/**
 * Source Routes
 * CRUD endpoints for data sources
 */

import type { FastifyPluginAsync } from 'fastify';
import { SourceRepository } from '@civitas/db';
import { NotFoundError, ValidationError } from '../errors/index.js';
import {
  createSourceSchema,
  updateSourceSchema,
  updateSourceStatusSchema,
  sourceQuerySchema,
} from '../schemas/source.js';
import { idParamSchema } from '../schemas/region.js';

export interface SourceDependencies {
  sourceRepo: SourceRepository;
}

export const sourceRoutes = (deps: SourceDependencies): FastifyPluginAsync => {
  const { sourceRepo } = deps;

  return async (fastify) => {
    // List sources with optional filters
    fastify.get('/sources', async (request, reply) => {
      const parseResult = sourceQuerySchema.safeParse(request.query);
      if (!parseResult.success) {
        throw new ValidationError('Invalid query parameters', parseResult.error.issues);
      }

      const { limit, offset, ...filters } = parseResult.data;
      const result = await sourceRepo.findByFilters(filters, { limit, offset });

      return reply.send({
        data: result.data,
        pagination: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        },
      });
    });

    // Get source by ID
    fastify.get('/sources/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const source = await sourceRepo.findById(paramResult.data.id);
      if (!source) {
        throw new NotFoundError('Source', paramResult.data.id);
      }

      return reply.send({ data: source });
    });

    // Create source
    fastify.post('/sources', async (request, reply) => {
      const parseResult = createSourceSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid source data', parseResult.error.issues);
      }

      const source = await sourceRepo.create(parseResult.data);
      return reply.status(201).send({ data: source });
    });

    // Update source
    fastify.patch('/sources/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const bodyResult = updateSourceSchema.safeParse(request.body);
      if (!bodyResult.success) {
        throw new ValidationError('Invalid source data', bodyResult.error.issues);
      }

      const source = await sourceRepo.update(paramResult.data.id, bodyResult.data);
      if (!source) {
        throw new NotFoundError('Source', paramResult.data.id);
      }

      return reply.send({ data: source });
    });

    // Update source status
    fastify.patch('/sources/:id/status', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const bodyResult = updateSourceStatusSchema.safeParse(request.body);
      if (!bodyResult.success) {
        throw new ValidationError('Invalid status data', bodyResult.error.issues);
      }

      const source = await sourceRepo.updateStatus(paramResult.data.id, bodyResult.data);
      if (!source) {
        throw new NotFoundError('Source', paramResult.data.id);
      }

      return reply.send({ data: source });
    });

    // Delete source
    fastify.delete('/sources/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const deleted = await sourceRepo.delete(paramResult.data.id);
      if (!deleted) {
        throw new NotFoundError('Source', paramResult.data.id);
      }

      return reply.status(204).send();
    });
  };
};
