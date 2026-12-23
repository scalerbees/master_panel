import { expect, test } from '@playwright/test';

test('the app opens, reaches its database and fits the screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The panel is set up.');
  await expect(page.getByRole('status')).toContainText('Connected, PostgreSQL 18');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('setup.png'), fullPage: true });
});
