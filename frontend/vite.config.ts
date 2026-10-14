import path from "path"
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        // Landing-page extras (WebGL gradient, liquid glass/metal, film frames)
        // load on demand; don't make every app install download them.
        globIgnores: ['**/HeroGradient-*.js', '**/GlassCta-*.js', '**/LiquidMarkCanvas-*.js', '**/film/**'],
      },
      // index.html links /site.webmanifest; don't emit a second, conflicting one.
      manifest: false,
    })
  ],
  build: {
    // Lets scripts/prerender.mjs find the landing chunk's CSS/JS.
    manifest: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
