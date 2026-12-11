// Approved test (DEC-042): approved by Yasas on 2026-12-11 after validation runs 2026-12-11T11-58-47-891Z, 2026-12-11T11-59-34-573Z, 2026-12-11T12-00-09-099Z. Do not edit; re-plan instead.
// Scenario: SCN-0004
// Requirements: INT-002 (version 1)
// Plan: plan-20261211T115507Z-d45e2b
// Explorations: exp-20261211T115200Z-4e9b73

import { test, expect } from '@playwright/test';

test('SCN-0004: Reject an unknown username', async ({ page }) => {
  // Expected (INT-002): Unknown username: signing in with the username unknown-user and the password wrong-password is prevented, the page remains at /login, and the message Your username is invalid! is shown.
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill('unknown-user');
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: ' Login', exact: true }).click();
  await expect(page).toHaveURL('https://the-internet.herokuapp.com/login');
  await expect(page.getByText(new RegExp('Your\\s+username\\s+is\\s+invalid!'))).toBeVisible();
});
