import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const isCardDist = process.env.VITE_CARD_DIST === '1';

function stripStudioHtmlPlugin(): Plugin {
  return {
    name: 'strip-studio-html',
    transformIndexHtml(html) {
      if (!isCardDist) return html;
      return html.replace(
        /[ \t]*<!-- @studio-corner-start -->[\s\S]*?<!-- @studio-corner-end -->\r?\n?/g,
        '',
      );
    },
  };
}

export default defineConfig({
  base: '/christmas/',
  define: {
    'import.meta.env.VITE_CARD_DIST': JSON.stringify(isCardDist),
  },
  plugins: [stripStudioHtmlPlugin()],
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
