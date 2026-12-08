import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/web-toolbox/',
  build: {
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        mermaidRenderer: resolve(import.meta.dirname, 'mermaid-renderer.html'),
      },
    },
  },
});
