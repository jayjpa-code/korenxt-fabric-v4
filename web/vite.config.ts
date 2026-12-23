import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Keep font assets on the local origin to satisfy the review server's CSP.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        staff: decodeURIComponent(new URL('./index.html', import.meta.url).pathname),
        customer: decodeURIComponent(new URL('./customer.html', import.meta.url).pathname),
      },
    },
  },
});
