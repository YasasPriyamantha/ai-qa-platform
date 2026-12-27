// Hand-written for the Phase 9 demo milestone (2026-12-22). Not AI-generated; to be replaced by generated tests in Phase 9 step 4.
//
// Journey J01 (docs/journeys.md): approved and booked. Requirements SD-009 to SD-025 as named in each step.

import { test, expect } from '@playwright/test';
import { asActor, exactText, expectAccessDenied, expectNotification, heading, rowFor, submitRequest } from './service-desk.js';

const request = { title: 'Fix kitchen tap', description: 'The kitchen tap drips all day.', preferredDate: '2027-01-10' };
const booking = { date: '2027-01-15', time: '10:00' };

test('J01: approved and booked', async ({ browser }) => {
  test.setTimeout(60_000);
  let number = '';

  await test.step('customer1: submit a request', () =>
    asActor(browser, 'customer1', async (page) => {
      number = await submitRequest(page, request);
    }));

  // SD-012, SD-013
  await test.step(`admin1: approve ${number} and assign worker1`, () =>
    asActor(browser, 'admin1', async (page) => {
      await rowFor(page, number).getByRole('link', { name: number, exact: true }).click();
      await expect(heading(page, `Request ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Submitted')).toBeVisible();
      await page.getByLabel('Worker', { exact: true }).selectOption({ label: 'worker1' });
      await page.getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(page).toHaveURL(`/admin/requests/${number}`);
      await expect(exactText(page, `Request ${number} has been approved and assigned to worker1.`)).toBeVisible();
      await expect(exactText(page, 'Status: Assigned')).toBeVisible();
      await expect(exactText(page, 'Assigned worker: worker1')).toBeVisible();
    }));

  // SD-022
  await test.step(`worker1: see the new-job notification for ${number}`, () =>
    asActor(browser, 'worker1', async (page) => {
      await expectNotification(page, `New job ${number} has been assigned to you.`);
    }));

  // SD-016, SD-017
  await test.step(`worker1: see and accept job ${number}`, () =>
    asActor(browser, 'worker1', async (page) => {
      await expect(rowFor(page, number).getByRole('cell')).toHaveText([number, request.title, 'Assigned']);
      await rowFor(page, number).getByRole('link', { name: number, exact: true }).click();
      await expect(heading(page, `Job ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Assigned')).toBeVisible();
      await page.getByRole('button', { name: 'Accept job', exact: true }).click();
      await expect(page).toHaveURL(`/worker/jobs/${number}`);
      await expect(exactText(page, `You have accepted job ${number}.`)).toBeVisible();
      await expect(exactText(page, 'Status: Accepted')).toBeVisible();
    }));

  // SD-024
  await test.step(`admin1: see the acceptance notification for ${number}`, () =>
    asActor(browser, 'admin1', async (page) => {
      await expectNotification(page, `Job ${number} has been accepted by worker1.`);
    }));

  // SD-015
  await test.step(`admin1: book ${number}`, () =>
    asActor(browser, 'admin1', async (page) => {
      await page.goto(`/admin/requests/${number}`);
      await expect(exactText(page, 'Status: Accepted')).toBeVisible();
      await page.getByLabel('Booking date', { exact: true }).fill(booking.date);
      await page.getByLabel('Booking time', { exact: true }).fill(booking.time);
      await page.getByRole('button', { name: 'Book', exact: true }).click();
      await expect(page).toHaveURL(`/admin/requests/${number}`);
      await expect(exactText(page, `Request ${number} has been booked for 2027-01-15 at 10:00.`)).toBeVisible();
      await expect(exactText(page, 'Status: Booked')).toBeVisible();
    }));

  // SD-025
  await test.step(`customer1: see the booking notification for ${number}`, () =>
    asActor(browser, 'customer1', async (page) => {
      await expectNotification(page, `Your request ${number} has been booked for 2027-01-15 at 10:00.`);
    }));

  // SD-010
  await test.step(`customer1: see the booked date and time of ${number}`, () =>
    asActor(browser, 'customer1', async (page) => {
      await rowFor(page, number).getByRole('link', { name: number, exact: true }).click();
      await expect(heading(page, `Request ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Booked')).toBeVisible();
      await expect(exactText(page, 'Booked date: 2027-01-15')).toBeVisible();
      await expect(exactText(page, 'Booked time: 10:00')).toBeVisible();
    }));

  // SD-016, SD-018
  await test.step(`worker2: not see or open job ${number}`, () =>
    asActor(browser, 'worker2', async (page) => {
      await expect(rowFor(page, number)).toHaveCount(0);
      await expectAccessDenied(page, `/worker/jobs/${number}`);
    }));

  // SD-020
  await test.step(`auditor1: see the full history of ${number}`, () =>
    asActor(browser, 'auditor1', async (page) => {
      await page.goto(`/auditor/requests/${number}`);
      await expect(heading(page, `Audit of ${number}`)).toBeVisible();
      await expect(exactText(page, 'Status: Booked')).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveText([
        'customer1 submitted the request.',
        'admin1 approved the request and assigned it to worker1.',
        'worker1 accepted the job.',
        'admin1 booked the visit for 2027-01-15 at 10:00.',
      ]);
    }));
});
