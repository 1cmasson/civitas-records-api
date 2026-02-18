/**
 * Test Setup for Researcher Integration Tests
 *
 * Loads QA environment variables and provides shared utilities.
 */

import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load QA environment variables
const envPath = resolve(process.cwd(), '../../.env.qa');
config({ path: envPath });

// Fallback to .env if .env.qa doesn't exist
if (!process.env['DATABASE_URL']) {
  config({ path: resolve(process.cwd(), '../../.env') });
}

// Validate required env vars for integration tests
const required = ['DATABASE_URL'];
for (const key of required) {
  if (!process.env[key]) {
    console.warn(`⚠️  Missing env var: ${key}. Some integration tests may fail.`);
  }
}
