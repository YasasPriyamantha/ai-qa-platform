/**
 * Unit tests for release runs and the release report (Task R3, DEC-043 §3.5–§3.6).
 *
 * Each test builds a temporary workspace in os.tmpdir() with a plan file and release
 * records holding fake run summaries; `run --release` uses a mocked Playwright runner.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

vi.mock('../../../src/test-execution/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/test-execution/index.js')>();
  // The pre-flight check is reachable unless a test says otherwise (it is tested against real sockets in reachability.test.ts).
  return { ...actual, runPlaywrightTests: vi.fn(), checkTargetReachable: vi.fn(async () => null) };
});

const { runPlaywrightTests, checkTargetReachable, ProcessStartupError } = await import('../../../src/test-execution/index.js');
const { executeRunCommand } = await import('../../../src/cli/run-command.js');
const { executeReleaseReportCommand } = await import('../../../src/cli/release-command.js');
const { parseArgs } = await import('../../../src/cli/args.js');
const { buildReleaseReport } = await import('../../../src/releases/report.js');
const { RELEASE_RECORD } = await import('../../../src/releases/release.js');

type Status = 'passed' | 'failed' | 'skipped' | 'interrupted';
type Run = { runId: string; finishedAt: string; runStatus: string; reportStatus: string; tests: object[] };

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
const releaseFile = (id: string) => join(workspace, 'releases', `${id}.json`);
const reportFile = (id: string) => join(workspace, 'releases', `${id}-report.md`);
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));

const test = (file: string, status: Status) => ({
  file, title: `${file} > checks it`, scenarioId: /^SCN-\d{4}/.exec(file)?.[0] ?? null, status,
});
const run = (runId: string, tests: object[], runStatus = tests.some((t) => (t as { status: string }).status !== 'passed') ? 'failed' : 'passed', reportStatus = 'complete'): Run =>
  ({ runId, finishedAt: '2026-11-28T00:00:00.000Z', runStatus, reportStatus, tests });

const comparison = (requirementId: string, classification: string, review: string | null = null) =>
  ({ requirementId, classification, previousContentVersion: 1, currentContentVersion: classification === 'changed' ? 2 : 1, review });

function writeRelease(releaseId: string, previousReleaseId: string | null, runs: Run[], extra: object = {}) {
  writeFileSync(releaseFile(releaseId), JSON.stringify({
    schemaVersion: 1, releaseId, projectId: 'demo', createdAt: '2026-11-28T00:00:00.000Z', previousReleaseId,
    target: { baseUrl: 'http://localhost:4310', environment: 'local' }, documents: [], requirements: [],
    comparison: [comparison('REQ-A', 'unchanged'), comparison('REQ-B', 'changed', 'reviewed'), comparison('REQ-C', 'unchanged')],
    affectedTests: [], needsTests: [], reviews: [], runs, ...extra,
  }));
}

const scenario = (n: number, requirementIds: string[]) => ({
  scenarioId: `SCN-000${n}`, title: `Scenario ${n}`, requirementIds, requirementVersions: Object.fromEntries(requirementIds.map((id) => [id, 1])),
  categories: ['functional'], priority: 'high', risk: 'medium', role: null, preconditions: [], testData: [],
  steps: [], expectedResults: [], questions: [], status: 'approved',
  approval: { reviewer: 'Dana', decidedAt: '2026-11-28T00:00:00.000Z', approvedFile: `tests/approved/SCN-000${n}.spec.ts`, approvedSha256: 'x' },
});

beforeEach(() => {
  root = join(tmpdir(), `qa-report-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  workspace = join(root, 'project');
  for (const dir of [join('specs', 'candidates'), join('tests', 'approved'), join('tests', 'retired'), 'releases', 'artifacts']) {
    mkdirSync(join(workspace, dir), { recursive: true });
  }
  configPath = join(workspace, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'http://localhost:4310', environment: 'local',
    allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts', roles: [],
  }));
  writeFileSync(join(workspace, 'specs', 'candidates', 'plan-r3.json'), JSON.stringify({
    schemaVersion: 1, planId: 'plan-r3', projectId: 'demo', status: 'generated', createdAt: '2026-11-28T00:00:00.000Z',
    requirementIds: [], excluded: [], explorationIds: [], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: [scenario(1, ['REQ-A']), scenario(2, ['REQ-A', 'REQ-B']), scenario(3, ['REQ-C'])],
  }));
  logs = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(runPlaywrightTests).mockReset();
  vi.mocked(checkTargetReachable).mockClear();
  rmSync(root, { recursive: true, force: true });
});

const report = () => executeReleaseReportCommand({ configPath, releaseId: 'v2' });
const row = (file: string) => readFileSync(reportFile('v2'), 'utf-8').split('\n').find((l) => l.startsWith(`| ${file} > `)) ?? '';

describe('release report: test classifications (criteria 2, 4)', () => {
  it('classifies each test and separates regressions from requirement-change failures', () => {
    writeRelease('v1', null, [run('run-v1', [
      test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed'),
      test('smoke.spec.ts', 'passed'), test('SCN-0004.spec.ts', 'passed'), test('SCN-0005.spec.ts', 'failed'),
      test('SCN-0006.spec.ts', 'failed'),
    ])]);
    writeFileSync(join(workspace, 'tests', 'retired', 'SCN-0004.spec.ts'), '// retired');
    writeRelease('v2', 'v1', [run('run-v2', [
      test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'failed'), test('SCN-0003.spec.ts', 'failed'),
      test('smoke.spec.ts', 'failed'), test('SCN-0005.spec.ts', 'failed'), test('SCN-0006.spec.ts', 'passed'),
      test('SCN-0007.spec.ts', 'passed'),
    ])]);

    expect(report()).toBe(1);
    expect(row('SCN-0001.spec.ts')).toContain('| still passing |');
    // SCN-0002 is linked to REQ-B, changed in v2: an expected failure, not a regression.
    expect(row('SCN-0002.spec.ts')).toContain('newly failing: affected by requirement change (REQ-B (changed))');
    // SCN-0003's only requirement is unchanged; smoke has no scenario, so no linked requirement.
    expect(row('SCN-0003.spec.ts')).toContain('**newly failing: regression**');
    expect(row('smoke.spec.ts')).toContain('| none | passed | failed | **newly failing: regression** |');
    expect(row('SCN-0005.spec.ts')).toContain('| still failing |');
    expect(row('SCN-0006.spec.ts')).toContain('| fixed |');
    expect(row('SCN-0007.spec.ts')).toContain('| - | passed | new |');
    expect(row('SCN-0004.spec.ts')).toContain('| passed | - | retired |');
    const md = readFileSync(reportFile('v2'), 'utf-8');
    expect(md).toContain('**FAIL**: 2 regression(s), 0 pending review(s), latest run failed.');
    expect(md).toContain('| REQ-B | changed | 1 → 2 | reviewed |');
    expect(md).not.toMatch(/\x1b\[/);
    expect(logs).toContain('REGRESSION: SCN-0003.spec.ts > checks it');
    expect(logs).toContain('Result: FAIL (2 regression(s))');
  });

  it('exits 0 with no regression, no pending review and a passing latest run', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'failed')])]);
    writeRelease('v2', 'v1', [run('run-v2', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed')])]);
    expect(report()).toBe(0);
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('**PASS**');
  });

  it('exits 1 when a review is pending, even with a passing run', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed')])]);
    writeRelease('v2', 'v1', [run('run-v2', [test('SCN-0001.spec.ts', 'passed')])], {
      affectedTests: [{ scenarioId: 'SCN-0002', approvedFile: 'tests/approved/SCN-0002.spec.ts', requirements: [{ requirementId: 'REQ-B', classification: 'changed' }], review: 'pending' }],
    });
    expect(report()).toBe(1);
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('- SCN-0002 (REQ-B changed): keep or retire the test');
  });

  it('exits 1 and lists the test when a baseline test is neither run nor retired (audit B2)', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed')])]);
    // SCN-0002's approved file was lost: the latest run passes without it, and it is not in tests/retired/.
    writeRelease('v2', 'v1', [run('run-v2', [test('SCN-0001.spec.ts', 'passed')])]);
    expect(report()).toBe(1);
    expect(row('SCN-0002.spec.ts')).toContain('| passed | - | not run |');
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('**FAIL**: 0 regression(s), 0 pending review(s), latest run passed; not run: SCN-0002.');
    expect(logs).toContain('NOT RUN: SCN-0002.spec.ts > checks it');
    expect(logs).toContain('Result: FAIL (0 regression(s))');
  });
});

describe('release report: approved tests missing from the latest run (audit B2, T18)', () => {
  // The helpers give approval.decidedAt and every run's finishedAt the same time; these tests move one of them.
  const LATER = '2026-11-29T00:00:00.000Z';
  const planFile = () => join(workspace, 'specs', 'candidates', 'plan-r3.json');
  const approveAt = (n: number, decidedAt: string) => {
    const plan = readJson(planFile());
    plan.scenarios[n - 1].approval.decidedAt = decidedAt;
    writeFileSync(planFile(), JSON.stringify(plan));
  };

  it('exits 1 for a first release whose latest run lacks a test approved before the run', () => {
    writeRelease('v2', null, [{ ...run('run-v2', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed')]), finishedAt: LATER }]);
    expect(report()).toBe(1);
    expect(row('SCN-0003.spec.ts')).toBe('| SCN-0003.spec.ts > SCN-0003: Scenario 3 | SCN-0003 | - | - | not run |');
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('**FAIL**: 0 regression(s), 0 pending review(s), latest run passed; not run: SCN-0003.');
    expect(logs).toContain('NOT RUN: SCN-0003.spec.ts > SCN-0003: Scenario 3');
    expect(logs).toContain('Result: FAIL (0 regression(s))');
  });

  it('exits 1 when a test approved after the baseline run and before the latest run is missing from the latest run', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')])]);
    approveAt(2, '2026-11-28T12:00:00.000Z');
    writeRelease('v2', 'v1', [{ ...run('run-v2', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')]), finishedAt: LATER }]);
    expect(report()).toBe(1);
    expect(row('SCN-0002.spec.ts')).toBe('| SCN-0002.spec.ts > SCN-0002: Scenario 2 | SCN-0002 | - | - | not run |');
    expect(logs).toContain('NOT RUN: SCN-0002.spec.ts > SCN-0002: Scenario 2');
    const built = buildReleaseReport({
      release: readJson(releaseFile('v2')), previous: readJson(releaseFile('v1')), plans: [readJson(planFile())], isRetired: () => false,
    });
    expect(built.tests?.filter((t) => t.classification === 'not run')).toEqual([{
      file: 'SCN-0002.spec.ts', title: 'SCN-0002.spec.ts > SCN-0002: Scenario 2', scenarioId: 'SCN-0002', baseline: null, latest: null,
      classification: 'not run', regression: null, requirementChanges: ['REQ-B (changed)'],
    }]);
  });

  it('does not count a test approved after the latest run finished, and still passes', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')])]);
    approveAt(2, '2026-11-30T00:00:00.000Z');
    writeRelease('v2', 'v1', [{ ...run('run-v2', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')]), finishedAt: LATER }]);
    expect(report()).toBe(0);
    expect(row('SCN-0002.spec.ts')).toBe('');
    expect(logs).not.toContain('NOT RUN');
  });

  it('adds no row for a counted test that is in the latest run', () => {
    writeRelease('v2', null, [{ ...run('run-v2', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')]), finishedAt: LATER }]);
    expect(report()).toBe(0);
    expect(readFileSync(reportFile('v2'), 'utf-8').split('\n').filter((l) => l.startsWith('| SCN-'))).toEqual([
      '| SCN-0001.spec.ts > checks it | SCN-0001 | - | passed | new |',
      '| SCN-0002.spec.ts > checks it | SCN-0002 | - | passed | new |',
      '| SCN-0003.spec.ts > checks it | SCN-0003 | - | passed | new |',
    ]);
  });
});

describe('release report: skipped tests (audit B16)', () => {
  it('labels skipped tests as skipped: passed → skipped stays a regression, skipped → passed is not fixed', () => {
    writeRelease('v1', null, [run('run-v1', [
      test('SCN-0001.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'skipped'), test('smoke.spec.ts', 'skipped'), test('other.spec.ts', 'failed'),
    ], 'failed')]);
    writeRelease('v2', 'v1', [run('run-v2', [
      test('SCN-0001.spec.ts', 'skipped'), test('SCN-0003.spec.ts', 'passed'), test('smoke.spec.ts', 'skipped'),
      test('other.spec.ts', 'skipped'), test('new.spec.ts', 'skipped'),
    ], 'passed')]);
    expect(report()).toBe(1);
    expect(row('SCN-0001.spec.ts')).toContain('| passed | skipped | **newly failing: regression** (skipped) |');
    expect(row('SCN-0003.spec.ts')).toContain('| skipped | passed | skipped in baseline |');
    expect(row('smoke.spec.ts')).toContain('| skipped | skipped | skipped |');
    expect(row('other.spec.ts')).toContain('| failed | skipped | skipped |');
    expect(row('new.spec.ts')).toContain('| - | skipped | new (skipped) |');
    expect(logs).toContain('REGRESSION: SCN-0001.spec.ts > checks it');
    expect(logs).toContain('Tests: 1 newly failing, 3 skipped, 1 new');
    expect(logs).not.toContain('fixed');
  });
});

describe('release report: blocked, missing and baseline runs (criterion 3)', () => {
  it('reports a blocked latest run as blocked, never as passing', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed')])]);
    writeRelease('v2', 'v1', [run('run-v2', [test('SCN-0001.spec.ts', 'passed')], 'passed', 'partial')]);
    expect(report()).toBe(1);
    const md = readFileSync(reportFile('v2'), 'utf-8');
    expect(md).toContain('| Latest | v2 | run-v2 | 2026-11-28T00:00:00.000Z | passed | partial | no (blocked) |');
    expect(md).toContain('The latest run is blocked (passed, report partial); its tests are not compared.');
    expect(md).not.toContain('still passing');
  });

  it('says "no baseline" for a first release and exits 0 when its run passed', () => {
    writeRelease('v2', null, [run('run-v2', [test('SCN-0001.spec.ts', 'passed')])]);
    expect(report()).toBe(0);
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('No baseline: this release has no previous release.');
    expect(logs).toContain('Baseline: no baseline');
  });

  it('says when the previous release has no run, and when the release has no run yet', () => {
    writeRelease('v1', null, []);
    writeRelease('v2', 'v1', []);
    expect(report()).toBe(1);
    const md = readFileSync(reportFile('v2'), 'utf-8');
    expect(md).toContain('No baseline: release v1 has no run.');
    expect(md).toContain('Release v2 has no run yet.');
  });

  it('recomputes "needs tests" from the current plan files and leaves the stored list unchanged (R5 carry-over)', () => {
    writeRelease('v2', null, [run('run-v2', [test('SCN-0001.spec.ts', 'passed')])], {
      requirements: [{ requirementId: 'REQ-D', status: 'active', unresolved: false, contentVersion: 1, sourceContentHash: 'h' }],
      comparison: [comparison('REQ-D', 'new')],
      needsTests: ['REQ-D'],
    });
    report();
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('## Needs tests\n\n- REQ-D\n');
    expect(logs).toContain('needs tests: REQ-D');

    // A test for REQ-D at its release content version is approved after the release was created.
    const plan = readJson(join(workspace, 'specs', 'candidates', 'plan-r3.json'));
    plan.scenarios.push(scenario(4, ['REQ-D']));
    writeFileSync(join(workspace, 'specs', 'candidates', 'plan-r3.json'), JSON.stringify(plan));
    logs = '';
    report();
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain('## Needs tests\n\nNone.\n');
    expect(logs).toContain('needs tests: none');
    expect(readJson(releaseFile('v2')).needsTests).toEqual(['REQ-D']);
  });

  it('refuses when the previous release record is missing, instead of reporting no baseline (audit B14)', () => {
    writeRelease('v2', 'v1', [run('run-v2', [test('SCN-0001.spec.ts', 'passed')])]);
    expect(report()).toBe(1);
    expect(logs).toContain('Report refused: previous release v1 of release v2 is missing');
    expect(existsSync(reportFile('v2'))).toBe(false);
  });

  it('refuses an unknown release', () => {
    expect(executeReleaseReportCommand({ configPath, releaseId: 'v9' })).toBe(1);
    expect(logs).toContain('release v9 does not exist');
  });
});

describe('run --release (criterion 1)', () => {
  function mockRun(suites: object[], exitCode: number, processExtra: object = {}, during: () => Promise<void> = async () => {}) {
    vi.mocked(runPlaywrightTests).mockImplementation(async () => {
      await during();
      const runDirectory = join(workspace, 'artifacts', 'run-1');
      mkdirSync(join(runDirectory, 'html-report'), { recursive: true });
      writeFileSync(join(runDirectory, 'html-report', 'index.html'), '<html></html>');
      const failed = exitCode === 0 ? 0 : 1;
      writeFileSync(join(runDirectory, 'results.json'), JSON.stringify({ stats: { expected: suites.length - failed, unexpected: failed, flaky: 0, skipped: 0, duration: 5 }, errors: [], suites }));
      return {
        runId: 'run-1', runDirectory, projectConfigPath: configPath, projectId: 'demo',
        processResult: { exitCode, signal: null, stdout: '', stderr: '', startTime: '2026-11-28T10:00:00.000Z', endTime: '2026-11-28T10:00:05.000Z', duration: 5000, timedOut: false, ...processExtra },
      };
    });
  }
  const suite = (file: string, status: string) => ({ title: file, file, specs: [{ title: 'checks it', tests: [{ status, results: [{ duration: 1 }] }] }] });

  it('appends a summary from the reconciled run to the release record', async () => {
    writeRelease('v2', null, []);
    mockRun([suite('SCN-0001.spec.ts', 'expected'), suite('smoke.spec.ts', 'unexpected')], 1);
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(readJson(releaseFile('v2')).runs).toEqual([{
      runId: 'run-1', finishedAt: '2026-11-28T10:00:05.000Z', runStatus: 'failed', reportStatus: 'complete',
      tests: [
        { file: 'SCN-0001.spec.ts', title: 'SCN-0001.spec.ts > checks it', scenarioId: 'SCN-0001', status: 'passed' },
        { file: 'smoke.spec.ts', title: 'smoke.spec.ts > checks it', scenarioId: null, status: 'failed' },
      ],
    }]);
    expect(logs).toContain('Run run-1 recorded in release v2 (failed, 2 tests)');
  });

  it('records the step a failed test failed at (Phase 9 Demo task 1)', async () => {
    writeRelease('v2', null, []);
    const steps = [{ title: 'customer1: submit a request', duration: 1 }, { title: 'worker1: accept job REQ-0007', duration: 1, error: { message: 'failed' } }];
    const failing = { title: 'J01.spec.ts', file: 'J01.spec.ts', specs: [{ title: 'checks it', tests: [{ status: 'unexpected', results: [{ duration: 1, steps }] }] }] };
    mockRun([suite('SCN-0001.spec.ts', 'expected'), failing], 1);
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(readJson(releaseFile('v2')).runs[0].tests).toEqual([
      { file: 'SCN-0001.spec.ts', title: 'SCN-0001.spec.ts > checks it', scenarioId: 'SCN-0001', status: 'passed' },
      { file: 'J01.spec.ts', title: 'J01.spec.ts > checks it', scenarioId: null, status: 'failed', failedStep: 'worker1: accept job REQ-0007', failedSteps: [{ title: 'worker1: accept job REQ-0007', error: 'failed' }] },
    ]);
  });

  it('reads a record whose test entries have no failedStep (Phase 9 Demo task 1)', () => {
    writeRelease('v2', null, [run('run-v2', [test('SCN-0001.spec.ts', 'failed')])]);
    expect(RELEASE_RECORD.parse(readJson(releaseFile('v2'))).runs[0].tests[0]).not.toHaveProperty('failedStep');
  });

  it('refuses a release that does not exist before running anything', async () => {
    expect(await executeRunCommand(configPath, root, 'v9')).toBe(1);
    expect(runPlaywrightTests).not.toHaveBeenCalled();
    expect(logs).toContain('Run refused: release v9 does not exist');
  });

  it('refuses an unreachable target before running anything and records nothing in the release (pre-flight)', async () => {
    writeRelease('v2', null, []);
    const before = readFileSync(releaseFile('v2'), 'utf-8');
    const reason = 'Target http://localhost:4310 is not reachable; start the application and try again';
    vi.mocked(checkTargetReachable).mockResolvedValueOnce(reason);
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(checkTargetReachable).toHaveBeenCalledWith('http://localhost:4310');
    expect(runPlaywrightTests).not.toHaveBeenCalled();
    expect(logs).toContain(`Run refused: ${reason}`);
    expect(readFileSync(releaseFile('v2'), 'utf-8')).toBe(before);
  });

  it('refuses missing role credentials before running and records nothing; plain run only warns (audit B5)', async () => {
    writeFileSync(configPath, JSON.stringify({ ...readJson(configPath), roles: [{ roleId: 'tester', name: 'Tester', credentials: { username: 'DEMO_T6_UNSET_USERNAME' } }] }));
    writeRelease('v2', null, []);
    const before = readFileSync(releaseFile('v2'), 'utf-8');
    mockRun([suite('SCN-0001.spec.ts', 'expected')], 0);
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(runPlaywrightTests).not.toHaveBeenCalled();
    expect(logs).toContain('Run refused: role credential variables not set in .env or the environment: DEMO_T6_UNSET_USERNAME');
    expect(readFileSync(releaseFile('v2'), 'utf-8')).toBe(before);
    expect(await executeRunCommand(configPath, root)).toBe(0);
    expect(runPlaywrightTests).toHaveBeenCalledTimes(1);
    expect(logs).toContain('Warning: role credential variables not set in .env or the environment: DEMO_T6_UNSET_USERNAME');
  });

  it('refuses a release that already has a newer release, naming it, and records nothing (audit B6)', async () => {
    writeRelease('v1', null, []);
    writeRelease('v2', 'v1', [], { createdAt: '2026-11-29T00:00:00.000Z' });
    const before = readFileSync(releaseFile('v1'), 'utf-8');
    mockRun([suite('SCN-0001.spec.ts', 'expected')], 0);
    expect(await executeRunCommand(configPath, root, 'v1')).toBe(1);
    expect(runPlaywrightTests).not.toHaveBeenCalled();
    expect(logs).toContain('Run refused: release v1 already has a newer release: v2');
    expect(readFileSync(releaseFile('v1'), 'utf-8')).toBe(before);
  });

  it('holds the run as unfinished while Playwright runs, so a killed CLI leaves it blocked; the end replaces it (audit B7)', async () => {
    writeRelease('v2', null, [run('old', [test('SCN-0001.spec.ts', 'passed')])]);
    let duringRuns: Run[] = [];
    let duringReport = -1;
    // A CLI killed while Playwright runs leaves the record as it is here.
    mockRun([suite('SCN-0001.spec.ts', 'expected')], 0, {}, async () => {
      duringRuns = readJson(releaseFile('v2')).runs;
      duringReport = await report();
    });
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(0);
    expect(duringRuns.map((r) => r.runId)).toEqual(['old', expect.stringMatching(/^unfinished-/)]);
    expect(duringRuns[1]).toMatchObject({ runStatus: 'infrastructure_error', reportStatus: 'failed', tests: [] });
    expect(duringReport).toBe(1);
    expect(logs).toMatch(/Latest run: unfinished-\S+ \(blocked\)/);
    expect(readJson(releaseFile('v2')).runs.map((r: Run) => r.runId)).toEqual(['old', 'run-1']);
    // A run that cannot start replaces its placeholder too.
    vi.mocked(runPlaywrightTests).mockRejectedValueOnce(new ProcessStartupError('spawn failed', {} as never));
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(readJson(releaseFile('v2')).runs.map((r: Run) => [r.runId.startsWith('unfinished-'), r.runStatus])).toEqual([[false, 'passed'], [false, 'passed'], [false, 'infrastructure_error']]);
  });

  it('records a run as infrastructure_error, not failed, when the target is down after it (audit B8)', async () => {
    writeRelease('v2', null, []);
    const reason = 'Target http://localhost:4310 is not reachable; start the application and try again';
    vi.mocked(checkTargetReachable).mockResolvedValueOnce(null).mockResolvedValueOnce(reason);
    mockRun([suite('SCN-0001.spec.ts', 'unexpected')], 1);
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(checkTargetReachable).toHaveBeenCalledTimes(2);
    expect(readJson(releaseFile('v2')).runs).toMatchObject([{ runId: 'run-1', runStatus: 'infrastructure_error', reportStatus: 'complete' }]);
    expect(logs).toContain(`Run recorded as infrastructure_error: ${reason}`);
    expect(await report()).toBe(1);
    expect(logs).toContain('Latest run: run-1 (blocked)');
  });

  it('records a run whose output was incomplete as partial, so the report calls it blocked (audit B10)', async () => {
    writeRelease('v2', null, []);
    mockRun([suite('SCN-0001.spec.ts', 'expected')], 0, { outputIncomplete: true });
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    expect(readJson(releaseFile('v2')).runs).toMatchObject([{ runId: 'run-1', runStatus: 'passed', reportStatus: 'partial' }]);
    expect(await report()).toBe(1);
    expect(logs).toContain('Latest run: run-1 (blocked)');
  });

  it('without --release: parses as before, runs, and writes no release record', async () => {
    expect(parseArgs(['run', '--config', 'p.json'])).toEqual({ command: 'run', runOptions: { configPath: 'p.json' }, errors: [] });
    expect(parseArgs(['run', '--config', 'p.json', '--release', 'v2']).runOptions).toEqual({ configPath: 'p.json', releaseId: 'v2' });
    expect(parseArgs(['run', '--config', 'p.json', '--release']).errors).toEqual(['--release requires a release ID']);
    expect(parseArgs(['release', 'report', '--config', 'p.json', '--release', 'v2']).releaseOptions).toEqual({ action: 'report', configPath: 'p.json', releaseId: 'v2' });
    writeRelease('v2', null, []);
    const before = readFileSync(releaseFile('v2'), 'utf-8');
    mockRun([suite('SCN-0001.spec.ts', 'expected')], 0);
    expect(await executeRunCommand(configPath, root)).toBe(0);
    expect(runPlaywrightTests).toHaveBeenCalledTimes(1);
    expect(checkTargetReachable).not.toHaveBeenCalled();
    expect(readFileSync(releaseFile('v2'), 'utf-8')).toBe(before);
    expect(logs).not.toContain('recorded in release');
    expect(existsSync(reportFile('v2'))).toBe(false);
  });

  describe('run --release --ci-run-url (T16, DEC-050)', () => {
    const CI = 'https://github.com/owner/repo/actions/runs/123';
    const MESSAGE = 'Run refused: --ci-run-url must be an https: address without a user name or password';
    type CiRun = Run & { ciRunUrl?: string };

    it('records the CI address in the final summary, and in the summary of a run that cannot start', async () => {
      expect(parseArgs(['run', '--config', 'p.json', '--release', 'v2', '--ci-run-url', CI]).runOptions).toEqual({ configPath: 'p.json', releaseId: 'v2', ciRunUrl: CI });
      expect(parseArgs(['run', '--config', 'p.json', '--ci-run-url']).errors).toEqual(['--ci-run-url requires a URL']);
      writeRelease('v2', null, []);
      mockRun([suite('SCN-0001.spec.ts', 'expected')], 0);
      expect(await executeRunCommand(configPath, root, 'v2', CI)).toBe(0);
      expect(readJson(releaseFile('v2')).runs).toMatchObject([{ runId: 'run-1', runStatus: 'passed', ciRunUrl: CI }]);
      vi.mocked(runPlaywrightTests).mockRejectedValueOnce(new ProcessStartupError('spawn failed', {} as never));
      expect(await executeRunCommand(configPath, root, 'v2', CI)).toBe(1);
      expect(readJson(releaseFile('v2')).runs.map((r: CiRun) => [r.runStatus, r.ciRunUrl])).toEqual([['passed', CI], ['infrastructure_error', CI]]);
    });

    it('holds the unfinished placeholder with the CI address while the run is going', async () => {
      writeRelease('v2', null, []);
      let duringRuns: CiRun[] = [];
      mockRun([suite('SCN-0001.spec.ts', 'expected')], 0, {}, async () => {
        duringRuns = readJson(releaseFile('v2')).runs;
      });
      expect(await executeRunCommand(configPath, root, 'v2', CI)).toBe(0);
      expect(duringRuns).toMatchObject([{ runId: expect.stringMatching(/^unfinished-/), runStatus: 'infrastructure_error', reportStatus: 'failed', ciRunUrl: CI }]);
    });

    it.each([
      ['without --release', undefined, CI, 'Run refused: --ci-run-url is only valid with --release'],
      ['with an http: address', 'v2', 'http://github.com/owner/repo/actions/runs/123', MESSAGE],
      ['with a user name and password in the address', 'v2', 'https://someone:secret@github.com/owner/repo/actions/runs/123', MESSAGE],
      ['with a value that is not a URL', 'v2', 'not a url', MESSAGE],
    ])('refuses --ci-run-url %s before running anything and records nothing', async (_case, releaseId, url, message) => {
      writeRelease('v2', null, []);
      const before = readFileSync(releaseFile('v2'), 'utf-8');
      mockRun([suite('SCN-0001.spec.ts', 'expected')], 0);
      expect(await executeRunCommand(configPath, root, releaseId, url)).toBe(1);
      expect(runPlaywrightTests).not.toHaveBeenCalled();
      expect(checkTargetReachable).not.toHaveBeenCalled();
      expect(logs).toContain(message);
      expect(logs).not.toContain('secret');
      expect(readFileSync(releaseFile('v2'), 'utf-8')).toBe(before);
    });
  });
});

describe('release report: the step a regression failed at (Phase 9 Demo task 1)', () => {
  it('appends the step to REGRESSION lines in the console, and below the tests table in the file', () => {
    writeRelease('v1', null, [run('run-v1', [test('SCN-0001.spec.ts', 'passed'), test('SCN-0002.spec.ts', 'passed'), test('SCN-0003.spec.ts', 'passed')])]);
    writeRelease('v2', 'v1', [run('run-v2', [
      { ...test('SCN-0001.spec.ts', 'failed'), failedStep: 'worker1: see REQ-0007 › open | it\nnow' },
      // SCN-0002 is linked to the changed REQ-B: newly failing, but not a regression, so no step line.
      { ...test('SCN-0002.spec.ts', 'failed'), failedStep: 'admin1: book REQ-0008' },
      test('SCN-0003.spec.ts', 'failed'),
    ])]);
    expect(report()).toBe(1);
    expect(logs).toContain('  REGRESSION: SCN-0001.spec.ts > checks it (failed at step: worker1: see REQ-0007 › open | it\nnow)\n');
    expect(logs).toContain('  REGRESSION: SCN-0003.spec.ts > checks it\n');
    const md = readFileSync(reportFile('v2'), 'utf-8');
    expect(md).toContain([
      '| SCN-0003.spec.ts > checks it | SCN-0003 | passed | failed | **newly failing: regression** |',
      '',
      '- REGRESSION: SCN-0001.spec.ts > checks it (failed at step: worker1: see REQ-0007 › open \\| it now)',
      '',
      // Every failed step of the latest run, also those that are not regressions (Phase 10 T4).
      '## Failed steps',
      '',
      '- SCN-0001.spec.ts > checks it › worker1: see REQ-0007 › open \\| it now',
      '- SCN-0002.spec.ts > checks it › admin1: book REQ-0008',
      '',
      '## Requirement changes',
    ].join('\n'));
    expect(md.split('## Failed steps')[0]).not.toContain('admin1: book');
  });
});

describe('release report: CI addresses (T16, DEC-050)', () => {
  it('shows the CI address of the latest and the baseline run below the Runs table and below the console lines', () => {
    const ciV1 = 'https://github.com/owner/repo/actions/runs/1';
    const ciV2 = 'https://github.com/owner/repo/actions/runs/2';
    const baselineRun = { ...run('run-v1', [test('SCN-0001.spec.ts', 'passed')]), ciRunUrl: ciV1 };
    const latestRun = { ...run('run-v2', [test('SCN-0001.spec.ts', 'passed')]), ciRunUrl: ciV2 };
    writeRelease('v1', null, [baselineRun]);
    writeRelease('v2', 'v1', [latestRun]);
    expect(report()).toBe(0);
    expect(readFileSync(reportFile('v2'), 'utf-8')).toContain([
      '| Latest | v2 | run-v2 | 2026-11-28T00:00:00.000Z | passed | complete | yes |',
      '| Baseline | v1 | run-v1 | 2026-11-28T00:00:00.000Z | passed | complete | yes |',
      '',
      `- Latest run CI address: ${ciV2}`,
      `- Baseline run CI address: ${ciV1}`,
      '',
      '## Tests',
    ].join('\n'));
    expect(logs).toContain(`  Latest run: run-v2 (passed)\n  Latest run CI address: ${ciV2}\n  Baseline: v1 run run-v1\n  Baseline CI address: ${ciV1}\n`);
  });
});
