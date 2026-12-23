import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/engine/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tests/db/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 30_000 },
});
