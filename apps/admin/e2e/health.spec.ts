import { expect, test } from '@playwright/test';

test('displays backend health as OK', async ({ page }) => {
  await page.route('**/v1/health', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        service: 'pariseva-api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        database: 'connected',
      }),
    });
  });

  await page.goto('/');
  await expect(page.getByTestId('health-status')).toHaveText('OK');
});
