import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.{ts,tsx}',
      'plugins/*/test/**/*.test.{ts,tsx}',
      'apps/desktop/test/**/*.test.{ts,tsx}',
    ],
    environment: 'node',
    restoreMocks: true,
    css: false,
    setupFiles: ['./vitest.setup.ts'],
  },
});
