/**
 * Region Schemas
 * Zod validation schemas for region endpoints
 */

import { z } from 'zod';

export const regionTypeEnum = z.enum([
  'country',
  'state',
  'province',
  'county',
  'city',
  'district',
  'township',
]);

export const createRegionSchema = z.object({
  name: z.string().min(1).max(255),
  regionType: regionTypeEnum,
  parentId: z.string().uuid().optional().nullable(),
  isoCode: z.string().max(10).optional().nullable(),
  population: z.number().int().positive().optional().nullable(),
  metadata: z.record(z.unknown()).optional(),
});

export const updateRegionSchema = createRegionSchema.partial();

export const regionQuerySchema = z.object({
  parentId: z.string().uuid().optional(),
  regionType: regionTypeEnum.optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const idParamSchema = z.object({
  id: z.string().uuid(),
});

export type CreateRegionInput = z.infer<typeof createRegionSchema>;
export type UpdateRegionInput = z.infer<typeof updateRegionSchema>;
export type RegionQuery = z.infer<typeof regionQuerySchema>;
