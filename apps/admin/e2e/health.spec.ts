import { expect, test } from '@playwright/test';

test('displays login screen and backend health as OK', async ({ page }) => {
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

  await expect(page.getByRole('heading', { name: 'Pariseva Admin' })).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByTestId('health-status')).toHaveText('OK');
});

test('signs in as super_admin and displays role-based navigation and health pill', async ({
  page,
}) => {
  const adminUserId = '11111111-1111-4111-8111-111111111111';
  const nowIso = new Date().toISOString();

  await page.route('**/v1/health', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        service: 'pariseva-api',
        version: '0.1.0',
        timestamp: nowIso,
        database: 'connected',
      }),
    });
  });

  await page.route('**/v1/admin/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'test-access-token',
        refreshToken: 'test-refresh-token',
        user: {
          id: adminUserId,
          phone: null,
          email: 'super@pariseva.in',
          primaryRole: 'admin',
          status: 'active',
          preferredLanguage: 'en',
          createdAt: nowIso,
        },
        adminRoles: ['super_admin'],
      }),
    });
  });

  await page.route('**/v1/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          id: adminUserId,
          phone: null,
          email: 'super@pariseva.in',
          primaryRole: 'admin',
          status: 'active',
          preferredLanguage: 'en',
          createdAt: nowIso,
        },
        adminRoles: ['super_admin'],
      }),
    });
  });

  await page.goto('/');
  await page.getByLabel('Email').fill('super@pariseva.in');
  await page.getByLabel('Password').fill('SuperSecret123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByTestId('topbar-user')).toContainText('super@pariseva.in');
  await expect(page.getByTestId('health-status')).toHaveText('OK');
  await expect(page.getByRole('button', { name: 'Admin Users', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Audit Logs', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
});
