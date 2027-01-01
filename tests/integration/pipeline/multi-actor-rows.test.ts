/**
 * A hand-written four-actor plan, run for real (Phase 9 task P6): generate → validate → approve → run.
 *
 * customer1 submits a Service Desk request, admin1 finds its row and assigns it to worker1, worker1 sees it, worker2 does
 * not and is denied its address, and customer1 waits for the new status in the browser that is still open. The demo app
 * runs in this process on a random localhost port and is not restarted, so every run gets another request number. A
 * second scenario runs the other checks and Back. Works only in os.tmpdir(); no AI. Needs the Playwright browser.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type RequestListener, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeRunCommand } from '../../../src/cli/run-command.js';

const REPO = process.cwd();
const SOURCE = join(REPO, 'tests', 'fixtures', 'service-desk-v1');
const PLAN_ID = 'plan-multi-actor-rows';
const TEST_TIMEOUT = 240_000;

/** A demo password from the README's accounts table. */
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

describe('rows, saved addresses and new checks on the Service Desk demo app (P6)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let baseUrl: string;
  /** Puts line breaks around the confirmation message in the HTML, as many apps have (the P5 save limitation). */
  let padMessages = false;
  /** While on, the three lists that customer1 opens after admin1's approval still show the old status (Phase 10 T4). */
  const lateChange = { isOn: false, isApproved: false, hidden: 0 };
  const servers: Server[] = [];

  const listen = async (handler: RequestListener, host: string, port: number) => {
    const server = createServer(handler);
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
    servers.push(server);
    return (server.address() as AddressInfo).port;
  };
  const storedScenario = (id: string) => JSON.parse(readFileSync(join(workspace, 'specs', 'candidates', `${PLAN_ID}.json`), 'utf-8')).scenarios
    .find((s: { scenarioId: string }) => s.scenarioId === id);
  const validate = async (id: string) => {
    const validated = await cli(() => executeValidateCommand({ configPath, planId: PLAN_ID, scenarioIds: [id], rootDir: root }));
    expect(validated.code, validated.out).toBe(0);
    expect(storedScenario(id).validation.runs.map((r: { testStatus: string }) => r.testStatus)).toEqual(['passed', 'passed', 'passed']);
  };

  /** Number, title and status of every request, from admin1's list. */
  async function requests(): Promise<Array<{ number: string; title: string; status: string }>> {
    const form = new URLSearchParams({ username: 'admin1', password: passwordOf('admin1') });
    const signedIn = await fetch(`${baseUrl}/login`, { method: 'POST', redirect: 'manual', body: form });
    const page = await (await fetch(`${baseUrl}/admin/requests`, { headers: { cookie: signedIn.headers.get('set-cookie')!.split(';')[0] } })).text();
    return [...page.matchAll(/>(REQ-\d+)<\/a><\/td><td>([^<]*)<\/td><td>[^<]*<\/td><td>([^<]*)<\/td>/g)].map((m) => ({ number: m[1], title: m[2], status: m[3] }));
  }

  beforeAll(async () => {
    const { createServiceDeskHandler } = await import(pathToFileURL(join(REPO, 'demo-apps', 'service-desk', 'server.mjs')).href) as { createServiceDeskHandler: () => RequestListener };
    const app = createServiceDeskHandler();
    const handler: RequestListener = (req, res) => {
      const end = res.end.bind(res) as (body?: string) => ServerResponse;
      if (padMessages) res.end = ((body?: string) => end(body?.replace(/(role="status">)(.*?)(<\/p>)/, '$1\n    $2\n  $3'))) as typeof res.end;
      if (lateChange.isOn && req.method === 'POST' && /^\/admin\/requests\/REQ-\d+$/.test(req.url ?? '')) lateChange.isApproved = true;
      if (lateChange.isOn && lateChange.isApproved && lateChange.hidden < 3 && req.method === 'GET' && req.url === '/customer/requests') {
        lateChange.hidden++;
        const send = res.end.bind(res) as (body?: string) => ServerResponse;
        res.end = ((body?: string) => send(body?.replaceAll('Assigned', 'Submitted'))) as typeof res.end;
      }
      app(req, res);
    };
    const port = await listen(handler, '127.0.0.1', 0);
    await listen(handler, '::1', port).catch(() => undefined); // no IPv6 loopback: IPv4 only, as server.mjs does
    baseUrl = `http://localhost:${port}`;

    root = mkdtempSync(join(tmpdir(), 'qa-p6-pipeline-'));
    workspace = join(root, 'service-desk-copy');
    configPath = join(workspace, 'project.config.json');
    for (const dir of ['requirements', 'tests/approved', 'specs/candidates']) mkdirSync(join(workspace, dir), { recursive: true });
    writeFileSync(join(root, '.env'), [['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']]
      .flatMap(([name, account]) => [`SERVICE_DESK_${name}_USERNAME=${account}`, `SERVICE_DESK_${name}_PASSWORD=${passwordOf(account)}`]).join('\n'));
    writeFileSync(configPath, JSON.stringify({ ...JSON.parse(readFileSync(join(SOURCE, 'project.config.json'), 'utf-8')), baseUrl, signInPages: ['/login'] }));
    copyFileSync(join(SOURCE, 'registry.json'), join(workspace, 'requirements', 'registry.json'));

    const plan = JSON.parse(readFileSync(join(REPO, 'tests', 'fixtures', 'service-desk-multi-actor-rows', 'plan.json'), 'utf-8'));
    const [first] = plan.scenarios;
    const step = (fields: object) => ({ actor: 'customer1', action: 'expect', target: null, value: null, assertion: null, locatorSource: null, ...fields });
    const submit = first.steps.slice(4, 11);
    const title = { target: { role: 'textbox', name: 'Title' }, locatorSource: 'evidence' };
    plan.scenarios.push({
      ...first, scenarioId: 'SCN-0002', title: 'One customer checks the new request', requirementIds: ['SD-008', 'SD-009'], requirementVersions: { 'SD-008': 1, 'SD-009': 1 }, actors: ['customer1'],
      steps: [
        ...first.steps.slice(0, 4), submit[0], submit[1],
        step({ ...title, value: 'Fix kitchen tap {{run}}', assertion: 'value' }),
        step({ action: 'back' }), step({ value: '/customer/requests', assertion: 'url' }),
        ...submit,
        step({ value: '1', assertion: 'count', within: { role: 'row', containing: 'Fix kitchen tap {{run}}' } }),
        step({ assertion: 'order', within: { role: 'row', containing: '' }, items: ['Number', '{{saved:number}}'] }),
        step({ ...title, assertion: 'hidden' }),
      ],
      expectedResults: [
        { requirementId: 'SD-008', quote: 'a table with the column headers `Number`, `Title` and `Status`' },
        { requirementId: 'SD-008', quote: 'the request number in each row is a link to `/customer/requests/<number>`' },
        { requirementId: 'SD-009', quote: 'types `Fix kitchen tap` into `Title`' },
        { requirementId: 'SD-009', quote: 'In general the message is `Request <number> has been submitted.`' },
      ],
    });
    writeFileSync(join(workspace, 'specs', 'candidates', `${PLAN_ID}.json`), JSON.stringify(plan));
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('generates and validates the four-actor scenario 3 of 3, with another request number in each run', async () => {
    const generated = await cli(() => executeGenerateCommand({ configPath, planId: PLAN_ID, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain('Candidates: 2 written, 0 skipped');
    const code = readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'), 'utf-8');
    console.log(`step titles:\n${[...code.matchAll(/test\.step\('((?:[^'\\]|\\.)*)'/g)].map((m) => `  ${m[1]}`).join('\n')}`);

    await validate('SCN-0001');
    const created = await requests();
    console.log(`validation runs:\n${created.map((r) => `  ${r.number}  ${r.title}  ${r.status}`).join('\n')}`);
    expect(created.map((r) => `${r.number} ${r.status}`)).toEqual(['REQ-0001 Assigned', 'REQ-0002 Assigned', 'REQ-0003 Assigned']);
    expect(new Set(created.map((r) => r.title)).size).toBe(3);
  }, TEST_TIMEOUT);

  it('approves the candidate and runs it as an approved test', async () => {
    const approved = await cli(() => executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'P6 Test' }));
    expect(approved.code, approved.out).toBe(0);
    // The reviewer reads what each new check does.
    expect(approved.out).toContain('Check:        text "Submitted" in row containing "{{saved:number}}"');
    expect(approved.out).toContain('Check:        row containing "{{saved:number}}" hidden');
    const ran = await cli(() => executeRunCommand(configPath, root));
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toMatch(/1 passed/);
    const last = (await requests()).at(-1)!;
    console.log(`final run:\n  ${last.number}  ${last.title}  ${last.status}`);
    expect(last).toMatchObject({ number: 'REQ-0004', status: 'Assigned' });
  }, TEST_TIMEOUT);

  it('validates Back, field value, count, order and hidden, with line breaks around the saved message', async () => {
    padMessages = true;
    await validate('SCN-0002');
    expect((await requests()).map((r) => r.number)).toHaveLength(7);
  }, TEST_TIMEOUT);

  it('passes a wait check whose status changes late: only its third try shows it (Phase 10 T4)', async () => {
    // The goto before the check and its first two tries see the old status. The tries inside toPass must not fail the test.
    lateChange.isOn = true;
    const ran = await cli(() => executeRunCommand(configPath, root)).finally(() => { lateChange.isOn = false; });
    console.log(`late change: exit code ${ran.code}, ${/\d+ passed/.exec(ran.out)?.[0]}, ${lateChange.hidden} hidden responses`);
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toMatch(/1 passed/);
    expect(lateChange.hidden).toBe(3);
  }, TEST_TIMEOUT);
});
