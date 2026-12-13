/**
 * Unit tests for approve and reject (Task V3, DEC-042 §3.6–§3.7).
 *
 * Candidates are written by the real generate command and marked validated in the plan
 * file, as validate records them. Everything is written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Lets a test make the n-th atomic write (counted from 1 since the last reset) fail (T8a, B4).
const failWrite = vi.hoisted(() => ({ failCalls: [] as number[], calls: [] as string[] }));
vi.mock('../../../src/documents/atomic-fs.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/documents/atomic-fs.js')>();
  return {
    ...actual,
    atomicWriteRegistry: ((path: string, data: unknown) => {
      failWrite.calls.push(path);
      return failWrite.failCalls.includes(failWrite.calls.length) ? { success: false, error: new Error('disk full') } : actual.atomicWriteRegistry(path, data);
    }) as typeof actual.atomicWriteRegistry,
  };
});

import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeApproveCommand, executeRejectCommand } from '../../../src/cli/approve-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';

const step = (action: string, target: { role: string; name: string } | null, value: string | null = null, assertion: string | null = null) =>
  ({ action, target, value, assertion, locatorSource: target ? 'evidence' : null });

const scenario = (n: number) => ({
  scenarioId: `SCN-000${n}`, title: `Scenario ${n}`, requirementIds: ['REQ-001'], requirementVersions: { 'REQ-001': 1 },
  categories: ['functional'], priority: 'high', risk: 'medium', role: null, preconditions: [], testData: [],
  steps: [step('goto', null, '/'), step('expect', null, 'Saved', 'text')],
  expectedResults: [{ requirementId: 'REQ-001', quote: 'The message `Saved` is shown.' }], questions: [], status: 'draft',
});

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
const approvedDir = () => join(workspace, 'tests', 'approved');
const candidate = (id: string) => join(workspace, 'tests', 'candidates', `${id}.spec.ts`);
const planPath = () => join(workspace, 'specs', 'candidates', 'plan-v3.json');
const readPlan = () => JSON.parse(readFileSync(planPath(), 'utf-8'));
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const approve = (scenarioIds = ['SCN-0001']) => executeApproveCommand({ configPath, scenarioIds, reviewer: 'Dana Reviewer' });
const reject = (scenarioIds = ['SCN-0002']) => executeRejectCommand({ configPath, scenarioIds, reviewer: 'Dana Reviewer', reason: 'Checks only the heading.' });
const approvedFolder = () => Object.fromEntries(readdirSync(approvedDir()).map((f) => [f, readFileSync(join(approvedDir(), f), 'utf-8')]));

/** Mark scenarios validated exactly as validate records them. */
function markValidated(ids: string[]): void {
  const plan = readPlan();
  for (const s of plan.scenarios) {
    if (!ids.includes(s.scenarioId)) continue;
    s.status = 'validated';
    s.validation = {
      validatedAt: '2026-11-28T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: sha(candidate(s.scenarioId)),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    };
  }
  writeFileSync(planPath(), JSON.stringify(plan));
}

beforeEach(() => {
  root = join(tmpdir(), `qa-approve-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  workspace = join(root, 'project');
  mkdirSync(approvedDir(), { recursive: true });
  mkdirSync(join(workspace, 'specs', 'candidates'), { recursive: true });
  mkdirSync(join(workspace, 'requirements'), { recursive: true });
  writeFileSync(join(approvedDir(), 'smoke.spec.ts'), '// hand-written smoke test\n');
  configPath = join(workspace, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
    allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts', roles: [],
  }));
  writeFileSync(join(workspace, 'requirements', 'registry.json'), JSON.stringify({
    schemaVersion: '1.0', updatedAt: new Date().toISOString(), requirements: {
      'REQ-001': { projectId: 'demo', requirementId: 'REQ-001', status: 'active', priority: 'high', title: 'Save', description: 'A user saves.', expectedResult: 'The message `Saved` is shown.', negativeCases: [] },
    },
  }));
  writeFileSync(planPath(), JSON.stringify({
    schemaVersion: 1, planId: 'plan-v3', projectId: 'demo', status: 'draft', createdAt: '2026-11-28T00:00:00.000Z',
    requirementIds: ['REQ-001'], excluded: [], explorationIds: ['exp-1'], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: [scenario(1), scenario(2)],
  }));
  logs = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  failWrite.failCalls = [];
  failWrite.calls = [];
  expect(executeGenerateCommand({ configPath, planId: 'plan-v3', replace: false, rootDir: root })).toBe(0);
  markValidated(['SCN-0001', 'SCN-0002']);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('approve: refusals (criterion 2)', { timeout: 30_000 }, () => {
  it('refuses a scenario that is not validated', () => {
    const plan = readPlan();
    plan.scenarios[0].status = 'needs-revision';
    writeFileSync(planPath(), JSON.stringify(plan));
    expect(approve()).toBe(1);
    expect(logs).toContain('SCN-0001: not approved: status is needs-revision, not validated');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readPlan().scenarios[0].status).toBe('needs-revision');
  });

  it('refuses a candidate file changed since validation', () => {
    appendFileSync(candidate('SCN-0001'), '// edited by hand\n');
    expect(approve()).toBe(1);
    expect(logs).toContain('SCN-0001: not approved: candidate file changed since validation');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
  });

  it('refuses when a requirement changed or was retired since planning', () => {
    const registryPath = join(workspace, 'requirements', 'registry.json');
    const registry = JSON.parse(readFileSync(registryPath, 'utf-8'));
    registry.requirements['REQ-001'].history = [{ ...registry.requirements['REQ-001'], supersededAt: '2026-11-28T00:00:00.000Z' }];
    writeFileSync(registryPath, JSON.stringify(registry));
    expect(approve()).toBe(1);
    expect(logs).toContain('SCN-0001: not approved: REQ-001: requirement changed since planning; re-plan');

    delete registry.requirements['REQ-001'].history;
    registry.requirements['REQ-001'].status = 'retired';
    writeFileSync(registryPath, JSON.stringify(registry));
    logs = '';
    expect(approve()).toBe(1);
    expect(logs).toContain('REQ-001: requirement changed since planning; re-plan');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readPlan().scenarios[0].status).toBe('validated');
  });

  it('refuses when a file of that name exists in the approved folder, leaving it unchanged', () => {
    writeFileSync(join(approvedDir(), 'SCN-0001.spec.ts'), '// existing\n');
    expect(approve()).toBe(1);
    expect(logs).toMatch(/SCN-0001: not approved: .*SCN-0001\.spec\.ts already exists/);
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n', 'SCN-0001.spec.ts': '// existing\n' });
  });
});

describe('approve: promotion and record (criteria 1, 3, 4)', { timeout: 60_000 }, () => {
  it('shows the quotes and checks, copies the file with only the header replaced, and records the approval', () => {
    const original = readFileSync(candidate('SCN-0001'), 'utf-8');
    expect(approve()).toBe(0);

    expect(logs).toContain('Requirements: REQ-001 (version 1)');
    expect(logs).toContain('Expected (REQ-001): "The message `Saved` is shown."');
    expect(logs).toContain('Check:        text "Saved" is shown');

    const approvedPath = join(approvedDir(), 'SCN-0001.spec.ts');
    const approved = readFileSync(approvedPath, 'utf-8');
    const today = new Date().toISOString().slice(0, 10);
    const [header, ...rest] = approved.split('\n');
    expect(header).toBe(`// Approved test (DEC-042): approved by Dana Reviewer on ${today} after validation runs run-1, run-2, run-3. Do not edit; re-plan instead.`);
    expect(rest.join('\n')).toBe(original.split('\n').slice(1).join('\n'));
    expect(readFileSync(join(approvedDir(), 'smoke.spec.ts'), 'utf-8')).toBe('// hand-written smoke test\n');

    const s = readPlan().scenarios[0];
    expect(s.status).toBe('approved');
    expect(s.approval).toEqual({ reviewer: 'Dana Reviewer', decidedAt: expect.any(String), approvedFile: 'tests/approved/SCN-0001.spec.ts', approvedSha256: sha(approvedPath) });
    expect(readPlan().scenarios[1].status).toBe('validated');

    // The approved file type-checks with the platform tsconfig, as npm run typecheck checks project-data/**/*.ts.
    const modules = join(process.cwd(), 'node_modules');
    writeFileSync(join(approvedDir(), 'tsconfig.json'), JSON.stringify({
      extends: join(process.cwd(), 'tsconfig.json'),
      compilerOptions: { noEmit: true, rootDir: '.', typeRoots: [join(modules, '@types')], paths: { '@playwright/test': [join(modules, '@playwright', 'test')] } },
      files: ['SCN-0001.spec.ts'],
    }));
    const tsc = spawnSync(process.execPath, [join(modules, 'typescript', 'bin', 'tsc'), '-p', join(approvedDir(), 'tsconfig.json'), '--pretty', 'false'], { encoding: 'utf-8' });
    expect(`${tsc.stdout}${tsc.stderr}`).toBe('');
    expect(tsc.status).toBe(0);
  });

  it('approved and rejected scenarios are final for approve, reject and validate', async () => {
    expect(approve()).toBe(0);
    expect(reject()).toBe(0);
    for (const id of ['SCN-0001', 'SCN-0002']) {
      logs = '';
      expect(approve([id])).toBe(1);
      expect(reject([id])).toBe(1);
      expect(await executeValidateCommand({ configPath, planId: 'plan-v3', rootDir: root, scenarioIds: [id] })).toBe(1);
      expect(logs).toContain('already decided');
    }
    expect(Object.keys(approvedFolder()).sort()).toEqual(['SCN-0001.spec.ts', 'smoke.spec.ts']);
  });
});

describe('approve: paths from the scenario ID, all-or-nothing plan saving (T8a: A7, B4)', { timeout: 30_000 }, () => {
  const secondPlanPath = () => join(workspace, 'specs', 'candidates', 'plan-v3b.json');
  /** SCN-0001 stays in plan-v3; SCN-0002 moves to plan-v3b, regenerated from it (the plan ID is in the code) and recorded validated. */
  function splitPlan(): void {
    const plan = readPlan();
    writeFileSync(planPath(), JSON.stringify({ ...plan, scenarios: [plan.scenarios[0]] }));
    writeFileSync(secondPlanPath(), JSON.stringify({ ...plan, planId: 'plan-v3b', scenarios: [plan.scenarios[1]] }));
    expect(executeGenerateCommand({ configPath, planId: 'plan-v3b', replace: true, rootDir: root })).toBe(0);
    const second = JSON.parse(readFileSync(secondPlanPath(), 'utf-8'));
    second.scenarios[0].validation.candidateSha256 = sha(candidate('SCN-0002'));
    writeFileSync(secondPlanPath(), JSON.stringify(second));
  }
  const scenarioIn = (path: string) => JSON.parse(readFileSync(path, 'utf-8')).scenarios[0];
  const idIn = (path: string) => (path === planPath() ? 'SCN-0001' : 'SCN-0002');

  it('refuses a validated scenario whose candidateFile points to another file, and copies nothing', () => {
    const other = join(root, 'outside', 'other.spec.ts');
    mkdirSync(join(root, 'outside'));
    writeFileSync(other, "// not this scenario's candidate\nconsole.log('copied');\n");
    const plan = readPlan();
    plan.scenarios[0].candidateFile = '../outside/other.spec.ts';
    plan.scenarios[0].validation.candidateSha256 = sha(other);
    writeFileSync(planPath(), JSON.stringify(plan));
    expect(approve()).toBe(1);
    expect(logs).toContain(`plan file ${planPath()}: scenario SCN-0001 records candidateFile "../outside/other.spec.ts", but the expected path is "tests/candidates/SCN-0001.spec.ts"`);
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readPlan().scenarios[0].status).toBe('validated');
  });

  it('writes the first plan back and removes every approved file when the second plan write fails; a second approve then succeeds', () => {
    splitPlan();
    failWrite.calls = [];
    failWrite.failCalls = [2];
    expect(approve(['SCN-0001', 'SCN-0002'])).toBe(1);
    expect(logs).toContain('No approved file was kept.');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    for (const path of [planPath(), secondPlanPath()]) {
      expect(scenarioIn(path).status).toBe('validated');
      expect(scenarioIn(path).approval).toBeUndefined();
    }
    // Write 1 is the first plan, write 2 the second (fails), write 3 the first plan written back.
    expect(failWrite.calls).toHaveLength(3);
    expect(failWrite.calls[2]).toBe(failWrite.calls[0]);

    failWrite.failCalls = [];
    expect(approve(['SCN-0001', 'SCN-0002'])).toBe(0);
    expect(Object.keys(approvedFolder()).sort()).toEqual(['SCN-0001.spec.ts', 'SCN-0002.spec.ts', 'smoke.spec.ts']);
    expect([scenarioIn(planPath()).status, scenarioIn(secondPlanPath()).status]).toEqual(['approved', 'approved']);
  });

  it('keeps the approved file of a plan that cannot be written back, and names that plan and file', () => {
    splitPlan();
    failWrite.calls = [];
    failWrite.failCalls = [2, 3];
    expect(approve(['SCN-0001', 'SCN-0002'])).toBe(1);
    const [first, second] = failWrite.calls;
    const kept = join(approvedDir(), `${idIn(first)}.spec.ts`);
    expect(scenarioIn(first)).toMatchObject({ status: 'approved', approval: { approvedFile: `tests/approved/${idIn(first)}.spec.ts` } });
    expect(existsSync(kept)).toBe(true);
    expect(logs).toContain(`Plan files left changed (they still record the approval): ${first}`);
    expect(logs).toContain(`Approved files kept to match them: ${kept}`);
    expect(existsSync(join(approvedDir(), `${idIn(second)}.spec.ts`))).toBe(false);
    expect(scenarioIn(second).status).toBe('validated');
    // The write-back of the first plan (write 3) was attempted and failed.
    expect(failWrite.calls).toEqual([first, second, first]);
  });
});

describe('approve: the candidate is what the generator renders, read once; reviewer names (T8b: A7, A15, A14)', { timeout: 30_000 }, () => {
  it('refuses a candidate edited after validation whose recorded hash matches the edited file', () => {
    appendFileSync(candidate('SCN-0001'), '// edited by hand\n');
    markValidated(['SCN-0001']);
    expect(approve()).toBe(1);
    expect(logs).toContain('SCN-0001: not approved: candidate file differs from what the generator renders from its plan; regenerate and validate it');
    expect(logs).not.toContain('changed since validation');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readPlan().scenarios[0].status).toBe('validated');
  });

  it('refuses a scenario whose plan no longer renders, with the candidate file and hash unchanged', () => {
    const plan = readPlan();
    plan.scenarios[0].steps[1].locatorSource = 'needs-observation';
    writeFileSync(planPath(), JSON.stringify(plan));
    expect(approve()).toBe(1);
    expect(logs).toMatch(/SCN-0001: not approved: the plan no longer renders \(step 2: .*needs observation\); re-plan/);
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readPlan().scenarios[0].status).toBe('validated');
  });

  it('approve and reject refuse a reviewer with U+2028 inside the name and write nothing', () => {
    const reviewer = 'Dana' + String.fromCodePoint(0x2028) + 'Eve';
    const plan = readFileSync(planPath(), 'utf-8');
    expect(executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer })).toBe(1);
    expect(logs).toContain('Approval refused: --reviewer must be a name on one line');
    expect(executeRejectCommand({ configPath, scenarioIds: ['SCN-0002'], reviewer, reason: 'Checks only the heading.' })).toBe(1);
    expect(logs).toContain('Rejection refused: --reviewer must be a name on one line');
    expect(approvedFolder()).toEqual({ 'smoke.spec.ts': '// hand-written smoke test\n' });
    expect(readFileSync(planPath(), 'utf-8')).toBe(plan);
  });

  it('approves with a Sinhala name containing U+200D and writes that name into the header', () => {
    const shri = String.fromCodePoint(0x0DC1, 0x0DCA, 0x200D, 0x0DBB, 0x0DD3);
    expect(executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: shri })).toBe(0);
    const header = readFileSync(join(approvedDir(), 'SCN-0001.spec.ts'), 'utf-8').split('\n')[0];
    expect(header).toContain(`approved by ${shri} on `);
    expect(readPlan().scenarios[0].approval.reviewer).toBe(shri);
  });
});

describe('reject (criterion 4)', { timeout: 30_000 }, () => {
  it('records the reviewer, date and reason, and keeps the candidate file', () => {
    const before = readFileSync(candidate('SCN-0002'), 'utf-8');
    expect(reject()).toBe(0);
    const s = readPlan().scenarios[1];
    expect(s.status).toBe('rejected');
    expect(s.rejection).toEqual({ reviewer: 'Dana Reviewer', decidedAt: expect.any(String), reason: 'Checks only the heading.' });
    expect(readFileSync(candidate('SCN-0002'), 'utf-8')).toBe(before);
    expect(existsSync(join(approvedDir(), 'SCN-0002.spec.ts'))).toBe(false);
    expect(executeRejectCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana', reason: ' ' })).toBe(1);
  });
});
