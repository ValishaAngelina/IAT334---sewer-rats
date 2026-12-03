import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page app: the whiteboard and the keyring (card deck) pages.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        whiteboard: resolve(import.meta.dirname, 'whiteboard.html'),
        keyring: resolve(import.meta.dirname, 'keyring.html'),
      },
    },
  },
});
