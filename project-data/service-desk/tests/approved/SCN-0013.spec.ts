// Approved test (DEC-042): approved by Yasas on 2026-12-27 after validation runs 2026-12-27T14-09-45-629Z, 2026-12-27T14-09-49-818Z, 2026-12-27T14-09-53-813Z. Do not edit; re-plan instead.
// Scenario: SCN-0013
// Requirements: SD-005 (version 2)
// Plan: plan-20261227T140443Z-9749eb
// Explorations: exp-20261227T023338Z-b71a6d, exp-20261227T023338Z-42b506, exp-20261227T023338Z-a6470a, exp-20261227T023338Z-cf95db, exp-20261227T023338Z-ef17f9

import { test, expect, type Page, type Request } from '@playwright/test';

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
test.beforeEach(async ({ page }) => {
  leftAllowedHosts = undefined;
  page.context().on('request', (request) => {
    if (isPageNavigation(request) && !onAllowedHost(request.url())) leftAllowedHosts ??= request.url();
  });
  await page.context().route('**/*', async (route) => {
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

test('SCN-0013: Worker is denied access to the customer area', async ({ page }) => {
  // Expected (SD-005): Access denied
  // Expected (SD-005): You do not have permission to open this page.
  // Expected (SD-005): /customer/requests
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER1_USERNAME', process.env.SERVICE_DESK_WORKER1_USERNAME));
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential(page, 'SERVICE_DESK_WORKER1_PASSWORD', process.env.SERVICE_DESK_WORKER1_PASSWORD));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.goto('/customer/requests');
  await expect(page.getByRole('heading', { name: 'Access denied', exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp('You\\s+do\\s+not\\s+have\\s+permission\\s+to\\s+open\\s+this\\s+page\\.'))).toBeVisible();
  await expect(page).toHaveURL('http://localhost:4320/customer/requests');
});
