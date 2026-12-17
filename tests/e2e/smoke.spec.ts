import { expect, test } from '@playwright/test';
test('shell supports localization, themes, routing and mobile width', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Будьте ближе. Продолжайте общение.',
  );
  await page.getByLabel('Язык').selectOption('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Stay close. Keep the conversation going.',
  );
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.locator('html')).toHaveClass('dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Stay close. Keep the conversation going.',
  );
  await expect(page.getByLabel('Theme')).toHaveValue('dark');
  await expect(page.locator('html')).toHaveClass('dark');
  await page.goto('/not-a-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await page.getByRole('link', { name: 'Back to home' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test('corrupt preferences fall back safely and Russian/light/system survive reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('relay.language', '{invalid}');
    localStorage.setItem('relay.theme', 'unsupported');
  });
  await page.reload();
  await expect(page.getByLabel('Язык')).toHaveValue('ru');
  await expect(page.getByLabel('Тема')).toHaveValue('system');
  await page.getByLabel('Тема').selectOption('light');
  await page.getByLabel('Язык').selectOption('en');
  await page.getByLabel('Language').selectOption('ru');
  await page.reload();
  await expect(page.getByLabel('Язык')).toHaveValue('ru');
  await expect(page.getByLabel('Тема')).toHaveValue('light');
  await expect(page.locator('html')).not.toHaveClass('dark');
  await page.getByLabel('Тема').selectOption('system');
  await page.reload();
  await expect(page.getByLabel('Тема')).toHaveValue('system');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass('dark');
});
