/**
 * Requirements accepted from an AI proposal in later releases (P9, audit B1).
 *
 * The real propose, review, release create and release report commands run on a
 * fake AI and a temporary workspace in os.tmpdir(): no network, no live API call.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeProposeCommand, executeReviewCommand } from '../../../src/cli/proposal-command.js';
import { executeReleaseCreateCommand, executeReleaseReportCommand } from '../../../src/cli/release-command.js';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const BUDGET = {
  maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
  maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
};

const A_LINES = ['Pressing Finish completes the order.', 'The page then shows "Thank you for your order!".'];
const B_LINE = 'An empty cart shows "Your cart is empty".';
/** A is lines 3-4, B is line 6. */
const NOTES_V1 = ['# Checkout notes', '', ...A_LINES, '', B_LINE, ''].join('\n');
/** A word for word on other lines, B reworded. */
const NOTES_V2 = ['# Checkout notes', '', 'Orders are placed on the overview page.', '', ...A_LINES, '', 'An empty cart shows "Nothing here yet".', ''].join('\n');

const authored = (id: string) => [`## ${id}: Title of ${id}`, '', 'Status: Active', 'Priority: High', '', '### Description', '', `What ${id} does.`, '', '### Expected result', '', `${id} is shown.`, ''].join('\n');

let root: string;
let workspace: string;
let configPath: string;
let out: string;

const registryPath = () => join(workspace, 'requirements', 'registry.json');
const releaseFile = (id: string) => join(workspace, 'releases', `${id}.json`);
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));
const writeDocument = (name: string, text: string) => writeFileSync(join(workspace, 'docs', name), text);

/** Runs `requirements propose` on notes.txt with a fake AI that returns these requirements. */
const propose = (requirements: object[]) => executeProposeCommand({
  configPath, documentId: 'notes', rootDir: root,
  adapter: createOpenAIAdapter(() => ({
    responses: {
      create: async () => ({
        id: 'resp', status: 'completed',
        output: [{ type: 'message', id: 'msg', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify({ requirements }), annotations: [] }] }],
        usage: { input_tokens: 300, output_tokens: 100, total_tokens: 400 },
      } as never),
    },
  })),
});

const item = (proposedId: string, lineStart: number, lineEnd: number) => ({
  proposedId, title: `${proposedId} title`, description: 'From the notes.', expectedResult: 'The message is shown.',
  unresolvedReason: null, negativeCases: [], priority: 'high', lineStart, lineEnd,
});

const scenario = (n: number, requirementId: string) => ({
  scenarioId: `SCN-000${n}`, title: `Scenario ${n}`, requirementIds: [requirementId], requirementVersions: { [requirementId]: 1 },
  categories: ['functional'], priority: 'high', risk: 'medium', role: null, preconditions: [], testData: [],
  steps: [], expectedResults: [], questions: [], status: 'approved',
  approval: { reviewer: 'Dana', decidedAt: '2026-11-28T00:00:00.000Z', approvedFile: `tests/approved/SCN-000${n}.spec.ts`, approvedSha256: 'x' },
});

const create = (releaseId: string) => expect(executeReleaseCreateCommand({ configPath, releaseId }), out).toBe(0);
const compared = (releaseId: string, id: string) => {
  const { classification, review } = readJson(releaseFile(releaseId)).comparison.find((c: { requirementId: string }) => c.requirementId === id);
  return { classification, review };
};
const UNCHANGED = { classification: 'unchanged', review: null };
const MISSING = { classification: 'missing', review: 'pending' };

/** Records a run in a release: A's test (SCN-0001) with the given status, B's test (SCN-0002) passed. */
function recordRun(releaseId: string, statusOfA: 'passed' | 'failed'): void {
  const test = (n: number, status: string) => ({
    file: `SCN-000${n}.spec.ts`, title: `SCN-000${n}.spec.ts > checks it`, scenarioId: `SCN-000${n}`, status,
    ...(status === 'failed' && { failedStep: 'Press Finish' }),
  });
  writeFileSync(releaseFile(releaseId), JSON.stringify({
    ...readJson(releaseFile(releaseId)),
    runs: [{ runId: `run-${releaseId}`, finishedAt: '2026-11-29T00:00:00.000Z', runStatus: statusOfA, reportStatus: 'complete', tests: [test(1, statusOfA), test(2, 'passed')] }],
  }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-ai-requirements-'));
  workspace = join(root, 'demo');
  for (const dir of [join(root, 'config'), join(workspace, 'docs'), join(workspace, 'specs', 'candidates'), join(workspace, 'tests', 'approved')]) mkdirSync(dir, { recursive: true });
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify(BUDGET));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-releases\n');
  configPath = join(workspace, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'http://localhost:4310', environment: 'local',
    allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts', roles: [],
    documents: [{ documentId: 'notes', sourcePath: 'docs/notes.txt', format: 'text' }, { documentId: 'spec', sourcePath: 'docs/spec.md', format: 'markdown' }],
  }));
  writeFileSync(join(workspace, 'specs', 'candidates', 'plan-p9.json'), JSON.stringify({
    schemaVersion: 1, planId: 'plan-p9', projectId: 'demo', status: 'generated', createdAt: '2026-11-28T00:00:00.000Z',
    requirementIds: [], excluded: [], explorationIds: [], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: [scenario(1, 'CHK-001'), scenario(2, 'CHK-002')],
  }));
  out = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { out += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { out += args.join(' ') + '\n'; });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/** A (CHK-001) and B (CHK-002) accepted from the first version of the notes, and release v1. */
async function acceptAndRelease(): Promise<void> {
  writeDocument('notes.txt', NOTES_V1);
  expect(await propose([item('CHK-001', 3, 4), item('CHK-002', 6, 6)]), out).toBe(0);
  const proposalId = readdirSync(join(workspace, 'requirements', 'proposals'))[0].replace(/\.json$/, '');
  expect(executeReviewCommand({ configPath, proposalId, accept: ['CHK-001', 'CHK-002'], reject: [], reviewer: 'Dana' }), out).toBe(0);
  create('v1');
}

/** Runs propose on a new version of the notes; the AI returns nothing, but the version is now the current one. */
async function changeNotes(text: string): Promise<void> {
  writeDocument('notes.txt', text);
  await propose([]);
  expect(readJson(join(workspace, 'documents', 'documents.json')).documents.notes.versions).toHaveLength(2);
}

describe('release v2 after requirements propose on a changed document (audit B1)', () => {
  beforeEach(async () => {
    await acceptAndRelease();
    recordRun('v1', 'passed');
    await changeNotes(NOTES_V2);
    create('v2');
    recordRun('v2', 'failed');
  });

  it('A, whose text is still in the document, is unchanged with no pending review', () => {
    expect(compared('v2', 'CHK-001')).toEqual(UNCHANGED);
  });

  it('A\'s test is not affected', () => {
    expect(readJson(releaseFile('v2')).affectedTests.map((t: { scenarioId: string }) => t.scenarioId)).not.toContain('SCN-0001');
  });

  it('B, whose text was reworded, is missing and its test is affected', () => {
    expect(compared('v2', 'CHK-002')).toEqual(MISSING);
    expect(readJson(releaseFile('v2')).affectedTests).toContainEqual({
      scenarioId: 'SCN-0002', approvedFile: 'tests/approved/SCN-0002.spec.ts', requirements: [{ requirementId: 'CHK-002', classification: 'missing' }], review: 'pending',
    });
  });

  it('the failure of A\'s test is reported as a regression', () => {
    expect(executeReleaseReportCommand({ configPath, releaseId: 'v2' })).toBe(1);
    expect(out).toContain('REGRESSION: SCN-0001.spec.ts > checks it (failed at step: Press Finish)');
    expect(readFileSync(join(workspace, 'releases', 'v2-report.md'), 'utf-8')).toContain('- REGRESSION: SCN-0001.spec.ts > checks it (failed at step: Press Finish)');
  });
});

describe('which source text counts as present', () => {
  it('text with changed spacing inside a line is present', async () => {
    await acceptAndRelease();
    await changeNotes(NOTES_V1.replace('Pressing Finish completes', '  Pressing  Finish\tcompletes'));
    create('v2');
    expect(compared('v2', 'CHK-001')).toEqual(UNCHANGED);
  });

  // The notes keep the text of A and B; only the source reference or its snapshot is broken.
  const setLineRange = (lineRange?: { start: number; end: number }) => {
    const registry = readJson(registryPath());
    registry.requirements['CHK-001'].sourceReference.lineRange = lineRange;
    writeFileSync(registryPath(), JSON.stringify(registry));
  };
  it.each([
    ['no lineRange', () => setLineRange(undefined)],
    ['a lineRange past the end', () => setLineRange({ start: 3, end: 40 })],
    ['a block of only blank lines', () => setLineRange({ start: 2, end: 2 })],
  ])('%s is missing, and the other requirement is still present', async (_name, breakReference) => {
    await acceptAndRelease();
    await changeNotes(`${NOTES_V1}\nOne more line.\n`);
    breakReference();
    create('v2');
    expect(compared('v2', 'CHK-001')).toEqual(MISSING);
    expect(compared('v2', 'CHK-002')).toEqual(UNCHANGED);
  });

  it('a deleted old snapshot file means missing, without a crash', async () => {
    await acceptAndRelease();
    const { snapshotPath } = readJson(join(workspace, 'documents', 'documents.json')).documents.notes.versions[0];
    await changeNotes(`${NOTES_V1}\nOne more line.\n`);
    rmSync(join(workspace, 'documents', snapshotPath));
    create('v2');
    expect(compared('v2', 'CHK-001')).toEqual(MISSING);
    expect(compared('v2', 'CHK-002')).toEqual(MISSING);
  });
});

describe('an authored document', () => {
  const importSpec = () => executeRequirementsCommand({ action: 'import', configPath, documentId: 'spec' });
  beforeEach(() => {
    writeDocument('spec.md', ['REQ-001', 'REQ-002', 'REQ-003'].map(authored).join('\n'));
    expect(importSpec(), out).toBe(0);
    create('v1');
  });

  it('a requirement removed from it is still missing after requirements import', () => {
    writeDocument('spec.md', ['REQ-001', 'REQ-003'].map(authored).join('\n'));
    expect(importSpec(), out).toBe(0);
    create('v2');
    expect(compared('v2', 'REQ-001')).toEqual(UNCHANGED);
    expect(compared('v2', 'REQ-002')).toEqual(MISSING);
    expect(compared('v2', 'REQ-003')).toEqual(UNCHANGED);
  });
});
