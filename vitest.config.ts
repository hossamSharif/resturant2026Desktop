import { defineConfig } from 'vitest/config';

// Vitest covers pure functions only: formatSDG, the order reducer, and the
// fixture constraints. No DOM — rendering is Playwright's job at both real
// viewports, which is where the layout requirements actually bind.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    globals: false,
  },
});
