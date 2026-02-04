/**
 * Document Schemas
 * Zod validation schemas for document endpoints
 */

import { z } from 'zod';

export const parseStatusEnum = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
]);

export const documentQuerySchema = z.object({
  sourceId: z.string().uuid().optional(),
  parseStatus: parseStatusEnum.optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  isCurrent: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const ingestDocumentSchema = z.object({
  sourceId: z.string().uuid(),
  url: z.string().url(),
  content: z.string().min(1),
  contentType: z.string().max(100).optional(),
  documentDate: z.coerce.date().optional().nullable(),
  crawlJobId: z.string().uuid().optional().nullable(),
});

export type DocumentQuery = z.infer<typeof documentQuerySchema>;
export type IngestDocumentInput = z.infer<typeof ingestDocumentSchema>;
