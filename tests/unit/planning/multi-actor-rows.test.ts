/**
 * Unit tests for rows, saved addresses, the new checks, Back and waiting (Phase 9 task P6, DEC-051 items 4 and 6 to 10).
 *
 * The hand-written four-actor plan of tests/fixtures/service-desk-multi-actor-rows/ over the Service Desk config and
 * registry, copied into os.tmpdir(). The planner runs on a fake SDK client: no network, no live AI. Each refused case
 * breaks one rule of the fixture's scenario and is checked in the generator and in the planner.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { forbiddenCode, renderScenario } from '../../../src/planning/generator.js';
import type { ScenarioSet } from '../../../src/planning/scenario.js';
import { getProjectStoragePaths, loadPhase2ProjectConfig } from '../../../src/projects/index.js';
import { loadRequirementRegistry } from '../../../src/requirements/index.js';

const SOURCE = join(process.cwd(), 'tests', 'fixtures', 'service-desk-v1');
/** The fixture's scenario, loosely typed: the refused cases break it on purpose. */
type Step = Record<string, any> & { actor?: string | null; target: { role: string; name: string } | null };
type Scenario = Record<string, any> & { steps: Step[] };
const fixture = (): { scenarios: Scenario[] } => JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'service-desk-multi-actor-rows', 'plan.json'), 'utf-8'));
const changed = (edit: (s: Scenario) => void): Scenario => { const s = fixture().scenarios[0]; edit(s); return s; };

/** 1-based, as in the reasons. */
const TITLE = 6, SUBMITTED = 11, ADMIN_ROW = 17, ADMIN_GOTO = 18, ADMIN_URL = 19, ASSIGNED_WORKER = 23, WORKER2_HIDDEN = 34, DENIED = 36, WAITING = 39;
const row = (containing = '{{saved:number}}') => ({ role: 'row', containing });
const step = (fields: object): Step => ({ actor: 'customer1', action: 'expect', target: null, value: null, assertion: null, locatorSource: null, ...fields });
/** The fixture with one step more at its end, by customer1, and the quotes that step needs. */
const withStep = (fields: object, ...quotes: string[]) => changed((s) => {
  s.steps.push(step(fields));
  s.expectedResults.push(...quotes.map((quote) => ({ requirementId: 'SD-009', quote })));
});
const button = (name: string) => ({ target: { role: 'button', name }, locatorSource: 'evidence' });
const field = (name: string) => ({ target: { role: 'textbox', name }, locatorSource: 'evidence' });

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
let request: { instructions: string; text: { format: { strict: boolean; schema: any } } };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p6-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['requirements', 'tests/approved', 'specs/candidates']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(SOURCE, 'project.config.json'), configPath);
  copyFileSync(join(SOURCE, 'registry.json'), join(workspace, 'requirements', 'registry.json'));
  mkdirSync(join(root, 'config'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 60_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p6\n');
  observe('exp-1', fixture().scenarios[0].steps);
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/** A version-2 observation record whose snapshot shows the targets of `steps`, explored by `actor` when given. */
function observe(id: string, steps: Step[], actor?: string): void {
  const dir = join(workspace, 'observations', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ev-001.txt'), steps.flatMap((s) => (s.target ? [`- ${s.target.role} "${s.target.name}" [ref=e1]`] : [])).join('\n'));
  writeFileSync(join(dir, 'observations.json'), JSON.stringify({
    schemaVersion: 2, explorationId: id, ...(actor ? { actor } : {}), startUrl: 'http://localhost:4320/', pagesVisited: [], summary: null,
    evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
  }));
}
function render(s: Scenario) {
  const config = loadPhase2ProjectConfig(configPath);
  const { requirements } = loadRequirementRegistry(getProjectStoragePaths(workspace).requirementsRegistryPath);
  const set = { ...fixture(), scenarios: [s] } as unknown as ScenarioSet;
  return renderScenario(set.scenarios[0], set, { config, requirements, credentialValues: new Map() });
}
const reasonsOf = (s: Scenario) => { const r = render(s); return 'reasons' in r ? r.reasons : []; };
const codeOf = (s: Scenario) => { const r = render(s); if (!('code' in r)) throw new Error(r.reasons.join('; ')); return r.code; };
/** The title and the statement of one step of the generated test. */
const stepOf = (s: Scenario, n: number) => {
  const [title, , statement] = codeOf(s).split('    await test.step(')[n].split('\n');
  return { title: title.replace(/^'(.*)', async \(\) => \{$/, '$1'), statement: statement.trim() };
};
const lastStep = (fields: object, ...quotes: string[]) => { const s = withStep(fields, ...quotes); return stepOf(s, s.steps.length); };
/** SD-009 with more text in its expected result, for quotes that Service Desk does not have. */
const addToRequirement = (text: string) => {
  const path = join(workspace, 'requirements', 'registry.json');
  const registry = JSON.parse(readFileSync(path, 'utf-8'));
  const list: Array<{ requirementId: string; expectedResult: string }> = Object.values(registry.requirements);
  list.find((r) => r.requirementId === 'SD-009')!.expectedResult += ` ${text}`;
  writeFileSync(path, JSON.stringify(registry));
};
/** Evaluates the one `new RegExp(...)` of a statement, as the generated test does. */
const patternOf = (statement: string) => new Function(`return ${/new RegExp\('(?:[^'\\]|\\.)*'(?:, 'u')?\)/.exec(statement)![0]};`)() as RegExp;

/** A stored scenario as the model returns it: no platform fields, and the unused fields null. */
const asAnswer = ({ scenarioId: _id, status: _status, requirementVersions: _versions, steps, ...s }: Scenario) =>
  ({ actors: null, ...s, steps: steps.map(({ locatorSource: _source, ...rest }) => ({ actor: null, within: null, items: null, wait: null, ...rest })) });
async function plan(scenarios: object[], explorationIds = ['exp-1']) {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    request = body as never;
    const text = JSON.stringify({ scenarios, conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  const code = await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: fixture().scenarios[0].requirementIds, explorationIds });
  const dir = join(workspace, 'specs', 'candidates');
  const file = readdirSync(dir)[0];
  return { code, set: JSON.parse(readFileSync(join(dir, file), 'utf-8')) };
}

/** A scenario of today's shape: one role, no actors, with one step changed. */
const oneRole = (fields: object) => changed((s) => {
  delete s.actors;
  s.requirementIds = ['SD-009'];
  s.requirementVersions = { 'SD-009': 1 };
  s.steps = [...s.steps.slice(0, 5), step({ value: 'New request', assertion: 'text' })];
  for (const x of s.steps) delete x.actor;
  Object.assign(s.steps[5], fields);
  s.expectedResults = [{ requirementId: 'SD-009', quote: 'shows the heading `New request`' }];
});
const APPROVE_QUOTE = { requirementId: 'SD-007', quote: 'the `Approve` and `Reject` buttons are shown only while the status is `Submitted`' };
const NO_ACTORS = 'but the scenario has no actors';
const SCOPE_RULE = 'within is allowed only on a step with a target and on text, hidden, count and order checks';

const REFUSED: Array<[string, Scenario, string]> = [
  ['a row found by literal text only', changed((s) => { s.steps[ADMIN_ROW - 1].within = row('Fix kitchen tap'); }), 'step 17: the row must contain a {{saved:<name>}} or {{run}} marker, and "Fix kitchen tap" has none'],
  ['an empty row text outside order', changed((s) => { s.steps[ADMIN_ROW - 1].within = row(''); }), 'step 17: the row must contain'],
  ['row words that are not requirement text', changed((s) => { s.steps[ADMIN_ROW - 1].within = row('Mend the roof {{run}}'); }), 'step 17: value "Mend the roof " is not in the text of'],
  ['a row with a value that is not saved yet', changed((s) => { s.steps[TITLE - 1].within = row(); }), 'step 6: {{saved:number}} is used before a step saves number'],
  ['within on a goto', changed((s) => { s.steps[36].within = row(); }), `step 37: ${SCOPE_RULE}`],
  ['within on a save', changed((s) => { s.steps[9].within = row('{{run}}'); }), `step 10: ${SCOPE_RULE}`],
  ['within on a url check', changed((s) => { s.steps[ADMIN_URL - 1].within = row(); }), `step 19: ${SCOPE_RULE}`],
  ['a saved address without a sighting', changed((s) => { s.steps.splice(ADMIN_ROW - 1, 1); }), 'step 17: {{saved:number}} is used in an address before actor admin1 has seen it'],
  ['a saved url check without a sighting', changed((s) => { s.steps[DENIED] = step({ actor: 'worker2', value: '/worker/jobs/{{saved:number}}', assertion: 'url' }); }), 'step 37: {{saved:number}} is used in an address before actor worker2 has seen it'],
  ['a hidden check as the only sighting', changed((s) => { Object.assign(s.steps[ADMIN_ROW - 1], { value: null, assertion: 'hidden' }); }), 'step 18: {{saved:number}} is used in an address before actor admin1 has seen it'],
  ['a count of 0 as the only sighting', changed((s) => { Object.assign(s.steps[ADMIN_ROW - 1], { value: '0', assertion: 'count' }); }), 'step 18: {{saved:number}} is used in an address before actor admin1 has seen it'],
  ['an "at most" count as the only sighting', changed((s) => { Object.assign(s.steps[ADMIN_ROW - 1], { value: 'at most 1', assertion: 'count' }); }), 'step 18: {{saved:number}} is used in an address before actor admin1 has seen it'],
  ['an unseen address followed by a check that is not a negative case', changed((s) => { s.steps[DENIED - 1].value = 'My jobs'; }), 'step 35: {{saved:number}} is used in an address before actor worker2 has seen it'],
  ["an unseen address followed by another actor's check", changed((s) => { s.steps[DENIED - 1].actor = 'worker1'; }), 'step 35: {{saved:number}} is used in an address before actor worker2 has seen it'],
  ['the run marker in an address', changed((s) => { s.steps[ADMIN_GOTO - 1].value = '/admin/requests/{{run}}'; }), 'step 18: /admin/requests/{{run}}: an address can hold only {{saved:<name>}} markers'],
  ...['{{saved:number}}', '/{{saved:number}}', '//{{saved:number}}/x', 'http://localhost:4320/{{saved:number}}'].map((value): [string, Scenario, string] =>
    [`the address ${value}`, changed((s) => { s.steps[ADMIN_GOTO - 1].value = value; }), `step 18: ${value}: an address with a saved value must start with a literal path`]),
  ['a url check with a saved value in its query', changed((s) => { s.steps[ADMIN_URL - 1].value = '/admin/requests?id={{saved:number}}'; }), 'compares the path only, so a saved value cannot stand after it'],
  ['an exact count without within', withStep({ ...button('Approve'), value: '1', assertion: 'count' }), 'step 40: an exact count is allowed only for the rows or list items of a within, without a target'],
  ['an exact count of rows without a marker', withStep({ value: '1', assertion: 'count', within: row('Fix kitchen tap') }), 'step 40: the row must contain'],
  ['an exact count above 1 that is in no requirement text', withStep({ value: '7', assertion: 'count', within: row() }), 'step 40: expected "7" is not in the text of SD-0'],
  ['an "at most" count whose number is only part of a date', withStep({ value: 'at most 10', assertion: 'count', within: row() }, '`2027-01-10` into `Preferred date`'), 'step 40: expected "at most 10" is not in the text of SD-0'],
  ['a count that is not a number', withStep({ value: 'some', assertion: 'count', within: row() }), 'step 40: the count "some" must be a whole number or "at most <number>"'],
  ['an order text that is in no requirement text', withStep({ assertion: 'order', within: row(''), items: ['Submitted', 'Cancelled'] }), 'step 40: expected "Cancelled" is not in the text of SD-0'],
  ['an order of one text', withStep({ assertion: 'order', within: row(''), items: ['Submitted'] }), 'step 40: the check order needs two or more items'],
  ['an order without within', withStep({ assertion: 'order', items: ['Submitted', 'Rejected'] }), 'step 40: the check order needs within'],
  ['items on another check', changed((s) => { s.steps[ADMIN_ROW - 1].items = ['Submitted', 'Rejected']; }), 'step 17: items are allowed only for the check order'],
  ['a hidden check of nothing', withStep({ assertion: 'hidden' }), 'step 40: the check hidden needs within'],
  ['a hidden name that is in no requirement text', withStep({ ...button('Delete'), assertion: 'hidden' }), 'step 40: expected "Delete" is not in the text of SD-0'],
  ['a disabled check without a target', withStep({ assertion: 'disabled', within: row() }), 'step 40: the check disabled needs target'],
  ['a field value that is in no requirement text', withStep({ ...field('Title'), value: 'Mend the roof', assertion: 'value' }), 'step 40: expected "Mend the roof" is not in the text of SD-0'],
  ['a check on a click', withStep({ action: 'click', ...button('Submit request'), assertion: 'disabled' }), 'step 40: the check disabled is allowed only on expect'],
  ['back with a value', withStep({ action: 'back', value: '/login' }), 'step 40: back takes no target, value or assertion'],
  ['a wait with no earlier step by another actor', changed((s) => { s.steps[SUBMITTED - 1].wait = true; }), 'step 11: wait needs an earlier step by another actor'],
  ['a wait on a click', withStep({ action: 'click', ...button('Submit request'), wait: true }), 'step 40: wait is allowed only on expect'],
  ['back without actors', oneRole({ action: 'back', value: null, assertion: null }), `step 6: goes back, ${NO_ACTORS}`],
  ['within without actors', oneRole({ within: row('{{run}}') }), `step 6: uses within, ${NO_ACTORS}`],
  ['items without actors', oneRole({ items: ['a', 'b'] }), `step 6: uses items, ${NO_ACTORS}`],
  ['wait without actors', oneRole({ wait: true }), `step 6: waits, ${NO_ACTORS}`],
  ['a saved address without actors', oneRole({ action: 'goto', value: '/customer/requests/{{saved:number}}', assertion: null }), `step 6: uses a {{saved:<name>}} or {{run}} marker, ${NO_ACTORS}`],
  ...['hidden', 'disabled', 'value', 'count', 'order'].map((assertion): [string, Scenario, string] =>
    [`the check ${assertion} without actors`, oneRole({ ...button('Submit request'), assertion }), `step 6: uses the check ${assertion}, ${NO_ACTORS}`]),
];

describe('refused scenarios', () => {
  it.each(REFUSED)('the generator refuses %s', (_name, s, reason) => {
    expect(reasonsOf(s).join('\n')).toContain(reason);
  });

  it('the planner refuses the same scenarios with the same reasons', async () => {
    const { set } = await plan(REFUSED.map(([title, s]) => ({ ...asAnswer(s), title })));
    expect(set.scenarios).toEqual([]);
    const rejected = new Map(set.rejected.map((r: { title: string; reasons: string[] }) => [r.title, r.reasons.join('\n')]));
    for (const [title, , reason] of REFUSED) expect(rejected.get(title), title).toContain(reason);
  });

  it('scans the row text and the order items for forbidden data', () => {
    const save = (s: Scenario) => writeFileSync(join(workspace, 'specs', 'candidates', 'plan-multi-actor-rows.json'), JSON.stringify({ ...fixture(), scenarios: [s] }));
    addToRequirement('Shows `ref=e1` and `Open`.');
    for (const s of [
      changed((x) => { x.steps[ADMIN_ROW - 1].within = row('ref=e1 {{saved:number}}'); }),
      withStep({ assertion: 'order', within: row(''), items: ['ref=e1', 'Open'] }),
    ]) {
      save(s);
      logs = '';
      expect(executeGenerateCommand({ configPath, planId: 'plan-multi-actor-rows', replace: false, rootDir: root })).toBe(1);
      expect(logs).toContain('forbidden pattern: MCP reference (ref=)');
    }
  });
});

describe('the planner', () => {
  it('accepts the fixture and stores it without the unused fields', async () => {
    const { code, set } = await plan([asAnswer(fixture().scenarios[0])]);
    expect(code, logs).toBe(0);
    expect(set.rejected).toEqual([]);
    expect(set.scenarios[0].steps.map(({ requirementIds: _ids, ...own }: Step) => own)).toEqual(fixture().scenarios[0].steps);
    // Every expect step, and no other, has its requirement IDs.
    expect(set.scenarios[0].steps.every((s: Step) => (s.action === 'expect') === Array.isArray(s.requirementIds))).toBe(true);
  });

  it('accepts a hidden element that only another actor has seen, and still needs the actor for other checks', async () => {
    const steps = fixture().scenarios[0].steps;
    for (const actor of ['customer1', 'admin1', 'worker1', 'worker2']) observe(`exp-${actor}`, steps.filter((s) => s.actor === actor), actor);
    const sources = async (assertion: string) => {
      rmSync(join(workspace, 'specs', 'candidates'), { recursive: true });
      const s = withStep({ ...button('Approve'), assertion });
      s.expectedResults.push(APPROVE_QUOTE);
      const { set } = await plan([asAnswer(s)], ['customer1', 'admin1', 'worker1', 'worker2'].map((a) => `exp-${a}`));
      return set.scenarios[0].steps.at(-1).locatorSource;
    };
    expect(await sources('hidden')).toBe('evidence');
    expect(await sources('disabled')).toBe('needs-observation');
  });

  it('sends the new fields in strict mode, with every property required, the nested within included', async () => {
    await plan([asAnswer(fixture().scenarios[0])]);
    const { strict, schema } = request.text.format;
    expect(strict).toBe(true);
    const planned = schema.properties.scenarios.items.properties.steps.items;
    expect(Object.keys(planned.properties)).toEqual(expect.arrayContaining(['within', 'items', 'wait']));
    const within = planned.properties.within.anyOf.find((x: { type: string }) => x.type === 'object');
    for (const object of [planned, within]) {
      expect([...object.required].sort()).toEqual(Object.keys(object.properties).sort());
      expect(object.additionalProperties).toBe(false);
    }
    expect(Object.keys(within.properties)).toEqual(['role', 'containing']);
  });

  it('describes the new fields and no longer forbids saved values in addresses', async () => {
    await plan([asAnswer(fixture().scenarios[0])]);
    for (const text of ['set within on the step', 'only after the same actor has seen that value', 'check that access is denied', 'Assertion "hidden"', 'Assertion "count"', 'The action back', 'Set wait to true']) expect(request.instructions).toContain(text);
    expect(request.instructions).not.toContain('never in a goto');
  });
});

describe('the generated test', () => {
  /** The word boundaries of a text of 4 or more characters, as the code holds them (Phase 10 T4). */
  const START = String.raw`(?<![\\p{L}\\p{N}_])`, END = String.raw`(?![\\p{L}\\p{N}_])`;
  const NUMBER = "savedValue('number')";
  const ROW = `page.getByRole('row').filter({ has: page.getByText(new RegExp('(?<!\\\\w)' + escapeText(${NUMBER}) + '(?!\\\\w)')) })`;

  it('checks a text inside the one row that contains the saved value', () => {
    expect(stepOf(fixture().scenarios[0], ADMIN_ROW)).toEqual({
      title: '[17] admin1: expect text "Submitted" in row containing "{{saved:number}}" (SD-018)',
      statement: `await expect.soft(${ROW}.getByText(new RegExp('${START}Submitted${END}', 'u'))).toBeVisible();`,
    });
    expect(forbiddenCode(codeOf(fixture().scenarios[0]))).toEqual([]);
  });

  it('acts on a target inside the list item that contains the run marker', () => {
    const { title, statement } = lastStep({ action: 'click', ...button('Submit request'), within: { role: 'listitem', containing: 'Fix kitchen tap {{run}}' } });
    expect(title).toBe('[40] customer1: click button "Submit request" in listitem containing "Fix kitchen tap {{run}}"');
    expect(statement).toBe(`await page.getByRole('listitem').filter({ has: page.getByText(new RegExp('${START}Fix\\\\s+kitchen\\\\s+tap\\\\s+' + escapeText(RUN) + '(?!\\\\w)', 'u')) }).getByRole('button', { name: 'Submit request', exact: true }).click();`);
  });

  it('opens and checks an address with the encoded saved value, comparing the path only', () => {
    const s = fixture().scenarios[0];
    expect(stepOf(s, ADMIN_GOTO).statement).toBe(`await page.goto('/admin/requests/' + encodeURIComponent(${NUMBER}));`);
    expect(stepOf(s, ADMIN_URL).statement).toBe(`await expect.soft(page).toHaveURL((url: URL) => url.pathname.replace(/\\/+$/, '') === '/admin/requests/' + encodeURIComponent(${NUMBER}));`);
    // A literal address: no query, no fragment and no trailing slash.
    addToRequirement('Goes to `/customer/requests/?page=1#top`');
    const literal = lastStep({ value: '/customer/requests/?page=1#top', assertion: 'url' }, 'Goes to /customer/requests/?page=1#top');
    expect(literal.statement).toBe("await expect.soft(page).toHaveURL((url: URL) => url.pathname.replace(/\\/+$/, '') === '/customer/requests');");
  });

  it('accepts a url check with a saved value after the sighting, traced to <number>', () => {
    // Step 17 of P5's fixture: admin1 has seen the number at step 16.
    const s: Scenario = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'service-desk-multi-actor', 'plan.json'), 'utf-8')).scenarios[0];
    Object.assign(s.steps[16], { value: '/admin/requests/{{saved:number}}', assertion: 'url' });
    s.expectedResults.pop();
    expect(stepOf(s, 17).statement).toContain(`=== '/admin/requests/' + encodeURIComponent(${NUMBER})`);
  });

  it.each<[string, object, string[], string, string]>([
    ['hidden, with a target', { ...button('Approve'), assertion: 'hidden' }, [], 'expect button "Approve" hidden (SD-007)', "await expect.soft(page.getByRole('button', { name: 'Approve', exact: true })).toBeHidden();"],
    ['disabled', { ...button('Submit request'), assertion: 'disabled' }, ['a button `Submit request`'], 'expect button "Submit request" disabled (SD-009)', "await expect.soft(page.getByRole('button', { name: 'Submit request', exact: true })).toBeDisabled();"],
    ['value', { ...field('Title'), value: 'Fix kitchen tap {{run}}', assertion: 'value' }, [], 'expect textbox "Title" value "Fix kitchen tap {{run}}" (SD-009)', "await expect.soft(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Fix kitchen tap ' + RUN);"],
    ['an exact count', { value: '1', assertion: 'count', within: row() }, [], 'expect row containing "{{saved:number}}" count "1" (no requirement)', `await expect.soft(${ROW}).toHaveCount(1);`],
    ['at most N', { ...button('Submit request'), value: 'at most 3', assertion: 'count' }, ['Up to 3 drafts.'], 'expect button "Submit request" count "at most 3" (SD-009)', "await expect.soft.poll(() => page.getByRole('button', { name: 'Submit request', exact: true }).count()).toBeLessThanOrEqual(3);"],
    ['order', { assertion: 'order', within: row(''), items: ['Submitted', 'Request {{saved:number}}'] }, [], 'expect row order "Submitted", "Request {{saved:number}}" (SD-009)', `await expect.soft(page.getByRole('row')).toContainText([new RegExp('${START}Submitted${END}', 'u'), new RegExp('${START}Request\\\\s+' + escapeText(${NUMBER}) + '(?!\\\\w)', 'u')], { useInnerText: true });`],
    ['back', { action: 'back' }, [], 'go back', 'await page.goBack();'],
  ])('renders %s', (_name, fields, quotes, title, statement) => {
    addToRequirement('Up to 3 drafts of `Request <number>`.');
    const s = withStep(fields, ...quotes);
    s.expectedResults.push(APPROVE_QUOTE);
    s.steps.push(step({ value: 'Approve', assertion: 'text' }));
    expect(stepOf(s, WAITING + 1)).toEqual({ title: `[40] customer1: ${title}`, statement });
  });

  it('renders a hidden check without a target as no such row', () => {
    expect(stepOf(fixture().scenarios[0], WORKER2_HIDDEN)).toEqual({ title: '[34] worker2: expect row containing "{{saved:number}}" hidden (no requirement)', statement: `await expect.soft(${ROW}).toHaveCount(0);` });
  });

  it('waits by opening the page again, and adds 10 seconds for each wait', () => {
    const s = fixture().scenarios[0];
    expect(stepOf(s, WAITING)).toEqual({
      title: '[39] customer1: expect text "Assigned" in row containing "{{saved:number}}", opening the page again while waiting (SD-007)',
      statement: `await expect.soft(async () => { await page.goto(page.url()); await expect(${ROW}.getByText(new RegExp('${START}Assigned${END}', 'u'))).toBeVisible({ timeout: 1_000 }); }).toPass({ intervals: [1_000], timeout: 10_000 });`,
    });
    expect(codeOf(s)).toContain('test.setTimeout(130_000);');
    s.steps[ASSIGNED_WORKER - 1].wait = true;
    expect(codeOf(s)).toContain('test.setTimeout(140_000);');
    expect(codeOf(s)).not.toMatch(/reload\(|waitForTimeout/);
  });

  it('reads a saved value from a message with spaces and line breaks around it, and from nothing longer', () => {
    const loose = /const loose = (.*);/.exec(codeOf(fixture().scenarios[0]))![1];
    const pattern = new Function('pattern', `return ${loose};`)(/^Request\s+(.+?)\s+has\s+been\s+submitted\.$/) as RegExp;
    expect(pattern.exec('\n    Request REQ-0001\n has been submitted.\n  ')?.[1]).toBe('REQ-0001');
    expect(pattern.test('Your Request REQ-0001 has been submitted.')).toBe(false);
    expect(pattern.test('Request REQ-0001 has been submitted. ×')).toBe(false);
  });

  it('matches a curly quote or dash of an expected text in every form of the same mark, and leaves plain ones alone', () => {
    const texts = ['The customer’s “first” visit', 'Open 9–17', '–', "The worker's plain - text"];
    addToRequirement(texts.map((t) => `\`${t}\``).join(' / '));
    const statements = texts.map((value) => lastStep({ value, assertion: 'text' }, value).statement);
    expect(statements[0]).toContain(String.raw`new RegExp('(?<![\\p{L}\\p{N}_])The\\s+customer[‘’\']s\\s+[“”"]first[“”"]\\s+visit(?![\\p{L}\\p{N}_])', 'u')`);
    for (const shown of ['The customer’s “first” visit', 'The customer\'s "first" visit', 'The customer‘s „first“ visit'.replace('„', '”')]) expect(patternOf(statements[0]).test(shown), shown).toBe(true);
    for (const shown of ['Open 9–17', 'Open 9—17', 'Open 9-17']) expect(patternOf(statements[1]).test(shown), shown).toBe(true);
    expect(patternOf(statements[1]).test('Open 9 17')).toBe(false);
    // Under 4 characters the match stays exact.
    expect(patternOf(statements[2]).test(' - ')).toBe(true);
    expect(patternOf(statements[2]).test('9 - 17')).toBe(false);
    expect(statements[3]).toBe(String.raw`await expect.soft(page.getByText(new RegExp('(?<![\\p{L}\\p{N}_])The\\s+worker\'s\\s+plain\\s+-\\s+text(?![\\p{L}\\p{N}_])', 'u'))).toBeVisible();`);
    expect(lastStep({ assertion: 'order', within: row(''), items: ['Open 9–17', 'Submitted'] }, 'Open 9–17').statement).toContain(String.raw`new RegExp('(?<![\\p{L}\\p{N}_])Open\\s+9[–—-]17(?![\\p{L}\\p{N}_])', 'u')`);
  });

  // The TypeScript check starts tsc as a separate process.
  it('passes the TypeScript check with every new kind of step', { timeout: 30_000 }, () => {
    addToRequirement('Up to 3 drafts.');
    const s = withStep({ action: 'back' }, 'Up to 3 drafts.', 'a button `Submit request`');
    for (const wait of [null, true]) {
      s.steps.push(...[
        { ...button('Submit request'), assertion: 'hidden' }, { ...button('Submit request'), assertion: 'disabled' }, { ...button('Submit request'), assertion: 'visible' },
        { ...field('Title'), value: 'Fix kitchen tap', assertion: 'value' }, { value: '1', assertion: 'count', within: row() }, { value: 'at most 3', assertion: 'count', within: row() },
        { assertion: 'order', within: row(''), items: ['Submitted', 'Assigned'] }, { value: '/customer/requests', assertion: 'url' }, { assertion: 'hidden', within: row() },
      ].map((fields) => step({ ...fields, wait })));
    }
    writeFileSync(join(workspace, 'specs', 'candidates', 'plan-multi-actor-rows.json'), JSON.stringify({ ...fixture(), scenarios: [s] }));
    expect(executeGenerateCommand({ configPath, planId: 'plan-multi-actor-rows', replace: false, rootDir: root }), logs).toBe(0);
    expect(logs).toContain('Candidates: 1 written, 0 skipped');
  });
});
