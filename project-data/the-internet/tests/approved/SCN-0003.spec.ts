// Approved test (DEC-042): approved by Yasas on 2026-12-11 after validation runs 2026-12-11T11-58-47-891Z, 2026-12-11T11-59-34-573Z, 2026-12-11T12-00-09-099Z. Do not edit; re-plan instead.
// Scenario: SCN-0003
// Requirements: INT-002 (version 1)
// Plan: plan-20261211T115507Z-d45e2b
// Explorations: exp-20261211T115200Z-4e9b73

import { test, expect } from '@playwright/test';

/** A role credential from the environment; fails clearly when it is not set. */
function credential(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}

test('SCN-0003: Reject a valid username with a wrong password', async ({ page }) => {
  // Expected (INT-002): Wrong password: signing in with the account's username and the password wrong-password is prevented, the page remains at /login, and the message Your password is invalid! is shown.
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential('THE_INTERNET_USERNAME', process.env.THE_INTERNET_USERNAME));
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: ' Login', exact: true }).click();
  await expect(page).toHaveURL('https://the-internet.herokuapp.com/login');
  await expect(page.getByText(new RegExp('Your\\s+password\\s+is\\s+invalid!'))).toBeVisible();
});
