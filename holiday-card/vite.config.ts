import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/christmas/',
  server: {
    port: 5275,
    strictPort: true,
    host: '127.0.0.1',
  },
  preview: {
    port: 5275,
    strictPort: true,
    host: '127.0.0.1',
  },
  build: {
    outDir: resolve(__dirname, '../dist/christmas'),
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
  },
});
