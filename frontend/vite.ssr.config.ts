import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Build-time SSR bundle for prerendering the landing page (no PWA plugin).
export default defineConfig({
  plugins: [react()],
  build: {
    ssr: 'src/landing/entry-server.tsx',
    outDir: 'dist-ssr',
    emptyOutDir: true,
  },
});
