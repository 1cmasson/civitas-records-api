/**
 * Test Setup and Utilities
 */

import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

export async function createTestApp(): Promise<FastifyInstance> {
  const app = await buildApp({ logger: false });
  return app;
}

export async function closeTestApp(app: FastifyInstance): Promise<void> {
  await app.close();
}
