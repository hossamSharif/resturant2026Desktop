import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Tailwind v4 is wired CSS-first: the plugin here, every value in
// src/styles/theme.css under @theme. There is no tailwind.config.js and there
// must never be one — a second token source is what FR-007 forbids.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fixed port: Playwright's webServer and tauri.conf.json's devUrl both
  // address http://localhost:1420. A silent port bump would break both.
  server: {
    port: 1420,
    strictPort: true,
  },
  // The Rust shell is not the verification target; keep it out of the watcher.
  build: {
    target: 'es2022',
  },
});
