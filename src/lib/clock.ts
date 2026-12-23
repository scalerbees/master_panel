import { readEnv } from '../config/env.ts';

/**
 * The time the pages show. "npm run demo" stands it still at the moment of the sample data. That works
 * only with a database on your own computer, so a real panel always shows the real time.
 */
export function panelNow(): Date {
  const demo = process.env.PANEL_DEMO_TIME;
  if (demo && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(readEnv().DATABASE_URL).hostname)) return new Date(demo);
  return new Date();
}
