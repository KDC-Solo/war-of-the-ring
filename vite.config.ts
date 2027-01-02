import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

// Counts visits to the live app with Cloudflare Web Analytics (no cookies). Only deploy.yml sets the token,
// so local builds, browser tests and the one-file version are never counted. It is public: it is in the page.
const beaconToken = process.env.CF_BEACON_TOKEN;
const beacon = {
  name: 'cloudflare-web-analytics',
  transformIndexHtml: () => [{
    tag: 'script',
    attrs: { type: 'module', src: 'https://static.cloudflareinsights.com/beacon.min.js', 'data-cf-beacon': JSON.stringify({ token: beaconToken }) },
    injectTo: 'body' as const,
  }],
};

export default defineConfig({
  // Relative paths, so the built app works from any folder.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __COUNTED__: JSON.stringify(!!beaconToken) },
  // Vitest runs the unit tests only; e2e/ belongs to Playwright.
  test: { include: ['src/**/*.test.ts'] },
  plugins: [
    react(),
    ...(beaconToken ? [beacon] : []),
    // Installable, and works offline at the table.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'Unofficial Solo Companion for War of the Ring',
        short_name: 'WotR Solo',
        description: 'Free, unofficial fan-made app to play War of the Ring (2nd Edition) solo. The app plays your opponent on your own board. You need the board game.',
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
