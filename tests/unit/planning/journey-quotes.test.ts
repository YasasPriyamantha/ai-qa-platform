/**
 * Unit tests for the requirements and quotes that `plan` derives for a scenario with actors (docs/TRACE_RULES.md, DEC-053), through the
 * real commands; the rules themselves are in trace.test.ts. Fixtures and helpers as in journey-plan.test.ts: frozen J01, os.tmpdir(), a fake SDK client, no live AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand, type PlanCommandOptions } from '../../../src/cli/plan-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import type { JourneyRecord } from '../../../src/requirements/index.js';

const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const KEY = 'service-desk-journeys#J01';
const J01: JourneyRecord = JSON.parse(readFileSync(join(FIXTURES, 'journey-exploration', 'journeys.json'), 'utf-8')).journeys[KEY];
/** The turns of J01 by actor: `[turn, first step, last step]`. */
const TURNS: Record<string, Array<[number, number, number]>> = {
  customer1: [[1, 1, 4], [5, 20, 23]], admin1: [[2, 5, 8], [4, 15, 19]], worker1: [[3, 9, 14]], worker2: [[6, 24, 27]], auditor1: [[7, 28, 30]],
};
const SCREEN = ['textbox "Username"', 'textbox "Password"', 'button "Sign in"', 'link "New request"', 'textbox "Title"', 'button "Submit request"'];

type Loose = Record<string, any>;
type Quote = { requirementId: string; quote: string };
let root: string;
let workspace: string;
let configPath: string;
let logs: string;
let messages: string[];

const editJson = (path: string, edit: (value: Loose) => void) => {
  const value = JSON.parse(readFileSync(path, 'utf-8'));
  edit(value);
  writeFileSync(path, JSON.stringify(value));
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p16-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['project/requirements', 'project/tests/approved', 'config']) mkdirSync(join(root, dir), { recursive: true });
  copyFileSync(join(FIXTURES, 'service-desk-v1', 'project.config.json'), configPath);
  for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(workspace, 'requirements', file));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  editJson(configPath, (c) => {
    c.signInPages = ['/login'];
    c.actors.find((a: Loose) => a.actorId === 'customer1').credentials = { username: 'SERVICE_DESK_P16_UNSET_USERNAME', password: 'SERVICE_DESK_P16_UNSET_PASSWORD' };
  });
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 200_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 500_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p16\n');
  writeFileSync(join(workspace, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: { [KEY]: J01 } }));
  for (const [actor, actorTurns] of Object.entries(TURNS)) {
    const dir = join(workspace, 'observations', `exp-${actor}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'ev-001.txt'), SCREEN.map((e) => `- ${e} [ref=e1]`).join('\n'));
    const turns = actorTurns.map(([turn, from, to]) => ({ turn, steps: Array.from({ length: to - from + 1 }, (_, i) => from + i), stopReason: 'completed' }));
    writeFileSync(join(dir, 'observations.json'), JSON.stringify({
      schemaVersion: 3, explorationId: `exp-${actor}`, actor, startUrl: 'http://localhost:4320', pagesVisited: [], summary: null, stopReason: 'completed',
      journey: { runId: 'jrn-20261226T120000Z-1a2b3c', key: KEY, journeyId: 'J01', contentVersion: 1, turns }, evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
    }));
  }
  logs = '';
  messages = [];
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const step = (action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null): Loose =>
  ({ actor: 'customer1', action, target: target && { role: target[0], name: target[1] }, value, assertion, within: null, items: null, wait: null });
const text = (value: string) => step('expect', value, 'text');
const quote = (requirementId: string, words: string): Quote => ({ requirementId, quote: words });
const SENT = quote('SD-009', 'shows "Request <number> has been submitted."');
/** Of step 2, which cites SD-002 and SD-003; CUSTOMER checks it. */
const SIGNED_IN = 'the header shows "Signed in as customer1"';
const CUSTOMER = text('Signed in as customer1');
/** Stands only in step 5, which cites SD-002, SD-003 and SD-011. */
const ADMIN = text('Signed in as admin1');

/** Nine steps of customer1 that check SENT, then the given steps (from step 10) and model quotes. */
function scenario(more: Loose[] = [], quotes: Quote[] = [], changes: Loose = {}): Loose {
  const expectedResults = [SENT, ...quotes];
  return {
    title: 'A request', requirementIds: [...new Set(expectedResults.map((e) => e.requirementId))], categories: ['end-to-end'], priority: 'high', risk: 'low',
    role: null, actors: ['customer1'], journeyPath: 'main', preconditions: [], testData: [],
    steps: [
      step('goto', '/login'), step('fill', '{{credential:customer1.username}}', null, ['textbox', 'Username']), step('fill', '{{credential:customer1.password}}', null, ['textbox', 'Password']),
      step('click', null, null, ['button', 'Sign in']), step('click', null, null, ['link', 'New request']), step('fill', 'Fix kitchen tap {{run}}', null, ['textbox', 'Title']),
      step('click', null, null, ['button', 'Submit request']), step('save', 'Request <number> has been submitted.'), text('Request {{saved:number}} has been submitted.'), ...more,
    ],
    expectedResults, questions: [], ...changes,
  };
}

const planDir = () => join(workspace, 'specs', 'candidates');
const ALL = Object.keys(TURNS).map((actor) => `exp-${actor}`);
const JOURNEY: Partial<PlanCommandOptions> = { journeyId: 'J01', pathIds: ['J01-C'] };
const PLAIN: Partial<PlanCommandOptions> = { requirementIds: ['SD-009'], explorationIds: ['exp-customer1'] };
async function plan(s: Loose, options = JOURNEY) {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    messages.push(JSON.stringify(body));
    const answer = JSON.stringify({ scenarios: [s], conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: answer, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  await executePlanCommand({ configPath, rootDir: root, adapter, explorationIds: ALL, ...options });
  const file = readdirSync(planDir())[0];
  return { planId: file.replace('.json', ''), set: JSON.parse(readFileSync(join(planDir(), file), 'utf-8')) as Loose };
}
const reasonsOf = async (s: Loose, options = JOURNEY): Promise<string[]> => (await plan(s, options)).set.rejected[0]?.reasons ?? [];
/** The stored scenario, which must be kept. */
async function storedOf(s: Loose, options = JOURNEY): Promise<Loose> {
  const { set } = await plan(s, options);
  expect(set.rejected).toEqual([]);
  return set.scenarios[0];
}
const partOf = (number: number) => J01.steps[number - 1].expectedResult!;
const criterion = (id: string): string => JSON.parse(readFileSync(join(FIXTURES, 'journey-planning', 'registry.json'), 'utf-8')).requirements[id].expectedResult;
/** Stands in path J01-C and in the criterion SD-015. */
const DATE = 'Enter the booking date as YYYY-MM-DD.';
const refused = (n: number, expected: string, ids = 'SD-009') => `step ${n}: expected "${expected}" is not in the text of ${ids} or the journey`;
const ROW = { role: 'row', containing: '{{saved:number}}' };

describe('the quotes the platform derives (DEC-053)', () => {
  it("stores the whole clause of each credited criterion once, whatever the model quoted, and each check's IDs", async () => {
    const quotes = [quote('SD-003', 'Order lunch'), quote('SD-004', SIGNED_IN)];
    const s = await storedOf(scenario([CUSTOMER, CUSTOMER, text('My requests')], quotes, { requirementIds: ['SD-009', 'SD-003', 'SD-008'] }));
    expect(s.requirementIds).toEqual(['SD-009', 'SD-003', 'SD-008']);
    expect(s.steps.slice(8).map((x: Loose) => x.requirementIds)).toEqual([['SD-009'], ['SD-003'], ['SD-003'], ['SD-008']]);
    expect(s.steps.slice(0, 8).every((x: Loose) => !('requirementIds' in x))).toBe(true);
    expect(s.expectedResults.map((e: Quote) => e.requirementId)).toEqual(['SD-009', 'SD-003', 'SD-008']);
    for (const { requirementId, quote: clause } of s.expectedResults as Quote[]) expect(criterion(requirementId).startsWith(clause) && /[.;]$/.test(clause), clause).toBe(true);
    expect(s.requirementVersions).toEqual({ 'SD-009': 2, 'SD-003': 2, 'SD-008': 2 });
  });

  it('takes the clause of the journey part when only its last cited ID can be credited (R3)', async () => {
    const s = await storedOf(scenario([text('/worker/jobs opens with the heading')], [], { requirementIds: ['SD-009', 'SD-002', 'SD-016'] }));
    expect(s.steps[9].requirementIds).toEqual(['SD-016']);
    expect(s.expectedResults.at(-1)).toEqual(quote('SD-016', partOf(9).split(';')[0] + ';'));
    expect(s.requirementIds).toEqual(['SD-009', 'SD-016']);
  });

  it('prints and stores an ignored quote, and never makes a quote a reason', async () => {
    const line = 'quote ignored: "Order lunch" (no check needs it)';
    const s = await storedOf(scenario([], [quote('SD-404', 'Order lunch')], { requirementIds: ['SD-009'] }));
    expect(s.adjustments).toEqual([line]);
    expect(logs).toContain(`\n      ${line}\n`);
  });

  it('removes a listed requirement that no check credits, with a warning, and lists it as not covered', async () => {
    const line = 'requirement SD-011 removed: no check credits it';
    const { set } = await plan(scenario([], [quote('SD-011', 'Accepted')]));
    expect(set.scenarios[0]).toMatchObject({ requirementIds: ['SD-009'], requirementVersions: { 'SD-009': 2 } });
    expect(set.scenarios[0].sectionVersions).not.toHaveProperty('service-desk-requirements#S7');
    expect(set.scenarios[0].adjustments.at(-1)).toBe(line);
    expect(logs).toContain(`\n      ${line}\n`);
    expect(set.notCovered).toContainEqual({ requirementId: 'SD-011', case: 'expected result' });
  });

  it('names the trace lines by stored step numbers, after the repairs by the numbers of the model, each once', async () => {
    const option = step('expect', null, 'visible', ['option', 'worker1']);
    const { adjustments } = await storedOf(scenario([option, text('Status: Booked')], [], { requirementIds: ['SD-009', 'SD-010'] }));
    expect(adjustments).toEqual(['step 10 removed: the option "worker1" can\'t be checked as visible', "credited by step 22's last cited ID: stored step 10"]);
  });

  it('refuses a text of no listed criterion and of no part that cites one, and a text of another path', async () => {
    expect(await reasonsOf(scenario([ADMIN, text(DATE)]))).toEqual([refused(10, 'Signed in as admin1'), refused(11, DATE)]);
    rmSync(planDir(), { recursive: true });
    const time = '"10.00" as the booking time';
    expect(await reasonsOf(scenario([text('Status: Booked'), text(time)], [], { requirementIds: ['SD-009', 'SD-015'] }))).toContain(refused(11, time, 'SD-009, SD-015'));
  });

  it('lets a text of the screen stand without a requirement', async () => {
    const s = await storedOf(scenario([text('Let a customer ask for a service visit.')]));
    expect(s.steps[9].requirementIds).toEqual([]);
    expect(s.adjustments).toEqual(['no requirement holds it: stored step 10']);
  });

  it('needs the number of a count in a listed criterion or a cited part, and nothing for exactly 1', async () => {
    const count = (n: string) => ({ ...step('expect', n, 'count'), within: ROW });
    expect(await reasonsOf(scenario([count('1'), count('7'), count('at most 10')]))).toEqual([refused(11, '7'), refused(12, 'at most 10')]);
    rmSync(planDir(), { recursive: true });
    const s = await storedOf(scenario([text('Title: Fix kitchen tap'), count('404')], [], { requirementIds: ['SD-009', 'SD-012'] }));
    expect(s.steps[10].requirementIds).toEqual(['SD-012']);
  });

  it('derives the same way in an actor plan without a journey, and refuses without naming one', async () => {
    const s = await storedOf(scenario([], [], { journeyPath: null }), PLAIN);
    expect(s.steps[8].requirementIds).toEqual(['SD-009']);
    expect(s).toHaveProperty('coverage');
    rmSync(planDir(), { recursive: true });
    expect(await reasonsOf(scenario([ADMIN], [], { journeyPath: null }), PLAIN)).toEqual(['step 10: expected "Signed in as admin1" is not in the text of SD-009']);
  });

  it('applies the role rule to a derived quote, with typography folded in a criterion', async () => {
    editJson(join(workspace, 'requirements', 'registry.json'), (r) => { Object.assign(r.requirements['SD-003'], { role: 'admin', expectedResult: 'The header – always – shows “Signed in as <username>”.' }); });
    expect(await reasonsOf(scenario([CUSTOMER], [], { requirementIds: ['SD-009', 'SD-003'] }))).toEqual(["requirement SD-003 has role admin, but the scenario signs in only with another role's credential placeholders"]);
  });
});

// `generate` starts tsc as a separate process.
describe('the later commands', { timeout: 30_000 }, () => {
  const generate = (planId: string) => executeGenerateCommand({ configPath, planId, replace: true, rootDir: root });
  const editScenario = (planId: string, edit: (s: Loose) => void) => editJson(join(planDir(), `${planId}.json`), (set) => edit(set.scenarios[0]));
  const hidden = { ...step('expect', null, 'hidden'), within: ROW };

  it('accept what plan derived, and approve prints the IDs, the removed requirement and the uncovered texts', async () => {
    const { planId } = await plan(scenario([CUSTOMER, step('click', null, null, ['link', 'New request']), hidden], [], { requirementIds: ['SD-009', 'SD-003', 'SD-011'] }));
    expect(logs).toMatch(/\n {6}coverage: \d+ of \d+ items covered\n/);
    expect(generate(planId), logs).toBe(0);
    const candidate = readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'), 'utf-8');
    expect(candidate).toContain('// Requirements: SD-009 (version 2), SD-003 (version 2)\n');
    const validation = {
      validatedAt: '2026-12-26T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(candidate).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    };
    // Validation stops at the unset credentials, which are checked after the render check.
    expect(await executeValidateCommand({ configPath, planId, rootDir: root })).toBe(1);
    editScenario(planId, (s) => {
      expect(s.validation.reason).toContain('credential variables not set');
      Object.assign(s, { status: 'validated', validation });
    });
    logs = '';
    expect(executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana Reviewer' }), logs).toBe(0);
    expect(readdirSync(join(workspace, 'tests', 'approved'))).toEqual(['SCN-0001.spec.ts']);
    const lines = logs.split('\n');
    expect(lines).toContain('    Check:        text "Signed in as customer1" is shown (SD-003)');
    expect(lines).toContain('    Check:        row containing "{{saved:number}}" hidden (no requirement)');
    expect(lines).toContain('    Not credited: SD-011');
    expect(lines.find((l) => l.startsWith('    Uncovered: SD-009 "Enter a title."'))).toMatch(/^ {4}Uncovered: SD-009 "Enter a title\." — a submission with an empty title .*;$/);
    expect(lines.find((l) => l.startsWith('    Uncovered: step 2 "My requests"'))).toMatch(/^ {4}Uncovered: step 2 "My requests" at \/customer\/requests — /);
  });

  it('refuse a step whose stored IDs are not those of the rules, and accept a plan without them', async () => {
    const { planId } = await plan(scenario([CUSTOMER], [], { requirementIds: ['SD-009', 'SD-003'] }));
    editScenario(planId, (s) => { s.steps[9].requirementIds = ['SD-009']; });
    expect(generate(planId)).toBe(1);
    expect(logs).toContain('Skipped:    SCN-0001: step 10: stored requirement IDs differ from the trace rules');
    editScenario(planId, (s) => {
      for (const x of s.steps) delete x.requirementIds;
      delete s.coverage;
      // Listed in an older plan, and credited by no check: no reason to refuse it.
      s.requirementIds.push('SD-011');
      s.requirementVersions['SD-011'] = 2;
    });
    expect(generate(planId), logs).toBe(0);
  });

  it('do not apply the run-marker rule (P16 fix 5)', async () => {
    const { planId } = await plan(scenario());
    editScenario(planId, (s) => { s.steps[5].value = 'Fix kitchen tap'; });
    expect(generate(planId), logs).toBe(0);
  });
});

it('tells the model that quotes are hints in a scenario with actors, and to check absence', async () => {
  await plan(scenario());
  const { instructions, input } = JSON.parse(messages[0]);
  const rules = (instructions as string).split('\n');
  const at = rules.findIndex((l) => l.startsWith('Every expected-result quote needs at least one expect step'));
  expect(rules[at - 1]).toMatch(/^Every expect value .* must be text copied exactly from one of that scenario's expected-result quotes;/);
  expect(rules[at + 1]).toMatch(/^In a scenario with actors, expected-result quotes are optional hints and an expect step needs no quote: .* proves no requirement\.$/);
  const request = input[0].content;
  const lines = (typeof request === 'string' ? request : request.map((c: Loose) => c.text).join('')).split('\n') as string[];
  expect(lines[lines.findIndex((l) => l.startsWith("A target can't hold a saved value")) + 1]).toMatch(/^A "hidden" check without a target .* the platform credits checks of absence\.$/);
});
