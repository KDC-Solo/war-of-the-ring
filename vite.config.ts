import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

export default defineConfig({
  // Relative paths, so the built app works from any folder.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Vitest runs the unit tests only; e2e/ belongs to Playwright.
  test: { include: ['src/**/*.test.ts'] },
  plugins: [
    react(),
    // Installable, and works offline at the table.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'War of the Ring: Solo Companion',
        short_name: 'WotR Solo',
        description: 'You play the Free Peoples on your own board. The app plays the Shadow.',
        theme_color: '#23303a',
        background_color: '#efe4ca',
        display: 'standalone',
        orientation: 'any',
        categories: ['games'],
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
