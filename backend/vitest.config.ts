import path from 'path';
import { defineConfig } from 'vitest/config';

const testDbPath = path.resolve(__dirname, 'prisma/test-integration.db').replace(/\\/g, '/');

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    env: {
      DATABASE_URL: `file:${testDbPath}`,
      NODE_ENV: 'test',
      JWT_SECRET: 'integration-test-secret',
      GEMINI_API_KEY: '',
      OPENAI_API_KEY: ''
    }
  }
});
