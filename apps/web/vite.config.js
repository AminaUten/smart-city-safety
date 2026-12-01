import { copyFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Static hosts without SPA rewrites (GitHub Pages) serve 404.html for unknown paths. A copy of
 * index.html there makes deep links such as /place/… work after a reload.
 */
const spaFallback = () => ({
  name: 'spa-404-fallback',
  apply: 'build',
  closeBundle() {
    const out = path.resolve(import.meta.dirname, 'dist');
    copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
  },
});

export default defineConfig({
  plugins: [react(), spaFallback()],
  // "/" by default; the GitHub Pages demo is served from "/<repository>/" (BASE_PATH=/lumiere/).
  base: process.env.BASE_PATH || '/',
  // /api → the Lumière API (apps/api). Override the target with API_PROXY_TARGET if it runs elsewhere.
  server: { port: 5173, host: true, proxy: { '/api': process.env.API_PROXY_TARGET || 'http://localhost:8787' } },
  preview: { port: 4173, proxy: { '/api': process.env.API_PROXY_TARGET || 'http://localhost:8787' } },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
  },
});
