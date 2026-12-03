import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/',
  resolve: {
    alias: {
      '@entry': path.resolve(__dirname, 'src/SiteApp.tsx'),
    },
  },
  build: {
    outDir: 'dist-site',
    emptyOutDir: true,
  },
});
