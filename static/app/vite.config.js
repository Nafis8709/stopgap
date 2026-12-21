import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// "mock" mode swaps Jira for an in-memory copy that runs the real app code.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  build: { outDir: 'build', emptyOutDir: true },
  resolve: mode === 'mock' ? { alias: { '@forge/bridge': fileURLToPath(new URL('./dev/bridge.js', import.meta.url)) } } : {},
  server: { fs: { allow: ['../..'] } },
}));
