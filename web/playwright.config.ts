import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:5180',
    headless: true,
  },
  webServer: {
    command: 'npx vite --port 5180 --strictPort',
    port: 5180,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
