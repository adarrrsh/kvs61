import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base: './' keeps asset paths relative so the build works on GitHub Pages
// (e.g. https://<user>.github.io/kvs61/) or any other sub-path.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: {
    // Forward API + uploaded files to the Express backend during development.
    proxy: {
      '/api': 'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
    },
  },
});
