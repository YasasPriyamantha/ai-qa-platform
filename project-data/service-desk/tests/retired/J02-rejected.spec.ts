// Hand-written for the Phase 9 demo milestone (2026-12-22). Not AI-generated; to be replaced by generated tests in Phase 9 step 4.
//
// Journey J02 (docs/journeys.md): rejected. Requirements as named in each step.

import { test, expect } from '@playwright/test';
import { asActor, exactText, expectAccessDenied, expectNotification, heading, rowFor, submitRequest } from './service-desk.js';

const request = { title: 'Repair garden fence', description: 'Two fence panels are broken.', preferredDate: '2027-02-01' };
const reason = 'We do not cover your area.';

test('J02: rejected', async ({ browser }) => {
  let number = '';

  await test.step('customer1: submit a request', () =>
    asActor(browser, 'customer1', async (page) => {
      number = await submitRequest(page, request);
    }));

  // SD-012, SD-014
  await test.step(`admin1: reject ${number} with a reason`, () =>
    asActor(browser, 'admin1', async (page) => {
      await rowFor(page, number).getByRole('link', { name: number, exact: true }).click();
      await expect(heading(page, `Request ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Submitted')).toBeVisible();
      await page.getByLabel('Reason', { exact: true }).fill(reason);
      await page.getByRole('button', { name: 'Reject', exact: true }).click();
      await expect(page).toHaveURL(`/admin/requests/${number}`);
      await expect(exactText(page, `Request ${number} has been rejected.`)).toBeVisible();
      await expect(exactText(page, 'Status: Rejected')).toBeVisible();
    }));

  // SD-023
  await test.step(`customer1: see the rejection notification for ${number}`, () =>
    asActor(browser, 'customer1', async (page) => {
      await expectNotification(page, `Your request ${number} has been rejected. Reason: We do not cover your area.`);
    }));

  // SD-008, SD-010
  await test.step(`customer1: see the status Rejected of ${number}`, () =>
    asActor(browser, 'customer1', async (page) => {
      await expect(rowFor(page, number).getByRole('cell')).toHaveText([number, request.title, 'Rejected']);
      await rowFor(page, number).getByRole('link', { name: number, exact: true }).click();
      await expect(heading(page, `Request ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Rejected')).toBeVisible();
    }));

  // SD-016, SD-018
  await test.step(`worker1: not see or open ${number}`, () =>
    asActor(browser, 'worker1', async (page) => {
      await expect(rowFor(page, number)).toHaveCount(0);
      await expectAccessDenied(page, `/worker/jobs/${number}`);
    }));
});
