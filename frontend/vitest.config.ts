import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Resolve the "@/..." path alias (tsconfig paths) in tests.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
