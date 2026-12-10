import { defineConfig } from 'vite';

// Trois pages : le site (index.html), la page qui présente Boutik aux commerçants (commercants/index.html)
// et leur Espace boutique (espace-boutique/index.html).
export default defineConfig({
  build: {
    rollupOptions: {
      input: { site: 'index.html', commercants: 'commercants/index.html', espace: 'espace-boutique/index.html' },
    },
  },
});
