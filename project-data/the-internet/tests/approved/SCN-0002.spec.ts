// Approved test (DEC-042): approved by Yasas on 2026-12-11 after validation runs 2026-12-11T11-58-47-891Z, 2026-12-11T11-59-34-573Z, 2026-12-11T12-00-09-099Z. Do not edit; re-plan instead.
// Scenario: SCN-0002
// Requirements: INT-002 (version 1)
// Plan: plan-20261211T115507Z-d45e2b
// Explorations: exp-20261211T115200Z-4e9b73

import { test, expect } from '@playwright/test';

/** A role credential from the environment; fails clearly when it is not set. */
function credential(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}

test('SCN-0002: Log in with valid standard credentials', async ({ page }) => {
  // Expected (INT-002): After signing in with the account's username and password on /login, the application navigates to /secure and shows the heading Secure Area and the message You logged into a secure area!.
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential('THE_INTERNET_USERNAME', process.env.THE_INTERNET_USERNAME));
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential('THE_INTERNET_PASSWORD', process.env.THE_INTERNET_PASSWORD));
  await page.getByRole('button', { name: ' Login', exact: true }).click();
  await expect(page).toHaveURL('https://the-internet.herokuapp.com/secure');
  await expect(page.getByRole('heading', { name: 'Secure Area', exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp('You\\s+logged\\s+into\\s+a\\s+secure\\s+area!'))).toBeVisible();
});
