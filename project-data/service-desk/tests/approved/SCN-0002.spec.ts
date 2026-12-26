// Approved test (DEC-042): approved by Yasas on 2026-12-26 after validation runs 2026-12-26T08-21-02-335Z, 2026-12-26T08-21-08-946Z, 2026-12-26T08-21-14-921Z. Do not edit; re-plan instead.
// Scenario: SCN-0002
// Requirements: SD-009 (version 2), SD-013 (version 2), SD-017 (version 2), SD-015 (version 2), SD-005 (version 2)
// Plan: plan-20261226T080338Z-27d5ed
// Explorations: exp-20261226T064639Z-588b34, exp-20261226T064639Z-9d97d6, exp-20261226T064639Z-332c79, exp-20261226T064639Z-ed0359, exp-20261226T064639Z-50e05c, exp-20261226T065219Z-62bcf9
// Journey: J01 (J01-E), version 1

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

test('SCN-0002: J01-E — Auditor opens an admin request address', async ({ browser }) => {
  test.setTimeout(120_000);
  // Expected (SD-009): /customer/requests shows "Request <number> has been submitted."
  // Expected (SD-013): selecting "worker1" and clicking "Approve" stays on /admin/requests/<number> and shows "Request <number> has been approved and assigned to worker1."
  // Expected (SD-017): clicking "Accept job" stays on /worker/jobs/<number> and shows "You have accepted job <number>."
  // Expected (SD-015): The page shows "Request <number> has been booked for 2027-01-15 at 10:00."
  // Expected (SD-005): as auditor1, opening /admin/requests/<number> with the request number from step 3 gives HTTP status 403 with "Access denied" and "You do not have permission to open this page.", and nothing changes.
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
    await test.step('customer1: click link "New request"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('link', { name: 'New request', exact: true }).click();
    });
    await test.step('customer1: fill textbox "Title"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Fix kitchen tap');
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
    await test.step('customer1: expect text "{{saved:number}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(savedValue('number'), { exact: true })).toBeVisible();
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
    await test.step('admin1: expect text "{{saved:number}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('admin1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(savedValue('number'), { exact: true })).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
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
    await test.step('worker1: expect text "{{saved:number}}" in row containing "{{saved:number}}"', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '(?!\\w)')) }).getByText(savedValue('number'), { exact: true })).toBeVisible();
    });
    await test.step('worker1: goto /worker/jobs/{{saved:number}}', async () => {
      const page = await pageOf('worker1');
      await page.goto('/worker/jobs/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('worker1: click button "Accept job"', async () => {
      const page = await pageOf('worker1');
      await page.getByRole('button', { name: 'Accept job', exact: true }).click();
    });
    await test.step('worker1: expect text "You have accepted job {{saved:number}}."', async () => {
      const page = await pageOf('worker1');
      await expect(page.getByText(new RegExp('You\\s+have\\s+accepted\\s+job\\s+' + escapeText(savedValue('number')) + '\\.'))).toBeVisible();
    });
    await test.step('admin1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('admin1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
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
    await test.step('auditor1: goto /admin/requests/{{saved:number}}', async () => {
      const page = await pageOf('auditor1');
      await page.goto('/admin/requests/' + encodeURIComponent(savedValue('number')));
    });
    await test.step('auditor1: expect text "Access denied"', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByText(new RegExp('Access\\s+denied'))).toBeVisible();
    });
    await test.step('auditor1: expect text "You do not have permission to open this page."', async () => {
      const page = await pageOf('auditor1');
      await expect(page.getByText(new RegExp('You\\s+do\\s+not\\s+have\\s+permission\\s+to\\s+open\\s+this\\s+page\\.'))).toBeVisible();
    });
  } finally {
    await Promise.allSettled([...contexts.values()].map((context) => context.close()));
  }
});
