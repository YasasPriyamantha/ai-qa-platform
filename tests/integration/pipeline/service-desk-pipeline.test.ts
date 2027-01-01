/**
 * Multi-actor whole-pipeline test on Service Desk (Phase 9 tasks P7 and P8): the twin of release-demo-pipeline.test.ts (T3) for
 * import → plan → generate → validate → approve → release create → run --release → release report, with a planted bug
 * that release v2 must report as a regression at the step of the actor it affects, and a second one in the same journey
 * that release v3 must report as a new failure (Phase 10 T4).
 *
 * `plan` uses the OpenAI adapter on a fake client that returns tests/fixtures/service-desk-pipeline/model-output.json (the
 * approved and rejected journeys and the access rules), so there is no live AI. The requirements are a fixed copy in the
 * same folder, and the exploration record there holds snapshots of the running app. Works only in os.tmpdir(). The app runs
 * in this process on one random localhost port; switching the served handler stands in for restarting it with a bug
 * switch. Needs the Playwright browser. Three more tests run live J02 answers after their repairs (P16 fix 4 and fix 5), each in a project of its own.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type RequestListener, type Server } from 'node:http';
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
import { executeReleaseCreateCommand, executeReleaseReportCommand } from '../../../src/cli/release-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { checkScenario, loadObservation } from '../../../src/planning/planner.js';
import type { PlannedScenario } from '../../../src/planning/scenario.js';

const REPO = process.cwd();
const SOURCE_PROJECT = join(REPO, 'project-data', 'service-desk');
const DEMO_APP = join(REPO, 'demo-apps', 'service-desk');
const FIXTURES = join(REPO, 'tests', 'fixtures', 'service-desk-pipeline');
const LIVE_J02 = join(REPO, 'tests', 'fixtures', 'live-j02');
const DOCUMENT_ID = 'service-desk-requirements';
const BUDGET = {
  maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
  maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
};
const APPROVAL_TIMEOUT = 360_000;
const RUN_TIMEOUT = 180_000;

const J01 = 'SCN-0001.spec.ts > SCN-0001: J01 An approved request is accepted, booked and shown to the customer';
const J02 = 'SCN-0002.spec.ts > SCN-0002: J02 A rejected request is shown to the customer and not to a worker';
const SCENARIO_IDS = ['SCN-0001', 'SCN-0002', 'SCN-0003'];
/** The step titles as the generator writes them. */
const NOTIFICATION_STEP = '[32] worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}" (SD-022)';
const HIDDEN_ROW_STEP = '[34] worker1: expect row containing "{{saved:number}}" hidden (no requirement)';
const BOOKED_TIME_STEP = '[53] customer1: expect text "Booked time: 10:00" (SD-010)';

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

describe('Service Desk whole pipeline with several actors (P7+P8)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let repositoryBefore: string[];
  let createServiceDeskHandler: (options?: { bug?: string }) => RequestListener;
  let app: RequestListener;
  const servers: Server[] = [];
  const modelRequests: string[] = [];

  const repositoryState = () => [SOURCE_PROJECT, DEMO_APP, FIXTURES, LIVE_J02].flatMap(fingerprint);
  const read = (path: string) => JSON.parse(readFileSync(join(workspace, path), 'utf-8'));
  const listen = async (host: string, port: number) => {
    const server = createServer((req, res) => app(req, res));
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
    servers.push(server);
    return (server.address() as AddressInfo).port;
  };

  /** The OpenAI adapter on a fake client that returns the fixed scenario set. */
  const fakeAdapter = () => createOpenAIAdapter(() => ({
    responses: {
      create: async (body) => {
        modelRequests.push(JSON.stringify(body));
        return {
          id: 'resp', status: 'completed',
          output: [{ type: 'message', id: 'msg', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: readFileSync(join(FIXTURES, 'model-output.json'), 'utf-8'), annotations: [] }] }],
          usage: { input_tokens: 500, output_tokens: 200, total_tokens: 700 },
        } as never;
      },
    },
  }));

  const createRelease = async (releaseId: string) => {
    const created = await cli(() => executeReleaseCreateCommand({ configPath, releaseId }));
    expect(created.code, created.out).toBe(0);
  };
  const run = (releaseId?: string) => cli(() => executeRunCommand(configPath, root, releaseId));
  const report = (releaseId: string) => cli(() => executeReleaseReportCommand({ configPath, releaseId }));
  /** The lines that hold `text`, trimmed; printed too, so that the test log shows them. */
  const linesWith = (out: string, text: string) => {
    const lines = out.split(/\r?\n/).filter((l) => l.includes(text)).map((l) => l.trim());
    console.log(lines.join('\n'));
    return lines;
  };

  /** Runs the approved tests against the app with a bug switch: only `title` fails, at `step`. */
  async function expectOnlyFailure(bug: string, title: string, step: string): Promise<void> {
    app = createServiceDeskHandler({ bug });
    const { code, out } = await run();
    expect(code, out).toBe(1);
    expect(linesWith(out, 'failed at step: ')).toEqual([`failed at step: ${step}`]);
    expect(out).toMatch(/Failed tests:\r?\n/);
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

    // The temporary platform root (.env, config/) and the project: the fixed document and no approved tests.
    root = mkdtempSync(join(tmpdir(), 'qa-p8-pipeline-'));
    mkdirSync(join(root, 'config'));
    copyFileSync(join(REPO, 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify(BUDGET));
    writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-fake-p8-pipeline',
      ...[['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']]
        .flatMap(([name, account]) => [`SERVICE_DESK_${name}_USERNAME=${account}`, `SERVICE_DESK_${name}_PASSWORD=${passwordOf(account)}`])].join('\n'));
    workspace = join(root, 'service-desk-copy');
    mkdirSync(join(workspace, 'docs'), { recursive: true });
    mkdirSync(join(workspace, 'tests', 'approved'), { recursive: true });
    configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      ...JSON.parse(readFileSync(join(SOURCE_PROJECT, 'project.config.json'), 'utf-8')),
      baseUrl: `http://localhost:${port}`,
      signInPages: ['/login'],
      documents: [{ documentId: DOCUMENT_ID, sourcePath: 'docs/requirements.md', format: 'markdown' }],
    }));
    copyFileSync(join(FIXTURES, 'requirements.md'), join(workspace, 'docs', 'requirements.md'));
    cpSync(join(FIXTURES, 'observations'), join(workspace, 'observations'), { recursive: true });
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    expect(servers.some((s) => s.listening)).toBe(false);
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('imports the fixed document', async () => {
    const { code, out } = await cli(() => executeRequirementsCommand({ action: 'import', configPath, documentId: DOCUMENT_ID }));
    expect(code, out).toBe(0);
    for (let n = 1; n <= 25; n++) expect(out).toMatch(new RegExp(`SD-${String(n).padStart(3, '0')}\\s+new`));
  });

  it('plans with the fake AI, generates, validates 3 of 3 and approves both journeys and the access rules', async () => {
    const output = JSON.parse(readFileSync(join(FIXTURES, 'model-output.json'), 'utf-8')) as { scenarios: Array<{ requirementIds: string[] }> };
    const requirementIds = [...new Set(output.scenarios.flatMap((s) => s.requirementIds))].sort();
    const planned = await cli(() => executePlanCommand({ configPath, rootDir: root, adapter: fakeAdapter(), requirementIds, explorationIds: ['exp-v1'] }));
    expect(planned.code, planned.out).toBe(0);
    const planId = /(plan-\d{8}T\d{6}Z-[0-9a-f]{6})\.json/.exec(planned.out)![1];
    const plan = read(`specs/candidates/${planId}.json`);
    expect(plan).toMatchObject({ stopReason: 'completed', rejected: [] });
    expect(plan.scenarios.map((s: { scenarioId: string }) => s.scenarioId)).toEqual(SCENARIO_IDS);
    expect(JSON.stringify(plan.scenarios)).not.toContain('needs-observation');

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
    for (const id of SCENARIO_IDS) expect(existsSync(join(workspace, 'tests', 'approved', `${id}.spec.ts`)), id).toBe(true);
  }, APPROVAL_TIMEOUT);

  it('release v1 gives PASS', async () => {
    await createRelease('v1');
    const ran = await run('v1');
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toContain('recorded in release v1 (passed, 3 tests)');
    const { code, out } = await report('v1');
    expect(code, out).toBe(0);
    expect(linesWith(out, 'Result: ')).toEqual(['Result: PASS (0 regression(s))']);
  }, RUN_TIMEOUT);

  it('release v2 with no-worker-notification gives FAIL and names the notification step of worker1', async () => {
    app = createServiceDeskHandler({ bug: 'no-worker-notification' });
    await createRelease('v2');
    const ran = await run('v2');
    expect(ran.code, ran.out).toBe(1);
    expect(ran.out).toContain('recorded in release v2 (failed, 3 tests)');
    const { code, out } = await report('v2');
    expect(code, out).toBe(1);
    expect(linesWith(out, 'REGRESSION: ')).toEqual([`REGRESSION: ${J01} (failed at step: ${NOTIFICATION_STEP})`]);
    expect(linesWith(out, 'Result: ')).toEqual(['Result: FAIL (1 regression(s))']);
    // J02 and the access rules pass.
    expect(read('releases/v2.json').runs.at(-1).tests.map((t: { scenarioId: string; status: string }) => `${t.scenarioId} ${t.status}`).sort())
      .toEqual(['SCN-0001 failed', 'SCN-0002 passed', 'SCN-0003 passed']);
  }, RUN_TIMEOUT);

  it('release v3 with a second fault in J01 records both failed checks and reports the new one (Phase 10 T4)', async () => {
    const handler = createServiceDeskHandler({ bug: 'no-worker-notification' });
    // The whole paragraph: customer1's notification also holds "10:00". The request body is left alone: the app reads it.
    app = (req, res) => {
      const end = res.end.bind(res) as (body?: unknown) => typeof res;
      res.end = ((body?: unknown) => end(typeof body === 'string' ? body.replaceAll('<p>Booked time: 10:00</p>', '<p>Booked time: 11:00</p>') : body)) as typeof res.end;
      handler(req, res);
    };
    await createRelease('v3');
    const ran = await run('v3');
    expect(ran.code, ran.out).toBe(1);
    expect(linesWith(ran.out, 'failed at step: ')).toEqual([NOTIFICATION_STEP, BOOKED_TIME_STEP].map((step) => `failed at step: ${step}`));
    expect(linesWith(ran.out, '      error: ')).toEqual([expect.stringMatching(/^error: .*toBeVisible/), expect.stringMatching(/^error: .*toBeVisible/)]);

    const { tests } = read('releases/v3.json').runs.at(-1);
    const { failedStep, failedSteps } = tests.find((t: { scenarioId: string }) => t.scenarioId === 'SCN-0001');
    console.log(JSON.stringify(failedSteps, null, 2));
    expect(failedStep).toBe(NOTIFICATION_STEP);
    expect(failedSteps).toEqual([NOTIFICATION_STEP, BOOKED_TIME_STEP].map((title) => ({ title, error: expect.stringMatching(/toBeVisible/) })));
    // J02 and the access rules pass, as in v2.
    expect(tests.map((t: { scenarioId: string; status: string }) => `${t.scenarioId} ${t.status}`).sort()).toEqual(['SCN-0001 failed', 'SCN-0002 passed', 'SCN-0003 passed']);

    const { code, out } = await report('v3');
    expect(code, out).toBe(1);
    expect(linesWith(out, 'NEW FAILURE: ')).toEqual([`NEW FAILURE: ${J01} (failed at step: ${BOOKED_TIME_STEP})`]);
    expect(linesWith(out, 'FAILED STEP: ')).toEqual([NOTIFICATION_STEP, BOOKED_TIME_STEP].map((step) => `FAILED STEP: ${J01} › ${step}`));
    expect(linesWith(out, 'REGRESSION: ')).toEqual([]);
    expect(linesWith(out, 'Result: ')).toEqual(['Result: FAIL (1 regression(s))']);
  }, RUN_TIMEOUT);

  it('rejected-visible-to-worker fails only J02, where worker1 must not see the request', async () => {
    await expectOnlyFailure('rejected-visible-to-worker', J02, HIDDEN_ROW_STEP);
  }, RUN_TIMEOUT);

  it('wrong-booking-time fails only J01, where customer1 reads the booked time', async () => {
    await expectOnlyFailure('wrong-booking-time', J01, BOOKED_TIME_STEP);
  }, RUN_TIMEOUT);

  it('the live J02 main path, which failed 3 of 3, passes 3 of 3 after its heading and list-item repairs (P16 fix 4)', async () => {
    app = createServiceDeskHandler();
    const json = (...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf-8'));
    const project = join(root, 'service-desk-j02');
    for (const dir of [['requirements'], ['specs', 'candidates'], ['tests', 'approved']]) mkdirSync(join(project, ...dir), { recursive: true });
    const j02Config = join(project, 'project.config.json');
    writeFileSync(j02Config, readFileSync(configPath));
    const planning = join(REPO, 'tests', 'fixtures', 'journey-planning');
    for (const file of ['registry.json', 'sections.json']) copyFileSync(join(planning, file), join(project, 'requirements', file));
    const key = 'service-desk-journeys#J02';
    const journey = json(LIVE_J02, 'journeys.json').journeys[key];
    writeFileSync(join(project, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: { [key]: journey } }));

    const { tries: _t, repair: _r, ...plan } = json(LIVE_J02, 'plans', 'plan-20261227T025025Z-b6a7ad.json');
    // The scenario as the model wrote it: without the platform's fields, and with every step field.
    const { scenarioId, requirementVersions: _rv, sectionVersions: _sv, status: _s, candidateFile: _c, validation: _v, adjustments: _a, journey: _j, steps, ...rest } = plan.scenarios[0];
    const model = { ...rest, journeyPath: 'main', steps: steps.map(({ locatorSource: _l, ...step }: Record<string, unknown>) => ({ within: null, items: null, wait: null, ...step })) } as PlannedScenario;
    const requirements = json(planning, 'registry.json').requirements;
    const checked = checkScenario(model, new Map(plan.requirementIds.map((id: string) => [id, requirements[id]])), plan.explorationIds.map((id: string) => loadObservation(LIVE_J02, id)),
      json(configPath).actors, json(planning, 'sections.json').sections, { journey, pathIds: ['J02-A', 'J02-B'] }, []);
    if ('reasons' in checked) throw new Error(checked.reasons.join('\n'));
    const kept = checked.scenario;
    expect(kept.adjustments).toEqual(expect.arrayContaining([expect.stringMatching(/^step 65: text "Notifications" checked as heading /), expect.stringMatching(/^step 93: list item containing .* removed/)]));
    writeFileSync(join(project, 'specs', 'candidates', `${plan.planId}.json`), JSON.stringify({ ...plan, status: 'draft', scenarios: [{ scenarioId, ...kept }] }));

    const generated = await cli(() => executeGenerateCommand({ configPath: j02Config, planId: plan.planId, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain('Candidates: 1 written, 0 skipped');
    const validated = await cli(() => executeValidateCommand({ configPath: j02Config, planId: plan.planId, rootDir: root }));
    const { validation } = json(project, 'specs', 'candidates', `${plan.planId}.json`).scenarios[0];
    const statuses = validation.runs.map((r: { testStatus: string }) => r.testStatus);
    console.log(`J02 ${scenarioId}: ${validation.verdict} (${statuses.join(', ')})\n${kept.adjustments?.join('\n')}`);
    expect(validated.code, validated.out).toBe(0);
    expect(statuses).toEqual(['passed', 'passed', 'passed']);
  }, 120_000);

  it.each<[string, string, string, boolean, RegExp[]]>([
    ['round 1 of plan 6c7a4d, with the simulated run-marker repair,', 'j02-6c7a4d', 'plan-20261227T042009Z-6c7a4d.json', true, [/^step 16: text "Submitted" checked inside the row /, /^step 51: text "Rejected" checked inside the row /]],
    ['round 1 of plan b6a7ad', 'j02-b6a7ad', 'plan-20261227T025025Z-b6a7ad.json', false, [/^step 22: text "All requests" checked as heading /]],
  ])('the live J02 answer of %s is kept and passes 3 of 3 (P16 fix 5)', async (_name, folder, file, marked, lines) => {
    app = createServiceDeskHandler();
    const json = (...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf-8'));
    const project = join(root, folder);
    for (const dir of [['requirements'], ['specs', 'candidates'], ['tests', 'approved']]) mkdirSync(join(project, ...dir), { recursive: true });
    const projectConfig = join(project, 'project.config.json');
    writeFileSync(projectConfig, readFileSync(configPath));
    const planning = join(REPO, 'tests', 'fixtures', 'journey-planning');
    for (const name of ['registry.json', 'sections.json']) copyFileSync(join(planning, name), join(project, 'requirements', name));
    const key = 'service-desk-journeys#J02';
    const journey = json(LIVE_J02, 'journeys.json').journeys[key];
    writeFileSync(join(project, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: { [key]: journey } }));

    const { tries, repair: _r, ...plan } = json(LIVE_J02, 'plans', file);
    const model = tries[0].scenario as PlannedScenario;
    // The repair that the run-marker reason asks for, simulated: the typed Title and the text checks of exactly that title.
    const title = 'Repair garden fence';
    const steps = model.steps.map((s) => (marked && s.value === title && (s.action === 'fill' || s.assertion === 'text') ? { ...s, value: `${title} {{run}}` } : s));
    expect(steps.some((s) => s.action === 'fill' && s.value === `${title} {{run}}`)).toBe(true);
    const requirements = json(planning, 'registry.json').requirements;
    const checked = checkScenario({ ...model, steps }, new Map(plan.requirementIds.map((id: string) => [id, requirements[id]])), plan.explorationIds.map((id: string) => loadObservation(LIVE_J02, id)),
      json(configPath).actors, json(planning, 'sections.json').sections, { journey, pathIds: [] }, []);
    if ('reasons' in checked) throw new Error(checked.reasons.join('\n'));
    const kept = checked.scenario;
    expect(kept.adjustments).toEqual(expect.arrayContaining(lines.map((line) => expect.stringMatching(line))));
    writeFileSync(join(project, 'specs', 'candidates', file), JSON.stringify({ ...plan, status: 'draft', scenarios: [{ scenarioId: 'SCN-0001', ...kept }] }));

    const generated = await cli(() => executeGenerateCommand({ configPath: projectConfig, planId: plan.planId, replace: false, rootDir: root }));
    expect(generated.code, generated.out).toBe(0);
    expect(generated.out).toContain('Candidates: 1 written, 0 skipped');
    const validated = await cli(() => executeValidateCommand({ configPath: projectConfig, planId: plan.planId, rootDir: root }));
    const { validation } = json(project, 'specs', 'candidates', file).scenarios[0];
    const statuses = validation.runs.map((r: { testStatus: string }) => r.testStatus);
    console.log(`J02 ${folder}: ${validation.verdict} (${statuses.join(', ')})\n${kept.adjustments?.join('\n')}`);
    expect(validated.code, validated.out).toBe(0);
    expect(statuses).toEqual(['passed', 'passed', 'passed']);
  }, 120_000);

  it('used no live AI and left the repository unchanged', () => {
    expect(modelRequests).toHaveLength(1);
    expect(repositoryState()).toEqual(repositoryBefore);
  });
});
