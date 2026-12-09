import { expect, test } from '@playwright/test';

test.describe('Levup Milestone 1 Foundation', () => {
  test('loads in dark theme by default, redirects unauthenticated users, and persists theme toggle', async ({
    page,
  }) => {
    await page.goto('/app');

    // Unauthenticated users should be redirected to /login
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();

    // Default theme must be dark
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'dark');

    // Toggle to light theme and verify persistence across reload
    await page.getByRole('button', { name: /switch to light theme/i }).click();
    await expect(html).toHaveAttribute('data-theme', 'light');

    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });
});
