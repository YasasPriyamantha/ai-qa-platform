/**
 * Whole-pipeline test on the Release Demo (Phase 8 Task T3): the safety net for the chain
 * import → plan → generate → validate → approve → release create → run --release → release report,
 * for V1 and then V2, which must catch a planted regression.
 *
 * Works only in a temporary copy of project-data/release-demo (V1 document, no candidates), in a temporary
 * folder with no node_modules: the test files find @playwright/test only through the NODE_PATH the runner
 * sets, as for a project folder outside the repository (Task T11a). The copy's folder is named
 * client-copy-of-release-demo, not after the project ID release-demo: every command must work on a
 * folder with another name (Task T11b). `plan` uses the
 * OpenAI adapter on a fake client that returns a fixed scenario set from
 * tests/fixtures/release-demo-pipeline/ (the technique of tests/unit/planning/plan-command.test.ts),
 * so there is no live AI. The demo app runs in this process on a random localhost port; switching the
 * served handler stands in for restarting the app as another version. Needs the Playwright browser.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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
import { executeReleaseCreateCommand, executeReleaseReportCommand, executeReleaseReviewCommand } from '../../../src/cli/release-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const REPO = process.cwd();
const SOURCE_PROJECT = join(REPO, 'project-data', 'release-demo');
const DEMO_APP = join(REPO, 'demo-apps', 'release-demo');
const FIXTURES = join(REPO, 'tests', 'fixtures', 'release-demo-pipeline');
/** The committed V1 snapshot of the requirements document; the repository's docs/requirements.md is V2. */
const V1_DOCUMENT = join(SOURCE_PROJECT, 'documents', 'sources', '6b8f32f954ce53d4622686acaec13abe49fc5a6ffb5b5ef73658c9db034a62ed.md');
const DOCUMENT_ID = 'release-demo-requirements';
const REVIEWER = 'Pipeline Test';
const BUDGET = {
  maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
  maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
};
const STEP_TIMEOUT = 120_000;

type DemoModule = { createDemoHandler: (version: string) => RequestListener };
const loadDemo = (serverFile: string) => import(pathToFileURL(serverFile).href) as Promise<DemoModule>;

/** Paths, sizes and modification times of every file under a folder, ignored ones included (criterion 4). */
const fingerprint = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).sort()
  .map((f) => { const s = statSync(join(dir, f)); return `${f} ${s.size} ${s.mtimeMs}`; });

/** Run one CLI command and capture everything it prints, Playwright's streamed output included. */
async function cli(command: () => number | Promise<number>): Promise<{ code: number; out: string }> {
  const chunks: string[] = [];
  const line = (...args: unknown[]) => { chunks.push(`${args.join(' ')}\n`); };
  const write = (chunk: unknown): boolean => { chunks.push(String(chunk)); return true; };
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(line), vi.spyOn(console, 'error').mockImplementation(line),
    vi.spyOn(process.stdout, 'write').mockImplementation(write), vi.spyOn(process.stderr, 'write').mockImplementation(write),
  ];
  try {
    return { code: await command(), out: chunks.join('') };
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
}

/** Criterion 3: say clearly when the Playwright browser is missing instead of failing later in every execution. */
async function requireBrowser(): Promise<void> {
  try {
    await (await chromium.launch()).close();
  } catch (err) {
    if (!/Executable doesn't exist/.test((err as Error).message)) throw err;
    throw new Error(`The Playwright browser is not installed, so this test cannot run. Install it with: npx playwright install chromium\n${(err as Error).message}`);
  }
}

describe('Release Demo whole pipeline, V1 then V2 (T3)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let baseUrl: string;
  let repositoryBefore: string[];
  let app: RequestListener;
  const servers: Server[] = [];
  const handlers = {} as Record<'v1' | 'v2' | 'v2Regressed', RequestListener>;
  const modelRequests: string[] = [];

  const read = (path: string) => JSON.parse(readFileSync(join(workspace, path), 'utf-8'));
  const listen = async (host: string, port: number) => {
    const server = createServer((req, res) => app(req, res));
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
    servers.push(server);
    return (server.address() as AddressInfo).port;
  };

  /** The OpenAI adapter on a fake client that returns the fixed scenario set of one fixture file. */
  const fakeAdapter = (fixture: string) => createOpenAIAdapter(() => ({
    responses: {
      create: async (body) => {
        modelRequests.push(JSON.stringify(body));
        return {
          id: 'resp', status: 'completed',
          output: [{ type: 'message', id: 'msg', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: readFileSync(join(FIXTURES, fixture), 'utf-8'), annotations: [] }] }],
          usage: { input_tokens: 500, output_tokens: 200, total_tokens: 700 },
        } as never;
      },
    },
  }));

  const importDocument = () => cli(() => executeRequirementsCommand({ action: 'import', configPath, documentId: DOCUMENT_ID }));
  const run = (releaseId: string) => cli(() => executeRunCommand(configPath, root, releaseId));
  const report = (releaseId: string) => cli(() => executeReleaseReportCommand({ configPath, releaseId }));
  const review = (decision: 'confirm' | 'keep' | 'retire', ids: string[], reason: string) =>
    cli(() => executeReleaseReviewCommand({ configPath, releaseId: 'v2', reviewer: REVIEWER, reason, decision, ids }));

  /** plan (fake AI) → generate → validate (3 real executions) → approve; returns the plan ID. */
  async function planToApproval(fixture: string, requirementIds: string[], explorationId: string, scenarioIds: string[]): Promise<string> {
    const requestsBefore = modelRequests.length;
    const planned = await cli(() => executePlanCommand({ configPath, rootDir: root, adapter: fakeAdapter(fixture), requirementIds, explorationIds: [explorationId] }));
    expect(planned.code, planned.out).toBe(0);
    expect(modelRequests.length - requestsBefore).toBe(1);
    const planId = /(plan-\d{8}T\d{6}Z-[0-9a-f]{6})\.json/.exec(planned.out)![1];
    const plan = read(`specs/candidates/${planId}.json`);
    expect(plan).toMatchObject({ stopReason: 'completed', rejected: [] });
    expect(plan.scenarios.map((s: { scenarioId: string }) => s.scenarioId)).toEqual(scenarioIds);
    expect(JSON.stringify(plan.scenarios)).not.toContain('needs-observation');

    const generated = await cli(() => executeGenerateCommand({ configPath, planId, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain(`Candidates: ${scenarioIds.length} written, 0 skipped`);

    const validated = await cli(() => executeValidateCommand({ configPath, planId, rootDir: root }));
    expect(validated.code, validated.out).toBe(0);
    for (const s of read(`specs/candidates/${planId}.json`).scenarios) {
      expect(s.validation.runs.map((r: { testStatus: string }) => r.testStatus), s.scenarioId).toEqual(['passed', 'passed', 'passed']);
    }

    const approved = await cli(() => executeApproveCommand({ configPath, scenarioIds, reviewer: REVIEWER }));
    expect(approved.code, approved.out).toBe(0);
    for (const id of scenarioIds) expect(existsSync(join(workspace, 'tests', 'approved', `${id}.spec.ts`)), id).toBe(true);
    return planId;
  }

  beforeAll(async () => {
    await requireBrowser();
    repositoryBefore = [...fingerprint(SOURCE_PROJECT), ...fingerprint(DEMO_APP)];

    root = mkdtempSync(join(tmpdir(), 'qa-t3-pipeline-'));
    // T11a: @playwright/test must not be found from the temporary folder (a node_modules above it, or a global
    // or inherited copy): that would hide whether the test files find it through the runner's NODE_PATH.
    let found = '';
    try { found = createRequire(join(root, 'probe.cjs')).resolve('@playwright/test'); } catch (err) { if ((err as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND') throw err; }
    expect(found, `@playwright/test must not be found from ${root}, but it resolves to ${found}`).toBe('');
    const demo = await loadDemo(join(DEMO_APP, 'server.mjs'));
    handlers.v1 = demo.createDemoHandler('v1');
    handlers.v2 = demo.createDemoHandler('v2');
    // A temporary V2 copy with the planted regression re-introduced: the empty-password message loses its full stop.
    const regressed = join(root, 'demo-v2-regressed');
    cpSync(join(DEMO_APP, 'v2'), join(regressed, 'v2'), { recursive: true });
    const server = readFileSync(join(DEMO_APP, 'server.mjs'), 'utf-8');
    const v2 = server.indexOf('  v2: {');
    const planted = server.slice(0, v2) + server.slice(v2).replace("emptyPasswordMessage: 'Password is required.'", "emptyPasswordMessage: 'Password is required'");
    expect(planted !== server, 'cannot plant the regression: the V2 settings in server.mjs changed').toBe(true);
    writeFileSync(join(regressed, 'server.mjs'), planted);
    handlers.v2Regressed = (await loadDemo(join(regressed, 'server.mjs'))).createDemoHandler('v2');
    // The demo app, starting as V1: one port on the IPv4 and IPv6 loopback addresses, as server.mjs listens.
    app = handlers.v1;
    const port = await listen('127.0.0.1', 0);
    await listen('::1', port).catch(() => undefined); // no IPv6 loopback: IPv4 only, as server.mjs does
    baseUrl = `http://localhost:${port}`;

    // The temporary platform root (.env, config/; no node_modules) and the project copy: V1 document, no candidates.
    mkdirSync(join(root, 'config'));
    copyFileSync(join(REPO, 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify(BUDGET));
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-fake-t3-pipeline\nRELEASE_DEMO_USERNAME=release_tester\nRELEASE_DEMO_PASSWORD=rt-pass-2026\n');
    workspace = join(root, 'client-copy-of-release-demo');
    mkdirSync(join(workspace, 'docs'), { recursive: true });
    mkdirSync(join(workspace, 'tests', 'approved'), { recursive: true });
    configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({ ...JSON.parse(readFileSync(join(SOURCE_PROJECT, 'project.config.json'), 'utf-8')), baseUrl }));
    copyFileSync(V1_DOCUMENT, join(workspace, 'docs', 'requirements.md'));
    copyFileSync(join(SOURCE_PROJECT, 'tests', 'approved', 'smoke.spec.ts'), join(workspace, 'tests', 'approved', 'smoke.spec.ts'));
    cpSync(join(FIXTURES, 'observations'), join(workspace, 'observations'), { recursive: true });
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    expect(servers.some((s) => s.listening)).toBe(false);
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it('V1: imports the V1 document', async () => {
    const { code, out } = await importDocument();
    expect(code, out).toBe(0);
    for (const id of ['DEMO-001', 'DEMO-002', 'DEMO-003', 'DEMO-004']) expect(out).toMatch(new RegExp(`${id}\\s+new`));
  });

  it('V1: plans with the fake AI, generates, validates 3 times against demo V1 and approves', async () => {
    await planToApproval('model-output-v1.json', ['DEMO-001', 'DEMO-002', 'DEMO-003', 'DEMO-004'], 'exp-v1', ['SCN-0001', 'SCN-0002', 'SCN-0003', 'SCN-0004', 'SCN-0005', 'SCN-0006']);
    expect(modelRequests[0]).toContain('DEMO-004: Add a task with a required title');
  }, STEP_TIMEOUT);

  it('V1: release create v1, run --release v1 and release report v1 gives PASS', async () => {
    const created = await cli(() => executeReleaseCreateCommand({ configPath, releaseId: 'v1' }));
    expect(created.code, created.out).toBe(0);
    expect(read('releases/v1.json')).toMatchObject({ previousReleaseId: null, affectedTests: [], needsTests: [] });
    const ran = await run('v1');
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toContain('recorded in release v1 (passed, 7 tests)');
    const reported = await report('v1');
    expect(reported.code, reported.out).toBe(0);
    expect(reported.out).toContain('Result: PASS (0 regression(s))');
  }, STEP_TIMEOUT);

  it('V2: imports V2; release create v2 flags DEMO-003 retired, DEMO-004 changed and DEMO-005 new', async () => {
    copyFileSync(join(SOURCE_PROJECT, 'docs', 'requirements.md'), join(workspace, 'docs', 'requirements.md'));
    const imported = await importDocument();
    expect(imported.code, imported.out).toBe(0);
    const created = await cli(() => executeReleaseCreateCommand({ configPath, releaseId: 'v2' }));
    expect(created.code, created.out).toBe(0);
    const v2 = read('releases/v2.json');
    expect(v2.previousReleaseId).toBe('v1');
    expect(Object.fromEntries(v2.comparison.map((c: { requirementId: string; classification: string }) => [c.requirementId, c.classification]))).toEqual({
      'DEMO-001': 'unchanged', 'DEMO-002': 'unchanged', 'DEMO-003': 'retired', 'DEMO-004': 'changed', 'DEMO-005': 'new',
    });
    expect(v2.affectedTests.map((t: { scenarioId: string }) => t.scenarioId)).toEqual(['SCN-0004', 'SCN-0005', 'SCN-0006']);
    expect(v2.needsTests).toEqual(['DEMO-004', 'DEMO-005']);
  }, STEP_TIMEOUT);

  it('V2: reviews as in audit B (confirm both changes, retire the obsolete tests, keep the add-task test)', async () => {
    const steps = [
      await review('confirm', ['DEMO-003', 'DEMO-004'], 'V2 document retires DEMO-003 and changes the empty-title message'),
      await review('retire', ['SCN-0004', 'SCN-0006'], 'obsolete in V2'),
      await review('keep', ['SCN-0005'], 'adding a task is unchanged in V2'),
    ];
    for (const { code, out } of steps) expect(code, out).toBe(0);
    expect(steps[2].out).toContain('Still pending in release v2: 0');
    expect(readdirSync(join(workspace, 'tests', 'retired')).sort()).toEqual(['SCN-0004.spec.ts', 'SCN-0006.spec.ts']);
    expect(existsSync(join(workspace, 'tests', 'approved', 'SCN-0004.spec.ts'))).toBe(false);
  }, STEP_TIMEOUT);

  it('V2: plans, generates, validates against demo V2 and approves tests for DEMO-004 (v2) and DEMO-005', async () => {
    app = handlers.v2;
    await planToApproval('model-output-v2.json', ['DEMO-004', 'DEMO-005'], 'exp-v2', ['SCN-0007', 'SCN-0008']);
  }, STEP_TIMEOUT);

  it('V2: against a V2 copy with a planted regression, release report v2 gives FAIL and names it', async () => {
    app = handlers.v2Regressed;
    const ran = await run('v2');
    expect(ran.code, ran.out).toBe(1);
    expect(ran.out).toContain('recorded in release v2 (failed, 7 tests)');
    const { code, out } = await report('v2');
    expect(code, out).toBe(1);
    expect(out).toContain('REGRESSION: SCN-0003.spec.ts > SCN-0003: Prevent login when the password is empty');
    expect(out).toContain('Result: FAIL (1 regression(s))');
    expect(readFileSync(join(workspace, 'releases', 'v2-report.md'), 'utf-8'))
      .toMatch(/\| SCN-0003\.spec\.ts > SCN-0003: Prevent login when the password is empty \| SCN-0003 \| passed \| failed \| \*\*newly failing: regression\*\* \|/);
  }, STEP_TIMEOUT);

  it('V2: against the real V2, release report v2 gives PASS', async () => {
    app = handlers.v2;
    const ran = await run('v2');
    expect(ran.code, ran.out).toBe(0);
    const { code, out } = await report('v2');
    expect(code, out).toBe(0);
    expect(out).toContain('Tests: 5 still passing, 2 retired, 2 new');
    expect(out).toContain('Pending reviews: 0; needs tests: none');
    expect(out).toContain('Result: PASS (0 regression(s))');
  }, STEP_TIMEOUT);

  it('used no live AI and left the repository unchanged', () => {
    expect(modelRequests).toHaveLength(2);
    expect([...fingerprint(SOURCE_PROJECT), ...fingerprint(DEMO_APP)]).toEqual(repositoryBefore);
  });
});
