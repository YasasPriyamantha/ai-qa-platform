/**
 * A hand-written multi-actor plan, run for real (Phase 9 task P5): generate → validate → approve → run.
 *
 * customer1 submits a Service Desk request and admin1 finds it, each in a browser context of its own. The demo app
 * runs in this process on a random localhost port and is not restarted, so every run gets another request number:
 * the checks pass only with the value saved in that run and a new run marker. A second scenario proves that the
 * browser guard covers an actor's context. Works only in os.tmpdir(); no AI. Needs the Playwright browser.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeRunCommand } from '../../../src/cli/run-command.js';

const REPO = process.cwd();
const SOURCE = join(REPO, 'project-data', 'service-desk');
const PLAN_ID = 'plan-multi-actor';
const STEP_TIMEOUT = 120_000;

/** A demo password from the README's accounts table, as in tests/unit/planning/actor-credentials.test.ts. */
function passwordOf(account: string): string {
  const password = new RegExp(`^\\| ${account} +\\| \\w+ +\\| \`([^\`]+)\``, 'm').exec(readFileSync(join(REPO, 'demo-apps', 'service-desk', 'README.md'), 'utf-8'))?.[1];
  if (!password) throw new Error(`no password for ${account} in the README`);
  return password;
}

/** Run one CLI command and capture what it prints, Playwright's streamed output included. */
async function cli(command: () => number | Promise<number>): Promise<{ code: number; out: string }> {
  let out = '';
  const line = (...args: unknown[]) => { out += `${args.join(' ')}\n`; };
  const write = (chunk: unknown): boolean => { out += String(chunk); return true; };
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(line), vi.spyOn(console, 'error').mockImplementation(line),
    vi.spyOn(process.stdout, 'write').mockImplementation(write), vi.spyOn(process.stderr, 'write').mockImplementation(write),
  ];
  try {
    return { code: await command(), out };
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
}

describe('multi-actor scenario on the Service Desk demo app (P5)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let baseUrl: string;
  const servers: Server[] = [];

  const listen = async (handler: RequestListener, host: string, port: number) => {
    const server = createServer(handler);
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
    servers.push(server);
    return (server.address() as AddressInfo).port;
  };
  const storedScenario = (id: string) => JSON.parse(readFileSync(join(workspace, 'specs', 'candidates', `${PLAN_ID}.json`), 'utf-8')).scenarios
    .find((s: { scenarioId: string }) => s.scenarioId === id);

  /** Number and title of every request, from admin1's list. */
  async function requests(): Promise<Array<{ number: string; title: string }>> {
    const form = new URLSearchParams({ username: 'admin1', password: passwordOf('admin1') });
    const signedIn = await fetch(`${baseUrl}/login`, { method: 'POST', redirect: 'manual', body: form });
    const page = await (await fetch(`${baseUrl}/admin/requests`, { headers: { cookie: signedIn.headers.get('set-cookie')!.split(';')[0] } })).text();
    return [...page.matchAll(/>(REQ-\d+)<\/a><\/td>\s*<td>([^<]*)<\/td>/g)].map((m) => ({ number: m[1], title: m[2] }));
  }

  beforeAll(async () => {
    const { createServiceDeskHandler } = await import(pathToFileURL(join(REPO, 'demo-apps', 'service-desk', 'server.mjs')).href) as { createServiceDeskHandler: () => RequestListener };
    const app = createServiceDeskHandler();
    // 127.0.0.1 is the host outside allowedDomains: /away goes there and straight back to the sign-in page.
    const away = await listen((_req, res) => { res.writeHead(302, { Location: `${baseUrl}/login` }).end(); }, '127.0.0.1', 0);
    const handler: RequestListener = (req, res) => (req.url === '/away' ? void res.writeHead(302, { Location: `http://127.0.0.1:${away}/off-site` }).end() : app(req, res));
    const port = await listen(handler, '127.0.0.1', 0);
    await listen(handler, '::1', port).catch(() => undefined); // no IPv6 loopback: IPv4 only, as server.mjs does
    baseUrl = `http://localhost:${port}`;

    root = mkdtempSync(join(tmpdir(), 'qa-p5-pipeline-'));
    workspace = join(root, 'service-desk-copy');
    configPath = join(workspace, 'project.config.json');
    for (const dir of ['requirements', 'tests/approved', 'specs/candidates']) mkdirSync(join(workspace, dir), { recursive: true });
    writeFileSync(join(root, '.env'), [['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']]
      .flatMap(([name, account]) => [`SERVICE_DESK_${name}_USERNAME=${account}`, `SERVICE_DESK_${name}_PASSWORD=${passwordOf(account)}`]).join('\n'));
    writeFileSync(configPath, JSON.stringify({ ...JSON.parse(readFileSync(join(SOURCE, 'project.config.json'), 'utf-8')), baseUrl, signInPages: ['/login'] }));
    copyFileSync(join(SOURCE, 'requirements', 'registry.json'), join(workspace, 'requirements', 'registry.json'));

    const plan = JSON.parse(readFileSync(join(REPO, 'tests', 'fixtures', 'service-desk-multi-actor', 'plan.json'), 'utf-8'));
    const step = (actor: string, action: string, value: string, assertion: string | null = null) => ({ actor, action, target: null, value, assertion, locatorSource: null });
    plan.scenarios.push({
      ...plan.scenarios[0], scenarioId: 'SCN-0002', title: 'The second actor leaves the allowed hosts', requirementIds: ['SD-001'], requirementVersions: { 'SD-001': 1 },
      steps: ['/login', '/away'].flatMap((path, i) => [step(['customer1', 'admin1'][i], 'goto', path), step(['customer1', 'admin1'][i], 'expect', 'Sign in to Service Desk', 'text')]),
      expectedResults: [{ requirementId: 'SD-001', quote: 'shows the heading `Sign in to Service Desk`' }],
    });
    writeFileSync(join(workspace, 'specs', 'candidates', `${PLAN_ID}.json`), JSON.stringify(plan));
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('generates and validates 3 of 3, with another request number and run marker in each run', async () => {
    const generated = await cli(() => executeGenerateCommand({ configPath, planId: PLAN_ID, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain('Candidates: 2 written, 0 skipped');

    const validated = await cli(() => executeValidateCommand({ configPath, planId: PLAN_ID, scenarioIds: ['SCN-0001'], rootDir: root }));
    expect(validated.code, validated.out).toBe(0);
    expect(storedScenario('SCN-0001').validation.runs.map((r: { testStatus: string }) => r.testStatus)).toEqual(['passed', 'passed', 'passed']);
    const created = await requests();
    console.log(`validation runs:\n${created.map((r) => `  ${r.number}  ${r.title}`).join('\n')}`);
    expect(created.map((r) => r.number)).toEqual(['REQ-0001', 'REQ-0002', 'REQ-0003']);
    for (const { title } of created) expect(title).toMatch(/^Fix kitchen tap qa-run-[0-9a-z]+-[0-9a-z]{6}$/);
    expect(new Set(created.map((r) => r.title)).size).toBe(3);
  }, STEP_TIMEOUT);

  it('approves the candidate and runs it as an approved test', async () => {
    const approved = await cli(() => executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'P5 Test' }));
    expect(approved.code, approved.out).toBe(0);
    expect(existsSync(join(workspace, 'tests', 'approved', 'SCN-0001.spec.ts'))).toBe(true);
    const ran = await cli(() => executeRunCommand(configPath, root));
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toMatch(/1 passed/);
    const last = (await requests()).at(-1)!;
    console.log(`final run:\n  ${last.number}  ${last.title}`);
    expect(last.number).toBe('REQ-0004');
  }, STEP_TIMEOUT);

  it("fails a test whose second actor's context leaves the allowed hosts", async () => {
    const { code, out } = await cli(() => executeValidateCommand({ configPath, planId: PLAN_ID, scenarioIds: ['SCN-0002'], rootDir: root }));
    expect(code, out).toBe(1);
    expect(storedScenario('SCN-0002').validation).toMatchObject({ verdict: 'failing' });
    expect(storedScenario('SCN-0002').validation.reason).toMatch(/A page left the allowed hosts: http:\/\/127\.0\.0\.1:\d+\/off-site/);
  }, STEP_TIMEOUT);
});
