import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
    testTimeout: 300000, // 5 minutes — LLM + API calls are slow
    hookTimeout: 60000,
    setupFiles: ['src/__tests__/setup.ts'],
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true, // Run tests sequentially — they share a DB
      },
    },
  },
});
