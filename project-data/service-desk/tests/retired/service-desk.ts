// Hand-written for the Phase 9 demo milestone (2026-12-22). Not AI-generated; to be replaced by generated tests in Phase 9 step 4.
//
// Shared helpers for the Service Desk multi-actor tests. Each actor works in a browser context of its own.
// The tests run in parallel against the same accounts and the app keeps its data, so they never check unread
// counts, empty lists or whole lists: only the rows and items that hold their own request number.

import { expect, type Browser, type Page } from '@playwright/test';

export type Account = 'customer1' | 'admin1' | 'worker1' | 'worker2' | 'auditor1';

/** A role credential from the environment; fails clearly when it is not set. */
function credential(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}

/** Read only when the account signs in, so a missing variable fails that actor's step. */
const CREDENTIALS: Record<Account, () => { username: string; password: string }> = {
  customer1: () => ({
    username: credential('SERVICE_DESK_CUSTOMER_USERNAME', process.env.SERVICE_DESK_CUSTOMER_USERNAME),
    password: credential('SERVICE_DESK_CUSTOMER_PASSWORD', process.env.SERVICE_DESK_CUSTOMER_PASSWORD),
  }),
  admin1: () => ({
    username: credential('SERVICE_DESK_ADMIN_USERNAME', process.env.SERVICE_DESK_ADMIN_USERNAME),
    password: credential('SERVICE_DESK_ADMIN_PASSWORD', process.env.SERVICE_DESK_ADMIN_PASSWORD),
  }),
  worker1: () => ({
    username: credential('SERVICE_DESK_WORKER1_USERNAME', process.env.SERVICE_DESK_WORKER1_USERNAME),
    password: credential('SERVICE_DESK_WORKER1_PASSWORD', process.env.SERVICE_DESK_WORKER1_PASSWORD),
  }),
  worker2: () => ({
    username: credential('SERVICE_DESK_WORKER2_USERNAME', process.env.SERVICE_DESK_WORKER2_USERNAME),
    password: credential('SERVICE_DESK_WORKER2_PASSWORD', process.env.SERVICE_DESK_WORKER2_PASSWORD),
  }),
  auditor1: () => ({
    username: credential('SERVICE_DESK_AUDITOR_USERNAME', process.env.SERVICE_DESK_AUDITOR_USERNAME),
    password: credential('SERVICE_DESK_AUDITOR_PASSWORD', process.env.SERVICE_DESK_AUDITOR_PASSWORD),
  }),
};

const HOME: Record<Account, { path: string; heading: string }> = {
  customer1: { path: '/customer/requests', heading: 'My requests' },
  admin1: { path: '/admin/requests', heading: 'All requests' },
  worker1: { path: '/worker/jobs', heading: 'My jobs' },
  worker2: { path: '/worker/jobs', heading: 'My jobs' },
  auditor1: { path: '/auditor/requests', heading: 'Request audit' },
};

export const heading = (page: Page, text: string) => page.getByRole('heading', { level: 1, name: text, exact: true });
export const exactText = (page: Page, text: string) => page.getByText(text, { exact: true });

/**
 * Signs `account` in, in a new browser context of its own, runs `body` on its page and closes the context.
 * The context is never shared with another actor.
 */
export async function asActor(browser: Browser, account: Account, body: (page: Page) => Promise<void>): Promise<void> {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    const { username, password } = CREDENTIALS[account]();
    await page.goto('/login');
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(HOME[account].path);
    await expect(heading(page, HOME[account].heading)).toBeVisible();
    await expect(exactText(page, `Signed in as ${account}`)).toBeVisible();
    await body(page);
  } finally {
    await ctx.close();
  }
}

/** The table rows whose Number link is exactly `number` (so REQ-0001 never matches REQ-00010). */
export const rowFor = (page: Page, number: string) =>
  page.getByRole('row').filter({ has: page.getByRole('link', { name: number, exact: true }) });

/** customer1, on the home page: submits a request and returns its number from the confirmation. */
export async function submitRequest(page: Page, request: { title: string; description: string; preferredDate: string }): Promise<string> {
  await page.getByRole('link', { name: 'New request', exact: true }).click();
  await expect(heading(page, 'New request')).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill(request.title);
  await page.getByLabel('Description', { exact: true }).fill(request.description);
  await page.getByLabel('Preferred date', { exact: true }).fill(request.preferredDate);
  await page.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(page).toHaveURL('/customer/requests');
  const confirmation = page.getByText(/^Request REQ-\d{4,} has been submitted\.$/);
  await expect(confirmation).toBeVisible();
  const number = /REQ-\d{4,}/.exec((await confirmation.textContent()) ?? '')?.[0];
  if (!number) throw new Error('No request number in the confirmation');
  await expect(rowFor(page, number).getByRole('cell')).toHaveText([number, request.title, 'Submitted']);
  return number;
}

/** Opens /notifications and expects one item with exactly `text`. */
export async function expectNotification(page: Page, text: string): Promise<void> {
  await page.goto('/notifications');
  await expect(heading(page, 'Notifications')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: text })).toHaveText([text]);
}

/** Opens `path` and expects the Access denied page with HTTP status 403. */
export async function expectAccessDenied(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status(), `HTTP status of ${path}`).toBe(403);
  await expect(heading(page, 'Access denied')).toBeVisible();
  await expect(exactText(page, 'You do not have permission to open this page.')).toBeVisible();
}
