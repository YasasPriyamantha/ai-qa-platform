/**
 * Unit tests for screen and document text as requirement text (Phase 9 task P10, DEC-051 item 4), through the real
 * commands: a small screen-requirements document is imported, planned with a fake AI, generated and approved.
 * Works only in os.tmpdir().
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
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const DOCUMENT = `# Orders — Screen Requirements

Test data: the title “Green lamp”.

## S1. New order

A field "Title", for example "Blue chair". The page says "All orders are free."

**Acceptance criteria:**
- **ORD-01** Clicking "Send" shows "Order <number> has been sent."

## S2. Order page

**Acceptance criteria:**
- **ORD-02** A customer who opens the order of another customer sees "Access denied".
`;
const SENT = { requirementId: 'ORD-01', quote: 'shows "Order <number> has been sent."' };
const FREE = { requirementId: 'ORD-01', quote: '"All orders are free."' };
const DENIED = { requirementId: 'ORD-02', quote: 'sees "Access denied"' };

const step = (action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null, actor: string | null = null) =>
  ({ actor, action, target: target && { role: target[0], name: target[1] }, value, assertion, within: null, items: null, wait: null });
const scenario = (steps: object[], expectedResults: Array<{ requirementId: string; quote: string }>, actors: string[] | null = null) => ({
  title: 'Orders', requirementIds: [...new Set(expectedResults.map((e) => e.requirementId))], categories: ['functional'], priority: 'high', risk: 'low',
  role: null, actors, preconditions: [], testData: [], steps, expectedResults, questions: [],
});
/** One actor-less scenario that types `title` and checks the sent message, and more when asked. */
const order = (title: string, quotes = [SENT], ...more: object[]) => scenario([
  step('goto', '/'), step('fill', title, null, ['textbox', 'Title']), step('click', null, null, ['button', 'Send']), ...(quotes.includes(SENT) ? [step('expect', 'has been sent.', 'text')] : []), ...more,
], quotes);

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
let message: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p10-plan-'));
  workspace = join(root, 'demo');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['docs', 'tests/approved', 'observations/exp-1', '../config']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p10\n');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
    allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
    documents: [{ documentId: 'screens', sourcePath: 'docs/screens.md', format: 'markdown', kind: 'screen-requirements' }],
    roles: [{ roleId: 'customer', name: 'Customer' }],
    actors: ['ann', 'bob'].map((actorId) => ({ actorId, name: actorId, roleId: 'customer', credentials: {} })),
  }));
  writeFileSync(join(workspace, 'docs', 'screens.md'), DOCUMENT);
  writeFileSync(join(workspace, 'observations', 'exp-1', 'ev-001.txt'), '- textbox "Title" [ref=e1]\n- button "Send" [ref=e2]');
  writeFileSync(join(workspace, 'observations', 'exp-1', 'observations.json'), JSON.stringify({
    schemaVersion: 2, explorationId: 'exp-1', startUrl: 'https://www.example.com/', pagesVisited: ['https://www.example.com/'], summary: null,
    evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
  }));
  logs = message = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const importDocument = () => expect(executeRequirementsCommand({ action: 'import', configPath, documentId: 'screens' }), logs).toBe(0);
const planPath = (planId: string) => join(workspace, 'specs', 'candidates', `${planId}.json`);
async function plan(scenarios: object[], requirementIds = ['ORD-01', 'ORD-02']) {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    message = (JSON.parse(JSON.stringify(body)).input as Array<{ content: Array<{ text: string }> | string }>).map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join(''))).join('\n');
    const text = JSON.stringify({ scenarios, conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds, explorationIds: ['exp-1'] });
  const planId = readdirSync(join(workspace, 'specs', 'candidates'))[0].replace('.json', '');
  return { planId, set: JSON.parse(readFileSync(planPath(planId), 'utf-8')) };
}
const generate = (planId: string) => executeGenerateCommand({ configPath, planId, replace: false, rootDir: root });
const candidate = () => readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'), 'utf-8');

// `generate` starts tsc as a separate process.
describe('typed values and quotes', { timeout: 30_000 }, () => {
  beforeEach(importDocument);

  it.each([['its screen text', 'Blue chair'], ['the document-level text, with plain quotes for curly ones', '"Green lamp"']])('accepts a typed value found only in %s', async (_where, value) => {
    const { planId, set } = await plan([order(value)]);
    expect(set.rejected).toEqual([]);
    expect(generate(planId), logs).toBe(0);
    expect(candidate()).toContain(`.fill('${value}');`);
  });

  it('refuses a typed value found in neither', async () => {
    const { planId } = await plan([order('Red table')]);
    expect(generate(planId)).toBe(1);
    expect(logs).toContain('step 2: value "Red table" is not in the text of ORD-01');
  });

  it('refuses a value that stands only in the text of a screen the scenario does not cite', async () => {
    const { planId } = await plan([scenario([step('goto', '/'), step('fill', 'Blue chair', null, ['textbox', 'Title']), step('expect', 'Access denied', 'text')], [DENIED])]);
    expect(generate(planId)).toBe(1);
    expect(logs).toContain('step 2: value "Blue chair" is not in the text of ORD-02');
  });

  it('accepts a quote from the screen text beside one from the criterion', async () => {
    const { planId, set } = await plan([order('Blue chair', [SENT, FREE], step('expect', 'All orders are free.', 'text'))]);
    expect(set.rejected).toEqual([]);
    expect(set.notCovered).toEqual([{ requirementId: 'ORD-02', case: 'expected result' }]);
    expect(generate(planId), logs).toBe(0);
  });

  it('refuses a scenario that quotes only screen text, and a quote found nowhere', async () => {
    const { set } = await plan([
      order('Blue chair', [FREE], step('expect', 'All orders are free.', 'text')),
      order('Blue chair', [SENT, { requirementId: 'ORD-01', quote: 'Orders cost money' }]),
    ]);
    expect(set.rejected.map((r: { reasons: string[] }) => r.reasons)).toEqual([["quote at least one part of ORD-01's criterion"], ['expected result "Orders cost money" is not quoted from ORD-01']]);
  });

  it('accepts an unseen saved address before a check of the criterion\'s denied text, and refuses it before another check', async () => {
    const steps = (check: string) => [
      step('goto', '/', null, null, 'ann'), step('fill', 'Blue chair', null, ['textbox', 'Title'], 'ann'), step('click', null, null, ['button', 'Send'], 'ann'),
      step('save', 'Order <number> has been sent.', null, null, 'ann'), step('expect', 'Order {{saved:number}} has been sent.', 'text', null, 'ann'),
      step('goto', '/orders/{{saved:number}}', null, null, 'bob'), step('expect', check, 'text', null, 'bob'), step('expect', 'Access denied', 'text', null, 'bob'),
    ];
    const { planId, set } = await plan([scenario(steps('Access denied'), [SENT, DENIED], ['ann', 'bob']), scenario(steps('All orders are free.'), [SENT, DENIED, FREE], ['ann', 'bob'])]);
    expect(set.scenarios).toHaveLength(1);
    expect(set.rejected.map((r: { reasons: string[] }) => r.reasons)).toEqual([['step 6: {{saved:number}} is used in an address before actor bob has seen it']]);
    expect(generate(planId), logs).toBe(0);
  });

  it('validate renders the same test: only the missing credential blocks it, before anything runs', async () => {
    const config = JSON.parse(readFileSync(configPath, 'utf-8'));
    config.actors[0].credentials = { username: 'DEMO_P10_UNSET' };
    writeFileSync(configPath, JSON.stringify(config));
    const { planId } = await plan([order('Blue chair', [SENT], step('fill', '{{credential:ann.username}}', null, ['textbox', 'Title']))]);
    expect(generate(planId), logs).toBe(0);
    expect(await executeValidateCommand({ configPath, planId, rootDir: root })).toBe(1);
    expect(JSON.parse(readFileSync(planPath(planId), 'utf-8')).scenarios[0].validation.reason).toBe('credential variables not set in .env or the environment: DEMO_P10_UNSET');
  });

  it('approves the test that generate wrote, and refuses it without the stored sections', async () => {
    const { planId } = await plan([order('Blue chair')]);
    expect(generate(planId), logs).toBe(0);
    const stored = JSON.parse(readFileSync(planPath(planId), 'utf-8'));
    Object.assign(stored.scenarios[0], { status: 'validated', validation: {
      validatedAt: '2026-12-24T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(candidate()).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    } });
    writeFileSync(planPath(planId), JSON.stringify(stored));
    const sections = join(workspace, 'requirements', 'sections.json');
    const text = readFileSync(sections, 'utf-8');
    const approve = () => executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana Reviewer' });
    rmSync(sections);
    expect(approve()).toBe(1);
    expect(logs).toContain('the plan no longer renders (step 2: value "Blue chair" is not in the text of ORD-01)');
    writeFileSync(sections, text);
    expect(approve(), logs).toBe(0);
    const body = (code: string) => code.slice(code.indexOf('\n'));
    expect(body(readFileSync(join(workspace, 'tests', 'approved', 'SCN-0001.spec.ts'), 'utf-8'))).toBe(body(candidate()));
  });
});

describe('the message to the AI', () => {
  const OBSERVATION = `Observation exp-1 (start https://www.example.com/):
  Pages visited: https://www.example.com/
  Supported summary pages: []
  Elements in snapshot ev-001: textbox "Title", button "Send"`;
  const ACTORS = `Credential placeholders: none

Actors:
- ann: role customer; aliases: none; placeholders: none
- bob: role customer; aliases: none; placeholders: none`;

  it('shows each needed section once, the document-level text last, and a criterion\'s sentence once', async () => {
    importDocument();
    await plan([]);
    expect(message).toBe(`Requirements:
- ORD-01: Clicking "Send" shows "Order <number> has been sent." (priority medium)
  Expected result: Clicking "Send" shows "Order <number> has been sent."
- ORD-02: A customer who opens the order of another customer sees "Access denied". (priority medium)
  Expected result: A customer who opens the order of another customer sees "Access denied".

Screen and document text: for quotes and typed values only; not a case to cover; each cited criterion of a scenario without actors still needs a quote from its own criterion sentence; in a scenario with actors no quote is needed, and screen and document text proves no requirement.

Text of screen "S1. New order" (ORD-01):
## S1. New order

A field "Title", for example "Blue chair". The page says "All orders are free."

Text of screen "S2. Order page" (ORD-02):
## S2. Order page

Text of document "Orders — Screen Requirements":
# Orders — Screen Requirements

Test data: the title “Green lamp”.

${ACTORS}

${OBSERVATION}`);
  });

  it('is the same as before P10 for a project without sections.json, a repeated sentence included', async () => {
    const requirement = (requirementId: string, extra: object) => ({ projectId: 'demo', requirementId, status: 'active', priority: 'high', title: 'Send', description: 'Text.', expectedResult: 'Text.', negativeCases: [], ...extra });
    mkdirSync(join(workspace, 'requirements'));
    writeFileSync(join(workspace, 'requirements', 'registry.json'), JSON.stringify({ schemaVersion: '1.0', updatedAt: '', requirements: {
      'REQ-1': requirement('REQ-1', {}), 'REQ-2': requirement('REQ-2', { role: 'customer', negativeCases: [{ condition: 'No title', expectedOutcome: 'an error' }] }),
    } }));
    await plan([], ['REQ-1', 'REQ-2']);
    expect(message).toBe(`Requirements:
- REQ-1: Send (priority high)
  Description: Text.
  Expected result: Text.
- REQ-2: Send (priority high, role customer)
  Description: Text.
  Expected result: Text.
  Negative case: No title: an error

${ACTORS}

${OBSERVATION}`);
  });
});
