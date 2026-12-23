import { expect, type Page, test } from '@playwright/test';

const PASSWORD = 'honey-and-ledger';
async function signIn(page: Page, email = 'ananya@scalerbees.example') {
  await page.goto('/login?as=team');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/team');
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test('S6 the Master panel lists every seller, searches and downloads', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every seller, one view.');
  await expect(page.getByRole('combobox', { name: 'Period' })).toHaveValue('2026-11-30');
  await expect(page.getByRole('row', { name: /Oakline Home/ })).toContainText('Up to date');
  await fits(page);
  await page.getByPlaceholder('Seller name or ID').fill('3tn8hv5c');
  await expect(page.getByRole('row', { name: /Kesar/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Oakline Home/ })).toHaveCount(0);
  const csv = await (await page.request.get('/team/download?view=weekly&period=2026-11-30')).text();
  expect(csv).toContain('Oakline Home');
  await page.getByRole('link', { name: 'Monthly' }).click();
  await expect(page.getByRole('combobox', { name: 'Period' })).toHaveValue('2026-11-01');
});

test('A3 view-as shows the seller’s panel with the gold strip, and switches seller', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: /Oakline Home/ }).click();
  await page.waitForURL('**/home');
  await expect(page.getByText('You are seeing this panel exactly as the seller sees it.')).toBeVisible();
  await expect(page.getByText('₹20,159', { exact: true })).toBeVisible();
  await fits(page);
  await page.getByRole('button', { name: /Change seller/ }).click();
  await page.getByPlaceholder('Seller name or ID').fill('kesar');
  await page.getByRole('button', { name: /^Kesar Kitchenware/ }).click();
  await expect(page.getByText(/for Kesar Kitchenware/)).toBeVisible();
  await page.goto('/pnl');
  await expect(page.getByText(/Kesar Kitchenware · Profit/)).toBeVisible();
  await page.getByRole('button', { name: 'All sellers' }).click();
  await page.waitForURL('**/team');
  await page.goto('/pnl');
  await expect(page).toHaveURL(/\/team$/);
});

test('S7 Seller setup shows the sample seller and saves a change', async ({ page }, info) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Edit setup for Oakline Home' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One seller, every detail.');
  await expect(page.getByText('Next: ₹95 from 1 Jan 2027')).toBeVisible();
  await fits(page);
  await page.getByLabel('Last name').fill(`Nair ${info.project.name}`);
  await page.getByRole('button', { name: 'Save changes' }).last().click();
  await expect(page.getByRole('status')).toContainText('Saved.');
  await page.reload();
  await expect(page.getByLabel('Last name')).toHaveValue(`Nair ${info.project.name}`);
  await page.getByLabel('Pincode').fill('12');
  await page.getByRole('button', { name: 'Save changes' }).last().click();
  await expect(page.getByText('A pincode has 6 digits.')).toBeVisible();
  // What was typed stays when something is wrong.
  await expect(page.getByLabel('Pincode')).toHaveValue('12');
});

test('Add seller: from an empty form to a working login', async ({ page, browser }, info) => {
  const name = `Test Shop ${info.project.name}`;
  await signIn(page);
  await page.getByRole('link', { name: 'Add seller' }).click();
  await fits(page);
  await page.getByRole('button', { name: 'Create seller' }).last().click();
  await expect(page.getByText('Display name is needed.')).toBeVisible();
  for (const [label, value] of [['Display name', name], ['First name', 'Asha'], ['Contact number', '9876543210'], ['GST number', '27ABCDE1234F1Z5'],
    ['Company name', 'Test Shop'], ['Billing address', '1 Hill Road'], ['Pincode', '400050'], ['Town or city', 'Mumbai'], ['State', 'Maharashtra'],
    ['First password', 'first-password'], ['Shopify store', `test-shop-${info.project.name}-${Date.now()}`], ['Went live on', '2026-12-01']]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel('E-mail').fill('asha@example.com');
  await page.getByLabel('Rate', { exact: true }).nth(0).fill('90');
  await page.getByLabel('Rate', { exact: true }).nth(1).fill('3');
  await page.getByRole('button', { name: 'Create seller' }).last().click();
  await page.waitForURL(/\/team\/sellers\/SB-/);
  const code = /SB-[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(page.url())![0];
  await expect(page.getByText(`Seller ID ${code}`)).toBeVisible();
  const seller = await (await browser.newContext()).newPage();
  await seller.goto(new URL('/login', page.url()).href);
  await seller.getByLabel('Seller ID').fill(code);
  await seller.getByLabel('Password').fill('first-password');
  await seller.getByRole('button', { name: 'Sign in' }).click();
  await seller.waitForURL('**/home');
  await expect(seller.getByText('Your first week is still running')).toBeVisible();
  await fits(seller);
});

test('B18 the admin page and setup are for admins, the team pages for the team', async ({ page }) => {
  await signIn(page, 'dev@scalerbees.example');
  await expect(page.getByRole('link', { name: 'Add seller' })).toHaveCount(0);
  for (const path of ['/team/admin', '/team/sellers/new', '/team/sellers/SB-7K4M-2QXP']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/team$/);
  }
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
  await page.getByLabel('Seller ID').fill('SB-7K4M-2QXP');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/home');
  for (const path of ['/team', '/team/admin', '/team/sellers/SB-7K4M-2QXP']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/home$/);
  }
  expect((await page.request.get('/team/download')).status()).toBe(403);
});

test('B42 an admin adds a team login and sees it in the log', async ({ page }, info) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Admin' }).click();
  const email = `riya-${info.project.name}-${Date.now()}@example.com`;
  await page.getByLabel('Name', { exact: true }).fill('Riya');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('First password').fill('riya-password');
  await page.getByRole('button', { name: 'Add team member' }).click();
  await expect(page.getByText('Riya can sign in now.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Audit log table' })).toContainText('Added a team login');
  await fits(page);
});
