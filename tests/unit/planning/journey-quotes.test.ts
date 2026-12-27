/**
 * Unit tests for the quotes that `plan` adds to and drops from a journey scenario (Phase 9 tasks P16 fix 2 and fix 5), through the
 * real commands. Fixtures and helpers as in journey-plan.test.ts: frozen J01, os.tmpdir(), a fake SDK client, no live AI.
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
/** The stored expected results of a scenario that must be kept. */
async function storedOf(s: Loose): Promise<Quote[]> {
  const { set } = await plan(s);
  expect(set.rejected).toEqual([]);
  return set.scenarios[0].expectedResults;
}
const reasonsOf = async (s: Loose, options = JOURNEY): Promise<string[]> => (await plan(s, options)).set.rejected[0]?.reasons ?? [];
const partOf = (number: number) => J01.steps[number - 1].expectedResult!;
/** The criterion sentence as the platform stores it, without backticks. */
const criterion = (id: string): string => JSON.parse(readFileSync(join(FIXTURES, 'journey-planning', 'registry.json'), 'utf-8')).requirements[id].expectedResult.replaceAll('`', '');
const BOOKED = quote('SD-015', 'the lines "Status: Booked"');
/** Stands in path J01-C and in the criterion SD-015. */
const DATE = 'Enter the booking date as YYYY-MM-DD.';
const unquoted = (n: number, expected: string) => `step ${n}: expected "${expected}" is not in an expected-result quote`;

describe('a missing quote is added from the journey', () => {
  it('adds the expected part of the step that holds the text, against its first listed ID, and prints the step', async () => {
    const quotes = [quote('SD-003', SIGNED_IN), quote('SD-002', SIGNED_IN)];
    expect(await storedOf(scenario([CUSTOMER, ADMIN], quotes))).toEqual([SENT, ...quotes, quote('SD-002', partOf(5))]);
    expect(logs).toContain('\n      quotes added from step 5\n');
    expect(logs).not.toContain('dropped');
  });

  it('uses an ID that the scenario lists', async () => {
    expect((await storedOf(scenario([CUSTOMER, ADMIN], [quote('SD-003', SIGNED_IN)]))).at(-1)).toEqual(quote('SD-003', partOf(5)));
  });

  it('refuses a text whose step cites none of the listed IDs', async () => {
    expect(await reasonsOf(scenario([ADMIN]))).toEqual([unquoted(10, 'Signed in as admin1')]);
  });

  it('refuses a text of a path that was chosen, but is not the path of the scenario', async () => {
    const time = '"10.00" as the booking time';
    expect(await reasonsOf(scenario([text('Status: Booked'), text(time)], [BOOKED]))).toContain(unquoted(11, time));
  });

  it("adds the listed criterion's own text when no journey part holds the text, once for two texts, and prints the criterion (P16 fix 5)", async () => {
    const s = scenario([text('Status: Booked'), text(DATE), text('Enter the booking time as HH:MM.')], [BOOKED]);
    const added = quote('SD-015', criterion('SD-015'));
    const { planId, set } = await plan(s);
    expect(set.rejected).toEqual([]);
    expect(set.scenarios[0].expectedResults).toEqual([SENT, BOOKED, added]);
    expect(logs).toContain('\n      quotes added from criterion SD-015\n');
    expect(executeGenerateCommand({ configPath, planId, replace: false, rootDir: root }), logs).toBe(0);
  }, 30_000);

  it('names the journey parts first, then every criterion', async () => {
    const s = scenario([ADMIN, text('Status: Booked'), text(DATE), text('Title: <title>')], [BOOKED], { requirementIds: ['SD-009', 'SD-011', 'SD-015', 'SD-017'] });
    expect((await storedOf(s)).slice(2).map((q) => q.requirementId)).toEqual(['SD-011', 'SD-015', 'SD-017']);
    expect(logs).toContain('\n      quotes added from step 5 and criteria SD-015, SD-017\n');
  });

  it('takes a citing journey part before the criterion that holds the same text', async () => {
    expect(criterion('SD-008')).toContain('My requests');
    expect((await storedOf(scenario([text('My requests')], [], { requirementIds: ['SD-009', 'SD-008'] }))).slice(1)).toEqual([quote('SD-008', partOf(2))]);
    expect(logs).toContain('\n      quotes added from step 2\n');
  });

  it('never adds a text of a criterion that the scenario does not list, a screen text, or a count', async () => {
    const screen = 'Let a customer ask for a service visit.';
    expect(await reasonsOf(scenario([text(DATE), text(screen)]))).toEqual([unquoted(10, DATE), unquoted(11, screen)]);
    rmSync(planDir(), { recursive: true });
    expect(criterion('SD-012')).toContain('HTTP status 404');
    const count = { ...step('expect', '404', 'count'), within: { role: 'row', containing: '{{saved:number}}' } };
    expect(await reasonsOf(scenario([text('Choose a worker'), count], [quote('SD-012', '"Choose a worker"')]))).toEqual([unquoted(11, '404')]);
  });

  it("takes the scenario's own path before the main steps", async () => {
    const quotes = [quote('SD-015', 'shows "Enter the booking date as YYYY-MM-DD."'), quote('SD-017', 'the button "Accept job"')];
    const s = scenario([text('Enter the booking date as YYYY-MM-DD.'), text('Accept job'), text('Status: Accepted')], quotes, { journeyPath: 'J01-C' });
    expect((await storedOf(s)).slice(3)).toEqual([quote('SD-015', J01.paths[2].text)]);
    expect(logs).toContain('      quotes added from path J01-C\n');
  });

  it("reads a saved value as the document's placeholder", async () => {
    const s = scenario([text('History'), text('Audit of {{saved:number}}')], [quote('SD-020', 'under the heading "History"')]);
    expect((await storedOf(s)).slice(2)).toEqual([quote('SD-020', partOf(29))]);
  });

  it('adds one quote for two texts of one step', async () => {
    const s = scenario([text('Title: Fix kitchen tap'), text('Status: Submitted'), text('Choose a worker')], [quote('SD-012', '"Title: Fix kitchen tap"')]);
    expect((await storedOf(s)).slice(2)).toEqual([quote('SD-012', partOf(6))]);
  });

  it('adds a quote for the name of a target', async () => {
    const s = scenario([text('Title: Fix kitchen tap'), step('expect', null, 'visible', ['button', 'Approve'])], [quote('SD-012', '"Title: Fix kitchen tap"')]);
    expect((await storedOf(s)).slice(2)).toEqual([quote('SD-012', partOf(6))]);
  });

  it('stores a scenario whose texts are all quoted as before, and prints nothing', async () => {
    const quotes = [quote('SD-002', SIGNED_IN)];
    expect(await storedOf(scenario([CUSTOMER], quotes))).toEqual([SENT, ...quotes]);
    expect(logs).not.toMatch(/quotes added|dropped/);
  });

  it('refuses the same text in a plan without a journey', async () => {
    expect(await reasonsOf(scenario([ADMIN], [], { journeyPath: null }), PLAIN)).toEqual([unquoted(10, 'Signed in as admin1')]);
  });

  it('refuses a count without a quote, also when a cited step holds the number', async () => {
    const count = (n: string) => ({ ...step('expect', n, 'count'), within: { role: 'row', containing: '{{saved:number}}' } });
    expect(await reasonsOf(scenario([CUSTOMER, count('2'), count('3')], [quote('SD-002', SIGNED_IN)]))).toEqual([unquoted(11, '2'), unquoted(12, '3')]);
  });

  it('applies the role rule to an added quote, as generate does', async () => {
    editJson(join(workspace, 'requirements', 'registry.json'), (r) => { Object.assign(r.requirements['SD-003'], { role: 'admin', expectedResult: partOf(5) }); });
    expect(await reasonsOf(scenario([CUSTOMER, ADMIN], [quote('SD-003', SIGNED_IN)]))).toEqual(["requirement SD-003 has role admin, but the scenario signs in only with another role's credential placeholders"]);
  });
});

describe('an unchecked quote', () => {
  const ACCEPTED = quote('SD-011', 'Accepted');

  it('is dropped and printed when its criterion has another checked quote', async () => {
    const [all, status] = [quote('SD-011', 'the heading "All requests"'), quote('SD-012', 'shows "Status: Accepted"')];
    expect(await storedOf(scenario([text('All requests'), text('Status: Accepted')], [ACCEPTED, all, status]))).toEqual([SENT, all, status]);
    expect(logs).toContain('\n      quote "Accepted" of SD-011 dropped: no step checks it\n');
    expect(logs).not.toContain('quotes added');
  });

  it('is dropped when the other quote is an added one', async () => {
    expect(await storedOf(scenario([ADMIN], [ACCEPTED]))).toEqual([SENT, quote('SD-011', partOf(5))]);
    expect(logs).toContain('      quotes added from step 5\n      quote "Accepted" of SD-011 dropped: no step checks it\n');
  });

  it("takes its criterion with it when it is the criterion's only quote", async () => {
    const { set } = await plan(scenario([], [ACCEPTED]));
    expect(set.scenarios[0]).toMatchObject({ requirementIds: ['SD-009'], expectedResults: [SENT] });
    expect(set.notCovered).toContainEqual({ requirementId: 'SD-011', case: 'expected result' });
  });

  it('is refused in a plan without a journey', async () => {
    expect(await reasonsOf(scenario([], [quote('SD-009', 'Fix kitchen tap')], { journeyPath: null }), PLAIN)).toEqual(['expected result "Fix kitchen tap" has no expect step']);
  });
});

// `generate` starts tsc as a separate process.
describe('the later commands', { timeout: 30_000 }, () => {
  const generate = (planId: string) => executeGenerateCommand({ configPath, planId, replace: true, rootDir: root });
  const editScenario = (planId: string, edit: (s: Loose) => void) => editJson(join(planDir(), `${planId}.json`), (set) => edit(set.scenarios[0]));

  it('accept a scenario with an added and a dropped quote, and refuse it without the added one', async () => {
    const { planId } = await plan(scenario([ADMIN], [quote('SD-011', 'Accepted')]));
    expect(generate(planId), logs).toBe(0);
    const candidate = readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'), 'utf-8');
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
    expect(executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana Reviewer' }), logs).toBe(0);
    expect(readdirSync(join(workspace, 'tests', 'approved'))).toEqual(['SCN-0001.spec.ts']);

    editScenario(planId, (s) => {
      for (const field of ['approval', 'validation']) delete s[field];
      Object.assign(s, { status: 'draft', expectedResults: [SENT] });
    });
    expect(generate(planId)).toBe(1);
    expect(logs).toContain(`Skipped:    SCN-0001: ${unquoted(10, 'Signed in as admin1')}`);
  });

  it('do not apply the run-marker rule (P16 fix 5)', async () => {
    const { planId } = await plan(scenario());
    editScenario(planId, (s) => { s.steps[5].value = 'Fix kitchen tap'; });
    expect(generate(planId), logs).toBe(0);
  });

  it('accept two texts of one step when only its whole text holds both', async () => {
    const s = scenario([text('History'), text('Status: Assigned'), text('and click "Approve"')], [quote('SD-020', 'under the heading "History"')]);
    const { planId, set } = await plan(s);
    expect(set.scenarios[0]?.expectedResults.slice(2), logs).toEqual([quote('SD-020', J01.steps[6].text)]);
    expect(generate(planId), logs).toBe(0);
  });
});

it('tells the model what covers a quote, after the line about targets', async () => {
  await plan(scenario());
  const request = JSON.parse(messages[0]).input[0].content;
  const lines = (typeof request === 'string' ? request : request.map((c: Loose) => c.text).join('')).split('\n') as string[];
  const at = lines.findIndex((l) => l.startsWith("A target can't hold a saved value"));
  expect(lines[at + 1]).toMatch(/^A quote is covered only by a check whose whole text it contains: .* A "hidden" check covers no quote: .* or leave the ID out\.$/);
});
