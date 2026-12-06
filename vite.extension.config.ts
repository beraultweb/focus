// Builds the Chrome extension (extension/) into extension/dist: one file per entry, no hashes,
// so manifest.json (copied from extension/public) can name them.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('./extension', import.meta.url));

export default defineConfig({
  root,
  base: './',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    modulePreload: false,
    rollupOptions: {
      input: {
        background: `${root}/src/background.ts`,
        popup: `${root}/popup.html`,
        blocked: `${root}/blocked.html`,
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
