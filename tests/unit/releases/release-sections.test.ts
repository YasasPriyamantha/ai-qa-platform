/**
 * Unit tests for screen sections and journeys at release time (Phase 9 task P11, DEC-051 items 4 and 14), through the
 * real commands: documents are imported, planned with a fake AI, approved and released. Works only in os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeReleaseCreateCommand, executeReleaseReportCommand, executeReleaseReviewCommand } from '../../../src/cli/release-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { RELEASE_RECORD } from '../../../src/releases/release.js';

const screens = (one = 'Orders are free.', two: string | null = 'Lists orders.', version = 1) => ['# Orders — Screen Requirements', '', `**Version:** ${version}`, '',
  '## S1. New order', '', one, '', '**Acceptance criteria:**', '- **ORD-01** The page shows "New order".', '- **ORD-02** The page shows "Send".', '',
  ...(two === null ? [] : ['## S2. Order list', '', two, '']), ...(two === null ? [] : ['**Acceptance criteria:**']), ...(two === null ? [] : ['- **ORD-03** The page shows "Your orders".']), ''].join('\n');
const journeys = (step = 'Open.', ...more: string[]) => ['J01', ...more].map((id) => `## ${id} — Order\n\n**Actor:** ann\n\n**Steps and expected results:**\n1. ${id === 'J01' ? step : 'Open.'}\n\n---\n`).join('\n');
const SHOWN: Record<string, string> = { 'ORD-01': 'New order', 'ORD-02': 'Send', 'ORD-03': 'Your orders' };
/** A scenario that opens the page and checks the text of each given criterion. */
const planned = (...requirementIds: string[]) => ({
  title: requirementIds.join(' and '), requirementIds, categories: ['functional'], priority: 'high', risk: 'low', role: null, actors: null, preconditions: [], testData: [], questions: [],
  steps: [{ action: 'goto', value: '/', assertion: null }, ...requirementIds.map((id) => ({ action: 'expect', value: SHOWN[id], assertion: 'text' }))]
    .map((s) => ({ actor: null, target: null, within: null, items: null, wait: null, ...s })),
  expectedResults: requirementIds.map((requirementId) => ({ requirementId, quote: `The page shows "${SHOWN[requirementId]}".` })),
});

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
const path = (...parts: string[]) => join(workspace, ...parts);
const release = (id: string) => JSON.parse(readFileSync(path('releases', `${id}.json`), 'utf-8'));
const planFile = () => path('specs', 'candidates', readdirSync(path('specs', 'candidates'))[0]);
const plan = () => JSON.parse(readFileSync(planFile(), 'utf-8'));
const quiet = (code: () => number) => { logs = ''; return code(); };
const create = (releaseId: string) => quiet(() => executeReleaseCreateCommand({ configPath, releaseId }));
const review = (releaseId: string, decision: 'confirm' | 'keep' | 'retire', ...ids: string[]) =>
  quiet(() => executeReleaseReviewCommand({ configPath, releaseId, reviewer: 'Dana', reason: 'Checked.', decision, ids }));
function importDoc(documentId: 'screens' | 'journeys', content: string): void {
  writeFileSync(path('docs', `${documentId}.md`), content);
  expect(quiet(() => executeRequirementsCommand({ action: 'import', configPath, documentId })), logs).toBe(0);
}
async function planTests(scenarios: object[]): Promise<void> {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async () => ({
    id: 'r', status: 'completed', usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
    output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify({ scenarios, conflicts: [], questions: [] }), annotations: [] }] }],
  }) as never } }));
  expect(await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: ['ORD-01', 'ORD-02', 'ORD-03'], explorationIds: ['exp-1'] }), logs).toBe(0);
}
/** Marks every scenario validated, as `validate` records it. */
function generateAndValidate(): void {
  const { planId } = plan();
  expect(executeGenerateCommand({ configPath, planId, replace: false, rootDir: root }), logs).toBe(0);
  const set = plan();
  for (const s of set.scenarios) {
    Object.assign(s, { status: 'validated', validation: {
      validatedAt: '2026-12-24T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(readFileSync(path('tests', 'candidates', `${s.scenarioId}.spec.ts`))).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    } });
  }
  writeFileSync(planFile(), JSON.stringify(set));
}
const approve = (...scenarioIds: string[]) => quiet(() => executeApproveCommand({ configPath, scenarioIds, reviewer: 'Dana' }));
/** Two approved tests: SCN-0001 of S1 and SCN-0002 of S2. */
async function approvedTests(): Promise<void> {
  importDoc('screens', screens());
  await planTests([planned('ORD-01', 'ORD-02'), planned('ORD-03')]);
  generateAndValidate();
  expect(approve('SCN-0001', 'SCN-0002'), logs).toBe(0);
}
/** Adds a run of both tests to a release record. */
function addRun(id: string, statuses: Record<string, 'passed' | 'failed'>): void {
  writeFileSync(path('releases', `${id}.json`), JSON.stringify({ ...release(id), runs: [{
    runId: `run-${id}`, finishedAt: '2099-01-01T00:00:00.000Z', runStatus: Object.values(statuses).includes('failed') ? 'failed' : 'passed', reportStatus: 'complete',
    tests: Object.entries(statuses).map(([scenarioId, status]) => ({ file: `${scenarioId}.spec.ts`, title: scenarioId, scenarioId, status })),
  }] }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p11-release-'));
  workspace = join(root, 'demo');
  configPath = path('project.config.json');
  for (const dir of ['docs', 'tests/approved', 'observations/exp-1', '../config']) mkdirSync(path(dir), { recursive: true });
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p11\n');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
    allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
    documents: [
      { documentId: 'screens', sourcePath: 'docs/screens.md', format: 'markdown', kind: 'screen-requirements' },
      { documentId: 'journeys', sourcePath: 'docs/journeys.md', format: 'markdown', kind: 'journeys' },
    ],
    roles: [{ roleId: 'customer', name: 'Customer' }], actors: [{ actorId: 'ann', name: 'Ann', roleId: 'customer', credentials: {} }],
  }));
  writeFileSync(path('observations', 'exp-1', 'ev-001.txt'), '- button "Send" [ref=e2]');
  writeFileSync(path('observations', 'exp-1', 'observations.json'), JSON.stringify({
    schemaVersion: 2, explorationId: 'exp-1', startUrl: 'https://www.example.com/', pagesVisited: ['https://www.example.com/'], summary: null,
    evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
  }));
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

// `generate` starts tsc as a separate process.
describe('screen sections', { timeout: 60_000 }, () => {
  it('a scenario records the version of each own section, not the document-level one', async () => {
    importDoc('screens', screens());
    importDoc('screens', screens('Orders cost money.'));
    await planTests([planned('ORD-01', 'ORD-02'), planned('ORD-02', 'ORD-03')]);
    expect(plan().scenarios.map((s: any) => s.sectionVersions)).toEqual([{ 'screens#S1': 2 }, { 'screens#S1': 2, 'screens#S2': 1 }]);
  });

  it('a scenario of requirements without a section has no sectionVersions key', async () => {
    const requirement = (requirementId: string) => ({ projectId: 'demo', requirementId, status: 'active', priority: 'high', title: 'T', description: 'D', expectedResult: 'The page shows "New order".', negativeCases: [] });
    mkdirSync(path('requirements'));
    writeFileSync(path('requirements', 'registry.json'), JSON.stringify({ schemaVersion: '1.0', updatedAt: '', requirements: Object.fromEntries(['ORD-01', 'ORD-02', 'ORD-03'].map((id) => [id, requirement(id)])) }));
    await planTests([planned('ORD-01')]);
    expect(plan().scenarios).toHaveLength(1);
    expect(plan().scenarios[0]).not.toHaveProperty('sectionVersions');
  });

  it('approve refuses a scenario planned on an older or removed section, and approves the others', async () => {
    importDoc('screens', screens());
    await planTests([planned('ORD-01'), planned('ORD-03')]);
    generateAndValidate();
    importDoc('screens', screens('Orders cost money.'));
    expect(approve('SCN-0001', 'SCN-0002')).toBe(1);
    expect(logs).toContain('SCN-0001: not approved: screens#S1: screen text changed since planning; re-plan');
    expect(logs).toContain('SCN-0002: approved');
    // Without a changed version, a retired section is refused too: no later release would flag the test.
    importDoc('screens', screens());
    importDoc('screens', '# Orders\n\n## S9. New order\n\n**Acceptance criteria:**\n- **ORD-01** The page shows "New order".\n');
    const set = plan();
    set.scenarios[0].sectionVersions['screens#S1'] = 3;
    writeFileSync(planFile(), JSON.stringify(set));
    expect(approve('SCN-0001')).toBe(1);
    expect(logs).toContain('screens#S1: screen text changed since planning; re-plan');
  });

  it('flags only the tests of a changed section, keeps a kept test, and flags nothing without an edit', async () => {
    await approvedTests();
    // The first snapshot flags nothing, whatever the versions are.
    expect(create('v1'), logs).toBe(0);
    expect(release('v1').sections).toEqual([
      { sectionId: 'screens#document', contentVersion: 1, status: 'active' }, { sectionId: 'screens#S1', contentVersion: 1, status: 'active' }, { sectionId: 'screens#S2', contentVersion: 1, status: 'active' },
    ]);
    expect(release('v1').affectedTests).toEqual([]);

    // The document's own version line changes too, which flags nothing.
    importDoc('screens', screens('Orders cost money.', undefined, 2));
    expect(create('v2'), logs).toBe(0);
    expect(release('v2').affectedTests).toEqual([{
      scenarioId: 'SCN-0001', approvedFile: 'tests/approved/SCN-0001.spec.ts', review: 'pending',
      requirements: [{ requirementId: 'ORD-01', classification: 'unchanged' }, { requirementId: 'ORD-02', classification: 'unchanged' }],
      sections: [{ sectionId: 'screens#S1', recordedVersion: 1, currentVersion: 2, status: 'changed' }],
    }]);
    expect(release('v2').comparison.every((c: { classification: string }) => c.classification === 'unchanged')).toBe(true);
    expect(logs).toContain('SCN-0001 tests/approved/SCN-0001.spec.ts: ORD-01 (unchanged), ORD-02 (unchanged); screen text changed: screens#S1 (version 1 → 2)');
    expect(create('v3')).toBe(1);
    expect(logs).toContain('pending tests: SCN-0001');

    expect(review('v2', 'keep', 'SCN-0001'), logs).toBe(0);
    expect(logs).toContain('Still pending in release v2: 0');
    expect(create('v3'), logs).toBe(0);
    expect(release('v3').affectedTests).toEqual([]);
    // Changed again: flagged again.
    importDoc('screens', screens('Orders are free again.'));
    expect(create('v4'), logs).toBe(0);
    expect(release('v4').affectedTests).toMatchObject([{ scenarioId: 'SCN-0001', sections: [{ recordedVersion: 1, currentVersion: 3 }] }]);
  });

  it('does not flag a test planned on the current version of a changed section', async () => {
    importDoc('screens', screens());
    expect(create('v1'), logs).toBe(0);
    importDoc('screens', screens('Orders cost money.'));
    await planTests([planned('ORD-01')]);
    generateAndValidate();
    expect(approve('SCN-0001'), logs).toBe(0);
    expect(create('v2'), logs).toBe(0);
    expect(release('v2').affectedTests).toEqual([]);
  });

  it('flags the tests of a removed section, and lists what is still pending after a review', async () => {
    await approvedTests();
    expect(create('v1'), logs).toBe(0);
    importDoc('screens', screens('Orders cost money.', null));
    expect(create('v2'), logs).toBe(0);
    expect(release('v2').affectedTests.map((t: any) => t.sections)).toEqual([
      [{ sectionId: 'screens#S1', recordedVersion: 1, currentVersion: 2, status: 'changed' }], [{ sectionId: 'screens#S2', recordedVersion: 1, currentVersion: 1, status: 'removed' }],
    ]);
    expect(logs).toContain('SCN-0002 tests/approved/SCN-0002.spec.ts: ORD-03 (missing); screen section removed: screens#S2');
    expect(review('v2', 'keep', 'SCN-0001'), logs).toBe(0);
    expect(logs).toContain('    SCN-0002: screen section removed: screens#S2\n');
    expect(review('v2', 'retire', 'SCN-0002'), logs).toBe(0);
    expect(logs).not.toContain('screen section removed');
  });

  it('the report calls a new failure of a test with changed screen text no regression, and names the pending reason', async () => {
    await approvedTests();
    expect(create('v1'), logs).toBe(0);
    addRun('v1', { 'SCN-0001': 'passed', 'SCN-0002': 'passed' });
    importDoc('screens', screens('Orders cost money.'));
    expect(create('v2'), logs).toBe(0);
    addRun('v2', { 'SCN-0001': 'failed', 'SCN-0002': 'failed' });
    expect(executeReleaseReportCommand({ configPath, releaseId: 'v2' })).toBe(1);
    const report = readFileSync(path('releases', 'v2-report.md'), 'utf-8');
    expect(report).toContain('| SCN-0001 | passed | failed | newly failing: affected by requirement change (screens#S1 (screen text changed)) |');
    expect(report).toContain('| SCN-0002 | passed | failed | **newly failing: regression** |');
    expect(report).toContain('- SCN-0001 (ORD-01 unchanged, ORD-02 unchanged, screen text changed: screens#S1 (version 1 → 2)): keep or retire the test');
  });
});

describe('journeys', () => {
  beforeEach(() => importDoc('screens', screens()));

  it('adds no journeys key and prints nothing without journeys.json', () => {
    expect(create('v1'), logs).toBe(0);
    expect(release('v1')).not.toHaveProperty('journeys');
    expect(logs).not.toMatch(/journey/i);
  });

  it('lists changed, new and retired journeys since the previous snapshot, and flags nothing', () => {
    expect(create('v0'), logs).toBe(0); // A record without journeys, as before P11.
    importDoc('journeys', journeys('Open.', 'J02'));
    expect(create('v1'), logs).toBe(0);
    expect(release('v1').journeys).toEqual(['J01', 'J02'].map((id) => ({ journeyKey: `journeys#${id}`, journeyId: id, contentVersion: 1, status: 'active' })));
    expect(logs).toContain('  first journey snapshot: 2 journeys\n');
    expect(logs).not.toContain('Changed journeys');
    expect(create('v2'), logs).toBe(0);
    expect(logs).toContain('  Changed journeys: none\n');
    importDoc('journeys', journeys('Open it.', 'J03'));
    expect(create('v3'), logs).toBe(0);
    expect(logs).toContain('  Changed journeys: \n    journeys#J01: changed (version 1 → 2)\n    journeys#J02: retired\n    journeys#J03: new\n');
    expect(release('v3').affectedTests).toEqual([]);
    expect(release('v3').comparison.every((c: { review: unknown }) => c.review === null)).toBe(true);
  });
});

describe('records made before P11', () => {
  it('still load, and gain no key', () => {
    for (const [project, id] of [['release-demo', 'v1'], ['release-demo', 'v2'], ['service-desk', 'v1'], ['service-desk', 'v2']]) {
      const stored = JSON.parse(readFileSync(join(process.cwd(), 'project-data', project, 'releases', `${id}.json`), 'utf-8'));
      expect(RELEASE_RECORD.parse(stored)).toEqual(stored);
    }
  });
});
