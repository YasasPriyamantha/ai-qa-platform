/**
 * Unit tests for the P16 fix: what journey plans ask for, the two instruction fixes, and the planner's one repair round
 * (DEC-039 item 4, DEC-041 §7, DEC-051 items 5, 6, 10 and 12), through the real commands.
 *
 * The frozen Service Desk config, requirements, screen sections and J01, written to os.tmpdir(). The planner runs on a
 * fake SDK client that gives one scripted answer per request: no network, no live AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand, type PlanCommandOptions } from '../../../src/cli/plan-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { SCENARIO_SET } from '../../../src/planning/scenario.js';

const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const KEY = 'service-desk-journeys#J01';
/** The turns of J01 by actor: `[turn, first step, last step]`. */
const TURNS: Record<string, Array<[number, number, number]>> = {
  customer1: [[1, 1, 4], [5, 20, 23]], admin1: [[2, 5, 8], [4, 15, 19]], worker1: [[3, 9, 14]], worker2: [[6, 24, 27]], auditor1: [[7, 28, 30]],
};
const SCREEN = ['textbox "Username"', 'textbox "Password"', 'button "Sign in"', 'button "Sign out"', 'link "New request"', 'textbox "Title"', 'button "Submit request"'];
const JOURNEY: Partial<PlanCommandOptions> = { requirementIds: undefined, journeyId: 'J01', explorationIds: Object.keys(TURNS).map((a) => `exp-${a}`) };
const NOT_A_REPAIR = 'the repair round may only return corrected versions of the rejected scenarios, with the same titles';

type Loose = Record<string, any>;
let root: string;
let workspace: string;
let configPath: string;
let logs: string;
/** Each AI request: its instructions and its messages. */
let requests: Array<{ instructions: string; messages: Array<{ role: string; text: string }> }>;

function writeBudget(maxTotalRequests: number): void {
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests, maxInputTokensPerRequest: 200_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 500_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p16-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['project/requirements', 'project/tests/approved', 'config']) mkdirSync(join(root, dir), { recursive: true });
  const config = JSON.parse(readFileSync(join(FIXTURES, 'service-desk-v1', 'project.config.json'), 'utf-8'));
  writeFileSync(configPath, JSON.stringify({ ...config, signInPages: ['/login'] }));
  for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(workspace, 'requirements', file));
  const journey = JSON.parse(readFileSync(join(FIXTURES, 'journey-exploration', 'journeys.json'), 'utf-8')).journeys[KEY];
  writeFileSync(join(workspace, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: { [KEY]: journey } }));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeBudget(5);
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p16\n');
  for (const [actor, own] of Object.entries(TURNS)) {
    const dir = join(workspace, 'observations', `exp-${actor}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'ev-001.txt'), SCREEN.map((e) => `- ${e} [ref=e1]`).join('\n'));
    const turns = own.map(([turn, from, to]) => ({ turn, steps: Array.from({ length: to - from + 1 }, (_, i) => from + i), stopReason: 'completed' }));
    writeFileSync(join(dir, 'observations.json'), JSON.stringify({
      schemaVersion: 3, explorationId: `exp-${actor}`, actor, startUrl: 'http://localhost:4320', pagesVisited: [], summary: null, stopReason: 'completed',
      journey: { runId: 'jrn-1', key: KEY, journeyId: 'J01', contentVersion: 1, turns },
      evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
    }));
  }
  logs = '';
  requests = [];
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const step = (action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null, actor = 'customer1'): Loose =>
  ({ actor, action, target: target && { role: target[0], name: target[1] }, value, assertion, within: null, items: null, wait: null, saveAs: null, page: null });
const signIn = (actor: string) => [
  step('goto', '/login', null, null, actor), step('fill', `{{credential:${actor}.username}}`, null, ['textbox', 'Username'], actor),
  step('fill', `{{credential:${actor}.password}}`, null, ['textbox', 'Password'], actor), step('click', null, null, ['button', 'Sign in'], actor),
];
const SENT = { requirementId: 'SD-009', quote: 'shows "Request <number> has been submitted."' };
/** customer1 sends a request; `typed` other than the default is in no requirement text, which is one rejection reason. */
const scenario = (title: string, typed = 'Fix kitchen tap {{run}}', changes: Loose = {}): Loose => ({
  title, requirementIds: ['SD-009'], categories: ['end-to-end'], priority: 'high', risk: 'low', role: null, actors: ['customer1'], journeyPath: null, preconditions: [], testData: [],
  steps: [
    ...signIn('customer1'), step('click', null, null, ['link', 'New request']), step('fill', typed, null, ['textbox', 'Title']), step('click', null, null, ['button', 'Submit request']),
    step('save', 'Request <number> has been submitted.'), step('expect', 'Request {{saved:number}} has been submitted.', 'text'),
  ],
  expectedResults: [SENT], questions: [], ...changes,
});
const badValue = (typed: string) => `step 6: value "${typed}" is not in the text of SD-009`;
const answer = (scenarios: Loose[], extra: Loose = {}): Loose => ({ scenarios, conflicts: [], questions: [], ...extra });
const titles = (list: Loose[]) => list.map((s) => s.title);

const planDir = () => join(workspace, 'specs', 'candidates');
const planPath = (planId: string) => join(planDir(), `${planId}.json`);
/** Plan once; request n gets answer n, and an Error is thrown. A request without an answer fails the test. */
async function plan(answers: Array<Loose | Error>, options: Partial<PlanCommandOptions> = {}) {
  rmSync(planDir(), { recursive: true, force: true });
  requests = [];
  logs = '';
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    const { instructions, input } = JSON.parse(JSON.stringify(body)) as { instructions: string; input: Array<{ role: string; content: Array<{ text: string }> | string }> };
    requests.push({ instructions, messages: input.map((m) => ({ role: m.role, text: typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join('') })) });
    const next = answers[requests.length - 1];
    if (next instanceof Error) throw next;
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(next), annotations: [] }] }], usage: { input_tokens: 100, output_tokens: 10, total_tokens: 110 } } as never;
  } } }));
  const code = await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: ['SD-009'], explorationIds: ['exp-customer1'], ...options });
  expect(requests.length, logs).toBeLessThanOrEqual(answers.length);
  const planId = readdirSync(planDir())[0].replace('.json', '');
  return { code, planId, set: JSON.parse(readFileSync(planPath(planId), 'utf-8')) as Loose };
}
const generate = (planId: string) => executeGenerateCommand({ configPath, planId, replace: false, rootDir: root });
const candidate = (id = 'SCN-0001') => readFileSync(join(workspace, 'tests', 'candidates', `${id}.spec.ts`), 'utf-8');

describe('what the AI is told', () => {
  it('asks a journey plan only for path scenarios, and says how its quotes count', async () => {
    await plan([answer([])], JOURNEY);
    const lines = requests[0].messages[0].text.split('\n');
    expect(lines).toContain("Plan only the scenarios of the main path and the listed paths, and no other scenario: never set journeyPath to null in this plan. This replaces the instruction to plan every requirement's expected result and negative case; cases outside the journey are planned later, in a separate plan.");
    expect(lines).toContain('Journey step, outcome and path text counts as requirement text for typed values and checks.');
    expect(lines.filter((l) => l.startsWith("A target can't hold a saved value. "))).toHaveLength(1);
    expect(lines.filter((l) => l.includes('are planned without a journey') || l.startsWith('Journey step text counts'))).toEqual([]);
    expect(lines.find((l) => l.startsWith('Screen and document text:'))).toMatch(/its own criterion sentence; in a scenario with actors no quote is needed, and screen and document text proves no requirement\. In a journey scenario, a quote from a journey step, outcome or path that cites the criterion also counts\.$/);
  });

  it('says in every plan that an actor signs in again after signing out, and that every quote needs a check', async () => {
    await plan([answer([])]);
    const { instructions } = requests[0];
    expect(instructions).toContain('An actor that signs out signs in again the same way, in its own browser, before it acts again.');
    expect(instructions).toContain("\nEvery expected-result quote needs at least one expect step that checks it, so quote only what a step checks. Never quote what a browser cannot show, such as an HTTP status code or how many records, events or notifications are created; quote the text the page shows instead, for example a notification's text in the receiving actor's own list. When nothing of a criterion can be checked, leave its ID out of requirementIds and add a question.\n");
    expect(instructions).not.toContain('signs in once');
  });

  it('words the save, value, count and order lines of scenarios with actors without quotes (Phase 10 T2)', async () => {
    await plan([answer([])]);
    const { instructions } = requests[0];
    expect(instructions).toContain('A save is not a check.');
    expect(instructions).not.toContain('every expected result still needs an expect step');
    expect(instructions).toContain('in expected text, {{saved:<name>}} stands where the requirement or journey text has the placeholder of that name.');
    expect(instructions).toContain('which is copied like expected text');
    expect(instructions).toContain('Except for exactly 0 or 1 of the rows of a within, the number must stand, as a whole number, in the text of a listed requirement or of a journey part that cites one.');
    expect(instructions).toContain('items lists two or more texts copied like expected text,');
  });

  it('explains a second saved value and a second page (Phase 10 T3)', async () => {
    await plan([answer([])]);
    const { instructions } = requests[0];
    expect(instructions).toContain('It saves the value under that name, or under saveAs when saveAs is set; each name is saved once per scenario. To save a second value that the same template reads, for example a second request number, set saveAs to a new name such as number2 and use {{saved:number2}}; otherwise set saveAs to null. Never write');
    expect(instructions).toContain('\nIn a scenario with actors, page opens a second page for one actor: "tab" is a second tab of the same browser, already signed in; "session" is a second browser of the same account, which signs in again on that page with the actor\'s own placeholders. The first step on each page is a goto. Set page on every step done on that page and null on the actor\'s other steps; each actor has at most one tab and one session.\n');
    expect(instructions).toContain('The fields within, items, wait, saveAs and page, the action back');
    expect(instructions).toContain('otherwise set within, items, wait, saveAs and page to null.');
  });

  it("limits the saved-value scope rule to list items, and keeps a row's cells in their row (P16 fix 5)", async () => {
    await plan([answer([])]);
    const line = requests[0].instructions.split('\n').find((l) => l.startsWith('A page heading whose name holds no marker'))!;
    expect(line).toContain(' Only in a list item (role "listitem"): in a "text" or "order" check, set containing to a {{saved:<name>}} marker only when the checked text, or one of the items, holds that value; otherwise leave within out of a "text" check, or set containing "" on an "order" check. A row\'s own cells, such as its title and status, are checked inside that row (within role "row", containing its {{saved:<name>}} marker), also when the checked text doesn\'t hold that value. A "hidden" check');
  });
});

// `generate` starts tsc as a separate process.
describe('the generated tests', { timeout: 30_000 }, () => {
  it('plans and generates a journey in which customer1 signs out and signs in again after admin1 acted', async () => {
    const s = scenario('Main', undefined, { actors: ['customer1', 'admin1'], journeyPath: 'main', requirementIds: ['SD-009', 'SD-011', 'SD-002'] });
    s.steps.push(
      step('click', null, null, ['button', 'Sign out']), ...signIn('admin1'), step('expect', 'All requests', 'text', null, 'admin1'),
      ...signIn('customer1'), step('expect', 'Booked', 'text'),
    );
    s.expectedResults = [SENT, { requirementId: 'SD-011', quote: 'the heading "All requests"' }, { requirementId: 'SD-002', quote: 'the row for the request number from step 3 shows "Booked"' }];
    const { set, planId } = await plan([answer([s])], JOURNEY);
    expect(set.rejected).toEqual([]);
    expect(generate(planId), logs).toBe(0);
    const typed = [...candidate().matchAll(/customer1: fill textbox "Password"|admin1: fill textbox "Password"/g)].map((m) => m[0].split(':')[0]);
    expect(typed).toEqual(['customer1', 'admin1', 'customer1']);
  });

  it('parses, generates and approves a plan file without repair or tries', () => {
    const old = JSON.parse(readFileSync(join(FIXTURES, 'service-desk-multi-actor', 'plan.json'), 'utf-8'));
    expect(Object.keys(old).filter((k) => k === 'repair' || k === 'tries')).toEqual([]);
    expect(SCENARIO_SET.parse(old)).toEqual(old);
    copyFileSync(join(FIXTURES, 'service-desk-v1', 'registry.json'), join(workspace, 'requirements', 'registry.json'));
    mkdirSync(planDir(), { recursive: true });
    writeFileSync(planPath(old.planId), JSON.stringify(old));
    expect(generate(old.planId), logs).toBe(0);
    const generated = JSON.parse(readFileSync(planPath(old.planId), 'utf-8'));
    const id = generated.scenarios[0].scenarioId;
    Object.assign(generated.scenarios[0], { status: 'validated', validation: {
      validatedAt: '2026-12-26T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(candidate(id)).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    } });
    writeFileSync(planPath(old.planId), JSON.stringify(generated));
    expect(executeApproveCommand({ configPath, scenarioIds: [id], reviewer: 'Dana Reviewer' }), logs).toBe(0);
  });
});

describe('the repair round', () => {
  it('keeps a corrected scenario, and stores what the model wrote first', async () => {
    const wrong = scenario('Second', 'Buy a gate');
    const { code, set } = await plan([
      answer([wrong, scenario('First')], { conflicts: ['c1'], questions: ['q1', 'q1'] }),
      answer([scenario(' Second ')], { conflicts: ['c1', 'c2'], questions: ['q2', 'q1', 'q2'] }),
    ]);
    expect(code, logs).toBe(0);
    expect(set.scenarios.map((s: Loose) => [s.scenarioId, s.title])).toEqual([['SCN-0001', 'First'], ['SCN-0002', ' Second ']]);
    expect(set).toMatchObject({ stopReason: 'completed', error: null, limits: { maxAiRequests: 2 }, usage: { aiRequests: 2, inputTokens: 200, outputTokens: 20 } });
    expect([set.rejected, set.notCovered, set.conflicts, set.questions]).toEqual([[], [], ['c1', 'c2'], ['q1', 'q1', 'q2']]);
    expect(set.repair).toEqual({ status: 'done', detail: null, sent: 1, kept: 1 });
    expect(set.tries).toEqual([{ round: 1, title: 'Second', reasons: [badValue('Buy a gate')], scenario: wrong }]);
    expect(logs).toMatch(/- SCN-0002 .*\n {6}coverage: \d+ of \d+ items covered\n {2}Repair: {7}sent 1 rejected scenario\(s\) back; kept 1\n/);
    expect(logs).toContain('  Tokens:       input 200, output 20 (2 request(s))');
  });

  it('sends the first message, the first answer, and the rejected titles with their reasons', async () => {
    const first = answer([scenario('First'), scenario('Second', 'Buy a gate'), scenario('Third', 'Mend a roof', { requirementIds: ['SD-009', 'SD-999'] })]);
    await plan([first, answer([])]);
    expect(requests).toHaveLength(2);
    expect(requests[1].instructions).toBe(requests[0].instructions);
    const [original, assistant, repair, ...rest] = requests[1].messages;
    expect(rest).toEqual([]);
    expect(original).toEqual(requests[0].messages[0]);
    expect(assistant.role).toBe('assistant');
    expect(JSON.parse(assistant.text)).toEqual(first);
    expect(repair).toEqual({ role: 'user', text: [
      "The platform's checks rejected these scenarios. Return corrected versions of only these scenarios, each with exactly the same title, following every rule above. Leave out a scenario you cannot correct, and add a question instead.",
      `- Second: ${badValue('Buy a gate')}`,
      '- Third: requirement SD-999 is unknown, inactive or not in this plan; step 6: value "Mend a roof" is not in the text of SD-009',
    ].join('\n') });
  });

  it('rejects a correction that is still wrong, with its last reasons, and exits 1 when nothing was kept', async () => {
    const [one, two] = [scenario('Second', 'Buy a gate'), scenario('Second', 'Mend a roof')];
    const { code, set } = await plan([answer([one]), answer([two])]);
    expect(code).toBe(1);
    expect(set.rejected).toEqual([{ title: 'Second', reasons: [badValue('Mend a roof')] }]);
    expect(set.tries).toEqual([
      { round: 1, title: 'Second', reasons: [badValue('Buy a gate')], scenario: one }, { round: 2, title: 'Second', reasons: [badValue('Mend a roof')], scenario: two },
    ]);
    expect(set.repair).toEqual({ status: 'done', detail: null, sent: 1, kept: 0 });
    for (const line of ['Repair:       sent 1 rejected scenario(s) back; kept 0', `Rejected:     Second: ${badValue('Mend a roof')}`]) expect(logs).toContain(`  ${line}\n`);
    expect(logs).toContain('no scenario was kept');
  });

  it('keeps the first reasons of a scenario that is not returned, in the first order', async () => {
    const { set } = await plan([answer([scenario('A', 'Buy a gate'), scenario('B', 'Buy a gate'), scenario('C', 'Buy a gate')]), answer([scenario('C', 'Mend a roof'), scenario('B')])]);
    expect(titles(set.scenarios)).toEqual(['B']);
    expect(set.rejected).toEqual([{ title: 'A', reasons: [badValue('Buy a gate')] }, { title: 'C', reasons: [badValue('Mend a roof')] }]);
  });

  it('only records a scenario with another title, or a second one for a title already matched', async () => {
    const extra = [scenario('Second'), scenario('Second', 'Fix kitchen tap', { priority: 'low' }), scenario('New'), scenario('First', 'Fix kitchen tap', { priority: 'low' })];
    const { set } = await plan([answer([scenario('First'), scenario('Second', 'Buy a gate')]), answer(extra)]);
    expect(titles(set.scenarios)).toEqual(['First', 'Second']);
    expect(set.rejected).toEqual([]);
    expect(set.tries.slice(1)).toEqual(extra.slice(1).map((s) => ({ round: 2, title: s.title, reasons: [NOT_A_REPAIR], scenario: s })));
  });

  it('changes nothing when the same answer comes back, also when scenarios share a title', async () => {
    const same = answer([scenario('Same'), scenario('Same', 'Buy a gate'), scenario('Same'), scenario('Same', 'Mend a roof'), scenario('Same', 'Buy a gate')], { conflicts: ['c', 'c'], questions: ['q'] });
    const results = ({ scenarios, rejected, notCovered, conflicts, questions, stopReason }: Loose) => ({ scenarios, rejected, notCovered, conflicts, questions, stopReason });
    writeBudget(1);
    const once = await plan([same]);
    expect(once.set.rejected).toHaveLength(3);
    writeBudget(5);
    const twice = await plan([same, same]);
    expect(requests).toHaveLength(2);
    expect(results(twice.set)).toEqual(results(once.set));
    expect(twice.set.tries).toEqual(once.set.tries);
  });

  it('refuses a correction for a path that is already kept, and keeps one for a free path', async () => {
    const path = (title: string, journeyPath: string | null) => scenario(title, undefined, { journeyPath });
    const { set } = await plan([
      answer([path('Main', 'J01-C'), path('Extra', null), path('B', null)]), answer([path('Extra', 'J01-C'), path('B', 'J01-B')]), answer([]),
    ], { ...JOURNEY, pathIds: ['J01-B', 'J01-C'] });
    expect(set.scenarios.map((s: Loose) => s.journey.pathId)).toEqual(['J01-C', 'J01-B']);
    expect(set.rejected).toEqual([{ title: 'Extra', reasons: ['path J01-C is already planned'] }]);
    expect(set.notCovered.filter((n: Loose) => n.requirementId === 'J01')).toEqual([]);
    expect(set.tries.map((t: Loose) => [t.round, t.title, t.scenario.journeyPath])).toEqual([[1, 'Extra', null], [1, 'B', null], [2, 'Extra', 'J01-C']]);
  });

  it('stops at the scenario limit', async () => {
    const rest = Array.from({ length: 19 }, (_, i) => scenario(`S${i}`));
    const { set } = await plan([answer([...rest, scenario('X', 'Buy a gate'), scenario('Y', 'Buy a gate')]), answer([scenario('X'), scenario('Y')])]);
    expect(titles(set.scenarios).slice(18)).toEqual(['S18', 'X']);
    expect(set).toMatchObject({ stopReason: 'scenario_limit', repair: { sent: 2, kept: 1 }, rejected: [{ title: 'Y', reasons: [badValue('Buy a gate')] }] });
  });

  it('makes one request and stores no new field when nothing was rejected', async () => {
    const { set } = await plan([answer([scenario('First')])]);
    expect(requests).toHaveLength(1);
    expect(Object.keys(set)).toEqual(['schemaVersion', 'planId', 'projectId', 'status', 'createdAt', 'requirementIds', 'excluded', 'explorationIds', 'provider', 'limits', 'usage',
      'stopReason', 'error', 'scenarios', 'rejected', 'notCovered', 'conflicts', 'questions']);
    expect(set.usage.aiRequests).toBe(1);
    expect(logs).not.toContain('Repair:');
  });

  it('makes no repair request when the first request failed', async () => {
    const { set } = await plan([new Error('boom')]);
    expect(requests).toHaveLength(1);
    expect(set.stopReason).toBe('ai_error');
    expect(set).not.toHaveProperty('repair');
  });

  it.each<[string, 'skipped' | 'failed', number, Loose | Error, RegExp]>([
    ['the budget allows one request', 'skipped', 1, answer([]), /^QUOTA_EXCEEDED: Request count \(1\) has reached limit \(1\)$/],
    ['the request fails', 'failed', 5, new Error('boom'), /^[A-Z_]+: /],
    ['the answer is invalid', 'failed', 5, { scenarios: 'none' }, /./],
  ])("keeps the first round's results when %s", async (_name, status, budget, second, detail) => {
    writeBudget(budget);
    const { code, set } = await plan([answer([scenario('First'), scenario('Second', 'Buy a gate')], { questions: ['q'] }), second]);
    expect(code, logs).toBe(0);
    expect(requests).toHaveLength(status === 'skipped' ? 1 : 2);
    expect(titles(set.scenarios)).toEqual(['First']);
    expect(set).toMatchObject({ stopReason: 'completed', error: null, questions: ['q'], rejected: [{ title: 'Second', reasons: [badValue('Buy a gate')] }], usage: { aiRequests: requests.length } });
    expect(set.repair).toEqual({ status, detail: expect.stringMatching(detail), sent: status === 'skipped' ? 0 : 1, kept: 0 });
    expect(set.tries).toHaveLength(1);
    expect(logs).toContain(`  Repair:       ${status} (${set.repair.detail})\n`);
  });
});
