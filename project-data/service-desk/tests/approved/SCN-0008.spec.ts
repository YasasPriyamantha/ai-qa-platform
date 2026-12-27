// Approved test (DEC-042): approved by Yasas on 2026-12-27 after validation runs 2026-12-27T02-42-07-887Z, 2026-12-27T02-42-15-669Z, 2026-12-27T02-42-23-066Z. Do not edit; re-plan instead.
// Scenario: SCN-0008
// Requirements: SD-009 (version 2)
// Plan: plan-20261227T023745Z-9f6ec2
// Explorations: exp-20261227T023338Z-b71a6d, exp-20261227T023338Z-42b506, exp-20261227T023338Z-a6470a, exp-20261227T023338Z-cf95db, exp-20261227T023338Z-ef17f9
// Journey: J02 (J02-B), version 1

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

test('SCN-0008: J02-B — Submit an incomplete request and an invalid preferred date', async ({ browser }) => {
  test.setTimeout(60_000);
  // Expected (SD-009): Enter a title.
  // Expected (SD-009): Enter a description.
  // Expected (SD-009): Enter the preferred date as YYYY-MM-DD.
  // Marks the data of this test run; the same for every actor.
  const RUN = 'qa-run-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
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
    await test.step('customer1: click button "Submit request"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Submit request', exact: true }).click();
    });
    await test.step('customer1: expect text "Enter a title."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Enter\\s+a\\s+title\\.'))).toBeVisible();
    });
    await test.step('customer1: expect text "Enter a description."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Enter\\s+a\\s+description\\.'))).toBeVisible();
    });
    await test.step('customer1: expect text "Enter the preferred date as YYYY-MM-DD."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Enter\\s+the\\s+preferred\\s+date\\s+as\\s+YYYY-MM-DD\\.'))).toBeVisible();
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
      await page.getByRole('textbox', { name: 'Preferred date', exact: true }).fill('2027-02-30');
    });
    await test.step('customer1: click button "Submit request"', async () => {
      const page = await pageOf('customer1');
      await page.getByRole('button', { name: 'Submit request', exact: true }).click();
    });
    await test.step('customer1: expect text "Enter the preferred date as YYYY-MM-DD."', async () => {
      const page = await pageOf('customer1');
      await expect(page.getByText(new RegExp('Enter\\s+the\\s+preferred\\s+date\\s+as\\s+YYYY-MM-DD\\.'))).toBeVisible();
    });
  } finally {
    await Promise.allSettled([...contexts.values()].map((context) => context.close()));
  }
});
