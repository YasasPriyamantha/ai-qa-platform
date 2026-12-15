/**
 * Unit test for the redaction of validation reasons (Phase 7.5 Task S2).
 *
 * The runner, the reachability check and the report reconciliation are fakes, so no
 * Playwright process starts; the candidate is written by the real generate command.
 * Everything is written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { checkTargetReachable, runPlaywrightTests } from '../../../src/test-execution/index.js';
import { reconcileRunResult } from '../../../src/reporting/index.js';

vi.mock('../../../src/test-execution/index.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), runPlaywrightTests: vi.fn(), checkTargetReachable: vi.fn(),
}));
vi.mock('../../../src/reporting/index.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), reconcileRunResult: vi.fn(),
}));

const PASSWORD = 'p\\ss\'w"rd'; // p\ss'w"rd
const CODE_ECHO = String.raw`p\\ss\'w"rd`; // the value as Playwright quotes it: .fill('…')

const step = (action: string, target: { role: string; name: string } | null, value: string | null = null, assertion: string | null = null) =>
  ({ action, target, value, assertion, locatorSource: target ? 'evidence' : null });

let root: string;
let configPath: string;
let planPath: string;
let logs: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-validate-redact-'));
  const workspace = join(root, 'project');
  for (const dir of ['tests/approved', 'specs/candidates', 'requirements']) mkdirSync(join(workspace, dir), { recursive: true });
  configPath = join(workspace, 'project.config.json');
  planPath = join(workspace, 'specs', 'candidates', 'plan-s2.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
    allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
    roles: [{ roleId: 'user', name: 'User', credentials: { password: 'DEMO_S2_TEST_PASSWORD' } }],
  }));
  writeFileSync(join(workspace, 'requirements', 'registry.json'), JSON.stringify({
    schemaVersion: '1.0', updatedAt: new Date().toISOString(), requirements: {
      'REQ-001': { projectId: 'demo', requirementId: 'REQ-001', status: 'active', priority: 'high', title: 'Save', description: 'A user saves.', expectedResult: 'The message `Saved` is shown.', negativeCases: [] },
    },
  }));
  writeFileSync(planPath, JSON.stringify({
    schemaVersion: 1, planId: 'plan-s2', projectId: 'demo', status: 'draft', createdAt: '2026-12-02T00:00:00.000Z',
    requirementIds: ['REQ-001'], excluded: [], explorationIds: ['exp-1'], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: [{
      scenarioId: 'SCN-0001', title: 'Scenario 1', requirementIds: ['REQ-001'], requirementVersions: { 'REQ-001': 1 },
      categories: ['functional'], priority: 'high', risk: 'medium', role: 'user', preconditions: [], testData: [],
      steps: [step('goto', null, '/'), step('fill', { role: 'textbox', name: 'Password' }, '{{credential:user.password}}'), step('expect', null, 'Saved', 'text')],
      expectedResults: [{ requirementId: 'REQ-001', quote: 'The message `Saved` is shown.' }], questions: [], status: 'draft',
    }],
  }));
  logs = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.stubEnv('DEMO_S2_TEST_PASSWORD', PASSWORD);
  expect(executeGenerateCommand({ configPath, planId: 'plan-s2', replace: false, rootDir: root })).toBe(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe('validate: credential redaction (Task S2)', () => {
  it('stores and prints a failure reason without the escaped form of a credential it contains', async () => {
    vi.mocked(checkTargetReachable).mockResolvedValue(null);
    vi.mocked(runPlaywrightTests).mockResolvedValue({ runId: 'run-1', runDirectory: join(root, 'run-1'), processResult: {} } as never);
    vi.mocked(reconcileRunResult).mockReturnValue({
      runStatus: 'failed', primaryMessage: 'Tests failed',
      parsedReport: { tests: [{ file: 'tests/candidates/SCN-0001.spec.ts', status: 'failed', error: `Error: locator.fill('${CODE_ECHO}'): element is not editable\n    at SCN-0001.spec.ts:7:3` }] },
    } as never);

    expect(await executeValidateCommand({ configPath, planId: 'plan-s2', rootDir: root })).toBe(1);

    expect(runPlaywrightTests).toHaveBeenCalledTimes(3);
    const reason = "failed in 3 of 3 executions: Error: locator.fill('***'): element is not editable";
    expect(JSON.parse(readFileSync(planPath, 'utf-8')).scenarios[0]).toMatchObject({ status: 'needs-revision', validation: { verdict: 'failing', reason } });
    expect(logs).toContain(`SCN-0001: needs-revision (failing): ${reason}`);
    expect(logs).not.toContain(CODE_ECHO);
    expect(logs).not.toContain(PASSWORD);
  });

  it('redacts the YAML single-quoted key and double-quoted (\\xNN) forms of a value with a control character and a quote (Task T13)', async () => {
    const value = "x'y\u0001z\u0085"; // a quote, U+0001 and U+0085
    const singleQuoted = String.raw`x''y\u0001z` + '\u0085'; // JSON body with ' doubled
    const doubleQuoted = String.raw`x'y\x01z\x85`; // \xNN in lower-case hex
    vi.stubEnv('DEMO_S2_TEST_PASSWORD', value);
    vi.mocked(checkTargetReachable).mockResolvedValue(null);
    vi.mocked(runPlaywrightTests).mockResolvedValue({ runId: 'run-1', runDirectory: join(root, 'run-1'), processResult: {} } as never);
    vi.mocked(reconcileRunResult).mockReturnValue({
      runStatus: 'failed', primaryMessage: 'Tests failed',
      parsedReport: { tests: [{ file: 'tests/candidates/SCN-0001.spec.ts', status: 'failed', error: `Error: expected - 'textbox ${singleQuoted}' to have value "${doubleQuoted}"` }] },
    } as never);

    expect(await executeValidateCommand({ configPath, planId: 'plan-s2', rootDir: root })).toBe(1);

    const reason = `failed in 3 of 3 executions: Error: expected - 'textbox ***' to have value "***"`;
    const plan = readFileSync(planPath, 'utf-8');
    expect(JSON.parse(plan).scenarios[0].validation.reason).toBe(reason);
    expect(logs).toContain(reason);
    for (const text of [logs, plan]) {
      for (const form of [value, singleQuoted, doubleQuoted]) expect(text).not.toContain(form);
      expect(text).not.toContain(JSON.stringify(singleQuoted).slice(1, -1));
    }
  });

  it('prints and stores a "could not start" error without the credential or its URL-encoded form (Task T9a)', async () => {
    const encoded = encodeURIComponent(PASSWORD);
    vi.mocked(checkTargetReachable).mockResolvedValue(null);
    vi.mocked(runPlaywrightTests).mockRejectedValue(new Error(`spawn failed for ${PASSWORD} at /login?p=${encoded}`));

    expect(await executeValidateCommand({ configPath, planId: 'plan-s2', rootDir: root })).toBe(1);

    const plan = readFileSync(planPath, 'utf-8');
    const reason: string = JSON.parse(plan).scenarios[0].validation.reason;
    expect(logs).toContain('Execution 1/3: could not start: spawn failed for *** at /login?p=***');
    for (const text of [logs, plan, reason]) {
      expect(text).toContain('***');
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain(encoded);
    }
  });
});
