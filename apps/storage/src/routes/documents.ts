/**
 * Document Routes
 * CRUD endpoints for documents with ingestion
 */

import type { FastifyPluginAsync } from 'fastify';
import { DocumentRepository } from '@civitas/db';
import { NotFoundError, ValidationError } from '../errors/index.js';
import { IngestionService } from '../services/ingestion.js';
import { documentQuerySchema, ingestDocumentSchema } from '../schemas/document.js';
import { idParamSchema } from '../schemas/region.js';

export interface DocumentDependencies {
  documentRepo: DocumentRepository;
  ingestionService: IngestionService;
}

export const documentRoutes = (deps: DocumentDependencies): FastifyPluginAsync => {
  const { documentRepo, ingestionService } = deps;

  return async (fastify) => {
    // List documents with filters
    fastify.get('/documents', async (request, reply) => {
      const parseResult = documentQuerySchema.safeParse(request.query);
      if (!parseResult.success) {
        throw new ValidationError('Invalid query parameters', parseResult.error.issues);
      }

      const { limit, offset, ...filters } = parseResult.data;
      const result = await documentRepo.findByFilters(filters, { limit, offset });

      return reply.send({
        data: result.data,
        pagination: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        },
      });
    });

    // Get document by ID
    fastify.get('/documents/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const document = await documentRepo.findById(paramResult.data.id);
      if (!document) {
        throw new NotFoundError('Document', paramResult.data.id);
      }

      return reply.send({ data: document });
    });

    // Get document statistics
    fastify.get('/documents/stats', async (_request, reply) => {
      const stats = await documentRepo.getStats();
      return reply.send({ data: stats });
    });

    // Ingest new document (with deduplication)
    fastify.post('/documents/ingest', async (request, reply) => {
      const parseResult = ingestDocumentSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid document data', parseResult.error.issues);
      }

      const result = await ingestionService.ingest(parseResult.data);

      const statusCode = result.status === 'created' ? 201 : 200;
      return reply.status(statusCode).send({
        data: result,
        message:
          result.status === 'duplicate'
            ? 'Document already exists (identical content)'
            : result.status === 'updated'
            ? 'Document updated (new version created)'
            : 'Document created',
      });
    });

    // Delete document
    fastify.delete('/documents/:id', async (request, reply) => {
      const paramResult = idParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        throw new ValidationError('Invalid ID format', paramResult.error.issues);
      }

      const deleted = await documentRepo.delete(paramResult.data.id);
      if (!deleted) {
        throw new NotFoundError('Document', paramResult.data.id);
      }

      return reply.status(204).send();
    });
  };
};
