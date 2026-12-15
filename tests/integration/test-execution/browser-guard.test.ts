/**
 * Integration test for the browser-boundary guard of generated tests (Task T13, DEC-049).
 *
 * The spec file is the guard and credential() text the generator writes (boundaryLines(), the code
 * renderScenario uses) plus hand-written test bodies. It runs once with the real Playwright runner
 * against a site on localhost; a second server on 127.0.0.1 is the other host and records every
 * request it receives. Each case is then checked in the JSON report. Everything is written to os.tmpdir().
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { boundaryLines } from '../../../src/planning/generator.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';
import { runPlaywrightTests } from '../../../src/test-execution/runner.js';

const PASSWORD = 'guard-test-password';
const BODY_MARKER = 'POSTED-BODY-MARKER';

type Received = { method: string; url: string; body: string };
type Case = { status: string; errors: string };

const listen = (server: Server, host: string) => new Promise<number>((done) => server.listen(0, host, () => done((server.address() as AddressInfo).port)));
const readBody = (req: IncomingMessage) => new Promise<string>((done) => { let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => done(body)); });
const html = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;

/** Each test's status and all of its error messages, by title, from Playwright's JSON report. */
function casesOf(report: { suites?: unknown[] }): Map<string, Case> {
  const cases = new Map<string, Case>();
  type Suite = { suites?: Suite[]; specs?: Array<{ title: string; tests: Array<{ results: Array<{ status: string; errors?: Array<{ message?: string }> }> }> }> };
  const walk = (suite: Suite) => {
    for (const spec of suite.specs ?? []) {
      const results = spec.tests.flatMap((t) => t.results);
      cases.set(spec.title, { status: results.at(-1)?.status ?? 'none', errors: results.flatMap((r) => (r.errors ?? []).map((e) => e.message ?? '')).join('\n') });
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of (report.suites ?? []) as Suite[]) walk(suite);
  return cases;
}

describe('generated-test browser guard (real Playwright, Task T13)', () => {
  let root: string;
  let site: Server;
  let other: Server;
  let base: string;
  let away: string;
  const received: Received[] = [];
  let cases: Map<string, Case>;

  beforeAll(async () => {
    other = createServer(async (req, res) => {
      received.push({ method: req.method ?? '', url: req.url ?? '', body: await readBody(req) });
      if (req.url === '/back') return void res.writeHead(302, { Location: `${base}/home` }).end();
      if (req.url === '/back-to-login') return void res.writeHead(302, { Location: `${base}/login` }).end();
      if (req.url === '/script.js') return void res.writeHead(200, { 'content-type': 'text/javascript' }).end("document.getElementById('status').textContent = 'Script from the other host ran';");
      if (req.url === '/image.svg') return void res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"></svg>');
      res.writeHead(200, { 'content-type': 'text/html' }).end(html('Other host', '<h1>Other host</h1>'));
    });
    site = createServer(async (req, res) => {
      await readBody(req);
      const page = (title: string, body: string) => res.writeHead(200, { 'content-type': 'text/html' }).end(html(title, body));
      switch (req.url) {
        case '/links': return void page('Links', [
          `<a href="${away}/landing">Direct</a>`,
          `<a href="${away}/landing-popup" target="_blank">Direct pop-up</a>`,
          '<a href="/redirect">Redirect</a>',
          '<a href="/redirect-popup" target="_blank">Redirect pop-up</a>',
          `<button onclick="location.href = '${away}/scripted'">Script</button>`,
          '<form method="post" action="/post-307"><input name="data" value="' + BODY_MARKER + '"><button>Send</button></form>',
        ].join('\n'));
        case '/redirect': return void res.writeHead(302, { Location: `${away}/redirected` }).end();
        case '/redirect-popup': return void res.writeHead(302, { Location: `${away}/redirected-popup` }).end();
        case '/post-307': return void res.writeHead(307, { Location: `${away}/receive` }).end();
        case '/round-trip': return void res.writeHead(302, { Location: `${away}/back` }).end();
        case '/round-trip-login': return void res.writeHead(302, { Location: `${away}/back-to-login` }).end();
        case '/home': return void page('Home', '<h1>Home</h1>');
        case '/login': return void page('Login', '<h1>Login</h1><label>Password <input type="password"></label>');
        case '/subresources': return void page('Sub-resources', `<p id="status">Waiting</p><script src="${away}/script.js"></script><img alt="Badge" src="${away}/image.svg">`);
        default: res.writeHead(404).end();
      }
    });
    away = `http://127.0.0.1:${await listen(other, '127.0.0.1')}`;
    base = `http://localhost:${await listen(site, 'localhost')}`;

    root = mkdtempSync(join(tmpdir(), 'qa-guard-it-'));
    const workspace = join(root, 'project');
    mkdirSync(join(workspace, 'tests', 'approved'), { recursive: true });
    const configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      projectId: 'guard-test', name: 'Guard test', baseUrl: base, environment: 'local', allowedDomains: ['localhost'],
      testDirectory: 'tests/approved', artifactDirectory: 'artifacts', signInPages: ['/login'],
    }));
    const config = loadPhase2ProjectConfig(configPath);
    const bodies = `
test('direct link to the other host', async ({ page }) => {
  await page.goto('/links');
  const failed = page.context().waitForEvent('requestfailed');
  await page.getByRole('link', { name: 'Direct', exact: true }).click();
  await failed;
});
test('target=_blank pop-up to the other host', async ({ page }) => {
  await page.goto('/links');
  const failed = page.context().waitForEvent('requestfailed');
  await page.getByRole('link', { name: 'Direct pop-up', exact: true }).click();
  await failed;
});
test('link that redirects to the other host', async ({ page }) => {
  await page.goto('/links');
  await page.getByRole('link', { name: 'Redirect', exact: true }).click();
  await page.waitForURL(/127\\.0\\.0\\.1/);
});
test('pop-up that redirects to the other host', async ({ page }) => {
  await page.goto('/links');
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Redirect pop-up' }).click();
  await (await popup).waitForURL(/127\\.0\\.0\\.1/);
});
test('form post redirected with 307 to the other host', async ({ page }) => {
  await page.goto('/links');
  // Either the guard blocks the post (request failed) or the browser follows the redirect.
  const done = Promise.race([page.waitForURL(/127\\.0\\.0\\.1/), page.context().waitForEvent('requestfailed')]);
  await page.getByRole('button', { name: 'Send' }).click();
  await done;
});
test('script redirect to the other host', async ({ page }) => {
  await page.goto('/links');
  const failed = page.context().waitForEvent('requestfailed');
  await page.getByRole('button', { name: 'Script' }).click();
  await failed;
});
test('redirect through the other host and back', async ({ page }) => {
  await page.goto('/round-trip');
  await expect(page).toHaveURL(/localhost:\\d+\\/home$/);
});
test('script and image from the other host', async ({ page }) => {
  await page.goto('/subresources');
  await expect(page.getByText('Script from the other host ran')).toBeVisible();
  expect(await page.getByRole('img', { name: 'Badge' }).evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(20);
});
test('credential on the sign-in page', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Password' }).fill(credential(page, 'GUARD_TEST_PASSWORD', process.env.GUARD_TEST_PASSWORD));
});
test('credential on a page that is not a sign-in page', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('textbox', { name: 'Password' }).fill(credential(page, 'GUARD_TEST_PASSWORD', process.env.GUARD_TEST_PASSWORD));
});
test('credential on the sign-in page after leaving the allowed hosts', async ({ page }) => {
  await page.goto('/round-trip-login');
  await expect(page).toHaveURL(/localhost:\\d+\\/login$/);
  await page.getByRole('textbox', { name: 'Password' }).fill(credential(page, 'GUARD_TEST_PASSWORD', process.env.GUARD_TEST_PASSWORD));
});
`;
    writeFileSync(join(workspace, 'tests', 'approved', 'guard.spec.ts'), `${boundaryLines(config, true).join('\n')}\n${bodies}`);

    const run = await runPlaywrightTests(config, { extraEnv: { GUARD_TEST_PASSWORD: PASSWORD }, additionalArgs: ['--workers=1'], timeoutMs: 150_000 });
    cases = casesOf(JSON.parse(readFileSync(join(run.runDirectory, 'results.json'), 'utf-8')));
  }, 180_000);

  afterAll(async () => {
    await new Promise((r) => site?.close(r));
    await new Promise((r) => other?.close(r));
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  const failsWith = (title: string, address: string) => {
    const result = cases.get(title);
    expect(result?.status, title).toBe('failed');
    expect(result?.errors, title).toContain(address);
  };

  it.each([
    ['direct link to the other host', '/landing'],
    ['target=_blank pop-up to the other host', '/landing-popup'],
    ['link that redirects to the other host', '/redirected'],
    ['pop-up that redirects to the other host', '/redirected-popup'],
    ['script redirect to the other host', '/scripted'],
    ['redirect through the other host and back', '/back'],
  ])('%s fails, naming the off-site address', (title, path) => {
    failsWith(title, `A page left the allowed hosts: ${away}${path}`);
  });

  it('a form post redirected with 307 fails, and the other host receives no request body', () => {
    failsWith('form post redirected with 307 to the other host', `A page left the allowed hosts: ${away}/receive`);
    expect(received.filter((r) => r.url === '/receive').map((r) => r.body)).not.toContainEqual(expect.stringContaining(BODY_MARKER));
    expect(JSON.stringify(received)).not.toContain(BODY_MARKER);
  });

  it('blocks a direct navigation before it reaches the other host', () => {
    for (const path of ['/landing', '/landing-popup', '/scripted']) expect(received.map((r) => r.url)).not.toContain(path);
  });

  it('a page that loads a script and an image from the other host passes', () => {
    expect(cases.get('script and image from the other host')).toEqual({ status: 'passed', errors: '' });
    expect(received.map((r) => r.url)).toEqual(expect.arrayContaining(['/script.js', '/image.svg']));
  });

  it('credential() passes on the sign-in page', () => {
    expect(cases.get('credential on the sign-in page')).toEqual({ status: 'passed', errors: '' });
  });

  it('credential() fails on a page that is not a sign-in page, and after a page left the allowed hosts', () => {
    failsWith('credential on a page that is not a sign-in page', `Credential GUARD_TEST_PASSWORD refused: ${base}/home is not a sign-in page`);
    failsWith('credential on the sign-in page after leaving the allowed hosts', `Credential GUARD_TEST_PASSWORD refused on ${base}/login: a page left the allowed hosts (${away}/back-to-login)`);
    for (const result of cases.values()) expect(result.errors).not.toContain(PASSWORD);
  });
});
