/**
 * Unit test for the reachability check after each validation execution (Phase 7.5 Task S7, audit B finding 8).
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

const BASE_URL = 'https://www.example.com/';
const DOWN = `Target ${BASE_URL} is not reachable; start the application and try again`;
const step = (action: string, value: string, assertion: string | null = null) => ({ action, target: null, value, assertion, locatorSource: null });

let root: string;
let configPath: string;
let planPath: string;
let logs: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-validate-reach-'));
  const workspace = join(root, 'project');
  for (const dir of ['tests/approved', 'specs/candidates', 'requirements']) mkdirSync(join(workspace, dir), { recursive: true });
  configPath = join(workspace, 'project.config.json');
  planPath = join(workspace, 'specs', 'candidates', 'plan-s7.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: BASE_URL, environment: 'demo',
    allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
  }));
  writeFileSync(join(workspace, 'requirements', 'registry.json'), JSON.stringify({
    schemaVersion: '1.0', updatedAt: new Date().toISOString(), requirements: {
      'REQ-001': { projectId: 'demo', requirementId: 'REQ-001', status: 'active', priority: 'high', title: 'Save', description: 'A user saves.', expectedResult: 'The message `Saved` is shown.', negativeCases: [] },
    },
  }));
  writeFileSync(planPath, JSON.stringify({
    schemaVersion: 1, planId: 'plan-s7', projectId: 'demo', status: 'draft', createdAt: '2026-12-02T00:00:00.000Z',
    requirementIds: ['REQ-001'], excluded: [], explorationIds: ['exp-1'], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: [{
      scenarioId: 'SCN-0001', title: 'Scenario 1', requirementIds: ['REQ-001'], requirementVersions: { 'REQ-001': 1 },
      categories: ['functional'], priority: 'high', risk: 'medium', role: null, preconditions: [], testData: [],
      steps: [step('goto', '/'), step('expect', 'Saved', 'text')],
      expectedResults: [{ requirementId: 'REQ-001', quote: 'The message `Saved` is shown.' }], questions: [], status: 'draft',
    }],
  }));
  logs = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  expect(executeGenerateCommand({ configPath, planId: 'plan-s7', replace: false, rootDir: root })).toBe(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('validate: target down during validation (Task S7)', () => {
  it('records the execution after which the target is unreachable as infrastructure_error, giving blocked, not unstable', async () => {
    // Pre-flight and after execution 1: reachable. After executions 2 and 3: unreachable.
    vi.mocked(checkTargetReachable).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue(DOWN);
    for (const n of [1, 2, 3]) vi.mocked(runPlaywrightTests).mockResolvedValueOnce({ runId: `run-${n}`, runDirectory: join(root, `run-${n}`), processResult: {} } as never);
    const test = (status: string, error?: string) => ({ file: 'tests/candidates/SCN-0001.spec.ts', status, ...(error ? { error } : {}) });
    const refused = test('failed', 'Error: page.goto: net::ERR_CONNECTION_REFUSED at https://www.example.com/');
    vi.mocked(reconcileRunResult)
      .mockReturnValueOnce({ runStatus: 'passed', primaryMessage: 'All tests passed', parsedReport: { tests: [test('passed')] } } as never)
      .mockReturnValue({ runStatus: 'failed', primaryMessage: 'Tests failed', parsedReport: { tests: [refused] } } as never);

    expect(await executeValidateCommand({ configPath, planId: 'plan-s7', rootDir: root })).toBe(1);

    expect(runPlaywrightTests).toHaveBeenCalledTimes(3);
    expect(checkTargetReachable).toHaveBeenCalledTimes(4);
    expect(vi.mocked(checkTargetReachable).mock.calls.every(([url]) => url === BASE_URL)).toBe(true);
    const reason = `run run-2: infrastructure_error: ${DOWN}`;
    const scenario = JSON.parse(readFileSync(planPath, 'utf-8')).scenarios[0];
    expect(scenario).toMatchObject({ status: 'blocked', validation: { verdict: 'blocked', reason } });
    expect(scenario.validation.runs.map((r: { runStatus: string }) => r.runStatus)).toEqual(['passed', 'infrastructure_error', 'infrastructure_error']);
    expect(logs).toContain(`SCN-0001: blocked: ${reason}`);
    expect(logs).not.toContain('unstable');
  });
});
