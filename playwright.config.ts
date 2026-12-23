import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const port = 3100;
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
const database = new URL(process.env.DATABASE_URL ?? 'postgres://panel:panel@127.0.0.1:5432/panel');
database.pathname = '/panel_screens';

export default defineConfig({
  testDir: 'tests/screens',
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `node scripts/screens-database.ts && npm run db:migrate && npm run db:seed && npm run build && npm run start -- -p ${port}`,
    env: { PANEL_DEMO_TIME: '2026-12-23T14:00:00+05:30', DATABASE_URL: database.href },
    url: `http://127.0.0.1:${port}/health`,
    timeout: 180_000,
  },
});
