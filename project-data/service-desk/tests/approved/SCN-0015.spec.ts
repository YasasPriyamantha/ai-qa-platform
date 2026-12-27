// Approved test (DEC-042): approved by Yasas on 2026-12-27 after validation runs 2026-12-27T14-09-45-629Z, 2026-12-27T14-09-49-818Z, 2026-12-27T14-09-53-813Z. Do not edit; re-plan instead.
// Scenario: SCN-0015
// Requirements: SD-005 (version 2)
// Plan: plan-20261227T140443Z-9749eb
// Explorations: exp-20261227T023338Z-b71a6d, exp-20261227T023338Z-42b506, exp-20261227T023338Z-a6470a, exp-20261227T023338Z-cf95db, exp-20261227T023338Z-ef17f9

import { test, expect, type Request } from '@playwright/test';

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

test('SCN-0015: Signed-out visitor opening a non-login address is redirected to sign-in', async ({ page }) => {
  // Expected (SD-005): /login
  // Expected (SD-005): Sign in to Service Desk
  await page.goto('/admin/requests');
  await expect(page).toHaveURL('http://localhost:4320/login');
  await expect(page.getByRole('heading', { name: 'Sign in to Service Desk', exact: true })).toBeVisible();
});
