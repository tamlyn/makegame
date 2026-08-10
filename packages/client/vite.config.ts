import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173 },
  // The shared package is consumed as TypeScript source rather than a build
  // artefact, so there is no build step to forget between edits.
  optimizeDeps: { exclude: ['@iso/shared'] },
});
