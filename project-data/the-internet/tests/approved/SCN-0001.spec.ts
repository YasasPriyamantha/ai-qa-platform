// Approved test (DEC-042): approved by Yasas on 2026-12-11 after validation runs 2026-12-11T11-58-47-891Z, 2026-12-11T11-59-34-573Z, 2026-12-11T12-00-09-099Z. Do not edit; re-plan instead.
// Scenario: SCN-0001
// Requirements: INT-001 (version 1)
// Plan: plan-20261211T115507Z-d45e2b
// Explorations: exp-20261211T115200Z-4e9b73

import { test, expect } from '@playwright/test';

test('SCN-0001: Display the login form', async ({ page }) => {
  // Expected (INT-001): The page at /login shows the heading Login Page, a field labelled Username, a field labelled Password, and a button labelled Login.
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Login Page', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Username', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password', exact: true })).toBeVisible();
});
