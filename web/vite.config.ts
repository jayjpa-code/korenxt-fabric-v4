import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Keep font assets on the local origin to satisfy the review server's CSP.
    assetsInlineLimit: 0,
  },
});
