import { defineConfig, devices } from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: 'tests/screens',
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run db:migrate && npm run db:seed && npm run build && npm run start -- -p ${port}`,
    env: { PANEL_DEMO_TIME: '2026-12-23T14:00:00+05:30' },
    url: `http://127.0.0.1:${port}`,
    timeout: 180_000,
  },
});
