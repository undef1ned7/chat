import { randomUUID } from 'node:crypto';
import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { z } from 'zod';
const password = 'Lumen meadow 84! personal';
const changedPassword = 'Brook forest 95! changed';
async function english(page: Page) {
  await page.locator('header select').first().selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}
async function mailLink(
  api: APIRequestContext,
  email: string,
  kind: 'verify-email' | 'reset-password',
) {
  const root = process.env.MAILPIT_API_URL ?? 'http://localhost:8025';
  const search = await api.get(`${root}/api/v1/search`, { params: { query: `to:${email}` } });
  const messages = z
    .object({ messages: z.array(z.object({ ID: z.string() })) })
    .parse(await search.json());
  for (const message of messages.messages) {
    const response = await api.get(`${root}/api/v1/message/${message.ID}`);
    const detail = z.object({ Text: z.string() }).parse(await response.json());
    const match = detail.Text.match(
      new RegExp(
        `http://127\\.0\\.0\\.1:4173/auth/${kind}#token=[0-9a-f-]{36}\\.[A-Za-z0-9_-]{43}`,
      ),
    );
    if (match) return match[0];
  }
  throw new Error('Real verification email was not delivered');
}
async function createAccount(page: Page, api: APIRequestContext) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const email = `e2e_${suffix}@example.test`;
  await page.goto('/auth/register');
  await english(page);
  await page.getByLabel('Display name', { exact: true }).fill('Relay Tester');
  await page.getByLabel('Username', { exact: true }).fill(`e2e_${suffix}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByLabel('I have read and accept the conditions below').check();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Account created');
  await page.goto(await mailLink(api, email, 'verify-email'));
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Email verified');
  expect(new URL(page.url()).hash).toBe('');
  return email;
}
async function login(page: Page, email: string, value = password) {
  await page.goto('/auth/login');
  await english(page);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByLabel('Remember me for 30 days').check();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/settings\/profile$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Profile|Профиль/);
  await english(page);
}
test('real registration, verification, profile persistence, reload, two tabs and logout without browser token storage', async ({
  page,
  context,
  request,
}) => {
  const email = await createAccount(page, request);
  await login(page, email);
  await page.getByLabel('Display name', { exact: true }).fill('Updated Person');
  await page
    .locator('main')
    .getByRole('combobox', { name: 'Language', exact: true })
    .selectOption('en');
  await page
    .locator('main')
    .getByRole('combobox', { name: 'Theme', exact: true })
    .selectOption('dark');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('Changes saved.');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('Updated Person');
  const tab = await context.newPage();
  await tab.goto('/app/settings/profile');
  await expect(tab.getByLabel('Display name', { exact: true })).toHaveValue('Updated Person');
  await Promise.all([page.reload(), tab.reload()]);
  for (const current of [page, tab]) {
    await expect(current.getByLabel('Display name', { exact: true })).toHaveValue('Updated Person');
    const storage = await current.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    expect(storage.local.every((key) => ['relay.theme', 'relay.language'].includes(key))).toBe(
      true,
    );
    expect(storage.session).toEqual([]);
    const values = await current.evaluate(() => [
      ...Object.values(localStorage),
      ...Object.values(sessionStorage),
    ]);
    expect(values.join(' ')).not.toMatch(/eyJ[A-Za-z0-9_-]+\.|[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}/);
  }
  const refresh = (await context.cookies()).find((cookie) => cookie.name === 'relay_refresh');
  expect(refresh?.httpOnly).toBe(true);
  expect(refresh?.path).toBe('/api/v1/auth');
  expect(refresh?.sameSite).toBe('Lax');
  expect(await page.evaluate(() => document.cookie)).not.toContain('relay_refresh');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(tab).toHaveURL(/\/auth\/login$/);
  await tab.reload();
  await expect(tab).toHaveURL(/\/auth\/login$/);
});
test('real session revocation and email password recovery', async ({
  page,
  browser,
  request,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'The main authentication flow also runs on mobile.');
  const email = await createAccount(page, request);
  await login(page, email);
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  try {
    await login(other, email);
    await page.getByRole('link', { name: 'Security', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Active sessions' })).toBeVisible();
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Device session' })
      .getByRole('button', { name: 'Revoke session' })
      .click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await other.reload();
    await expect(other).toHaveURL(/\/auth\/login$/);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/auth\/login$/);
    await english(page);
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Forgot password?' })).toBeVisible();
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Send recovery link' }).click();
    await expect(page.getByRole('status')).toContainText('If an active account exists');
    await page.goto(await mailLink(request, email, 'reset-password'));
    await page.getByLabel('New password', { exact: true }).fill(changedPassword);
    await page.getByLabel('Confirm password', { exact: true }).fill(changedPassword);
    await page.getByRole('button', { name: 'Reset password', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('Completed successfully.');
    expect(new URL(page.url()).hash).toBe('');
    await login(page, email, changedPassword);
  } finally {
    await otherContext.close();
  }
});
