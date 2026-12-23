import { expect, type Page, test } from '@playwright/test';

// Needs the sample sellers: the test server loads them and stands still at 23 December 2026, 2 PM.
const PASSWORD = 'honey-and-ledger';

async function signIn(page: Page, seller = 'SB-7K4M-2QXP') {
  await page.goto('/login');
  await page.getByLabel('Seller ID').fill(seller);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/home');
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test('A1 pages and downloads need a sign-in', async ({ page, request }) => {
  for (const path of ['/home', '/pnl', '/history', '/team']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  expect((await request.get('/history/download')).status()).toBe(401);
  await fits(page);
});

test('S1 a wrong password is refused in plain words', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Seller ID').fill('SB-0000-0000');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'do not match' })).toBeVisible();
});

test('S2 Home shows the three cards of section 15.3', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your store, today.');
  for (const text of ['₹20,159', '₹31,770', '₹2,07,143', '₹45,666', '₹13,422', '₹17,723']) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '30 days' }).click();
  await expect(page.getByRole('heading', { name: 'The last thirty days.' })).toBeVisible();
  await fits(page);
});

test('S3 the P&L shows every row, weekly and monthly', async ({ page }) => {
  await signIn(page);
  await page.goto('/pnl');
  await expect(page.getByRole('row', { name: /^Net Profit/ })).toContainText(/₹17,723.*₹17,128.*₹13,422.*−₹13,385.*₹17,781.*₹17,710/);
  await expect(page.getByRole('row', { name: /^Shipping Adjusted/ })).toContainText('−₹260');
  await fits(page);
  await page.getByRole('link', { name: 'Monthly' }).click();
  await expect(page.getByRole('columnheader', { name: 'November 2026' }).first()).toBeVisible();
  await fits(page);
});

test('S4 History adds up and downloads', async ({ page }) => {
  await signIn(page);
  await page.goto('/history');
  await expect(page.getByRole('row', { name: /^All 6 weeks/ })).toContainText('₹70,379');
  await fits(page);
  const csv = await page.request.get('/history/download?rows=weekly&period=custom&from=2026-12-07&to=2026-12-20');
  expect((await csv.text()).trim().split('\r\n')).toHaveLength(3);
  await page.getByText('Excel', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Excel' }).click();
  expect((await download).suggestedFilename()).toBe('SB-7K4M-2QXP-weekly-2026-11-09-to-2026-12-20.xlsx');
});

test('A1 one seller never sees another, and signing out ends the session', async ({ page }) => {
  await signIn(page, 'SB-3TN8-HV5C');
  await expect(page.getByText('Kesar Kitchenware', { exact: false }).first()).toBeVisible();
  const csv = await (await page.request.get('/history/download?seller=SB-7K4M-2QXP&seller_id=1')).text();
  expect(csv).not.toContain('17723');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
  await page.goto('/pnl');
  await expect(page).toHaveURL(/\/login/);
});
