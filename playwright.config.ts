import { defineConfig } from '@playwright/test';

// The browser tests drive the built app, once on a desktop screen and once on a phone.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4183' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: { command: 'npm run preview -- --port 4183 --strictPort', url: 'http://localhost:4183', reuseExistingServer: false },
});
