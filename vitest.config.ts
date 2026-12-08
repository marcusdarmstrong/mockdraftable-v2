import { defineConfig } from 'vitest/config';

// Domain tests are pure TypeScript; keep the Cloudflare/RSC Vite plugins out.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // A stray .only or an empty suite fails the run instead of quietly skipping tests.
    allowOnly: false,
    passWithNoTests: false,
    // Every test must make at least one assertion.
    expect: { requireAssertions: true },
  },
});
