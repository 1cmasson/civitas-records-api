/**
 * Source Schemas
 * Zod validation schemas for source endpoints
 */

import { z } from 'zod';

export const sourceTypeEnum = z.enum([
  'api',
  'website',
  'feed',
  'file',
  'manual',
]);

export const dataCategoryEnum = z.enum([
  'budget',
  'contract',
  'election',
  'employment',
  'meeting',
  'permit',
  'property',
  'legislation',
  'court',
  'other',
]);

export const accessMethodEnum = z.enum([
  'http',
  'ftp',
  'sftp',
  'api',
  'manual',
]);

export const statusEnum = z.enum([
  'active',
  'inactive',
  'error',
  'pending',
]);

export const createSourceSchema = z.object({
  regionId: z.string().uuid().optional().nullable(),
  coverageScope: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  description: z.string().optional().nullable(),
  sourceType: sourceTypeEnum,
  dataCategory: dataCategoryEnum,
  baseUrl: z.string().url().optional().nullable(),
  accessMethod: accessMethodEnum,
  requiresAuth: z.boolean().default(false),
  authConfig: z.record(z.unknown()).optional(),
  crawlConfig: z.record(z.unknown()).default({}),
  crawlFrequency: z.string().max(50).optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const updateSourceSchema = createSourceSchema.partial();

export const updateSourceStatusSchema = z.object({
  status: statusEnum,
  lastError: z.string().optional().nullable(),
});

export const sourceQuerySchema = z.object({
  regionId: z.string().uuid().optional(),
  status: statusEnum.optional(),
  dataCategory: dataCategoryEnum.optional(),
  sourceType: sourceTypeEnum.optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CreateSourceInput = z.infer<typeof createSourceSchema>;
export type UpdateSourceInput = z.infer<typeof updateSourceSchema>;
export type UpdateSourceStatusInput = z.infer<typeof updateSourceStatusSchema>;
export type SourceQuery = z.infer<typeof sourceQuerySchema>;
