import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // /api → the Lumière API (apps/api). Override the target with API_PROXY_TARGET if it runs elsewhere.
  server: { port: 5173, host: true, proxy: { '/api': process.env.API_PROXY_TARGET || 'http://localhost:8787' } },
  preview: { port: 4173, proxy: { '/api': process.env.API_PROXY_TARGET || 'http://localhost:8787' } },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
