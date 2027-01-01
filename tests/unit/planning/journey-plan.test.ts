/**
 * Unit tests for journey planning (Phase 9 task P15, DEC-051 items 5, 6, 7, 10, 12 and 17), through the real commands.
 *
 * The frozen Service Desk config, requirements, screen sections and J01, with one version 3 record per actor of one
 * complete journey run, written to os.tmpdir(). The planner runs on a fake SDK client: no network, no live AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { getHelpText, parseArgs } from '../../../src/cli/args.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand, type PlanCommandOptions } from '../../../src/cli/plan-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { SCENARIO_SET } from '../../../src/planning/scenario.js';
import type { JourneyRecord } from '../../../src/requirements/index.js';

const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const KEY = 'service-desk-journeys#J01';
const J01: JourneyRecord = JSON.parse(readFileSync(join(FIXTURES, 'journey-exploration', 'journeys.json'), 'utf-8')).journeys[KEY];
/** J01 with a title that stands in step 3 only, in no criterion and no screen text. */
const ONLY_IN_STEP = 'Oil the squeaky gate';
const JOURNEY: JourneyRecord = { ...J01, steps: J01.steps.map((s) => (s.number === 3 ? { ...s, text: s.text.replaceAll('Fix kitchen tap', ONLY_IN_STEP), action: s.action.replaceAll('Fix kitchen tap', ONLY_IN_STEP) } : s)) };
const MAIN_IDS = ['01', '02', '03', '04', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '24', '25'].map((n) => `SD-0${n}`);
/** The turns of J01 by actor, written out: `[turn, first step, last step]`. */
const TURNS: Record<string, Array<[number, number, number]>> = {
  customer1: [[1, 1, 4], [5, 20, 23]], admin1: [[2, 5, 8], [4, 15, 19]], worker1: [[3, 9, 14]], worker2: [[6, 24, 27]], auditor1: [[7, 28, 30]],
};
const ALL = Object.keys(TURNS).map((actor) => `exp-${actor}`);
const RUN = 'jrn-20261224T120000Z-1a2b3c';
const SCREEN = ['textbox "Username"', 'textbox "Password"', 'button "Sign in"', 'link "New request"', 'textbox "Title"', 'textbox "Preferred date"', 'button "Submit request"'];

type Loose = Record<string, any>;
let root: string;
let workspace: string;
let configPath: string;
let logs: string;
/** The user message of each AI request. */
let messages: string[];

const editJson = (path: string, edit: (value: Loose) => void) => {
  const value = JSON.parse(readFileSync(path, 'utf-8'));
  edit(value);
  writeFileSync(path, JSON.stringify(value));
};
const editConfig = (edit: (config: Loose) => void) => editJson(configPath, edit);
const editRecord = (actor: string, edit: (record: Loose) => void) => editJson(join(workspace, 'observations', `exp-${actor}`, 'observations.json'), edit);
const writeJourneys = (...journeys: JourneyRecord[]) =>
  writeFileSync(join(workspace, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: Object.fromEntries(journeys.map((j) => [j.journeyKey, j])) }));

/** A version 3 record; one with an actor of J01 holds that actor's turns of the run. */
function observe(id: string, actor?: string, extra: Loose = {}): void {
  const dir = join(workspace, 'observations', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ev-001.txt'), SCREEN.map((e) => `- ${e} [ref=e1]`).join('\n'));
  const turns = (TURNS[actor ?? ''] ?? []).map(([turn, from, to]) => ({ turn, steps: Array.from({ length: to - from + 1 }, (_, i) => from + i), stopReason: 'completed' }));
  writeFileSync(join(dir, 'observations.json'), JSON.stringify({
    schemaVersion: 3, explorationId: id, ...(actor && { actor }), startUrl: 'http://localhost:4320', pagesVisited: [], summary: null, stopReason: 'completed',
    ...(actor && { journey: { runId: RUN, key: KEY, journeyId: 'J01', contentVersion: 1, turns } }),
    evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }], ...extra,
  }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p15-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['project/requirements', 'project/tests/approved', 'config']) mkdirSync(join(root, dir), { recursive: true });
  copyFileSync(join(FIXTURES, 'service-desk-v1', 'project.config.json'), configPath);
  for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(workspace, 'requirements', file));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  editConfig((c) => {
    c.signInPages = ['/login'];
    c.actors.find((a: Loose) => a.actorId === 'customer1').credentials = { username: 'SERVICE_DESK_P15_UNSET_USERNAME', password: 'SERVICE_DESK_P15_UNSET_PASSWORD' };
  });
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 200_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 500_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p15\n');
  writeJourneys(JOURNEY);
  for (const actor of Object.keys(TURNS)) observe(`exp-${actor}`, actor);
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
const SENT = { requirementId: 'SD-009', quote: 'shows "Request <number> has been submitted."' };
/** Stands in step 2 only, which cites SD-002, SD-003 and SD-008. */
const SIGNED_IN = 'the header shows "Signed in as customer1"';
const TITLE = 5;

/** A scenario of customer1 that types the title of step 3 and checks the confirmation, with more steps and quotes when asked. */
function scenario(changes: Loose = {}, more: Loose[] = [], quotes: Array<{ requirementId: string; quote: string }> = []): Loose {
  const expectedResults = [SENT, ...quotes];
  return {
    title: 'A request', requirementIds: [...new Set(expectedResults.map((e) => e.requirementId))], categories: ['end-to-end'], priority: 'high', risk: 'low',
    role: null, actors: ['customer1'], journeyPath: 'main', preconditions: [], testData: [],
    steps: [
      step('goto', '/login'), step('fill', '{{credential:customer1.username}}', null, ['textbox', 'Username']), step('fill', '{{credential:customer1.password}}', null, ['textbox', 'Password']),
      step('click', null, null, ['button', 'Sign in']), step('click', null, null, ['link', 'New request']), step('fill', `${ONLY_IN_STEP} {{run}}`, null, ['textbox', 'Title']),
      step('click', null, null, ['button', 'Submit request']), step('save', 'Request <number> has been submitted.'), text('Request {{saved:number}} has been submitted.'), ...more,
    ],
    expectedResults, questions: [], ...changes,
  };
}

const planDir = () => join(workspace, 'specs', 'candidates');
const planFiles = () => (existsSync(planDir()) ? readdirSync(planDir()) : []);
async function plan(scenarios: Loose[] = [], options: Partial<PlanCommandOptions> = { journeyId: 'J01' }) {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    messages.push((JSON.parse(JSON.stringify(body)).input as Array<{ content: Array<{ text: string }> | string }>).map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join(''))).join('\n'));
    const answer = JSON.stringify({ scenarios, conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: answer, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  const code = await executePlanCommand({ configPath, rootDir: root, adapter, explorationIds: ALL, ...options });
  const file = planFiles()[0];
  return { code, planId: file?.replace('.json', '') ?? '', set: (file ? JSON.parse(readFileSync(join(planDir(), file), 'utf-8')) : { scenarios: [], rejected: [] }) as Loose };
}
const PLAIN: Partial<PlanCommandOptions> = { requirementIds: ['SD-009'], explorationIds: ['exp-customer1'] };
/** The rejection reasons of one scenario in a journey plan. */
const reasonsOf = async (s: Loose, options?: Partial<PlanCommandOptions>): Promise<string[]> => (await plan([s], options)).set.rejected[0]?.reasons ?? [];

describe('refusals before any AI request', () => {
  const twin = (changes: Partial<JourneyRecord> = {}): JourneyRecord => ({ ...J01, journeyKey: 'other-doc#J01', documentId: 'other-doc', ...changes });
  const boss = (): JourneyRecord => ({
    ...J01, actors: J01.actors.map((a) => (a.name === 'admin1' ? { ...a, name: 'boss' } : a)),
    steps: J01.steps.map((s) => (s.actor === 'admin1' ? { ...s, actor: 'boss', action: s.action.replace('As admin1', 'As the boss') } : s)),
  });
  const alias = (actorId: string) => editConfig((c) => { c.actors.find((a: Loose) => a.actorId === actorId).aliases = ['boss']; });

  it.each<[string, () => void, string[], Partial<PlanCommandOptions>?]>([
    ['no journeys.json', () => rmSync(join(workspace, 'requirements', 'journeys.json')), ['this project has no journeys']],
    ['an unknown journey', () => undefined, ['unknown journey J99', `Active journeys: ${KEY}`], { journeyId: 'J99' }],
    ['a retired journey', () => writeJourneys({ ...J01, status: 'retired' }), ['journey J01 is retired']],
    ['an ambiguous ID', () => writeJourneys(J01, twin()), ['several journeys are named J01; use the full key', `${KEY}, other-doc#J01`]],
    ['stored problems', () => writeJourneys({ ...J01, problems: [{ kind: 'j6', line: 40, message: '"Bob" is no actor', text: 'x' }] }), ['journey J01 has problems', 'j6, line 40: "Bob" is no actor']],
    ['a step without a matched actor', () => writeJourneys({ ...J01, steps: J01.steps.map((s) => (s.number === 5 ? { ...s, actorId: null } : s)) }), ['steps without a matched actor', 'Steps 5']],
    ['an actor removed from the config', () => editConfig((c) => { c.actors = c.actors.filter((a: Loose) => a.actorId !== 'worker2'); }),
      ['journey J01 no longer fits the project', 'j6, actor line: "worker2" is no actor of the project', 'j6, step 24: "worker2" is no actor']],
    ['cited IDs retired after the import', () => editJson(join(workspace, 'requirements', 'registry.json'), (r) => { for (const id of ['SD-005', 'SD-019']) r.requirements[id].status = 'retired'; }),
      ['j8, step 28: SD-019 is not an active requirement', 'j8, path J01-E: SD-005 is not an active requirement']],
    ['a retired ID of the outcome', () => writeJourneys({ ...J01, outcome: { text: 'x', citedIds: ['SD-999'] } }), ['j8, outcome: SD-999 is not an active requirement']],
    ['an alias moved to another actor', () => { writeJourneys(boss()); alias('worker1'); }, ['step 5: "boss" now stands for worker1, but stood for admin1']],
    ["a step whose actor is not one of the journey's", () => writeJourneys({ ...J01, actors: J01.actors.filter((a) => a.name !== 'auditor1') }), ['j7, step 28: auditor1 is not an actor of this journey']],
    ['a step that names two actors', () => writeJourneys({ ...J01, steps: J01.steps.map((s) => (s.number === 5 ? { ...s, action: 'As admin1 and worker1, sign in.' } : s)) }), ['j2, step 5: the step names more than one actor: admin1, worker1']],
    ['a path of another journey', () => undefined, ['not a path of journey J01: J02-A', 'Its paths: J01-A, J01-B'], { pathIds: ['J01-B', 'J02-A'] }],
    ['a record of another journey', () => editRecord('worker2', (r) => { r.journey.key = 'service-desk-journeys#J02'; }), ['not one complete run of journey J01', 'exp-worker2 is a record of another journey, service-desk-journeys#J02']],
    ['no record of the journey', () => observe('exp-plain'), [`no record of journey ${KEY}`], { explorationIds: ['exp-plain'] }],
    ['a turn that is in no record, though the record says completed', () => editRecord('admin1', (r) => { r.journey.turns.pop(); }), ['turn 4 (admin1, steps 15, 16, 17, 18, 19) is in no record']],
    ["an agent's record that is not given", () => undefined, ['turn 7 (auditor1, steps 28, 29, 30) is in no record'], { explorationIds: ALL.slice(0, -1) }],
    ['a turn that did not complete', () => editRecord('auditor1', (r) => { r.journey.turns[0].stopReason = 'turn_tool_limit'; }), ['turn 7 (auditor1, steps 28, 29, 30) did not complete: turn_tool_limit']],
    ['records of two runs', () => editRecord('worker1', (r) => { r.journey.runId = 'jrn-other'; }), ['the records are of several runs', 'exp-worker1 of jrn-other']],
    ['a record of an older version', () => { writeJourneys({ ...J01, contentVersion: 2 }); }, ['exp-admin1 explored version 1 of the journey, which is now at version 2']],
  ])('refuses %s', async (_name, prepare, expected, options = {}) => {
    prepare();
    expect((await plan([], { journeyId: 'J01', ...options })).code).toBe(1);
    expect(logs).toContain('Planning refused: ');
    for (const part of expected) expect(logs).toContain(part);
    expect(messages).toEqual([]);
    expect(planFiles()).toEqual([]);
  });

  it('accepts the full key, a retired twin, an unmoved alias and a plain exploration beside the run', async () => {
    writeJourneys(boss(), twin({ status: 'retired' }));
    alias('admin1');
    observe('exp-plain');
    for (const journeyId of ['J01', KEY]) await plan([], { journeyId, explorationIds: [...ALL, 'exp-plain'] });
    expect(messages, logs).toHaveLength(2);
  });
});

describe('what the AI receives', () => {
  it("is the journey's block with only the chosen paths, and exactly the cited requirements", async () => {
    const { set } = await plan([], { journeyId: 'J01', pathIds: ['J01-B', 'J01-E'] });
    expect(set.requirementIds).toEqual([...MAIN_IDS, 'SD-005'].sort());
    const [message] = messages;
    const listed = message.slice(0, message.indexOf('Screen and document text:')).match(/^- SD-\d+/gm)!.map((l) => l.slice(2));
    expect(listed).toEqual(set.requirementIds);
    const block = message.slice(message.indexOf(`Journey ${KEY}`), message.indexOf('Credential placeholders:'));
    expect(message.indexOf('Text of document')).toBeLessThan(message.indexOf(`Journey ${KEY}`));
    const lines = block.trimEnd().split('\n');
    expect(lines.slice(0, 5)).toEqual([`Journey ${KEY}: ${J01.title}`, `Goal: ${J01.goal}`, `Preconditions: ${J01.preconditions}`, `Actor line: ${J01.actorLine}`, 'Steps:']);
    expect(lines).toContain(`5. (actor admin1; cites SD-002, SD-003, SD-011) ${J01.steps[4].text}`);
    expect(lines).toContain('11. (actor worker1; cites nothing) Click "Home".');
    expect(lines.filter((l) => /^\d+\. \(actor/.test(l))).toHaveLength(30);
    expect(lines.slice(35)).toEqual([
      `Expected outcome (cites SD-007, SD-021): ${J01.outcome!.text}`,
      'Alternative paths:',
      `- J01-B No worker chosen (cites SD-013, SD-022): ${J01.paths[1].text}`,
      `- J01-E Another role's page (cites SD-005): ${J01.paths[4].text}`,
      '',
      'Plan exactly one scenario for each listed path, and none for the main path, which is planned separately. Set journeyPath to the path ID.',
      "In a journey scenario, set actors and each step's actor, even when only one actor takes part.",
      "A path's scenario follows the main path up to the step the path names, then the path.",
      "A target can't hold a saved value. To open a record that another actor created (for example 'click the request number from step 3'), the actor first checks, on its own screen, a text or a row that holds {{saved:<name>}}, then uses goto with that address. Open a link whose name holds a changing number, such as 'Notifications (<count>)', with goto to its address; never check a fixed count such as 'Notifications (0)'.",
      'A "hidden" check without a target checks that something is not shown or not received (for example "worker1 receives no notification for this request"): use it on the row or list item that contains {{saved:<name>}} (within, no target), and keep the requirement ID listed; the platform credits checks of absence.',
      "Journey step, outcome and path text counts as requirement text for typed values and checks.",
      'Check a row by its visible title or text, not only by a saved number.',
      'When you check that another account did not receive a notification, put the notification\'s text in the row or list item\'s "containing", not only the number.',
      'Add {{run}} to the data a journey scenario creates, for example to the title, and check that text with {{run}} too.',
      'The agents performed only the main path; plan a path only with elements the observations show, otherwise add a question.',
      "Plan only the scenarios of the listed paths, and no other scenario: never set journeyPath to null in this plan. This replaces the instruction to plan every requirement's expected result and negative case; cases outside the journey are planned later, in a separate plan.",
      "Never plan a step that acts on an email or SMS; add a question that starts with 'Manual step:' instead.",
    ]);
  });

  it('plans only the main path without --paths, and lists an unresolved cited requirement as excluded', async () => {
    editJson(join(workspace, 'requirements', 'registry.json'), (r) => { r.requirements['SD-014'].unresolved = { reason: 'unclear' }; });
    const { set } = await plan();
    expect(set.requirementIds).toEqual(MAIN_IDS.filter((id) => id !== 'SD-014'));
    expect(set.excluded).toEqual([{ requirementId: 'SD-014', reason: 'unclear' }]);
    expect(messages[0]).not.toContain('Alternative paths:');
  });

  it("names a record's actor, and keeps today's line without one; a plain plan has no journey block", async () => {
    observe('exp-plain');
    await plan([], { ...PLAIN, explorationIds: ['exp-customer1', 'exp-plain'] });
    expect(messages[0]).toContain('\nObservation exp-customer1 (actor customer1, start http://localhost:4320):\n');
    expect(messages[0]).toContain('\nObservation exp-plain (start http://localhost:4320):\n');
    expect(messages[0]).not.toContain('Journey ');
  });
});

describe('the rules for a journey scenario', () => {
  it('accepts a typed value found only in step text, and refuses it without the journey', async () => {
    expect(await reasonsOf(scenario())).toEqual([]);
    rmSync(planDir(), { recursive: true });
    expect(await reasonsOf(scenario({ journeyPath: null }), PLAIN)).toEqual([`step 6: value "${ONLY_IN_STEP} " is not in the text of SD-009`]);
  });

  it('compares journey text with typography folded, and refuses text that is in no part', async () => {
    writeJourneys({ ...JOURNEY, steps: JOURNEY.steps.map((s) => (s.number === 3 ? { ...s, text: `${s.text} Note “gate – north”.` } : s)) });
    const typed = (value: string) => { const s = scenario(); s.steps[TITLE].value = `${value} {{run}}`; return s; };
    const { set } = await plan([typed('Buy a new gate'), typed('"gate - north"')]);
    expect(set.scenarios).toHaveLength(1);
    expect(set.rejected[0].reasons).toEqual(['step 6: value "Buy a new gate " is not in the text of SD-009 or the journey']);
  });

  it('accepts a step quote for an ID the step cites, as its own-sentence quote and in notCovered', async () => {
    const { set } = await plan([scenario({}, [text('Signed in as customer1')], [{ requirementId: 'SD-003', quote: SIGNED_IN }])]);
    expect(set.rejected).toEqual([]);
    const missing = set.notCovered.map((n: Loose) => n.requirementId);
    expect(missing).not.toContain('SD-003');
    expect(missing).not.toContain('SD-009');
    expect(missing).toContain('SD-008'); // cited by the same step, but not by this expected result
  });

  it('refuses a check whose text no listed requirement and no part citing one holds', async () => {
    const { set } = await plan([
      scenario({ journeyPath: 'J01-C' }, [text('Signed in as customer1')], [{ requirementId: 'SD-009', quote: SIGNED_IN }]),
      scenario({ journeyPath: 'J01-C' }, [text('Status: Accepted')], [{ requirementId: 'SD-002', quote: 'Status: Accepted' }]),
      scenario({ journeyPath: 'J01-C' }, [text('Order lunch')], [{ requirementId: 'SD-009', quote: 'Order lunch' }]),
    ], { journeyId: 'J01', pathIds: ['J01-C'] });
    expect(set.rejected.map((r: Loose) => r.reasons)).toEqual([
      ['step 10: expected "Signed in as customer1" is not in the text of SD-009 or the journey'],
      ['step 10: expected "Status: Accepted" is not in the text of SD-009 or the journey'],
      ['step 10: expected "Order lunch" is not in the text of SD-009 or the journey'],
    ]);
  });

  it("counts a path's text only for that path", async () => {
    const stays = { requirementId: 'SD-013', quote: 'the line "Status: Submitted" stays' };
    const { set } = await plan([scenario({ journeyPath: 'J01-B' }, [text('Status: Submitted')], [stays]), scenario({ journeyPath: 'J01-C' }, [text('Status: Submitted')], [stays])], { journeyId: 'J01', pathIds: ['J01-B', 'J01-C'] });
    // The path cites SD-013, whose own text holds the line (R1); without it, step 6 gives its last listed ID (R3).
    expect(set.scenarios.map((s: Loose) => [s.journey.pathId, s.steps[9].requirementIds, s.adjustments?.filter((l: string) => l.startsWith('credited')) ?? []])).toEqual([
      ['J01-B', ['SD-013'], []], ['J01-C', ['SD-013'], ["credited by step 6's last cited ID: stored step 10"]],
    ]);
  });

  it('keeps one scenario per chosen path, lists a missing path, and prints both', async () => {
    const { code, set } = await plan([scenario({ journeyPath: 'J01-D' }), scenario({ journeyPath: 'J01-D' }), scenario({ journeyPath: 'J01-B' }), scenario({ journeyPath: 'J01-B' }), scenario({ journeyPath: 'J01-C' }), scenario({ journeyPath: null })], { journeyId: 'J01', pathIds: ['J01-D', 'J01-B', 'J01-E'] });
    expect(code, logs).toBe(0);
    expect(set.scenarios.map((s: Loose) => s.journey.pathId)).toEqual(['J01-D', 'J01-B']);
    expect(set.rejected.map((r: Loose) => r.reasons)).toEqual([
      ['path J01-D is already planned'], ['path J01-B is already planned'],
      ['journeyPath J01-C is not one of the planned paths: J01-D, J01-B, J01-E'], ['journeyPath null is not one of the planned paths: J01-D, J01-B, J01-E'],
    ]);
    expect(set.notCovered.filter((n: Loose) => n.requirementId === 'J01')).toEqual([{ requirementId: 'J01', case: 'path J01-E' }]);
    for (const line of [`Journey:      ${KEY} (version 1)`, 'Paths:        J01-D, J01-B, J01-E', `Run ID:       ${RUN}`, '- SCN-0001 (path J01-D) [SD-009]', '- SCN-0002 (path J01-B) [SD-009]', 'Not covered:  J01 path J01-E']) expect(logs).toContain(`  ${line}`);
  });

  it('lists the main path as not covered when no scenario of it is kept', async () => {
    const { set } = await plan();
    expect(set.notCovered.at(-1)).toEqual({ requirementId: 'J01', case: 'main path' });
  });

  it('plans only the listed paths with --paths, and counts only what they cite as not covered (Phase 10 T3)', async () => {
    const { set } = await plan([scenario(), scenario({ journeyPath: 'J01-B' })], { journeyId: 'J01', pathIds: ['J01-B', 'J01-E'] });
    expect(set.scenarios.map((s: Loose) => s.journey.pathId)).toEqual(['J01-B']);
    expect(set.rejected.map((r: Loose) => r.reasons)).toEqual([['journeyPath main is not one of the planned paths: J01-B, J01-E']]);
    // J01-B cites SD-013 and SD-022, J01-E cites SD-005; the main steps' other requirements are left to the main plan.
    expect([...new Set(set.notCovered.map((n: Loose) => n.requirementId))].sort()).toEqual(['J01', 'SD-005', 'SD-013', 'SD-022']);
    expect(set.notCovered.filter((n: Loose) => n.requirementId === 'J01')).toEqual([{ requirementId: 'J01', case: 'path J01-E' }]);
    expect(logs).toContain('  Paths:        J01-B, J01-E\n');
  });

  it('plans only the main path without --paths, with the lines and the message of before', async () => {
    const { set } = await plan([scenario(), scenario({ journeyPath: 'J01-B' })]);
    expect(set.scenarios.map((s: Loose) => s.journey.pathId)).toEqual([null]);
    expect(set.scenarios.map((s: Loose) => s.journey)).toEqual([{ key: KEY, journeyId: 'J01', pathId: null, contentVersion: 1 }]);
    expect(set.rejected.map((r: Loose) => r.reasons)).toEqual([['journeyPath J01-B is not one of the planned paths: main']]);
    expect(set.notCovered.map((n: Loose) => n.requirementId)).toContain('SD-019');
    expect(logs).toContain('  Paths:        main\n');
    expect(messages[0]).toContain('\nPlan exactly one scenario for the main path and one for each listed path. Set journeyPath to "main" or to the path ID.\n');
    expect(messages[0]).toContain('\nPlan only the scenarios of the main path and the listed paths, and no other scenario: never set journeyPath to null in this plan. This replaces ');
  });

  it('refuses a journeyPath in a plan without a journey', async () => {
    expect(await reasonsOf(scenario(), PLAIN)).toContain('journeyPath main is set, but this plan has no journey');
  });

  it('refuses a scenario without actors, and one with an actor outside the journey', async () => {
    const other = scenario({ actors: ['customer1', 'customer2'] }, [{ ...step('goto', '/login'), actor: 'customer2' }]);
    const { set } = await plan([scenario({ actors: null }), other]);
    expect(set.rejected[0].reasons).toContain('a journey scenario must set actors');
    expect(set.rejected[1].reasons).toEqual(['actor customer2 is not an actor of journey J01']);
  });

  it('counts a locator only for the actor whose record shows it', async () => {
    for (const actor of ['customer1', 'admin1']) writeFileSync(join(workspace, 'observations', `exp-${actor}`, 'ev-001.txt'), SCREEN.filter((e) => actor === 'admin1' || e !== 'textbox "Title"').map((e) => `- ${e}`).join('\n'));
    const { set } = await plan([scenario()]);
    expect(set.rejected[0].reasons).toEqual(['step 6: actor customer1 never saw textbox "Title"; use a locator this actor saw']);
  });

  describe('numbers in expected text (DEC-051 item 12)', () => {
    const refusal = (n: number, number: string, value: string) => `step ${n}: the number "${number}" in "${value}" must come from a saved value, the run marker or a value typed earlier (DEC-051 item 12)`;
    const date = step('fill', '2027-01-10', null, ['textbox', 'Preferred date']);
    const DATE = [{ requirementId: 'SD-017', quote: 'Preferred date: 2027-01-10' }];

    it.each<[string, Loose, string[]]>([
      ['a fixed record number', text('Request REQ-0001'), [refusal(10, '0001', 'Request REQ-0001')]],
      ['a fixed count', text('Notifications (3)'), [refusal(10, '3', 'Notifications (3)')]],
      ['a number in a target name', step('expect', null, 'visible', ['link', 'Notifications (3)']), [refusal(10, '3', 'Notifications (3)')]],
      ['a number in an ordered item', { ...step('expect', null, 'order'), within: { role: 'row', containing: '' }, items: ['Booked', 'Item 7'] }, [refusal(10, '7', 'Item 7')]],
      ['a number in an address check', step('expect', '/customer/requests/REQ-9999', 'url'), [refusal(10, '9999', '/customer/requests/REQ-9999')]],
      ['a name that ends in digits', text('Signed in as customer1'), []],
      ['a saved value', text('Request {{saved:number}} has been'), []],
    ])('checks %s', async (_name, check, expected) => {
      expect((await reasonsOf(scenario({}, [check]))).filter((r) => r.includes('DEC-051 item 12'))).toEqual(expected);
    });

    it('accepts a date typed earlier, and refuses it when it is typed later', async () => {
      expect(await reasonsOf(scenario({}, [date, text('Preferred date: 2027-01-10')], DATE))).toEqual([]);
      rmSync(planDir(), { recursive: true });
      expect(await reasonsOf(scenario({}, [text('Preferred date: 2027-01-10'), date], DATE))).toEqual(['2027', '01', '10'].map((n) => refusal(10, n, 'Preferred date: 2027-01-10')));
    });

    it('lets an address opened earlier supply the numbers of an address check, but not of a text', async () => {
      const address = '/customer/requests/REQ-9999';
      const reasons = await reasonsOf(scenario({}, [step('goto', address), step('expect', address, 'url'), text('REQ-9999')]));
      expect(reasons.filter((r) => r.includes('DEC-051 item 12'))).toEqual([refusal(12, '9999', 'REQ-9999')]);
    });

    it('does not check a plan without a journey', async () => {
      const s = scenario({ journeyPath: null }, [text('2027-01-10')], [{ requirementId: 'SD-009', quote: '2027-01-10' }]);
      s.steps[TITLE].value = 'Fix kitchen tap';
      expect(await reasonsOf(s, PLAIN)).toEqual([]);
    });
  });
});

// `generate` starts tsc as a separate process.
describe('the stored journey and the later commands', { timeout: 30_000 }, () => {
  const planPath = (planId: string) => join(planDir(), `${planId}.json`);
  const generate = (planId: string, replace = false) => executeGenerateCommand({ configPath, planId, replace, rootDir: root });
  const candidate = () => readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'), 'utf-8');
  const approve = () => executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana Reviewer' });
  /** Plan, generate and record a passed validation of the candidate. */
  async function validated(path = 'main'): Promise<string> {
    const { planId } = await plan([scenario({ journeyPath: path })], { journeyId: 'J01', ...(path !== 'main' && { pathIds: [path] }) });
    expect(generate(planId), logs).toBe(0);
    editJson(planPath(planId), (set) => Object.assign(set.scenarios[0], { status: 'validated', validation: {
      validatedAt: '2026-12-24T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(candidate()).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    } }));
    return planId;
  }

  it('stores key, ID, path and version, and never journeyPath; a scenario without a journey has neither', async () => {
    const { set } = await plan([scenario({ journeyPath: 'J01-C' }), scenario({ journeyPath: 'J01-B' })], { journeyId: 'J01', pathIds: ['J01-B', 'J01-C'] });
    expect(set.scenarios.map((s: Loose) => s.journey)).toEqual(['J01-C', 'J01-B'].map((pathId) => ({ key: KEY, journeyId: 'J01', pathId, contentVersion: 1 })));
    expect(JSON.stringify(set)).not.toContain('journeyPath');
    rmSync(planDir(), { recursive: true });
    const s = scenario({ journeyPath: null });
    s.steps[TITLE].value = 'Fix kitchen tap';
    const plain = await plan([s], PLAIN);
    expect(plain.set.scenarios).toHaveLength(1);
    expect(plain.set.scenarios[0]).not.toHaveProperty('journey');
    expect(plain.set.scenarios[0]).not.toHaveProperty('journeyPath');
  });

  it('parses an older answer without journeyPath as null', async () => {
    const { journeyPath: _path, ...older } = scenario();
    older.steps[TITLE].value = 'Fix kitchen tap';
    expect((await plan([older], PLAIN)).set).toMatchObject({ stopReason: 'completed', rejected: [], scenarios: [{ scenarioId: 'SCN-0001' }] });
  });

  it('reads and generates a plan file written before P15', () => {
    const file = join(FIXTURES, 'service-desk-multi-actor', 'plan.json');
    const old = JSON.parse(readFileSync(file, 'utf-8'));
    expect(SCENARIO_SET.parse(old)).toEqual(old);
    copyFileSync(join(FIXTURES, 'service-desk-v1', 'registry.json'), join(workspace, 'requirements', 'registry.json'));
    mkdirSync(planDir(), { recursive: true });
    copyFileSync(file, planPath(old.planId));
    expect(generate(old.planId), logs).toBe(0);
    expect(candidate()).not.toContain('// Journey:');
  });

  it('takes a value found only in step text through generate, validate and approve', async () => {
    const planId = await validated('J01-B');
    expect(candidate()).toContain(`.fill('${ONLY_IN_STEP} ' + RUN);`);
    const lines = candidate().split('\n');
    expect(lines[4]).toMatch(/^\/\/ Explorations: /);
    expect(lines[5]).toBe('// Journey: J01 (J01-B), version 1');
    const validatedPlan = readFileSync(planPath(planId), 'utf-8');
    // The credential check comes after the render check, so only the unset variables block it and nothing runs.
    expect(await executeValidateCommand({ configPath, planId, rootDir: root })).toBe(1);
    expect(JSON.parse(readFileSync(planPath(planId), 'utf-8')).scenarios[0].validation.reason).toBe('credential variables not set in .env or the environment: SERVICE_DESK_P15_UNSET_USERNAME, SERVICE_DESK_P15_UNSET_PASSWORD');
    writeFileSync(planPath(planId), validatedPlan);
    expect(approve(), logs).toBe(0);
    expect(readFileSync(join(workspace, 'tests', 'approved', 'SCN-0001.spec.ts'), 'utf-8').split('\n').slice(1)).toEqual(lines.slice(1));
  });

  it('names the main path in the header, and refuses the scenario once its journey is taken out of the plan', async () => {
    const planId = await validated();
    expect(candidate().split('\n')[5]).toBe('// Journey: J01 (main), version 1');
    editJson(planPath(planId), (set) => { delete set.scenarios[0].journey; });
    expect(generate(planId, true)).toBe(1);
    expect(logs).toContain(`Skipped:    SCN-0001: step 6: value "${ONLY_IN_STEP} " is not in the text of SD-009`);
  });

  it.each<[string, () => void]>([
    ['has another version', () => writeJourneys({ ...JOURNEY, contentVersion: 2 })],
    ['is retired', () => writeJourneys({ ...JOURNEY, status: 'retired' })],
    ['is gone with its file', () => rmSync(join(workspace, 'requirements', 'journeys.json'))],
  ])('generate and approve refuse a scenario whose journey %s', async (_name, change) => {
    const planId = await validated();
    change();
    expect(approve()).toBe(1);
    expect(logs).toContain(`SCN-0001: not approved: the plan no longer renders (${KEY}: the journey changed since planning; re-plan)`);
    expect(readdirSync(join(workspace, 'tests', 'approved'))).toEqual([]);
    expect(generate(planId, true)).toBe(1);
    expect(logs).toContain(`Skipped:    SCN-0001: ${KEY}: the journey changed since planning; re-plan`);
  });
});

describe('options', () => {
  const parse = (...args: string[]) => parseArgs(['plan', '-c', 'p.json', ...args]);
  it('parses --journey and --paths', () => {
    expect(parse('--journey', 'J01', '--observations', 'exp-1,exp-2')).toEqual({ command: 'plan', planOptions: { configPath: 'p.json', journeyId: 'J01', explorationIds: ['exp-1', 'exp-2'] }, errors: [] });
    expect(parse('--paths', 'J01-B, J01-C', '--observations', 'exp-1', '--journey', KEY).planOptions).toEqual({ configPath: 'p.json', journeyId: KEY, pathIds: ['J01-B', 'J01-C'], explorationIds: ['exp-1'] });
    for (const part of ['--journey <journeyId> [--paths <IDs>]', '--paths <IDs>  ']) expect(getHelpText()).toContain(part);
  });

  it.each<[string[], string]>([
    [['--journey', 'J01', '--requirements', 'SD-001', '--observations', 'exp-1'], '--journey cannot be combined with --requirements'],
    [['--paths', 'J01-B', '--requirements', 'SD-001', '--observations', 'exp-1'], '--paths is only valid with --journey'],
    [['--journey', '--observations', 'exp-1'], '--journey requires a journey ID (J01 or <documentId>#J01)'],
    [['--journey', 'J01', '--paths', '--observations', 'exp-1'], '--paths requires one or more comma-separated IDs'],
    [['--journey', 'J01'], '--observations requires one or more comma-separated IDs'],
    [['--observations', 'exp-1'], '--requirements requires one or more comma-separated IDs'],
  ])('refuses %j', (args, message) => {
    expect(parse(...args).errors).toEqual([message]);
  });
});
