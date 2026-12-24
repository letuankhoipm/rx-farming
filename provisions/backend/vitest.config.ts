import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC instead of esbuild, because Nest's injection needs the decorator metadata that esbuild does not emit.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    // The tests read the shared contracts from source, so they need no build first.
    alias: {
      '@rxf/contracts/schema': fileURLToPath(new URL('../packages/contracts/src/schema.ts', import.meta.url)),
      '@rxf/contracts': fileURLToPath(new URL('../packages/contracts/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    // Each file starts its own app and in-memory database.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
