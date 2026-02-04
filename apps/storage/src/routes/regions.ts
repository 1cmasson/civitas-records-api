/**
 * Region Routes
 * CRUD endpoints for regions
 */

import type { FastifyPluginAsync } from 'fastify';
import { RegionRepository } from '@civitas/db';
import { NotFoundError, ValidationError } from '../errors/index.js';
import {
  createRegionSchema,
  updateRegionSchema,
  regionQuerySchema,
  idParamSchema,
} from '../schemas/region.js';

export interface RegionDependencies {
  regionRepo: RegionRepository;
}

export const regionRoutes = (deps: RegionDependencies): FastifyPluginAsync => {
  const { regionRepo } = deps;

  return async (fastify) => {
    // List regions with optional filters
    fastify.get('/regions', async (request, reply) => {
      const parseResult = regionQuerySchema.safeParse(request.query);
      if (!parseResult.success) {
        throw new ValidationError('Invalid query parameters', parseResult.error.issues);
      }

      const { limit, offset, ...filters } = parseResult.data;
      const result = await regionRepo.findByFilters(filters, { limit, offset });

      return reply.send({
        data: result.data,
        pagination: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        },
      });
    });

    // Get region by ID
    fastify.get('/regions/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const region = await regionRepo.findById(paramResult.data.id);
      if (!region) {
        throw new NotFoundError('Region', paramResult.data.id);
      }

      return reply.send({ data: region });
    });

    // Get child regions
    fastify.get('/regions/:id/children', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const exists = await regionRepo.exists(paramResult.data.id);
      if (!exists) {
        throw new NotFoundError('Region', paramResult.data.id);
      }

      const children = await regionRepo.findChildren(paramResult.data.id);
      return reply.send({ data: children });
    });

    // Get region ancestors
    fastify.get('/regions/:id/ancestors', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const exists = await regionRepo.exists(paramResult.data.id);
      if (!exists) {
        throw new NotFoundError('Region', paramResult.data.id);
      }

      const ancestors = await regionRepo.findAncestors(paramResult.data.id);
      return reply.send({ data: ancestors });
    });

    // Create region
    fastify.post('/regions', async (request, reply) => {
      const parseResult = createRegionSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid region data', parseResult.error.issues);
      }

      const region = await regionRepo.create(parseResult.data);
      return reply.status(201).send({ data: region });
    });

    // Update region
    fastify.patch('/regions/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const bodyResult = updateRegionSchema.safeParse(request.body);
      if (!bodyResult.success) {
        throw new ValidationError('Invalid region data', bodyResult.error.issues);
      }

      const region = await regionRepo.update(paramResult.data.id, bodyResult.data);
      if (!region) {
        throw new NotFoundError('Region', paramResult.data.id);
      }

      return reply.send({ data: region });
    });

    // Delete region
    fastify.delete('/regions/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const deleted = await regionRepo.delete(paramResult.data.id);
      if (!deleted) {
        throw new NotFoundError('Region', paramResult.data.id);
      }

      return reply.status(204).send();
    });
  };
};
