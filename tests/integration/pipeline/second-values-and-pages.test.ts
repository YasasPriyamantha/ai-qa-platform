/**
 * Second saved values and second pages, for real (Phase 10 task T3): import → plan → generate → validate → approve → run on
 * the local Service Desk V1, then one run per fault planted in this test's own handler.
 *
 * The fake AI returns tests/fixtures/service-desk-pages/model-output.json: two request numbers read by one template (like J03),
 * a stale second tab (like J01-D) and two sessions of one account. The requirements and the exploration record are those of
 * service-desk-pipeline.test.ts. Each scenario passes on V1 and fails on its fault, at the step of the right actor and page.
 * Works only in os.tmpdir(); no live AI. Needs the Playwright browser.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type IncomingMessage, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeRunCommand } from '../../../src/cli/run-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const REPO = process.cwd();
const DEMO_APP = join(REPO, 'demo-apps', 'service-desk');
const PIPELINE = join(REPO, 'tests', 'fixtures', 'service-desk-pipeline');
const PAGES = join(REPO, 'tests', 'fixtures', 'service-desk-pages');
const DOCUMENT_ID = 'service-desk-requirements';
const BUDGET = {
  maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
  maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
};
const APPROVAL_TIMEOUT = 360_000;
const RUN_TIMEOUT = 180_000;

const SCENARIO_IDS = ['SCN-0001', 'SCN-0002', 'SCN-0003'];
const TWO_NUMBERS = "SCN-0001.spec.ts > SCN-0001: A customer cannot open another customer's request";
const STALE_TAB = 'SCN-0002.spec.ts > SCN-0002: Approving again from a stale second tab changes nothing';
const TWO_SESSIONS = 'SCN-0003.spec.ts > SCN-0003: A second session of the same customer shows the new request';
const DENIED = 'You do not have permission to open this page.';
const NOT_AVAILABLE = 'This action is not available for this request.';

/** Sees every request, and returns what it does to the page the app answers with. */
type Fault = (req: IncomingMessage) => (html: string, status: number) => string;

/** Paths, sizes and modification times of every file under a folder, ignored ones included. */
const fingerprint = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).sort()
  .map((f) => { const s = statSync(join(dir, f)); return `${f} ${s.size} ${s.mtimeMs}`; });

/** A demo password from the README's accounts table. */
function passwordOf(account: string): string {
  const password = new RegExp(`^\\| ${account} +\\| \\w+ +\\| \`([^\`]+)\``, 'm').exec(readFileSync(join(DEMO_APP, 'README.md'), 'utf-8'))?.[1];
  if (!password) throw new Error(`no password for ${account} in the README`);
  return password;
}

/** Run one CLI command and capture everything it prints, Playwright's streamed output included. */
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

/** Say clearly when the Playwright browser is missing instead of failing later in every execution. */
async function requireBrowser(): Promise<void> {
  try {
    await (await chromium.launch()).close();
  } catch (err) {
    if (!/Executable doesn't exist/.test((err as Error).message)) throw err;
    throw new Error(`The Playwright browser is not installed, so this test cannot run. Install it with: npx playwright install chromium\n${(err as Error).message}`);
  }
}

describe('second saved values and second pages on Service Desk (Phase 10 T3)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let repositoryBefore: string[];
  let createServiceDeskHandler: () => RequestListener;
  let app: RequestListener;
  let modelRequests = 0;
  const servers: Server[] = [];

  const repositoryState = () => [DEMO_APP, PIPELINE, PAGES, join(REPO, 'tests', 'fixtures', 'service-desk-v1')].flatMap(fingerprint);
  const read = (path: string) => JSON.parse(readFileSync(join(workspace, path), 'utf-8'));
  const listen = async (host: string, port: number) => {
    const server = createServer((req, res) => app(req, res));
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
    servers.push(server);
    return (server.address() as AddressInfo).port;
  };

  /** A fresh app whose page bodies pass through `fault`. The request body is left alone: the app reads it. */
  const appWith = (fault: Fault): RequestListener => {
    const handler = createServiceDeskHandler();
    return (req, res) => {
      const change = fault(req);
      const end = res.end.bind(res) as (body?: unknown) => typeof res;
      res.end = ((body?: unknown) => end(typeof body === 'string' ? change(body, res.statusCode) : body)) as typeof res.end;
      handler(req, res);
    };
  };

  /** The OpenAI adapter on a fake client that returns the fixed scenario set. */
  const fakeAdapter = () => createOpenAIAdapter(() => ({
    responses: {
      create: async () => {
        modelRequests++;
        return {
          id: 'resp', status: 'completed',
          output: [{ type: 'message', id: 'msg', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: readFileSync(join(PAGES, 'model-output.json'), 'utf-8'), annotations: [] }] }],
          usage: { input_tokens: 500, output_tokens: 200, total_tokens: 700 },
        } as never;
      },
    },
  }));

  /** Runs the approved tests against the app with a fault: only `title` fails, at `step`. */
  async function expectOnlyFailure(fault: Fault, title: string, step: string): Promise<void> {
    app = appWith(fault);
    const { code, out } = await cli(() => executeRunCommand(configPath, root));
    const failedAt = out.split(/\r?\n/).filter((l) => l.includes('failed at step: ')).map((l) => l.trim());
    console.log(failedAt.join('\n'));
    expect(code, out).toBe(1);
    expect(failedAt).toEqual([`failed at step: ${step}`]);
    expect(out.split('Failed tests:')[1]).toContain(`✗ ${title}`);
    expect(out).toMatch(/\b1 failed\b/);
    expect(out).toMatch(/\b2 passed\b/);
  }

  beforeAll(async () => {
    await requireBrowser();
    repositoryBefore = repositoryState();
    ({ createServiceDeskHandler } = await import(pathToFileURL(join(DEMO_APP, 'server.mjs')).href) as { createServiceDeskHandler: typeof createServiceDeskHandler });
    // One port for the whole file, on the IPv4 and IPv6 loopback addresses, as server.mjs listens.
    app = createServiceDeskHandler();
    const port = await listen('127.0.0.1', 0);
    await listen('::1', port).catch(() => undefined); // no IPv6 loopback: IPv4 only, as server.mjs does

    root = mkdtempSync(join(tmpdir(), 'qa-t3-pages-'));
    mkdirSync(join(root, 'config'));
    copyFileSync(join(REPO, 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify(BUDGET));
    writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-fake-t3-pages',
      ...[['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']]
        .flatMap(([name, account]) => [`SERVICE_DESK_${name}_USERNAME=${account}`, `SERVICE_DESK_${name}_PASSWORD=${passwordOf(account)}`])].join('\n'));
    workspace = join(root, 'service-desk-copy');
    for (const dir of ['docs', 'tests/approved']) mkdirSync(join(workspace, dir), { recursive: true });
    configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      ...JSON.parse(readFileSync(join(REPO, 'tests', 'fixtures', 'service-desk-v1', 'project.config.json'), 'utf-8')),
      baseUrl: `http://localhost:${port}`,
      signInPages: ['/login'],
      documents: [{ documentId: DOCUMENT_ID, sourcePath: 'docs/requirements.md', format: 'markdown' }],
    }));
    copyFileSync(join(PIPELINE, 'requirements.md'), join(workspace, 'docs', 'requirements.md'));
    cpSync(join(PIPELINE, 'observations'), join(workspace, 'observations'), { recursive: true });
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('plans the three scenarios without a refusal, generates, validates 3 of 3 and approves them', async () => {
    const imported = await cli(() => executeRequirementsCommand({ action: 'import', configPath, documentId: DOCUMENT_ID }));
    expect(imported.code, imported.out).toBe(0);
    const requirementIds = ['SD-007', 'SD-009', 'SD-010', 'SD-013'];
    const planned = await cli(() => executePlanCommand({ configPath, rootDir: root, adapter: fakeAdapter(), requirementIds, explorationIds: ['exp-v1'] }));
    console.log(planned.out);
    expect(planned.code, planned.out).toBe(0);
    const planId = /(plan-\d{8}T\d{6}Z-[0-9a-f]{6})\.json/.exec(planned.out)![1];
    const plan = read(`specs/candidates/${planId}.json`);
    expect(plan).toMatchObject({ stopReason: 'completed', rejected: [] });
    expect(plan.scenarios.map((s: { scenarioId: string }) => s.scenarioId)).toEqual(SCENARIO_IDS);
    expect(JSON.stringify(plan.scenarios)).not.toContain('needs-observation');
    // The second number is credited exactly like the first one.
    const idsOf = (value: string) => plan.scenarios[0].steps.find((s: { action: string; value: string }) => s.action === 'expect' && s.value === value).requirementIds;
    expect(idsOf('Request {{saved:number}} has been submitted.')).toEqual(['SD-009']);
    expect(idsOf('Request {{saved:number2}} has been submitted.')).toEqual(idsOf('Request {{saved:number}} has been submitted.'));

    const generated = await cli(() => executeGenerateCommand({ configPath, planId, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain('Candidates: 3 written, 0 skipped');

    const validated = await cli(() => executeValidateCommand({ configPath, planId, rootDir: root }));
    expect(validated.code, validated.out).toBe(0);
    for (const s of read(`specs/candidates/${planId}.json`).scenarios) {
      const statuses = s.validation.runs.map((r: { testStatus: string }) => r.testStatus);
      console.log(`${s.scenarioId}: ${s.validation.verdict} (${statuses.join(', ')})`);
      expect(statuses, s.scenarioId).toEqual(['passed', 'passed', 'passed']);
    }

    const approved = await cli(() => executeApproveCommand({ configPath, scenarioIds: SCENARIO_IDS, reviewer: 'Pipeline Test' }));
    expect(approved.code, approved.out).toBe(0);
    expect(approved.out).toContain(`Check:        (tab) text "${NOT_AVAILABLE}" is shown (SD-007)`);
    for (const id of SCENARIO_IDS) expect(existsSync(join(workspace, 'tests', 'approved', `${id}.spec.ts`)), id).toBe(true);
  }, APPROVAL_TIMEOUT);

  it('passes on V1', async () => {
    app = createServiceDeskHandler();
    const { code, out } = await cli(() => executeRunCommand(configPath, root));
    expect(code, out).toBe(0);
    expect(out).toMatch(/\b3 passed\b/);
  }, RUN_TIMEOUT);

  it("a changed denied text fails only the two-numbers scenario, where customer2 opens customer1's request", async () => {
    await expectOnlyFailure(() => (html, status) => (status === 403 ? html.replace(DENIED, 'Nothing to see here.') : html), TWO_NUMBERS, `[25] customer2: expect text "${DENIED}" (SD-010)`);
  }, RUN_TIMEOUT);

  it('a missing message for a late action fails only the stale-tab scenario, in the tab of admin1', async () => {
    await expectOnlyFailure(() => (html) => html.replaceAll(NOT_AVAILABLE, ''), STALE_TAB, `[23] admin1 (tab): expect text "${NOT_AVAILABLE}" (SD-007)`);
  }, RUN_TIMEOUT);

  it('a list that hides requests from another session fails only the two-sessions scenario, in the session', async () => {
    /** The cookies that sent a new request. */
    const senders = new Set<string | undefined>();
    await expectOnlyFailure((req) => {
      if (req.method === 'POST' && req.url === '/customer/requests/new') senders.add(req.headers.cookie);
      const isHidden = req.url === '/customer/requests' && !senders.has(req.headers.cookie);
      return (html) => (isHidden ? html.replace(/<tbody>[^]*<\/tbody>/, '<tbody></tbody>') : html);
    }, TWO_SESSIONS, '[16] customer1 (session): expect text "Submitted" in row containing "{{saved:number}}" (SD-009)');
  }, RUN_TIMEOUT);

  it('used no live AI and left the repository unchanged', () => {
    expect(modelRequests).toBe(1);
    expect(repositoryState()).toEqual(repositoryBefore);
  });
});
