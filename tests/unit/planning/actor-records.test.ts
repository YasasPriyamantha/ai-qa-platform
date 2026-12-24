/**
 * Unit tests for the planner reading observation records of versions 2 and 3 (Phase 9 task P13, DEC-051 item 7).
 *
 * The hand-written plan of tests/fixtures/service-desk-multi-actor/ over the Service Desk config and registry,
 * copied into os.tmpdir(). The planner runs on a fake SDK client: no network, no live AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const SOURCE = join(process.cwd(), 'tests', 'fixtures', 'service-desk-v1');
type Step = { actor: string; target: { role: string; name: string } | null; locatorSource: string | null };
const scenario = () => JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'service-desk-multi-actor', 'plan.json'), 'utf-8')).scenarios[0];
const STEPS: Step[] = scenario().steps;
const A = 'customer1';
const B = 'admin1';

let root: string;
let workspace: string;
let configPath: string;
let logs: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p13-plan-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['requirements', 'tests/approved', 'specs/candidates']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(SOURCE, 'project.config.json'), configPath);
  copyFileSync(join(SOURCE, 'registry.json'), join(workspace, 'requirements', 'registry.json'));
  mkdirSync(join(root, 'config'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p13\n');
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/** An observation record of this version whose snapshot shows the targets of `steps`, explored by `actor` when given. */
function observe(id: string, schemaVersion: number, steps: Step[], actor?: string): void {
  const dir = join(workspace, 'observations', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ev-001.txt'), steps.flatMap((s) => (s.target ? [`- ${s.target.role} "${s.target.name}" [ref=e1]`] : [])).join('\n'));
  writeFileSync(join(dir, 'observations.json'), JSON.stringify({
    schemaVersion, explorationId: id, ...(actor ? { actor } : {}), startUrl: 'http://localhost:4320/', pagesVisited: [], summary: null,
    evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
  }));
}
/** Plan the fixture's scenario from these records; returns the exit code, plan ID and stored steps. */
async function plan(explorationIds: string[]): Promise<{ code: number; planId: string; steps: Step[] }> {
  const { scenarioId: _id, status: _status, requirementVersions: _versions, steps, ...s } = scenario();
  const answer = { ...s, steps: steps.map(({ locatorSource: _source, ...step }: Step) => step) };
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async () => {
    const text = JSON.stringify({ scenarios: [answer], conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  const code = await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: ['SD-009', 'SD-011'], explorationIds });
  const dir = join(workspace, 'specs', 'candidates');
  const [file] = readdirSync(dir);
  if (!file) return { code, planId: '', steps: [] };
  return { code, planId: file.replace('.json', ''), steps: JSON.parse(readFileSync(join(dir, file), 'utf-8')).scenarios[0].steps };
}
/** Where each actor's step on the Username field got its locator from. */
const usernameSources = (steps: Step[]) => Object.fromEntries(steps.filter((s) => s.target?.name === 'Username').map((s) => [s.actor, s.locatorSource]));

describe('observation records that name their actor', () => {
  it("a locator seen only in actor B's version 3 record is evidence for B's step and needs observation for A's", async () => {
    observe('exp-a', 2, STEPS.filter((s) => s.target?.name !== 'Username'), A);
    observe('exp-b', 3, STEPS, B);
    const { planId, steps } = await plan(['exp-a', 'exp-b']);
    expect(usernameSources(steps)).toEqual({ [A]: 'needs-observation', [B]: 'evidence' });
    expect(executeGenerateCommand({ configPath, planId, replace: false, rootDir: root })).toBe(1);
    expect(logs).toContain('step 2: locator textbox "Username" needs observation');
  });

  it('a version 2 record without an actor counts for both actors, next to a version 3 record', async () => {
    observe('exp-old', 2, STEPS);
    observe('exp-b', 3, [], B);
    const { code, steps } = await plan(['exp-old', 'exp-b']);
    expect(code, logs).toBe(0);
    expect(usernameSources(steps)).toEqual({ [A]: 'evidence', [B]: 'evidence' });
    expect(JSON.stringify(steps)).not.toContain('needs-observation');
  });

  it.each([1, 4])('refuses a record of version %d', async (version) => {
    observe('exp-x', version, STEPS);
    expect((await plan(['exp-x'])).code).toBe(1);
    expect(logs).toContain(`exp-x: observation record schemaVersion ${version} is not supported (expected 2 or 3)`);
  });
});
