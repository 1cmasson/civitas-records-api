/**
 * Health Routes
 * Liveness and readiness probes
 */

import type { FastifyPluginAsync } from 'fastify';
import { sql, type Database } from '@civitas/db';

export interface HealthDependencies {
  db: Database;
}

export const healthRoutes = (deps: HealthDependencies): FastifyPluginAsync => {
  return async (fastify) => {
    // Liveness probe - always returns 200 if process is responding
    fastify.get('/health', async (_request, reply) => {
      return reply.send({
        status: 'ok',
        timestamp: new Date().toISOString(),
      });
    });

    // Readiness probe - checks database connection
    fastify.get('/ready', async (_request, reply) => {
      const checks = {
        database: { status: 'unknown' as string },
      };

      try {
        // Test database connection
        await deps.db.execute(sql`SELECT 1`);
        checks.database.status = 'ok';
      } catch (error) {
        checks.database.status = 'error';
        fastify.log.error(error, 'Database health check failed');
      }

      const isReady = checks.database.status === 'ok';

      return reply.status(isReady ? 200 : 503).send({
        status: isReady ? 'ready' : 'not_ready',
        timestamp: new Date().toISOString(),
        checks,
      });
    });
  };
};
