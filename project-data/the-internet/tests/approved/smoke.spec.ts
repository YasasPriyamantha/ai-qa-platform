/**
 * The Internet Smoke Test
 *
 * Verifies that the login page loads and shows its heading. Needs no credentials.
 */

import { test, expect } from '@playwright/test';

test.describe('The Internet Login Page', () => {
  test('shows the Login Page heading', async ({ page }) => {
    // baseURL comes from the project config
    await page.goto('/login');

    await expect(page.getByRole('heading', { name: 'Login Page', exact: true })).toBeVisible();
  });
});
