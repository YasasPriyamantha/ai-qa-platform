/**
 * Unit tests for Phase 9 tasks P16 fix 3 to fix 5: the repairs `plan` makes in a journey scenario, its repair rounds, and `--plan`.
 *
 * `tests/fixtures/live-j01` holds the answers the real AI gave for J01's main path in five live plans, with the observation
 * records they were planned from (demo data); `live-j02` holds those of J02 (fix 4 and fix 5). They are checked through the real checkScenario and generator. The repair
 * rounds run the real commands on a fake SDK client: no network, no live AI. Files are written to os.tmpdir() only.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { forbiddenCode, renderScenario, type GenerateContext } from '../../../src/planning/generator.js';
import { loadPlan } from '../../../src/planning/plan-store.js';
import { checkScenario, loadObservation } from '../../../src/planning/planner.js';
import { partNames, type JourneyPart } from '../../../src/planning/journey-text.js';
import type { PlannedScenario, ScenarioSet, TestScenario } from '../../../src/planning/scenario.js';
import { isDeniedOutcome } from '../../../src/planning/scenario-rules.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';

const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const LIVE = join(FIXTURES, 'live-j01');
type Loose = Record<string, any>;
const json = (...path: string[]): Loose => JSON.parse(readFileSync(join(FIXTURES, ...path), 'utf-8'));
const KEY = 'service-desk-journeys#J01';
const REGISTRY = json('journey-planning', 'registry.json').requirements;
const SECTIONS = json('journey-planning', 'sections.json').sections;
const J01 = json('journey-exploration', 'journeys.json').journeys[KEY];
const CONFIG = json('service-desk-v1', 'project.config.json');
const LIVE_PLANS: Record<string, Loose> = Object.fromEntries(readdirSync(join(LIVE, 'plans')).map((f) => [f.slice(-11, -5), json('live-j01', 'plans', f)]));

const J02 = json('live-j02', 'journeys.json').journeys['service-desk-journeys#J02'];
const J02_PLANS = ['plan-20261227T023745Z-9f6ec2', 'plan-20261227T025025Z-b6a7ad', 'plan-20261227T042009Z-6c7a4d'].map((id) => json('live-j02', 'plans', `${id}.json`));

type Checked = { reasons: string[] } | { scenario: TestScenario };
/** checkScenario with the requirements and records of one live plan; without a journey for `plain`. */
const check = (s: Loose, { from = '7fc0aa', plain = false } = {}): Checked => checkIn(LIVE_PLANS[from], LIVE, s, plain ? undefined : { journey: J01, pathIds: ['J01-B', 'J01-C'] });
const checkJ02 = (s: Loose): Checked => checkIn(J02_PLANS[0], join(FIXTURES, 'live-j02'), s, { journey: J02, pathIds: ['J02-A', 'J02-B'] });
function checkIn({ requirementIds, explorationIds }: Loose, live: string, s: Loose, journey: Loose | undefined): Checked {
  const planned = new Map<string, any>(requirementIds.map((id: string) => [id, REGISTRY[id]]));
  const records = explorationIds.map((id: string) => loadObservation(live, id));
  return checkScenario(s as PlannedScenario, planned, records, CONFIG.actors, SECTIONS, journey as Parameters<typeof checkScenario>[5], []) as Checked;
}
const keptOf = (s: Loose, options = {}): Loose => scenarioOf(check(s, options));
const scenarioOf = (result: Checked): Loose => {
  expect('reasons' in result ? result.reasons : []).toEqual([]);
  return (result as { scenario: Loose }).scenario;
};
const reasonsOf = (s: Loose, options = {}): string[] => {
  const result = check(s, options);
  return 'reasons' in result ? result.reasons : [];
};

/** A kept scenario as the model wrote it: without the platform's fields, and with every step field. */
function asModel({ scenarioId: _id, requirementVersions: _rv, sectionVersions: _sv, status: _s, candidateFile: _c, validation: _v, adjustments: _a, journey, steps, ...rest }: Loose): Loose {
  return { ...rest, journeyPath: journey.pathId ?? 'main', steps: steps.map(({ locatorSource: _l, ...step }: Loose) => ({ within: null, items: null, wait: null, ...step })) };
}
/**
 * The repair that the run-marker reason asks for, as a simulated answer and not a live one: " {{run}}" is added to the
 * typed Title and to every text check of exactly that title. A title that already holds {{run}} stays as it is.
 */
function withRun(answer: Loose): Loose {
  const isTitle = (s: Loose) => s.action === 'fill' && s.target.name === 'Title';
  const title: string = answer.steps.find(isTitle).value;
  if (title.includes('{{run}}')) return answer;
  return { ...answer, steps: answer.steps.map((s: Loose) => (isTitle(s) || (s.assertion === 'text' && s.value === title) ? { ...s, value: `${s.value} {{run}}` } : s)) };
}
const NO_RUN = 'the scenario creates data but types no {{run}}: add {{run}} to the data it creates, for example "<title> {{run}}", and to the checks of that text (DEC-051 item 12)';
const mainTry = (plan: string, round: number): Loose => LIVE_PLANS[plan].tries.find((t: Loose) => t.round === round && t.scenario.journeyPath === 'main').scenario;
const RECORDED: Array<[plan: string, answer: string, scenario: Loose]> = [
  ['27d5ed', 'round 1', mainTry('27d5ed', 1)], ['27d5ed', 'round 2', mainTry('27d5ed', 2)],
  ['85cfd0', 'round 1', mainTry('85cfd0', 1)], ['85cfd0', 'SCN-0003', asModel(LIVE_PLANS['85cfd0'].scenarios[0])],
  ['7fc0aa', 'round 1', mainTry('7fc0aa', 1)], ['7fc0aa', 'SCN-0004', asModel(LIVE_PLANS['7fc0aa'].scenarios[0])],
  ['7e4e21', 'round 1', mainTry('7e4e21', 1)], ['7e4e21', 'round 2', mainTry('7e4e21', 2)],
  ['9c1a01', 'round 1', mainTry('9c1a01', 1)], ['9c1a01', 'round 2', mainTry('9c1a01', 2)],
];

let root: string;
let logs: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p16-3-'));
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("the live run's main-path answers", () => {
  /** The adjustments by kind: Q1 moved, Q2 split, Q3 no text, Q4 unchecked, Q5 ID removed, S1 option, S2 marker, S3 save, S4 denied, S5 value, S6 unseen, S7 heading, S8 list item, S9 row. */
  const KINDS: Array<[string, RegExp]> = [
    ['Q1', / moved from SD-/], ['Q2', / split into /], ['Q3', / dropped: it is not text/], ['Q4', / dropped: no step/], ['Q5', /^requirement .* removed/], ['S1', / removed: the option/],
    ['S2', /because a target cannot hold a marker/], ['S3', / moved before step /], ['S4', / moved directly after step /], ['S5', /^step \d+: value .* takes none$/], ['S6', / never saw it$/],
    ['S7', / checked as heading /], ['S8', /^step \d+: list item containing /], ['S9', / checked inside the row containing /],
  ];
  it.each<[string, string, Record<string, number>]>([
    ['27d5ed', 'round 1', { Q1: 1, S5: 3, S7: 9 }],
    ['27d5ed', 'round 2', { Q4: 1, S7: 9 }],
    ['85cfd0', 'round 1', { Q1: 1, Q2: 2, S2: 1, S3: 1, S4: 1 }],
    ['85cfd0', 'SCN-0003', {}],
    ['7fc0aa', 'round 1', { Q1: 1, Q2: 2, S1: 3, S2: 4 }],
    ['7fc0aa', 'SCN-0004', { S1: 3 }],
    ['7e4e21', 'round 1', { Q2: 1, S2: 4, S3: 1, S4: 1, S5: 4, S8: 1 }],
    ['7e4e21', 'round 2', { Q2: 1 }],
    ['9c1a01', 'round 1', { Q2: 1, S1: 2, S2: 3, S4: 1 }],
    ['9c1a01', 'round 2', { Q4: 1, Q5: 1, S1: 2 }],
  ])('%s %s, with the simulated run-marker repair, is kept with its slips repaired', (plan, answer, expected) => {
    const model = withRun(RECORDED.find(([p, a]) => p === plan && a === answer)![2]);
    const { adjustments = [], steps } = keptOf(model, { from: plan });
    const kinds = adjustments.map((line: string) => KINDS.filter(([, pattern]) => pattern.test(line)).map(([kind]) => kind).join('+') || line);
    expect(Object.fromEntries([...new Set<string>(kinds)].sort().map((k) => [k, kinds.filter((x: string) => x === k).length]))).toEqual(expected);
    expect(steps.filter((s: Loose) => s.locatorSource === 'needs-observation')).toEqual([]);
  });

  it('covers every recorded main-path answer', () => {
    const tries = Object.values(LIVE_PLANS).flatMap((p) => p.tries.filter((t: Loose) => t.scenario.journeyPath === 'main'));
    const kept = Object.values(LIVE_PLANS).flatMap((p) => p.scenarios.filter((s: Loose) => s.journey.pathId === null));
    expect(tries.length + kept.length).toBe(RECORDED.length);
  });

  it.each(RECORDED.filter(([plan]) => plan !== '7fc0aa'))('%s %s, as recorded, is refused only for its missing run marker', (plan, _answer, model) => {
    expect(reasonsOf(model, { from: plan })).toEqual([NO_RUN]);
  });

  it('takes the three option checks out of SCN-0004 and changes nothing else', () => {
    const model = RECORDED[5][2];
    const options = model.steps.filter((s: Loose) => s.target?.role === 'option');
    expect(options.map((s: Loose) => s.assertion)).toEqual(['visible', 'visible', 'visible']);
    expect(asModel(keptOf(model)).steps).toEqual(model.steps.filter((s: Loose) => !options.includes(s)));
  });

  it('keeps the "Access denied" heading of worker2, which only the record of auditor1 shows, in SCN-0003', () => {
    const model = withRun(RECORDED[3][2]);
    const at = model.steps.findIndex((s: Loose) => s.target?.name === 'Access denied');
    expect(model.steps[at]).toMatchObject({ actor: 'worker2', assertion: 'visible', target: { role: 'heading' }, value: null });
    const { within: _w, items: _i, wait: _t, ...stored } = model.steps[at];
    expect(keptOf(model, { from: '85cfd0' }).steps[at]).toEqual({ ...stored, locatorSource: 'evidence' });
  });

  it('still rejects a path scenario that checks a text without a quote, by the step numbers of the model', () => {
    const { scenario } = LIVE_PLANS['85cfd0'].tries.find((t: Loose) => t.round === 1 && t.scenario.journeyPath === 'J01-B');
    expect(reasonsOf(scenario, { from: '85cfd0' })).toEqual([
      'step 10: expected "Request {{saved:number}} has been submitted." is not in an expected-result quote', 'step 29: expected "Notifications" is not in an expected-result quote', NO_RUN,
    ]);
  });

  it.each(RECORDED)('%s %s: no expected value is added, and no address, typed value, credential placeholder or actor changes', (plan, _answer, answer) => {
    const model = withRun(answer);
    const after = asModel(keptOf(model, { from: plan }));
    const texts = (s: Loose) => s.steps.flatMap((st: Loose) => (st.action === 'expect' ? [st.value, st.target?.name, ...(st.items ?? [])].filter((t) => t != null) : []));
    expect(texts(after).filter((t: string) => !texts(model).includes(t))).toEqual([]);
    const actions = (s: Loose) => s.steps.filter((st: Loose) => st.action !== 'expect' && st.action !== 'save');
    expect(actions(after)).toEqual(actions(model));
    expect(after.actors).toEqual(model.actors);
    const checksOf = (s: Loose, actor: string) => s.steps.filter((st: Loose) => st.actor === actor && st.target?.role !== 'option').length;
    for (const actor of model.actors) expect(checksOf(after, actor)).toBe(checksOf(model, actor));
  });
});

describe("the live run's J02 answers (P16 fix 4)", () => {
  const [SCN6, SCN9] = J02_PLANS.map((p) => p.scenarios[0]);
  const heading = (n: number, name: string) => `step ${n}: text "${name}" checked as heading "${name}"`;
  const idleItem = (n: number) => `step ${n}: list item containing "{{saved:number}}" removed, because the text doesn't hold that value`;
  // Every heading is in the actor's own record, so no line names another actor.
  it.each<[string, Loose, string[]]>([
    ['SCN-0006', SCN6, [
      heading(5, 'My requests'), heading(22, 'All requests'), heading(45, 'My requests'), heading(48, 'Notifications'), heading(62, 'My jobs'), heading(67, 'Notifications'),
      heading(75, 'My jobs'), heading(80, 'Notifications'), heading(88, 'Request audit'),
    ]],
    ['SCN-0009', SCN9, [
      heading(5, 'My requests'), heading(22, 'All requests'), heading(59, 'My jobs'), heading(65, 'Notifications'), heading(73, 'My jobs'), heading(79, 'Notifications'),
      heading(87, 'Request audit'), idleItem(93), idleItem(94),
    ]],
  ])('%s is kept, with its heading texts and history lines repaired', (id, stored, adjustments) => {
    expect(stored.scenarioId).toBe(id);
    const kept = scenarioOf(checkJ02(asModel(stored)));
    expect(kept.adjustments).toEqual(adjustments);
    const headings = ['Notifications', 'My requests', 'All requests', 'My jobs', 'Request audit', 'History', 'Access denied'];
    const asText = kept.steps.flatMap((s: Loose, i: number) => (s.assertion === 'text' && headings.includes(s.value) ? [`${i + 1} ${s.value}`] : []));
    // On the pages of an address with a saved value.
    expect(asText).toEqual(id === 'SCN-0009' ? ['62 Access denied', '76 Access denied', '92 History'] : []);
    expect(kept.steps.filter((s: Loose) => s.assertion === 'text' && s.within?.role === 'listitem')).toEqual([]);
    expect(kept.steps.filter((s: Loose) => s.assertion === 'hidden' && s.within?.role === 'listitem')).toHaveLength(2);
  });

  /** The names printed after "quotes added from", and the S9 lines of a kept answer. */
  const keptWith = (s: Loose) => {
    const result = checkJ02(s);
    const { adjustments } = scenarioOf(result);
    return { from: partNames((result as unknown as { quotesAdded: JourneyPart[] }).quotesAdded), rows: adjustments.filter((line: string) => line.includes(' checked inside the row ')) };
  };
  const inRow = (n: number, words: string, like: number) => `step ${n}: text "${words}" checked inside the row containing "{{saved:number}}", like step ${like}`;

  it('the first answer of plan b6a7ad is kept: two criteria hold the heading names that no quote and no journey part holds (P16 fix 5)', () => {
    const [{ round, reasons, scenario: model }] = J02_PLANS[1].tries;
    expect(round).toBe(1);
    expect(reasons).toEqual(['step 22: expected "All requests" is not in an expected-result quote', 'step 87: expected "Request audit" is not in an expected-result quote']);
    expect(keptWith(model)).toEqual({ from: 'steps 6, 9, 20 and criteria SD-011, SD-019', rows: [] });
  });

  describe('of plan 6c7a4d (P16 fix 5)', () => {
    const [round1, round2, round3] = J02_PLANS[2].tries.map((t: Loose) => t.scenario);

    it('rounds 1 and 3 are rejected only for their missing run marker', () => {
      for (const model of [round1, round3]) expect(checkJ02(model)).toEqual({ reasons: [NO_RUN] });
    });

    it.each<[string, Loose, string, string[]]>([
      ['round 1', round1, 'steps 6, 9, 20 and criteria SD-004, SD-011, SD-019', [inRow(16, 'Submitted', 14), inRow(51, 'Rejected', 50)]],
      ['round 3', round3, 'steps 3, 6, 9, 20 and criterion SD-004', [inRow(16, 'Submitted', 14), inRow(52, 'Rejected', 51)]],
    ])('%s, with the simulated run-marker repair, is kept with criterion quotes and row scopes', (_name, model, from, rows) => {
      expect(keptWith(withRun(model))).toEqual({ from, rows });
    });

    it('round 2 stays rejected for its own-sentence and count reasons too', () => {
      expect(checkJ02(round2)).toEqual({ reasons: ["quote at least one part of SD-004's criterion", 'step 56: expected "at most 1" is not in an expected-result quote', NO_RUN] });
    });
  });

  it('SCN-0005, approved after fix 3, is kept with exactly its stored steps', () => {
    const plan = json('live-j01', 'approved', 'plan-20261227T021538Z-11e24e.json');
    const [stored] = plan.scenarios;
    const kept = scenarioOf(checkIn(plan, LIVE, asModel(stored), { journey: J01, pathIds: [] }));
    expect(kept.steps).toEqual(stored.steps);
    expect(kept).not.toHaveProperty('adjustments');
  });
});

const step = (action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null, actor = 'customer1', more: Loose = {}): Loose =>
  ({ actor, action, target: target && { role: target[0], name: target[1] }, value, assertion, within: null, items: null, wait: null, ...more });
const text = (value: string, actor?: string, more?: Loose) => step('expect', value, 'text', null, actor, more);
const visible = (role: string, name: string, actor?: string) => step('expect', null, 'visible', [role, name], actor);
const quote = (requirementId: string, words: string) => ({ requirementId, quote: words });
const SENT = quote('SD-009', 'shows "Request <number> has been submitted."');
const SAVE = step('save', 'Request <number> has been submitted.');
const SHOWN = text('Request {{saved:number}} has been submitted.');
const signIn = (actor: string) => [
  step('goto', '/login', null, null, actor), step('fill', `{{credential:${actor}.username}}`, null, ['textbox', 'Username'], actor),
  step('fill', `{{credential:${actor}.password}}`, null, ['textbox', 'Password'], actor), step('click', null, null, ['button', 'Sign in'], actor),
];
/** customer1 submits a request (steps 1 to 7) and checks it (steps 8 and 9, `sent`); then `more` from step 10. */
const scenario = (more: Loose[] = [], quotes: Loose[] = [], { sent = [SAVE, SHOWN], ...changes }: Loose = {}): Loose => ({
  title: 'A request', requirementIds: [...new Set([SENT, ...quotes].map((e) => e.requirementId))], categories: ['end-to-end'], priority: 'high', risk: 'low',
  role: null, actors: [...new Set(['customer1', ...more.map((s) => s.actor)])], journeyPath: 'main', preconditions: [], testData: [],
  steps: [...signIn('customer1'), step('click', null, null, ['link', 'New request']), step('fill', 'Fix kitchen tap {{run}}', null, ['textbox', 'Title']), step('click', null, null, ['button', 'Submit request']), ...sent, ...more],
  expectedResults: [SENT, ...quotes], questions: [], ...changes,
});
const SIGNED_IN = 'the header shows "Signed in as customer1"';
const SIGNED_IN_QUOTE = quote('SD-003', SIGNED_IN);
const CUSTOMER = text('Signed in as customer1');

describe('one adjustment at a time', () => {
  const quotesAfter = (s: Loose) => { const { requirementIds, expectedResults, adjustments } = keptOf(s); return { requirementIds, quotes: expectedResults.slice(1), adjustments }; };
  /** The kept steps from step 8, as the model would write them, and the adjustments. */
  const stepsAfter = (s: Loose) => { const kept = keptOf(s); return { steps: asModel(kept).steps.slice(7), adjustments: kept.adjustments }; };

  it('Q1 moves a quote to the first listed ID of the journey parts that hold it, in the order a part cites them', () => {
    const s = scenario([CUSTOMER, text('My requests')], [quote('SD-004', SIGNED_IN), quote('SD-008', 'the heading "My requests"'), quote('SD-003', '"My requests"')]);
    expect(quotesAfter(s)).toEqual({ requirementIds: ['SD-009', 'SD-008', 'SD-003'], quotes: [quote('SD-003', SIGNED_IN), ...s.expectedResults.slice(2)],
      adjustments: [`quote "${SIGNED_IN}" moved from SD-004 to SD-003`, 'step 11: text "My requests" checked as heading "My requests"', 'requirement SD-004 removed: it has no quote left'] });
  });

  it('Q1 moves a quote that no journey part holds to the listed ID whose own text holds it', () => {
    const words = 'This action is not available for this request.';
    const own = quote('SD-007', '"Submitted" to "Assigned"');
    expect(quotesAfter(scenario([text(words), text('to "Assigned"')], [quote('SD-009', words), own]))).toMatchObject({ quotes: [quote('SD-007', words), own], adjustments: [`quote "${words}" moved from SD-009 to SD-007`] });
  });

  it('Q2 splits a quote in the words of the model into its quoted fragments, and drops the quote marks only when no text has them', () => {
    const joined = 'the page says "Signed in as customer1" and "opens with the heading"';
    expect(quotesAfter(scenario([CUSTOMER, text('opens with the heading')], [quote('SD-003', joined)]))).toEqual({ requirementIds: ['SD-009', 'SD-003'],
      quotes: [quote('SD-003', '"Signed in as customer1"'), quote('SD-003', 'opens with the heading')],
      adjustments: [`quote "${joined}" of SD-003 split into "Signed in as customer1", opens with the heading of SD-003`] });
  });

  it('Q2 keeps the fragments with the ID the model named when it holds them all, and else moves them together', () => {
    const joined = 'a row with "customer1" and "Submitted"';
    const more = [quote('SD-002', SIGNED_IN), quote('SD-011', '"All requests"'), quote('SD-004', '"You have been signed out."')];
    const steps = [CUSTOMER, text('customer1'), text('Submitted'), text('All requests'), text('You have been signed out.')];
    const ids = (named: string) => quotesAfter(scenario(steps, [...more, quote(named, joined)])).quotes.slice(3).map((q: Loose) => q.requirementId);
    expect(ids('SD-011')).toEqual(['SD-011', 'SD-011']);
    expect(ids('SD-004')).toEqual(['SD-002', 'SD-002']);
  });

  it('Q3 drops a quote whose fragments no single requirement holds, and one that is in no text', () => {
    const joined = 'the page shows "Signed in as customer1" and "Order lunch"';
    const { quotes, adjustments } = quotesAfter(scenario([CUSTOMER], [quote('SD-003', SIGNED_IN), quote('SD-003', joined), quote('SD-003', 'Order lunch')]));
    expect(quotes).toEqual([quote('SD-003', SIGNED_IN)]);
    expect(adjustments).toEqual([joined, 'Order lunch'].map((q) => `quote "${q}" of SD-003 dropped: it is not text of a requirement of this scenario`));
  });

  it("Q4 and Q5 drop an unchecked quote, and remove its criterion when that was its only quote", () => {
    expect(quotesAfter(scenario([CUSTOMER], [quote('SD-003', SIGNED_IN), quote('SD-003', '"Sign out"'), quote('SD-011', 'All requests')]))).toEqual({
      requirementIds: ['SD-009', 'SD-003'], quotes: [quote('SD-003', SIGNED_IN)],
      adjustments: ['quote ""Sign out"" of SD-003 dropped: no step checks it', 'quote "All requests" of SD-011 dropped: no step checks it', 'requirement SD-011 removed: it has no quote left'],
    });
  });

  it('Q5 keeps a criterion whose only quote is one the platform added', () => {
    const { requirementIds, quotes } = quotesAfter(scenario([text('Signed in as admin1')], [quote('SD-011', 'Accepted')]));
    expect([requirementIds, quotes]).toEqual([['SD-009', 'SD-011'], [quote('SD-011', J01.steps[4].expectedResult)]]);
  });

  it('S1 removes a check that an option is visible or hidden', () => {
    const option = (assertion: string) => step('expect', null, assertion, ['option', 'worker1']);
    expect(stepsAfter(scenario([option('visible'), option('hidden')]))).toEqual({ steps: [SAVE, SHOWN],
      adjustments: ['step 10 removed: the option "worker1" can\'t be checked as visible', 'step 11 removed: the option "worker1" can\'t be checked as hidden'] });
  });

  it('S2 checks a heading that holds a saved value as text', () => {
    const quotes = [quote('SD-010', 'the heading "Request <number>"')];
    expect(stepsAfter(scenario([visible('heading', 'Request {{saved:number}}')], quotes))).toEqual({ steps: [SAVE, SHOWN, text('Request {{saved:number}}')],
      adjustments: ['step 10: visible check of heading "Request {{saved:number}}" became a text check, because a target cannot hold a marker'] });
    expect(reasonsOf(scenario([step('click', null, null, ['link', '{{saved:number}}'])]))).toContain('step 10: a target cannot hold a marker');
  });

  it('S3 moves a save before the first check that uses it, over checks of the same actor only', () => {
    const early = 'step 8: {{saved:number}} is used before a step saves number';
    const heading = visible('heading', 'My requests');
    const quotes = [quote('SD-008', 'the heading "My requests"')];
    expect(stepsAfter(scenario([], quotes, { sent: [SHOWN, heading, SAVE] }))).toEqual({ steps: [SAVE, SHOWN, heading], adjustments: ['step 10 moved before step 8, which uses the value it saves'] });
    expect(reasonsOf(scenario([], quotes, { sent: [SHOWN, heading, step('click', null, null, ['link', 'Home']), SAVE] }))).toEqual([early]);
    expect(reasonsOf(scenario([], quotes, { sent: [SHOWN, { ...heading, wait: true }, SAVE] }))).toContain(early);
    const goto = step('goto', '/customer/requests/{{saved:number}}');
    expect(reasonsOf(scenario([], quotes, { sent: [goto, heading, SAVE, SHOWN] }))).toContain(early);
  });

  const DENIED = quote('SD-018', '"Access denied"');
  const opens = step('goto', '/worker/jobs/{{saved:number}}', null, null, 'worker2');
  const denied = text('Access denied', 'worker2');
  it('S4 moves the denied text directly after the address it is about', () => {
    const job = text('Job {{saved:number}}', 'worker2');
    const { steps, adjustments } = stepsAfter(scenario([...signIn('worker2'), opens, job, denied], [DENIED, quote('SD-017', 'the heading "Job <number>"')]));
    expect(steps.slice(6)).toEqual([opens, denied, job]);
    expect(adjustments).toEqual(['step 16 moved directly after step 14, whose address it checks as denied']);
  });

  it('S4 leaves the text alone behind a click, and the reason says how to fix it', () => {
    const s = scenario([...signIn('worker2'), opens, step('click', null, null, ['link', 'Home'], 'worker2'), denied], [DENIED]);
    expect(reasonsOf(s)).toEqual(['step 14: {{saved:number}} is used in an address before actor worker2 has seen it; check the denied text directly after the goto, or check a text that holds the value first']);
  });

  it('S5 empties the value of a hidden and an order check', () => {
    const row = { role: 'row', containing: '{{saved:number}}' };
    const [hidden, order] = [step('expect', 'Submitted', 'hidden', null, 'customer1', { within: row }), step('expect', 'x', 'order', null, 'customer1', { within: { role: 'row', containing: '' }, items: ['Number', 'Title'] })];
    const columns = [quote('SD-008', 'the table with the columns "Number", "Title" and "Status"')];
    expect(stepsAfter(scenario([hidden, order], columns))).toEqual({ steps: [SAVE, SHOWN, { ...hidden, value: null }, { ...order, value: null }],
      adjustments: ['step 10: value "Submitted" removed, because the check hidden takes none', 'step 11: value "x" removed, because the check order takes none'] });
  });

  it('S6 checks a heading that no record shows as text, and S7 leaves that text alone', () => {
    const s = scenario([visible('heading', 'Submitted')], [quote('SD-011', '"Submitted"')]);
    expect(stepsAfter(s)).toEqual({ steps: [SAVE, SHOWN, text('Submitted')], adjustments: ['step 10: visible check of heading "Submitted" became a text check, because actor customer1 never saw it'] });
  });

  it("S7 checks a text that is the name of a heading in the actor's own record as that heading", () => {
    const s = scenario([text('My  requests')], [quote('SD-008', 'the heading "My requests"')]);
    expect(stepsAfter(s)).toEqual({ steps: [SAVE, SHOWN, visible('heading', 'My requests')], adjustments: ['step 10: text "My requests" checked as heading "My requests"'] });
  });

  it("S7 and a visible check take a heading from another actor's record too, and S7 names that actor", () => {
    const quotes = [quote('SD-011', '"All requests"')];
    const heading = visible('heading', 'All requests');
    expect(stepsAfter(scenario([text('All requests')], quotes))).toEqual({ steps: [SAVE, SHOWN, heading], adjustments: ['step 10: text "All requests" checked as heading "All requests" (seen by admin1)'] });
    const kept = keptOf(scenario([heading], quotes));
    expect(kept).not.toHaveProperty('adjustments');
    expect(kept.steps[9].locatorSource).toMatch(/^(summary|evidence)$/);
  });

  it('S7 checks "Notifications" as a heading although it counts as a denied outcome', () => {
    const s = scenario([step('goto', '/notifications'), text('Notifications')], [quote('SD-021', 'the heading "Notifications"')]);
    expect(isDeniedOutcome('Notifications', s.requirementIds, (id) => REGISTRY[id])).toBe(true);
    expect(stepsAfter(s)).toMatchObject({ steps: [{}, {}, {}, visible('heading', 'Notifications')], adjustments: ['step 11: text "Notifications" checked as heading "Notifications"'] });
  });

  it('S7 leaves alone a text on the page of an address with a saved value, a part of a heading, and a text with a marker', () => {
    const quotes = [quote('SD-018', '"Access denied"'), quote('SD-018', 'You do not have permission to open this page.')];
    const permission = text('You do not have permission to open this page.', 'worker2');
    const denials = [step('goto', '/worker/jobs/{{saved:number}}', null, null, 'worker2'), permission, text('Access denied', 'worker2')];
    expect(keptOf(scenario([...signIn('worker2'), ...denials], quotes))).not.toHaveProperty('adjustments');
    const waits = [denials[0], permission, { ...permission, wait: true }, denials[2]];
    expect(keptOf(scenario([...signIn('worker2'), ...waits], quotes)).adjustments).toEqual([expect.stringMatching(/^step 17: text "Access denied" checked as heading "Access denied"/)]);
    expect(keptOf(scenario([text('requests')], [quote('SD-008', '"My requests"')]))).not.toHaveProperty('adjustments');
    expect(keptOf(scenario([text('Request {{saved:number}}')], [quote('SD-010', 'the heading "Request <number>"')]))).not.toHaveProperty('adjustments');
  });

  const inItem = (containing: string) => ({ within: { role: 'listitem', containing } });
  const idleItem = text('Submitted', 'customer1', inItem('{{saved:number}}'));
  it('S8 removes a list-item scope whose saved value the text does not hold', () => {
    expect(stepsAfter(scenario([idleItem], [quote('SD-011', '"Submitted"')]))).toEqual({ steps: [SAVE, SHOWN, text('Submitted')],
      adjustments: ['step 10: list item containing "{{saved:number}}" removed, because the text doesn\'t hold that value'] });
  });

  it('S8 lets an order check whose items do not hold the saved value look in any list item', () => {
    const order = (items: string[], containing: string) => step('expect', null, 'order', null, 'customer1', { ...inItem(containing), items });
    const quotes = [quote('SD-011', '"customer1" and "Submitted"')];
    expect(stepsAfter(scenario([order(['customer1', 'Submitted'], '{{saved:number}}')], quotes))).toEqual({ steps: [SAVE, SHOWN, order(['customer1', 'Submitted'], '')],
      adjustments: ['step 10: list item containing "{{saved:number}}" became any list item, because no item holds that value'] });
    expect(keptOf(scenario([order(['Request {{saved:number}}', 'Submitted'], '{{saved:number}}')], quotes))).not.toHaveProperty('adjustments');
  });

  const SUBMITTED = quote('SD-011', '"Submitted"');
  it.each<[string, Loose[], Loose[]]>([
    ['a row', [{ ...idleItem, within: { role: 'row', containing: '{{saved:number}}' } }], [SUBMITTED]],
    ['a hidden check', [step('expect', null, 'hidden', null, 'customer1', inItem('{{saved:number}}'))], []],
    ['a count check', [step('expect', '1', 'count', null, 'customer1', inItem('{{saved:number}}'))], []],
    ['a text that holds the value', [{ ...SHOWN, ...inItem('{{saved:number}}') }], []],
    ["a scope before the same actor's goto to an address with the value", [idleItem, step('goto', '/customer/requests/{{saved:number}}')], [SUBMITTED]],
    ["a scope before the same actor's url check with the value", [idleItem, step('expect', '/customer/requests/{{saved:number}}', 'url')], [SUBMITTED, quote('SD-008', '`/customer/requests/<number>`')]],
  ])('S8 leaves %s alone', (_name, steps, quotes) => {
    expect(keptOf(scenario(steps, quotes))).not.toHaveProperty('adjustments');
  });

  const rowOf = (containing: string) => ({ within: { role: 'row', containing } });
  const ROW = rowOf('{{saved:number}}');
  const numberCell = text('{{saved:number}}', 'customer1', ROW);
  const cell = text('Submitted');
  const cells = [SUBMITTED, SIGNED_IN_QUOTE];
  it("S9 checks a row's cell inside the row of the check before it, over the same actor's unscoped checks", () => {
    const { steps, adjustments } = stepsAfter(scenario([numberCell, CUSTOMER, cell], cells));
    expect(steps.slice(2)).toEqual([numberCell, { ...CUSTOMER, ...ROW }, { ...cell, ...ROW }]);
    expect(adjustments).toEqual(['Signed in as customer1', 'Submitted'].map((words, i) => `step ${11 + i}: text "${words}" checked inside the row containing "{{saved:number}}", like step 10`));
  });

  const marked = text('Request {{saved:number}} has been');
  it.each<[string, Loose[]]>([
    ['after a navigation', [numberCell, step('goto', '/customer/requests'), cell]],
    ['after a click', [numberCell, step('click', null, null, ['link', 'New request']), cell]],
    ["after another actor's step", [numberCell, step('goto', '/login', null, null, 'admin1'), cell]],
    ['after a row that holds more than the marker', [text('Request', 'customer1', rowOf('Request {{saved:number}}')), cell]],
    ['on a value with a marker', [numberCell, marked, text('Fix kitchen tap {{run}}')]],
  ])('S9 does not act %s', (_name, steps) => {
    const quotes = steps.includes(cell) ? [SUBMITTED] : [quote('SD-011', '"Fix kitchen tap"')];
    const kept = keptOf(scenario(steps, quotes));
    expect(kept).not.toHaveProperty('adjustments');
    expect(asModel(kept).steps.slice(9)).toEqual(steps);
  });

  it('S9 does not act after a list-item scope, also not one that S8 removes', () => {
    const items = [{ ...SHOWN, ...inItem('{{saved:number}}') }, cell];
    expect(keptOf(scenario([numberCell, ...items], [SUBMITTED]))).not.toHaveProperty('adjustments');
    const { steps, adjustments } = stepsAfter(scenario([numberCell, idleItem, cell], [SUBMITTED]));
    expect(steps.slice(2)).toEqual([numberCell, cell, cell]);
    expect(adjustments).toEqual([expect.stringMatching(/^step 11: list item containing .* removed/)]);
  });

  it('adds the shortest case of a listed criterion as the quote, whatever the order of the IDs', () => {
    for (const ids of [['SD-002', 'SD-011'], ['SD-011', 'SD-002']]) {
      // J02's text does not name the heading; SD-002 and SD-011 do.
      const s = scenario([text('All requests')], [quote('SD-002', 'the heading "My requests"')], { requirementIds: ['SD-009', ...ids] });
      s.steps.push(visible('heading', 'My requests'));
      const { expectedResults } = scenarioOf(checkJ02(s));
      const supplied = expectedResults.filter((e: Loose) => e.quote.includes('All requests'));
      expect(supplied).toEqual([quote('SD-011', REGISTRY['SD-011'].expectedResult.replaceAll('`', ''))]);
    }
  });

  it('refuses a scenario that saves a value and types no run marker, and one that saves nothing is free of the rule', () => {
    const unmarked = scenario();
    unmarked.steps[5].value = 'Fix kitchen tap';
    expect(reasonsOf(unmarked)).toEqual([NO_RUN]);
    expect(reasonsOf(scenario())).toEqual([]);
    const reads = scenario([], [], { sent: [CUSTOMER], requirementIds: ['SD-003'], expectedResults: [SIGNED_IN_QUOTE] });
    reads.steps = reads.steps.filter((s: Loose) => s.target?.name !== 'Title');
    expect(reasonsOf(reads)).toEqual([]);
  });

  it('supplies no criterion quote, scopes no cell and asks for no run marker in a plan without a journey', () => {
    const plain = (...args: Parameters<typeof scenario>) => { const s = scenario(args[0], args[1], { journeyPath: null }); s.steps[5].value = 'Fix kitchen tap'; return s; };
    const s = plain([numberCell, cell], [SUBMITTED]);
    const kept = keptOf(s, { plain: true });
    expect(kept).not.toHaveProperty('adjustments');
    expect(asModel({ ...kept, journey: {} }).steps).toEqual(s.steps);
    expect(kept.expectedResults).toEqual(s.expectedResults);
    expect(reasonsOf(plain([text('Enter a title.')]), { plain: true })).toEqual(['step 10: expected "Enter a title." is not in an expected-result quote']);
  });

  it("counts a heading of another actor's record as seen in a plan without a journey, and no other element", () => {
    const s = scenario([visible('heading', 'All requests'), step('click', null, null, ['button', 'Approve'])], [quote('SD-011', '"All requests"')], { journeyPath: null });
    const [heading, button] = keptOf(s, { plain: true }).steps.slice(9);
    expect(heading.locatorSource).toMatch(/^(summary|evidence)$/);
    expect(button.locatorSource).toBe('needs-observation');
  });

  it('S6 rejects any other step whose locator its actor never saw, by its own number after S1 removed a step', () => {
    const unseen = (n: number, words: string) => `step ${n}: actor customer1 never saw ${words}`;
    const s = scenario([
      visible('option', 'worker1'), step('click', null, null, ['button', 'Approve']), step('fill', '10:00', null, ['textbox', 'Booking time']), step('select', 'worker1', null, ['combobox', 'Worker']),
      step('expect', null, 'disabled', ['button', 'Approve']), step('expect', null, 'hidden', ['button', 'Notifications']),
    ], [quote('SD-012', '"Approve"'), quote('SD-021', '"Notifications"')]);
    expect(reasonsOf(s)).toEqual([
      unseen(11, 'button "Approve"; use a locator this actor saw'), unseen(12, 'textbox "Booking time"; use a locator this actor saw'), unseen(13, 'combobox "Worker"; use a locator this actor saw'),
      unseen(14, 'button "Approve"; use a locator this actor saw, or check its text'), unseen(15, 'button "Notifications"; use a locator this actor saw, or check its text'),
    ]);
  });

  it('stores no adjustments when nothing changed', () => {
    expect(keptOf(scenario([CUSTOMER], [quote('SD-003', SIGNED_IN)]))).not.toHaveProperty('adjustments');
  });

  it('changes nothing in a plan without a journey', () => {
    const s = scenario([visible('option', 'worker1'), step('click', null, null, ['button', 'Approve'])], [quote('SD-013', '"worker1"')], { journeyPath: null });
    const kept = keptOf(s, { plain: true });
    expect(kept).not.toHaveProperty('adjustments');
    expect(asModel({ ...kept, journey: {} }).steps).toEqual(s.steps);
    const other = keptOf(scenario([visible('heading', 'All requests'), text('All requests'), { ...text('Submitted'), within: { role: 'listitem', containing: '{{saved:number}}' } }], [quote('SD-011', '"All requests"'), quote('SD-011', '"Submitted"')], { journeyPath: null }), { plain: true });
    expect(other).not.toHaveProperty('adjustments');
    expect(other.steps.slice(9)).toMatchObject([{ assertion: 'visible', locatorSource: 'summary' }, { assertion: 'text', target: null }, { within: { containing: '{{saved:number}}' } }]);
    const slips = scenario([...signIn('worker2'), opens, visible('heading', 'Job {{saved:number}}', 'worker2'), denied], [quote('SD-018', SIGNED_IN), quote('SD-011', 'All requests')], { journeyPath: null });
    expect(reasonsOf(slips, { plain: true })).toEqual(expect.arrayContaining([
      `expected result "${SIGNED_IN}" is not quoted from SD-018`, 'step 14: {{saved:number}} is used in an address before actor worker2 has seen it', 'step 15: a target cannot hold a marker', 'expected result "All requests" has no expect step',
    ]));
  });
});

describe('the commands', { timeout: 60_000 }, () => {
  const TURNS: Record<string, Array<[number, number, number]>> = {
    customer1: [[1, 1, 4], [5, 20, 23]], admin1: [[2, 5, 8], [4, 15, 19]], worker1: [[3, 9, 14]], worker2: [[6, 24, 27]], auditor1: [[7, 28, 30]],
  };
  let workspace: string;
  let configPath: string;
  let requests: string[][];
  const planDir = () => join(workspace, 'specs', 'candidates');
  const writeBudget = (maxTotalRequests: number) => writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests, maxInputTokensPerRequest: 200_000, maxOutputTokensPerRequest: 4_000, maxCumulativeInputTokens: 500_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));

  beforeEach(() => {
    workspace = join(root, 'project');
    configPath = join(workspace, 'project.config.json');
    for (const dir of ['project/requirements', 'project/specs/candidates', 'project/tests/approved', 'config']) mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(configPath, JSON.stringify({ ...CONFIG, signInPages: ['/login'] }));
    for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(workspace, 'requirements', file));
    copyFileSync(join(FIXTURES, 'journey-exploration', 'journeys.json'), join(workspace, 'requirements', 'journeys.json'));
    copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    writeBudget(5);
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-p16\n');
    for (const [actor, own] of Object.entries(TURNS)) {
      const dir = join(workspace, 'observations', `exp-${actor}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'ev-001.txt'), ['textbox "Username"', 'textbox "Password"', 'button "Sign in"', 'link "New request"', 'textbox "Title"', 'button "Submit request"'].map((e) => `- ${e}`).join('\n'));
      const turns = own.map(([turn, from, to]) => ({ turn, steps: Array.from({ length: to - from + 1 }, (_, i) => from + i), stopReason: 'completed' }));
      writeFileSync(join(dir, 'observations.json'), JSON.stringify({
        schemaVersion: 3, explorationId: `exp-${actor}`, actor, startUrl: 'http://localhost:4320', pagesVisited: [], summary: null, stopReason: 'completed',
        journey: { runId: 'jrn-1', key: KEY, journeyId: 'J01', contentVersion: 1, turns }, evidence: [{ id: 'ev-001', toolName: 'browser_snapshot', file: 'ev-001.txt' }],
      }));
    }
  });

  it('generates every kept answer of the live run', () => {
    const config = loadPhase2ProjectConfig(configPath);
    const ctx: GenerateContext = { config, requirements: REGISTRY, sections: SECTIONS, journeys: { [KEY]: J01 }, credentialValues: new Map() };
    const { tries: _t, repair: _r, ...plan } = LIVE_PLANS['7fc0aa'];
    const scenarios = RECORDED.map(([from, , model], i) => ({ scenarioId: `SCN-01${String(i).padStart(2, '0')}`, ...keptOf(withRun(model), { from }) }) as TestScenario);
    for (const s of scenarios) {
      const rendered = renderScenario(s, plan as ScenarioSet, ctx);
      expect(rendered).toHaveProperty('code');
      expect(forbiddenCode((rendered as { code: string }).code)).toEqual([]);
    }
    // The command adds the remaining code checks and tsc.
    writeFileSync(join(planDir(), `${plan.planId}.json`), JSON.stringify({ ...plan, scenarios }));
    expect(executeGenerateCommand({ configPath, planId: plan.planId, replace: false, rootDir: root }), logs).toBe(0);
    expect(logs).toContain(`Candidates: ${RECORDED.length} written, 0 skipped`);
  });

  /** customer1 sends a request; each of the `wrong` typed values, which are in no requirement text, is one reason. */
  const request = (wrong: number, title = 'Main', changes: Loose = {}) => scenario(Array.from({ length: wrong }, (_, i) => step('fill', `Buy gate ${i}`, null, ['textbox', 'Title'])), [], { title, ...changes });
  const badValues = (wrong: number) => Array.from({ length: wrong }, (_, i) => `step ${10 + i}: value "Buy gate ${i}" is not in the text of SD-009 or the journey`);
  /** Plan J01; request n gets answer n, and an Error is thrown. */
  async function plan(answers: Array<Loose[] | Error>, options: Loose = { journeyId: 'J01' }): Promise<Loose> {
    requests = [];
    const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
      const { input } = JSON.parse(JSON.stringify(body)) as { input: Array<{ content: Array<{ text: string }> | string }> };
      requests.push(input.map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join(''))));
      const next = answers[requests.length - 1];
      if (!next) throw new Error('no more answers');
      if (next instanceof Error) throw next;
      const answer = JSON.stringify({ scenarios: next, conflicts: [], questions: [] });
      return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: answer, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
    } } }));
    await executePlanCommand({ configPath, rootDir: root, adapter, explorationIds: Object.keys(TURNS).map((a) => `exp-${a}`), ...options });
    expect(requests.length, logs).toBeLessThanOrEqual(answers.length);
    return JSON.parse(readFileSync(join(planDir(), readdirSync(planDir())[0]), 'utf-8'));
  }

  it('repairs a journey plan until its scenario is kept in the third repair round', async () => {
    const set = await plan([3, 2, 1, 0].map((wrong) => [request(wrong)]));
    expect(set.scenarios).toHaveLength(1);
    expect(set).toMatchObject({ rejected: [], limits: { maxAiRequests: 4 }, usage: { aiRequests: 4 }, stopReason: 'completed' });
    expect(set.repair).toEqual({ status: 'done', detail: null, sent: 3, kept: 1, rounds: 3 });
    expect(set.tries.map((t: Loose) => [t.round, t.reasons])).toEqual([[1, badValues(3)], [2, badValues(2)], [3, badValues(1)]]);
    expect(logs).toContain('  Repair:       sent 3 rejected scenario(s) back in 3 rounds; kept 1\n');
    // Each request holds the first message, the last answer only, and the reasons still left.
    expect(requests[3]).toHaveLength(3);
    expect(requests[3][0]).toBe(requests[0][0]);
    expect(JSON.parse(requests[3][1]).scenarios).toEqual([request(1)]);
    expect(requests[3][2].split('\n').slice(1)).toEqual([`- Main: ${badValues(1)[0]}`]);
  });

  it('sends only the scenarios that are still rejected', async () => {
    const b = (wrong: number) => request(wrong, 'B', { journeyPath: 'J01-B' });
    const set = await plan([[request(1), b(2)], [request(0), b(2)], [b(0)]], { journeyId: 'J01', pathIds: ['J01-B'] });
    expect(requests[2][2].split('\n').slice(1)).toEqual([`- B: ${badValues(2).join('; ')}`]);
    expect(set).toMatchObject({ rejected: [], repair: { status: 'done', sent: 3, kept: 2, rounds: 2 } });
  });

  it.each<[string, Loose[]]>([['the same answer', [request(2)]], ['as many reasons', [request(2, 'Main', { priority: 'low' })]]])('stops when a round brings %s', async (_name, second) => {
    const set = await plan([[request(2)], second]);
    expect(requests).toHaveLength(2);
    expect(set.repair).toEqual({ status: 'done', detail: null, sent: 1, kept: 0 });
    expect(logs).toContain('  Repair:       sent 1 rejected scenario(s) back; kept 0\n');
  });

  it('stops after three repair rounds', async () => {
    const set = await plan([5, 4, 3, 2].map((wrong) => [request(wrong)]));
    expect(set).toMatchObject({ rejected: [{ title: 'Main', reasons: badValues(2) }], repair: { sent: 3, kept: 0, rounds: 3 }, usage: { aiRequests: 4 } });
    expect(set.tries.at(-1).round).toBe(4);
  });

  it.each<[string, number, Error | undefined, RegExp]>([
    ['the budget refuses it', 3, undefined, /^QUOTA_EXCEEDED: /], ['its request fails', 5, new Error('boom'), /^[A-Z_]+: /],
  ])('keeps the rounds that ran when %s later', async (_name, budget, fourth, detail) => {
    writeBudget(budget);
    const set = await plan([[request(3)], [request(2)], [request(1)], ...(fourth ? [fourth] : [])]);
    expect(set.repair).toEqual({ status: 'done', detail: expect.stringMatching(detail), sent: 2, kept: 0, rounds: 2 });
    expect(set).toMatchObject({ stopReason: 'completed', rejected: [{ reasons: badValues(1) }] });
  });

  it('makes one repair request in a plan without a journey', async () => {
    const plain = (wrong: number) => [request(wrong, 'Main', { journeyPath: null })];
    const set = await plan([plain(3), plain(2)], { requirementIds: ['SD-009'] });
    expect(requests).toHaveLength(2);
    expect(set).toMatchObject({ limits: { maxAiRequests: 2 }, repair: { status: 'done', detail: null, sent: 1, kept: 0 } });
    expect(set.repair).not.toHaveProperty('rounds');
  });

  it("prints and stores the adjustments after the quotes added, and keeps the model's own version in tries", async () => {
    const slip = (wrong: number) => {
      const s = request(wrong);
      s.steps.push(visible('option', 'worker1'), CUSTOMER);
      s.requirementIds.push('SD-003');
      s.expectedResults.push(quote('SD-003', '"Sign out"'));
      return s;
    };
    const set = await plan([[slip(1)], [slip(0)]]);
    expect(set.tries).toEqual([{ round: 1, title: 'Main', reasons: [badValues(1)[0].replace('SD-009', 'SD-009, SD-003')], scenario: slip(1) }]);
    const adjustments = ['quote ""Sign out"" of SD-003 dropped: no step checks it', 'step 10 removed: the option "worker1" can\'t be checked as visible'];
    expect(set.scenarios[0].adjustments).toEqual(adjustments);
    expect(logs).toContain(`      quotes added from step 2\n${adjustments.map((line) => `      ${line}\n`).join('')}  Repair:`);
  });

  it('finds a plan by its ID with or without plan- and .json, in generate and validate', async () => {
    const { planId } = await plan([[request(0)]]);
    const short = planId.slice('plan-'.length);
    const folders = loadPhase2ProjectConfig(configPath);
    for (const given of [planId, `${planId}.json`, short, `${short}.json`]) expect(loadPlan(folders, given).set.planId).toBe(planId);
    expect(executeGenerateCommand({ configPath, planId: short, replace: false, rootDir: root }), logs).toBe(0);
    logs = '';
    await executeValidateCommand({ configPath, planId: `${short}.json`, scenarioIds: ['SCN-0099'], rootDir: root });
    expect(logs).toContain(`not in plan ${planId}: SCN-0099`);
    for (const given of ['20261226T000000Z-ffffff', `../candidates/${planId}`, `..\\${planId}.json`]) expect(() => loadPlan(folders, given)).toThrow(`no plan file "${given}" in ${planDir()}`);
  });
});
