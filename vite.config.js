import { defineConfig } from 'vite';

// Relative base so the built game works from any static host path
// (GitHub Pages subfolder, Netlify, Cloudflare Pages).
export default defineConfig({
  base: './',
  // three.js alone is ~550 kB minified (~150 kB gzipped); that is expected.
  build: { chunkSizeWarningLimit: 800 },
});
