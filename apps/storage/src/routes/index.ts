/**
 * Route Registration
 */

import type { FastifyInstance } from 'fastify';
import type { Database, RegionRepository, SourceRepository, DocumentRepository } from '@civitas/db';
import { healthRoutes } from './health.js';
import { regionRoutes } from './regions.js';
import { sourceRoutes } from './sources.js';
import { documentRoutes } from './documents.js';
import { IngestionService } from '../services/ingestion.js';

export interface RouteDependencies {
  db: Database;
  regionRepo: RegionRepository;
  sourceRepo: SourceRepository;
  documentRepo: DocumentRepository;
}

export async function registerRoutes(
  fastify: FastifyInstance,
  deps: RouteDependencies,
): Promise<void> {
  const { db, regionRepo, sourceRepo, documentRepo } = deps;

  // Create services
  const ingestionService = new IngestionService(documentRepo);

  // Register health routes at root
  await fastify.register(healthRoutes({ db }));

  // Register API routes under /api prefix
  await fastify.register(
    async (api) => {
      await api.register(regionRoutes({ regionRepo }));
      await api.register(sourceRoutes({ sourceRepo }));
      await api.register(documentRoutes({ documentRepo, ingestionService }));
    },
    { prefix: '/api' },
  );
}

export { healthRoutes } from './health.js';
export { regionRoutes } from './regions.js';
export { sourceRoutes } from './sources.js';
export { documentRoutes } from './documents.js';
