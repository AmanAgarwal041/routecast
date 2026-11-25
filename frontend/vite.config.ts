/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Same-origin API in dev, like production (Django serves both there).
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  build: {
    // MapLibre alone is ~1.2 MB (~340 KB gzip); it is isolated in its own chunk below.
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        // The map engine is the heaviest dependency; its own chunk loads in parallel (P1).
        manualChunks: { map: ['maplibre-gl', 'react-map-gl/maplibre'] },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
    globals: true,
  },
});
