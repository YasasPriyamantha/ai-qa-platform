// Approved test (DEC-042): approved by Yasas on 2026-12-27 after validation runs 2026-12-27T13-59-54-141Z, 2026-12-27T14-00-00-105Z, 2026-12-27T14-00-06-068Z. Do not edit; re-plan instead.
// Scenario: SCN-0010
// Requirements: SD-002 (version 2), SD-003 (version 2), SD-004 (version 2), SD-007 (version 2), SD-008 (version 2), SD-011 (version 2), SD-012 (version 2), SD-014 (version 2), SD-016 (version 2), SD-018 (version 2), SD-019 (version 2), SD-020 (version 2), SD-021 (version 2)
// Plan: plan-20261227T134629Z-b1d581
// Explorations: exp-20261227T023338Z-b71a6d, exp-20261227T023338Z-42b506, exp-20261227T023338Z-a6470a, exp-20261227T023338Z-cf95db, exp-20261227T023338Z-ef17f9
// Journey: J02 (main), version 1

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

test('SCN-0010: J02 main — Reject a request and verify its visibility, notification, and history', async ({ browser }) => {
  test.setTimeout(210_000);
  // Expected (SD-002): /customer/requests
  // Expected (SD-003): Signed in as customer1
  // Expected (SD-004): You have been signed out.
  // Expected (SD-007): Status: Rejected
  // Expected (SD-008): My requests
  // Expected (SD-011): All requests
  // Expected (SD-012): Customer: customer1
  // Expected (SD-014): Enter a reason for rejecting the request.
  // Expected (SD-016): My jobs
  // Expected (SD-018): You do not have permission to open this page.
  // Expected (SD-019): Request audit
  // Expected (SD-020): admin1 rejected the request. Reason: We do not cover your area.
  // Expected (SD-021): Notifications
  // Expected (SD-007): /customer/requests shows "Request <number> has been submitted."; the table has a row with that request number, "Repair garden fence" and "Submitted".
  // Expected (SD-004): /login shows "You have been signed out."
  // Expected (SD-002): /admin/requests/<number> shows the heading "Request <number>" and the lines "Title: Repair garden fence", "Customer: customer1" and "Status: Submitted", the field "Reason" and the button "Reject".
  // Expected (SD-007): The page shows "Request <number> has been rejected." and the line "Status: Rejected"; "Approve" and "Reject" are no longer shown.
  // Expected (SD-021): /notifications lists "Your request <number> has been rejected. Reason: We do not cover your area." with the request number from step 2, exactly once (the failed attempt in step 5 created none).
  // Expected (SD-018): HTTP status 403 with "Access denied" and "You do not have permission to open this page."
  // Expected (SD-002): /auditor/requests/<number> shows the heading "Audit of <number>" and the line "Status: Rejected"; under "History" the events are, in this order: "customer1 submitted the request.", "admin1 rejected the request. Reason: We do not cover your area."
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
    await test.step('customer1: expect url "/customer/requests"', async () => {
      const page = await pageOf('customer1');
      await expect(page).toHaveURL((url: URL) => url.pathname.replace(/\/+$/, '') === '/customer/requests');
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
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Repair garden fence ' + RUN);
    });
    await test.step('customer1: fill textbox "Description"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Two fence panels are broken.');
    });
    await test.step('customer1: fill textbox "Preferred date"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Preferred date', exact: true }).fill('2027-02-01');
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
    await test.step('customer1: expect text "Repair garden fence {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Repair\\s+garden\\s+fence\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('customer1: expect text "Submitted" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Submitted'))).toBeVisible();
    });
    await test.step('customer1: click button "Sign out"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('customer1: expect url "/login"', async () => {
      const page = await pageOf('customer1');
      await expect(page).toHaveURL((url: URL) => url.pathname.replace(/\/+$/, '') === '/login');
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
    await test.step('admin1: expect url "/admin/requests"', async () => {
      const page = await pageOf('admin1');
      await expect(page).toHaveURL((url: URL) => url.pathname.replace(/\/+$/, '') === '/admin/requests');
    });
    await test.step('admin1: expect heading "All requests" visible', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('heading', { name: 'All requests', exact: true })).toBeVisible();
    });
    await test.step('admin1: expect text "Repair garden fence {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Repair\\s+garden\\s+fence\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('admin1: expect text "Title: Repair garden fence {{run}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Title:\\s+Repair\\s+garden\\s+fence\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('admin1: expect text "Customer: customer1"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Customer:\\s+customer1'))).toBeVisible();
    });
    await test.step('admin1: expect text "Status: Submitted"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Submitted'))).toBeVisible();
    });
    await test.step('admin1: expect textbox "Reason" visible', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('textbox', { name: 'Reason', exact: true })).toBeVisible();
    });
    await test.step('admin1: expect button "Reject" visible', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('button', { name: 'Reject', exact: true })).toBeVisible();
    });
    await test.step('admin1: click button "Reject"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Reject', exact: true }).click();
    });
    await test.step('admin1: expect text "Enter a reason for rejecting the request."', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Enter\\s+a\\s+reason\\s+for\\s+rejecting\\s+the\\s+request\\.'))).toBeVisible();
    });
    await test.step('admin1: expect text "Status: Submitted"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Submitted'))).toBeVisible();
    });
    await test.step('admin1: fill textbox "Reason"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('textbox', { name: 'Reason', exact: true }).fill('We do not cover your area.');
    });
    await test.step('admin1: click button "Reject"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Reject', exact: true }).click();
    });
    await test.step('admin1: expect text "Request {{saved:number}} has been rejected."', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+rejected\\.'))).toBeVisible();
    });
    await test.step('admin1: expect text "Status: Rejected"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('Status:\\s+Rejected'))).toBeVisible();
    });
    await test.step('admin1: expect button "Reject" hidden', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('button', { name: 'Reject', exact: true })).toBeHidden();
    });
    await test.step('admin1: expect button "Approve" hidden', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeHidden();
    });
    await test.step('admin1: click button "Sign out"', async () => {
      const page = await pageOf('admin1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('admin1: expect url "/login"', async () => {
      const page = await pageOf('admin1');
      await expect(page).toHaveURL((url: URL) => url.pathname.replace(/\/+$/, '') === '/login');
    });
    await test.step('admin1: expect text "You have been signed out."', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByText(new RegExp('You\\s+have\\s+been\\s+signed\\s+out\\.'))).toBeVisible();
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
    await test.step('customer1: expect text "Rejected" in row containing "{{saved:number}}", opening the page again while waiting', async () => {
      const page = await pageOf('customer1');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Rejected'))).toBeVisible({ timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
    });
    await test.step('customer1: goto /notifications', async () => {
      const page = await pageOf('customer1');
      await page.goto('/notifications');
    });
    await test.step('customer1: expect heading "Notifications" visible', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('customer1: expect text "Your request {{saved:number}} has been rejected. Reason: We do not cover your area." in listitem containing "{{saved:number}}", opening the page again while waiting', async () => {
      const page = await pageOf('customer1');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Your\\s+request\\s+' + escapeText(savedValue('number')) + '\\s+has\\s+been\\s+rejected\\.\\s+Reason:\\s+We\\s+do\\s+not\\s+cover\\s+your\\s+area\\.'))).toBeVisible({ timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
    });
    await test.step('customer1: goto /customer/requests/{{saved:number}}', async () => {
      const page = await pageOf('customer1');
      await page.goto('/customer/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('customer1: expect text "Request {{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Request\\s+' + escapeText(savedValue('number')) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('customer1: expect text "Title: Repair garden fence {{run}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Title:\\s+Repair\\s+garden\\s+fence\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
    });
    await test.step('customer1: expect text "Status: Rejected"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Status:\\s+Rejected'))).toBeVisible();
    });
    await test.step('customer1: click button "Sign out"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
    await test.step('customer1: expect text "You have been signed out."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('You\\s+have\\s+been\\s+signed\\s+out\\.'))).toBeVisible();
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
    await test.step('worker1: expect row containing "{{saved:number}}" hidden, opening the page again while waiting', async () => {
      const page = await pageOf('worker1');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toHaveCount(0, { timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
    });
    await test.step('worker1: goto /worker/jobs/{{saved:number}}', async () => {
      const page = await pageOf('worker1');
      await page.goto('/worker/jobs/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('worker1: expect text "You do not have permission to open this page."', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByText(new RegExp('You\\s+do\\s+not\\s+have\\s+permission\\s+to\\s+open\\s+this\\s+page\\.'))).toBeVisible();
    });
    await test.step('worker1: expect heading "Access denied" visible', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('heading', { name: 'Access denied', exact: true })).toBeVisible();
    });
    await test.step('worker1: goto /notifications', async () => {
      const page = await pageOf('worker1');
      await page.goto('/notifications');
    });
    await test.step('worker1: expect heading "Notifications" visible', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('worker1: expect listitem containing "{{saved:number}}" hidden, opening the page again while waiting', async () => {
      const page = await pageOf('worker1');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toHaveCount(0, { timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
    });
    await test.step('worker1: click button "Sign out"', async () => {
      const page = await pageOf('worker1');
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
    await test.step('worker2: expect row containing "{{saved:number}}" hidden, opening the page again while waiting', async () => {
      const page = await pageOf('worker2');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toHaveCount(0, { timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
    });
    await test.step('worker2: goto /worker/jobs/{{saved:number}}', async () => {
      const page = await pageOf('worker2');
      await page.goto('/worker/jobs/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('worker2: expect text "You do not have permission to open this page."', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByText(new RegExp('You\\s+do\\s+not\\s+have\\s+permission\\s+to\\s+open\\s+this\\s+page\\.'))).toBeVisible();
    });
    await test.step('worker2: expect heading "Access denied" visible', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByRole('heading', { name: 'Access denied', exact: true })).toBeVisible();
    });
    await test.step('worker2: goto /notifications', async () => {
      const page = await pageOf('worker2');
      await page.goto('/notifications');
    });
    await test.step('worker2: expect heading "Notifications" visible', async () => {
      const page = await pageOf('worker2');
      await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    });
    await test.step('worker2: expect listitem containing "{{saved:number}}" hidden, opening the page again while waiting', async () => {
      const page = await pageOf('worker2');
      await expect(async () => { await page.goto(page.url()); await expect(page.getByRole('listitem').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) })).toHaveCount(0, { timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });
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
    await test.step('auditor1: expect text "Repair garden fence {{run}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(new RegExp('Repair\\s+garden\\s+fence\\s+' + escapeText(RUN) + '(?!\\w)'))).toBeVisible();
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
    await test.step('auditor1: expect listitem order "customer1 submitted the request.", "admin1 rejected the request. Reason: We do not cover your area."', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByRole('listitem')).toContainText([new RegExp('customer1\\s+submitted\\s+the\\s+request\\.'), new RegExp('admin1\\s+rejected\\s+the\\s+request\\.\\s+Reason:\\s+We\\s+do\\s+not\\s+cover\\s+your\\s+area\\.')], { useInnerText: true });
    });
    await test.step('auditor1: click button "Sign out"', async () => {
      const page = await pageOf('auditor1');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    });
  } finally {
    await Promise.allSettled([...contexts.values()].map((context) => context.close()));
  }
});
