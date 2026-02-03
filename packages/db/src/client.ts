/**
 * Database Client
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';

const connectionString = process.env['DATABASE_URL'];

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required');
}

// Connection for queries
const queryClient = postgres(connectionString);

export const db = drizzle(queryClient, { schema });

// For migrations
export function getMigrationClient() {
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  return postgres(connectionString, { max: 1 });
}

export type Database = typeof db;
