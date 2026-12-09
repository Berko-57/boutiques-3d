import { defineConfig } from 'vite';

// Deux pages : le site (index.html) et l'Espace boutique des commerçants (espace-boutique/index.html).
export default defineConfig({
  build: {
    rollupOptions: {
      input: { site: 'index.html', espace: 'espace-boutique/index.html' },
    },
  },
});
