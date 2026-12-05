import { defineConfig } from 'vite';
// Relative base so the build runs from any folder or static host, fully offline.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
