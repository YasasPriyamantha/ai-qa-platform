// Hand-written for the Phase 9 demo milestone (2026-12-22). Not AI-generated; to be replaced by generated tests in Phase 9 step 4.
//
// Access rules (SD-005, SD-018, SD-019, SD-020): each actor in a browser context of its own.

import { test, expect } from '@playwright/test';
import { asActor, exactText, expectAccessDenied, heading, submitRequest } from './service-desk.js';

const request = { title: 'Check boiler pressure', description: 'The boiler pressure drops every night.', preferredDate: '2027-03-01' };

test('Access: customer1 is denied the admin area', async ({ browser }) => {
  await test.step('customer1: open /admin/requests', () =>
    asActor(browser, 'customer1', async (page) => {
      await expectAccessDenied(page, '/admin/requests');
    }));
});

test('Access: worker2 is denied a job assigned to worker1', async ({ browser }) => {
  let number = '';

  await test.step('customer1: submit a request', () =>
    asActor(browser, 'customer1', async (page) => {
      number = await submitRequest(page, request);
    }));

  await test.step(`admin1: approve ${number} and assign worker1`, () =>
    asActor(browser, 'admin1', async (page) => {
      await page.goto(`/admin/requests/${number}`);
      await page.getByLabel('Worker', { exact: true }).selectOption({ label: 'worker1' });
      await page.getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(exactText(page, 'Assigned worker: worker1')).toBeVisible();
    }));

  await test.step(`worker2: open job ${number}`, () =>
    asActor(browser, 'worker2', async (page) => {
      await expectAccessDenied(page, `/worker/jobs/${number}`);
    }));
});

test('Access: auditor1 sees a request without action buttons', async ({ browser }) => {
  let number = '';

  await test.step('customer1: submit a request', () =>
    asActor(browser, 'customer1', async (page) => {
      number = await submitRequest(page, request);
    }));

  // While the request is Submitted, the admin page shows Approve and Reject; the auditor page shows none.
  await test.step(`auditor1: open ${number}`, () =>
    asActor(browser, 'auditor1', async (page) => {
      await page.goto(`/auditor/requests/${number}`);
      await expect(heading(page, `Audit of ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Submitted')).toBeVisible();
      await expect(page.getByRole('button')).toHaveText(['Sign out']);
    }));
});
