// Approved test (DEC-042): approved by Yasas on 2026-12-27 after validation runs 2026-12-27T02-20-08-857Z, 2026-12-27T02-20-16-312Z, 2026-12-27T02-20-22-770Z. Do not edit; re-plan instead.
// Scenario: SCN-0005
// Requirements: SD-001 (version 2), SD-002 (version 2), SD-003 (version 2), SD-004 (version 2), SD-007 (version 2), SD-008 (version 2), SD-009 (version 2), SD-010 (version 2), SD-011 (version 2), SD-012 (version 2), SD-013 (version 2), SD-016 (version 2), SD-017 (version 2), SD-018 (version 2), SD-019 (version 2), SD-020 (version 2), SD-021 (version 2), SD-022 (version 2), SD-025 (version 2)
// Plan: plan-20261227T021538Z-11e24e
// Explorations: exp-20261226T064639Z-588b34, exp-20261226T064639Z-9d97d6, exp-20261226T064639Z-332c79, exp-20261226T064639Z-ed0359, exp-20261226T064639Z-50e05c, exp-20261226T065219Z-62bcf9, exp-20261226T091304Z-3c80a4
// Journey: J01 (main), version 1

import { test, expect, type BrowserContext, type Page, type Request } from '@playwright/test';

// Browser boundary (DEC-049): every page stays on the project's allowed hosts.
const ALLOWED_HOSTS = ['localhost'];
let leftAllowedHosts: string | undefined;
function onAllowedHost(address: string): boolean {
  const url = new URL(address);
  if (url.protocol === 'about:') return true;
  return ALLOWED_HOSTS.includes(url.hostname) && (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost'));
}
function isPageNavigation(request: Request): boolean {
  if (!request.isNavigationRequest()) return false;
  // A pop-up's first request has no frame yet.
  try { return request.frame().parentFrame() === null; } catch { return true; }
}
async function guard(context: BrowserContext): Promise<void> {
  context.on('request', (request) => {
    if (isPageNavigation(request) && !onAllowedHost(request.url())) leftAllowedHosts ??= request.url();
  });
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (!isPageNavigation(request)) return route.fallback();
    if (!onAllowedHost(request.url())) return route.abort('blockedbyclient');
    if (request.method() === 'GET') return route.fallback();
    // Routing does not see redirects, and a 307 or 308 after a form post sends its body again: check the answer first.
    const response = await route.fetch({ maxRedirects: 0 });
    const location = response.headers()['location'];
    const next = location ? new URL(location, request.url()).href : '';
    if (next && !onAllowedHost(next)) {
      leftAllowedHosts ??= next;
      return route.abort('blockedbyclient');
    }
    return route.fulfill({ response });
  });
}
test.beforeEach(() => {
  leftAllowedHosts = undefined;
});
test.afterEach(() => {
  if (leftAllowedHosts) throw new Error(`A page left the allowed hosts: ${leftAllowedHosts}`);
});

const SIGN_IN_PAGES = ['/login'];
/** The sign-in rule of the platform (DEC-049): a path entry resolves on the host of the page; scheme, port and query are ignored. */
function isSignInPage(address: string): boolean {
  const url = new URL(address);
  if (url.protocol === 'about:' || !onAllowedHost(address)) return false;
  const path = (u: URL) => u.pathname.replace(/\/+$/, '');
  return SIGN_IN_PAGES.some((entry) => {
    const page = new URL(entry, url);
    return page.hostname === url.hostname && path(page) === path(url) && (page.hash === '' || page.hash === url.hash);
  });
}

/** A role credential from the environment, typed only on a sign-in page while every page stayed on the allowed hosts. */
function credential(page: Page, name: string, value: string | undefined): string {
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  if (leftAllowedHosts) throw new Error(`Credential ${name} refused on ${page.url()}: a page left the allowed hosts (${leftAllowedHosts})`);
  if (!isSignInPage(page.url())) throw new Error(`Credential ${name} refused: ${page.url()} is not a sign-in page`);
  return value;
}

/** Reads the value to save from the one element whose text matches the pattern; spaces and line breaks around the text are allowed. */
async function readValue(page: Page, name: string, pattern: RegExp): Promise<string> {
  const loose = new RegExp(pattern.source.replace(/^\^/, '^\\s*').replace(/\$$/, '\\s*$'));
  const element = page.getByText(loose);
  await expect(element, `the text that holds the value to save as "${name}"`).toBeVisible();
  const value = loose.exec(await element.innerText())?.[1];
  if (!value) throw new Error(`No value to save as "${name}": the text on the page does not match ${pattern}`);
  return value;
}

/** A saved value or the run marker as part of an expected text: escaped, any whitespace between words. */
function escapeText(text: string): string {
  return text.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
}

test('SCN-0005: J01 main: Submit, approve, accept, book, and verify the request', async ({ browser }) => {
  test.setTimeout(150_000);
  // Expected (SD-001): Sign in to Service Desk
  // Expected (SD-002): My requests
  // Expected (SD-003): Signed in as customer1
  // Expected (SD-004): You have been signed out.
  // Expected (SD-007): Submitted
  // Expected (SD-013): Status: Assigned
  // Expected (SD-007): Status: Accepted
  // Expected (SD-020): Status: Booked
  // Expected (SD-008): Fix kitchen tap
  // Expected (SD-009): Request <number> has been submitted.
  // Expected (SD-010): Request <number>
  // Expected (SD-010): Status: Booked
  // Expected (SD-010): Booked date: 2027-01-15
  // Expected (SD-010): Booked time: 10:00
  // Expected (SD-011): All requests
  // Expected (SD-012): Assigned worker: worker1
  // Expected (SD-013): Request <number> has been approved and assigned to worker1.
  // Expected (SD-016): My jobs
  // Expected (SD-017): You have accepted job <number>.
  // Expected (SD-018): You do not have permission to open this page.
  // Expected (SD-019): Request audit
  // Expected (SD-020): History
  // Expected (SD-021): Notifications
  // Expected (SD-022): New job <number> has been assigned to you.
  // Expected (SD-022): Your request <number> has been approved.
  // Expected (SD-025): Your request <number> has been booked for 2027-01-15 at 10:00.
  // Expected (SD-017): /worker/jobs/<number> shows the heading "Job <number>", the lines "Title: Fix kitchen tap", "Description: The kitchen tap drips all day.", "Preferred date: 2027-01-10" and "Status: Assigned", and the button "Accept job".
  // Expected (SD-021): /notifications lists "Job <number> has been accepted by worker1." with the request number from step 3.
  // Expected (SD-020): The page shows "Request <number> has been booked for 2027-01-15 at 10:00." and the lines "Status: Booked", "Booked date: 2027-01-15" and "Booked time: 10:00"; "Book" is no longer shown.
  // Expected (SD-020): /auditor/requests/<number> shows the heading "Audit of <number>" and the lines "Customer: customer1", "Status: Booked", "Assigned worker: worker1", "Booked date: 2027-01-15" and "Booked time: 10:00"; under the heading "History" the events are, in this order: "customer1 submitted the request.", "admin1 approved the request and assigned it to worker1.", "worker1 accepted the job.", "admin1 booked the visit for 2027-01-15 at 10:00."; no "Approve", "Reject", "Book" or "Accept job" button is shown.
  // Marks the data of this test run; the same for every actor.
  const RUN = 'qa-run-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  const saved = new Map<string, string>();
  const savedValue = (name: string): string => {
    const value = saved.get(name);
    if (value === undefined) throw new Error(`No value was saved as "${name}"`);
    return value;
  };
  // One browser context per actor, opened when the actor first acts and kept until the test ends.
  const contexts = new Map<string, BrowserContext>();
  const pages = new Map<string, Page>();
  const pageOf = async (actor: string): Promise<Page> => {
    const open = pages.get(actor);
    if (open) return open;
    const context = await browser.newContext();
    contexts.set(actor, context);
    await guard(context);
    const page = await context.newPage();
    pages.set(actor, page);
    return page;
  };
  try {
    await test.step('customer1: goto /login', async () => {
      const page = await pageOf('customer1');
      await page.goto('/login');
    });
    await test.step('customer1: expect heading "Sign in to Service Desk" visible', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('heading', { name: 'Sign in to Service Desk', exact: true })).toBeVisible();
    });
    await test.step('customer1: fill textbox "Username"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_CUSTOMER_USERNAME', process.env.SERVICE_DESK_CUSTOMER_USERNAME));
    });
    await test.step('customer1: fill textbox "Password"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_CUSTOMER_PASSWORD', process.env.SERVICE_DESK_CUSTOMER_PASSWORD));
    });
    await test.step('customer1: click button "Sign in"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('customer1: expect heading "My requests" visible', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('heading', { name: 'My requests', exact: true })).toBeVisible();
    });
    await test.step('customer1: expect text "Signed in as customer1"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Signed\\s+in\\s+as\\s+customer1'))).toBeVisible();
    });
    await test.step('customer1: click link "New request"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('link', { name: 'New request', exact: true }).click();
    });
    await test.step('customer1: fill textbox "Title"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Fix kitchen tap ' + RUN);
    });
    await test.step('customer1: fill textbox "Description"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Description', exact: true }).fill('The kitchen tap drips all day.');
    });
    await test.step('customer1: fill textbox "Preferred date"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Preferred date', exact: true }).fill('2027-01-10');
    });
    await test.step('customer1: click button "Submit request"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Submit request', exact: true }).click();
    });
    await test.step('customer1: save number from "Request <number> has been submitted."', async () => {
      const page = await pageOf('customer1');
      saved.set('number', await readValue(page, 'number', new RegExp('^Request\\s+(.+?)\\s+has\\s+been\\s+submitted\\.$')));
    });
    await test.step('customer1: expect text "Request {{saved:number}} has been submitted."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+submitted\\.'))).toBeVisible();
    });
    await test.step('customer1: expect heading "My requests" visible', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('heading', { name: 'My requests', exact: true })).toBeVisible();
    });
    await test.step('customer1: expect text "Fix kitchen tap {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Fix\\s+kitchen\\s+tap\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('customer1: expect text "Submitted" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Submitted'))).toBeVisible();
    });
    await test.step('customer1: click button "Sign out"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('customer1: expect text "You have been signed out."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('You\\s+have\\s+been\\s+signed\\s+out\\.'))).toBeVisible();
    });
    await test.step('admin1: goto /login', async () => {
      const page = await pageOf('admin1');
      await page.goto('/login');
    });
    await test.step('admin1: fill textbox "Username"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_ADMIN_USERNAME', process.env.SERVICE_DESK_ADMIN_USERNAME));
    });
    await test.step('admin1: fill textbox "Password"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_ADMIN_PASSWORD', process.env.SERVICE_DESK_ADMIN_PASSWORD));
    });
    await test.step('admin1: click button "Sign in"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('admin1: expect heading "All requests" visible', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('heading', { name: 'All requests', exact: true })).toBeVisible();
    });
    await test.step('admin1: expect text "Fix kitchen tap {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Fix\\s+kitchen\\s+tap\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('admin1: expect text "customer1" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('customer1'))).toBeVisible();
    });
    await test.step('admin1: expect text "Submitted" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Submitted'))).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('admin1: expect text "Request {{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('admin1: select combobox "Worker"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('combobox', { name: 'Worker', exact: true }).selectOption('worker1');
    });
    await test.step('admin1: click button "Approve"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Approve', exact: true }).click();
    });
    await test.step('admin1: expect text "Request {{saved:number}} has been approved and assigned to worker1."', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+approved\\s+and\\s+assigned\\s+to\\s+worker1\\.'))).toBeVisible();
    });
    await test.step('admin1: expect text "Status: Assigned"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Assigned'))).toBeVisible();
    });
    await test.step('admin1: expect text "Assigned worker: worker1"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Assigned\\s+worker:\\s+worker1'))).toBeVisible();
    });
    await test.step('admin1: click button "Sign out"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('worker1: goto /login', async () => {
      const page = await pageOf('worker1');
      await page.goto('/login');
    });
    await test.step('worker1: fill textbox "Username"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER1_USERNAME', process.env.SERVICE_DESK_WORKER1_USERNAME));
    });
    await test.step('worker1: fill textbox "Password"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER1_PASSWORD', process.env.SERVICE_DESK_WORKER1_PASSWORD));
    });
    await test.step('worker1: click button "Sign in"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('worker1: expect heading "My jobs" visible', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('heading', { name: 'My jobs', exact: true })).toBeVisible();
    });
    await test.step('worker1: expect text "Fix kitchen tap {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Fix\\s+kitchen\\s+tap\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('worker1: expect text "Assigned" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Assigned'))).toBeVisible();
    });
    await test.step('worker1: goto /notifications', async () => {
      const page = await pageOf('worker1');
      await page.goto('/notifications');
    });
    await test.step('worker1: expect heading "Notifications" visible', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}"', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('New\\s+job\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+assigned\\s+to\\s+you\\.'))).toBeVisible();
    });
    await test.step('worker1: goto /worker/jobs', async () => {
      const page = await pageOf('worker1');
      await page.goto('/worker/jobs');
    });
    await test.step('worker1: goto /worker/jobs/{{saved:number}}', async () => {
      const page = await pageOf('worker1');
      await page.goto('/worker/jobs/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('worker1: expect button "Accept job" visible', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('button', { name: 'Accept job', exact: true })).toBeVisible();
    });
    await test.step('worker1: click button "Accept job"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('button', { name: 'Accept job', exact: true }).click();
    });
    await test.step('worker1: expect text "You have accepted job {{saved:number}}."', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByText(new RegExp('You\\s+have\\s+accepted\\s+job\\s+' + escapeText(savedValue('number')) + '\\.'))).toBeVisible();
    });
    await test.step('worker1: expect text "Status: Accepted"', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByText(new RegExp('Status:\\s+Accepted'))).toBeVisible();
    });
    await test.step('worker1: click button "Sign out"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('admin1: goto /login', async () => {
      const page = await pageOf('admin1');
      await page.goto('/login');
    });
    await test.step('admin1: fill textbox "Username"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_ADMIN_USERNAME', process.env.SERVICE_DESK_ADMIN_USERNAME));
    });
    await test.step('admin1: fill textbox "Password"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_ADMIN_PASSWORD', process.env.SERVICE_DESK_ADMIN_PASSWORD));
    });
    await test.step('admin1: click button "Sign in"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('admin1: expect text "Accepted" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Accepted'))).toBeVisible();
    });
    await test.step('admin1: goto /notifications', async () => {
      const page = await pageOf('admin1');
      await page.goto('/notifications');
    });
    await test.step('admin1: expect heading "Notifications" visible', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('admin1: expect text "Job {{saved:number}} has been accepted by worker1." in listitem containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Job\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+accepted\\s+by\\s+worker1\\.'))).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests');
    });
    await test.step('admin1: expect text "Accepted" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Accepted'))).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('admin1: expect text "Status: Accepted"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Accepted'))).toBeVisible();
    });
    await test.step('admin1: expect text "Assigned worker: worker1"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Assigned\\s+worker:\\s+worker1'))).toBeVisible();
    });
    await test.step('admin1: fill textbox "Booking date"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Booking date', exact: true }).fill('2027-01-15');
    });
    await test.step('admin1: fill textbox "Booking time"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Booking time', exact: true }).fill('10:00');
    });
    await test.step('admin1: click button "Book"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Book', exact: true }).click();
    });
    await test.step('admin1: expect text "Request {{saved:number}} has been booked for 2027-01-15 at 10:00."', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+booked\\s+for\\s+2027-01-15\\s+at\\s+10:00\\.'))).toBeVisible();
    });
    await test.step('admin1: expect text "Status: Booked"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Booked'))).toBeVisible();
    });
    await test.step('admin1: expect text "Booked date: 2027-01-15"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Booked\\s+date:\\s+2027-01-15'))).toBeVisible();
    });
    await test.step('admin1: expect text "Booked time: 10:00"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Booked\\s+time:\\s+10:00'))).toBeVisible();
    });
    await test.step('admin1: click button "Sign out"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('customer1: goto /login', async () => {
      const page = await pageOf('customer1');
      await page.goto('/login');
    });
    await test.step('customer1: fill textbox "Username"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_CUSTOMER_USERNAME', process.env.SERVICE_DESK_CUSTOMER_USERNAME));
    });
    await test.step('customer1: fill textbox "Password"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_CUSTOMER_PASSWORD', process.env.SERVICE_DESK_CUSTOMER_PASSWORD));
    });
    await test.step('customer1: click button "Sign in"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('customer1: expect text "Booked" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Booked'))).toBeVisible();
    });
    await test.step('customer1: goto /notifications', async () => {
      const page = await pageOf('customer1');
      await page.goto('/notifications');
    });
    await test.step('customer1: expect heading "Notifications" visible', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('customer1: expect listitem containing "{{saved:number}}" order "Your request {{saved:number}} has been booked for 2027-01-15 at 10:00.", "Your request {{saved:number}} has been approved."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toContainText([new RegExp('Your\\s+request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+booked\\s+for\\s+2027-01-15\\s+at\\s+10:00\\.'), new RegExp('Your\\s+request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+approved\\.')], { useInnerText: true });
    });
    await test.step('customer1: goto /customer/requests', async () => {
      const page = await pageOf('customer1');
      await page.goto('/customer/requests');
    });
    await test.step('customer1: expect text "Booked" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Booked'))).toBeVisible();
    });
    await test.step('customer1: goto /customer/requests/{{saved:number}}', async () => {
      const page = await pageOf('customer1');
      await page.goto('/customer/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('customer1: expect text "Request {{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('customer1: expect text "Status: Booked"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Status:\\s+Booked'))).toBeVisible();
    });
    await test.step('customer1: expect text "Booked date: 2027-01-15"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Booked\\s+date:\\s+2027-01-15'))).toBeVisible();
    });
    await test.step('customer1: expect text "Booked time: 10:00"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Booked\\s+time:\\s+10:00'))).toBeVisible();
    });
    await test.step('customer1: click button "Sign out"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('worker2: goto /login', async () => {
      const page = await pageOf('worker2');
      await page.goto('/login');
    });
    await test.step('worker2: fill textbox "Username"', async () => {
      const page = await pageOf('worker2');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER2_USERNAME', process.env.SERVICE_DESK_WORKER2_USERNAME));
    });
    await test.step('worker2: fill textbox "Password"', async () => {
      const page = await pageOf('worker2');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER2_PASSWORD', process.env.SERVICE_DESK_WORKER2_PASSWORD));
    });
    await test.step('worker2: click button "Sign in"', async () => {
      const page = await pageOf('worker2');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('worker2: expect heading "My jobs" visible', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByRole('heading', { name: 'My jobs', exact: true })).toBeVisible();
    });
    await test.step('worker2: goto /worker/jobs/{{saved:number}}', async () => {
      const page = await pageOf('worker2');
      await page.goto('/worker/jobs/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('worker2: expect text "You do not have permission to open this page."', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByText(new RegExp('You\\s+do\\s+not\\s+have\\s+permission\\s+to\\s+open\\s+this\\s+page\\.'))).toBeVisible();
    });
    await test.step('worker2: goto /notifications', async () => {
      const page = await pageOf('worker2');
      await page.goto('/notifications');
    });
    await test.step('worker2: expect heading "Notifications" visible', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('worker2: expect listitem containing "{{saved:number}}" hidden', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toHaveCount(0);
    });
    await test.step('worker2: click button "Sign out"', async () => {
      const page = await pageOf('worker2');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('auditor1: goto /login', async () => {
      const page = await pageOf('auditor1');
      await page.goto('/login');
    });
    await test.step('auditor1: fill textbox "Username"', async () => {
      const page = await pageOf('auditor1');
      await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_AUDITOR_USERNAME', process.env.SERVICE_DESK_AUDITOR_USERNAME));
    });
    await test.step('auditor1: fill textbox "Password"', async () => {
      const page = await pageOf('auditor1');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_AUDITOR_PASSWORD', process.env.SERVICE_DESK_AUDITOR_PASSWORD));
    });
    await test.step('auditor1: click button "Sign in"', async () => {
      const page = await pageOf('auditor1');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    });
    await test.step('auditor1: expect heading "Request audit" visible', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('heading', { name: 'Request audit', exact: true })).toBeVisible();
    });
    await test.step('auditor1: expect text "Fix kitchen tap {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Fix\\s+kitchen\\s+tap\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('auditor1: expect text "customer1" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('customer1'))).toBeVisible();
    });
    await test.step('auditor1: expect text "Booked" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Booked'))).toBeVisible();
    });
    await test.step('auditor1: goto /auditor/requests/{{saved:number}}', async () => {
      const page = await pageOf('auditor1');
      await page.goto('/auditor/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('auditor1: expect text "Audit of {{saved:number}}"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByText(new RegExp('Audit\\s+of\\s+' + escapeText(savedValue('number')) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('auditor1: expect heading "History" visible', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeVisible();
    });
    await test.step('auditor1: click button "Sign out"', async () => {
      const page = await pageOf('auditor1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
  } finally {
    await Promise.allSettled([...contexts.values()].map((context) => context.close()));
  }
});
