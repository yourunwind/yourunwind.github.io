/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // Relative asset URLs in production, so the same build works at a domain root
  // (Express) and under a sub-path such as https://<user>.github.io/<repo>/.
  base: command === 'build' ? './' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // When running `npm run dev:client` (Vite only), forward API calls to the Express server.
      '/api': 'http://localhost:8787',
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));
