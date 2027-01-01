/**
 * Every failed step in a release record and its report (Phase 10 task T4).
 *
 * `run --release` uses a mocked Playwright runner in a temporary workspace; the comparison is built from records in memory.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

vi.mock('../../../src/test-execution/index.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../src/test-execution/index.js')>(), runPlaywrightTests: vi.fn(), checkTargetReachable: vi.fn(async () => null),
}));
const { runPlaywrightTests } = await import('../../../src/test-execution/index.js');
const { executeRunCommand } = await import('../../../src/cli/run-command.js');
const { executeReleaseReportCommand } = await import('../../../src/cli/release-command.js');
const { buildReleaseReport, renderReleaseReport } = await import('../../../src/releases/report.js');
const { RELEASE_RECORD } = await import('../../../src/releases/release.js');

const TITLE = 'SCN-0001.spec.ts > SCN-0001: J01';
const [A, B, C] = ['[3] admin1: expect text "Booked" (SD-015)', '[7] worker1: expect text "New job" (SD-022)', '[9] customer1: expect text "a | b" (SD-010)'];
const entry = (fields: object = {}) => ({ file: 'SCN-0001.spec.ts', title: TITLE, scenarioId: 'SCN-0001', status: 'failed', ...fields });
/** An entry as T4 writes it. */
const failedAt = (...titles: string[]) => entry({ failedStep: titles[0], failedSteps: titles.map((title) => ({ title, error: `error of ${title}` })) });
const record = (releaseId: string, previousReleaseId: string | null, test: object, classification = 'unchanged') => ({
  schemaVersion: 1, releaseId, projectId: 'demo', createdAt: `2026-11-2${previousReleaseId ? 9 : 8}T00:00:00.000Z`, previousReleaseId,
  target: { baseUrl: 'http://localhost:4310', environment: 'local' }, documents: [], requirements: [],
  comparison: [{ requirementId: 'SD-022', classification, previousContentVersion: 1, currentContentVersion: 1, review: null }],
  affectedTests: [], needsTests: [], reviews: [],
  runs: [{ runId: `run-${releaseId}`, finishedAt: '2026-11-28T00:00:00.000Z', runStatus: 'failed', reportStatus: 'complete', tests: [test] }],
});
/** The report on one test: its entries in the baseline and the latest run. */
function compare(baseline: object, latest: object, classification?: string) {
  const [previous, release] = [record('v1', null, baseline), record('v2', 'v1', latest, classification)].map((r) => RELEASE_RECORD.parse(r));
  const plans = [{ scenarios: [{ scenarioId: 'SCN-0001', requirementIds: ['SD-022'], requirementVersions: {}, status: 'validated' }] }] as never;
  const report = buildReleaseReport({ release, previous, plans, isRetired: () => false });
  return { report, test: report.tests![0], markdown: renderReleaseReport(report, previous, 'now') };
}

describe('comparison check by check', () => {
  it('reports a new failed step of a still-failing test, by its whole title, as one regression', () => {
    const { report, test, markdown } = compare(failedAt(A), failedAt(A, B, C));
    expect(test).toMatchObject({ classification: 'still failing', regression: true, failedSteps: [A, B, C], newFailedSteps: [B, C] });
    expect(report.regressions).toBe(1);
    expect(markdown).toContain([
      '| still failing |',
      '',
      `- NEW FAILURE: ${TITLE} (failed at step: ${B})`,
      `- NEW FAILURE: ${TITLE} (failed at step: ${C.replace('|', '\\|')})`,
      '',
      '## Failed steps',
      '',
      `- ${TITLE} › ${A}`,
      `- ${TITLE} › ${B}`,
      `- ${TITLE} › ${C.replace('|', '\\|')}`,
      '',
      '## Requirement changes',
    ].join('\n'));
    expect(markdown).not.toContain('REGRESSION:');
  });

  it('counts the same check under another number as new', () => {
    expect(compare(failedAt(A), failedAt(A.replace('[3]', '[4]'))).test.newFailedSteps).toEqual(['[4] admin1: expect text "Booked" (SD-015)']);
  });

  it('finds nothing new when the same or fewer steps fail', () => {
    for (const latest of [failedAt(A, B), failedAt(B)]) {
      const { report, test, markdown } = compare(failedAt(A, B), latest);
      expect(test).not.toHaveProperty('newFailedSteps');
      expect(test.regression).toBeNull();
      expect(report.regressions).toBe(0);
      expect(markdown).not.toContain('NEW FAILURE');
    }
  });

  it('shows a new failed step of a test with a changed requirement, without counting a regression', () => {
    const { report, test, markdown } = compare(failedAt(A), failedAt(A, B), 'changed');
    expect(test).toMatchObject({ newFailedSteps: [B], regression: false });
    expect(report.regressions).toBe(0);
    expect(markdown).toContain(`- NEW FAILURE: ${TITLE} (failed at step: ${B})`);
  });

  it('reads a record with only failedStep as a list of one, in the baseline and in the latest run', () => {
    expect(compare(entry({ failedStep: A }), failedAt(A, B)).test.newFailedSteps).toEqual([B]);
    expect(compare(failedAt(A), entry({ failedStep: B })).test).toMatchObject({ failedSteps: [B], newFailedSteps: [B] });
  });

  it('compares nothing when the baseline recorded no step, and still lists the failed steps', () => {
    const { report, test, markdown } = compare(entry(), failedAt(A));
    expect(test).not.toHaveProperty('newFailedSteps');
    expect(report.regressions).toBe(0);
    expect(markdown).toContain(`## Failed steps\n\n- ${TITLE} › ${A}\n`);
  });

  it('a record without either field loads, and its report has no list of failed steps', () => {
    const old = record('v1', null, entry());
    expect(JSON.stringify(RELEASE_RECORD.parse(old).runs)).toBe(JSON.stringify(old.runs));
    expect(compare(entry(), entry()).markdown).not.toContain('## Failed steps');
  });

  it('loads a record with only failedStep without changing it', () => {
    const old = record('v1', null, entry({ failedStep: A }));
    expect(RELEASE_RECORD.parse(old)).toEqual(old);
  });
});

describe('run --release and release report', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let logs: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'qa-t4-'));
    workspace = join(root, 'project');
    for (const dir of ['releases', 'tests/approved', 'artifacts']) mkdirSync(join(workspace, dir), { recursive: true });
    configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      projectId: 'demo', name: 'Demo', baseUrl: 'http://localhost:4310', environment: 'local', allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
      roles: [{ roleId: 'admin', name: 'Admin' }],
      actors: [{ actorId: 'admin1', name: 'Admin 1', roleId: 'admin', credentials: { username: 'DEMO_USER', password: 'DEMO_PASSWORD' }, publicKeys: ['username'] }],
    }));
    writeFileSync(join(root, '.env'), 'DEMO_USER=admin1\nDEMO_PASSWORD=unit/test-pass\n');
    writeFileSync(join(workspace, 'releases', 'v1.json'), JSON.stringify(record('v1', null, failedAt(A))));
    writeFileSync(join(workspace, 'releases', 'v2.json'), JSON.stringify({ ...record('v2', 'v1', entry()), runs: [] }));
    logs = '';
    for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it('records and prints every failed step without the password, and the report names the new one', async () => {
    vi.mocked(runPlaywrightTests).mockImplementation(async () => {
      const runDirectory = join(workspace, 'artifacts', 'run-1');
      mkdirSync(join(runDirectory, 'html-report'), { recursive: true });
      writeFileSync(join(runDirectory, 'html-report', 'index.html'), '');
      const steps = [{ title: A, error: { message: 'first' } }, { title: B, error: { message: '\x1b[31madmin1\x1b[39m sent unit/test-pass,\n  unit%2Ftest-pass' } }];
      writeFileSync(join(runDirectory, 'results.json'), JSON.stringify({
        stats: { expected: 0, unexpected: 1, flaky: 0, skipped: 0, duration: 5 }, errors: [],
        suites: [{ title: 'SCN-0001.spec.ts', file: 'SCN-0001.spec.ts', specs: [{ title: 'SCN-0001: J01', tests: [{ status: 'unexpected', results: [{ duration: 1, steps }] }] }] }],
      }));
      return { runId: 'run-1', runDirectory, projectConfigPath: configPath, projectId: 'demo',
        processResult: { exitCode: 1, signal: null, stdout: '', stderr: '', startTime: '2026-11-29T10:00:00.000Z', endTime: '2026-11-29T10:00:05.000Z', duration: 5000, timedOut: false } } as never;
    });
    expect(await executeRunCommand(configPath, root, 'v2')).toBe(1);
    const cleaned = 'admin1 sent [REDACTED], [REDACTED]';
    expect(logs).toContain(`    ✗ ${TITLE}\n      failed at step: ${A}\n      error: first\n      failed at step: ${B}\n      error: ${cleaned}\n`);
    const text = readFileSync(join(workspace, 'releases', 'v2.json'), 'utf-8');
    expect(JSON.parse(text).runs[0].tests).toEqual([entry({ failedStep: A, failedSteps: [{ title: A, error: 'first' }, { title: B, error: cleaned }] })]);
    expect(text + logs).not.toMatch(/test-pass/);

    logs = '';
    expect(executeReleaseReportCommand({ configPath, releaseId: 'v2' })).toBe(1);
    expect(logs).toContain(`  NEW FAILURE: ${TITLE} (failed at step: ${B})\n  FAILED STEP: ${TITLE} › ${A}\n  FAILED STEP: ${TITLE} › ${B}\n`);
    expect(logs).not.toContain('REGRESSION:');
    expect(logs).toContain('Result: FAIL (1 regression(s))');
  });
});
