/**
 * Unit tests for a second saved value (`saveAs`) and an actor's second page (`page`) (Phase 10 task T3, DEC-052 decision 5).
 *
 * The frozen Service Desk requirements, screen sections, config and J01. The rules, the trace, the repairs and the generator are
 * called directly; one test runs generate and approve in os.tmpdir(). No live AI. The real browser proof is
 * tests/integration/pipeline/second-values-and-pages.test.ts.
 */

import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { canonical } from '../../../src/planning/canonical.js';
import { renderScenario } from '../../../src/planning/generator.js';
import { checkScenario, type LoadedObservation } from '../../../src/planning/planner.js';
import { SCENARIO_PLAN_SCHEMA, SCENARIO_SET, type PlannedScenario, type ScenarioSet, type TestScenario } from '../../../src/planning/scenario.js';
import { traceScenario } from '../../../src/planning/trace.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';

type Loose = Record<string, any>;
const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const json = (...path: string[]): Loose => JSON.parse(readFileSync(join(FIXTURES, ...path), 'utf-8'));
const CONFIG = json('service-desk-v1', 'project.config.json');
const REGISTRY = json('journey-planning', 'registry.json').requirements;
const SECTIONS = json('journey-planning', 'sections.json').sections;
const J01 = json('journey-exploration', 'journeys.json').journeys['service-desk-journeys#J01'];
const PLAN = json('service-desk-multi-actor', 'plan.json');

/** One record of no actor that shows every element these scenarios use. */
const OBSERVED = [{
  record: { explorationId: 'exp-1', summary: null },
  evidence: new Map([['ev-001', ['textbox "Username"', 'textbox "Password"', 'button "Sign in"', 'textbox "Title"', 'button "Submit request"', 'heading "My requests"'].map((e) => `- ${e}`).join('\n')]]),
}] as unknown as LoadedObservation[];

const step = (action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null, more: Loose = {}): Loose =>
  ({ actor: 'customer1', action, target: target && { role: target[0], name: target[1] }, value, assertion, within: null, items: null, wait: null, saveAs: null, page: null, ...more });
const text = (value: string, more?: Loose) => step('expect', value, 'text', null, more);
const signIn = (more: Loose = {}) => {
  const actor = more.actor ?? 'customer1';
  return [
    step('goto', '/login', null, null, more), step('fill', `{{credential:${actor}.username}}`, null, ['textbox', 'Username'], more),
    step('fill', `{{credential:${actor}.password}}`, null, ['textbox', 'Password'], more), step('click', null, null, ['button', 'Sign in'], more),
  ];
};
const submit = [step('goto', '/customer/requests/new'), step('fill', 'Fix kitchen tap {{run}}', null, ['textbox', 'Title']), step('click', null, null, ['button', 'Submit request'])];
const TEMPLATE = 'Request <number> has been submitted.';
const SAVE = step('save', TEMPLATE);
const SAVE_2 = step('save', TEMPLATE, null, null, { saveAs: 'number2' });
const SHOWN = text('Request {{saved:number}} has been submitted.');
const SHOWN_2 = text('Request {{saved:number2}} has been submitted.');
const DENIED = text('You do not have permission to open this page.');
/** customer1 signs in and submits a request (steps 1 to 7); then `more` from step 8. */
const scenario = (more: Loose[], changes: Loose = {}): Loose => ({
  title: 'A request', requirementIds: ['SD-009'], categories: ['end-to-end'], priority: 'high', risk: 'low', role: null, actors: [...new Set(['customer1', ...more.map((s) => s.actor)])], journeyPath: null,
  preconditions: [], testData: [], steps: [...signIn(), ...submit, ...more], expectedResults: [], questions: [], ...changes,
});
/** The scenario without actors that uses one actor-only field. */
const withoutActors = (more: Loose) => {
  const s = scenario([{ ...step('expect', 'Submitted', 'text'), ...more }], { actors: null });
  return { ...s, steps: s.steps.map((x: Loose) => ({ ...x, actor: null })) };
};

type Checked = { reasons?: string[]; scenario?: Loose };
const check = (s: Loose, inJourney = false): Checked => checkScenario(
  (inJourney ? { ...s, journeyPath: 'main' } : s) as PlannedScenario, new Map(Object.entries(REGISTRY)) as never, OBSERVED, CONFIG.actors, SECTIONS,
  inJourney ? { journey: J01, pathIds: [] } as never : undefined, []) as Checked;
const reasonsOf = (s: Loose, inJourney?: boolean): string[] => check(s, inJourney).reasons ?? [];
const keptOf = (s: Loose, inJourney?: boolean): Loose => {
  const { reasons, scenario: kept } = check(s, inJourney);
  expect(reasons ?? []).toEqual([]);
  return kept!;
};

let root: string;
let configPath: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-t3-'));
  for (const dir of ['requirements', 'specs/candidates', 'tests/approved']) mkdirSync(join(root, dir), { recursive: true });
  configPath = join(root, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({ ...CONFIG, signInPages: ['/login'] }));
  for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(root, 'requirements', file));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

const asStored = (s: Loose, scenarioId = 'SCN-0001'): TestScenario => ({ scenarioId, ...keptOf(s) }) as unknown as TestScenario;
function codeOf(s: Loose): string {
  const ctx = { config: loadPhase2ProjectConfig(configPath), requirements: REGISTRY, sections: SECTIONS, credentialValues: new Map<string, string>() };
  const rendered = renderScenario(asStored(s), PLAN as ScenarioSet, ctx);
  if (!('code' in rendered)) throw new Error(rendered.reasons.join('; '));
  return rendered.code;
}

describe('saveAs', () => {
  it('is stored only when set, and a step without the key counts as null', () => {
    const { steps } = keptOf(scenario([SAVE, SHOWN, SAVE_2, SHOWN_2]));
    expect(steps.map((s: Loose) => s.saveAs)).toEqual([...Array(9).fill(undefined), 'number2', undefined]);
    expect(steps.filter((s: Loose) => 'saveAs' in s || 'page' in s)).toHaveLength(1);
    const older = scenario([SAVE, SHOWN]);
    older.steps = older.steps.map(({ saveAs: _s, page: _p, ...rest }: Loose) => rest);
    expect(keptOf(older)).toEqual(keptOf(scenario([SAVE, SHOWN])));
  });

  it('is required, as null or set, in an AI answer, and an older plan still parses', () => {
    const answer = (s: Loose) => SCENARIO_PLAN_SCHEMA.validate({ scenarios: [s], conflicts: [], questions: [] }).success;
    expect(answer(scenario([SAVE_2]))).toBe(true);
    const { saveAs: _s, ...older } = SAVE;
    expect(answer(scenario([older]))).toBe(false);
    expect(SCENARIO_SET.parse(PLAN)).toEqual(PLAN);
  });

  it.each<[string, Loose, string]>([
    ['on a check', scenario([SAVE, { ...SHOWN, saveAs: 'x' }]), 'step 9: saveAs is allowed only on save'],
    ['without actors', withoutActors({ saveAs: 'x' }), 'step 8: uses saveAs, but the scenario has no actors'],
    ...['2nd', 'a b', 'number2\n', ''].map((saveAs): [string, Loose, string] => [`named ${JSON.stringify(saveAs)}`, scenario([SAVE, SHOWN, { ...SAVE, saveAs }]), `step 10: saveAs "${saveAs}" is not a valid name`]),
    ['missing on a second save of one slot', scenario([SAVE, SHOWN, SAVE]), 'step 10: the name number is already saved'],
    ['with a name that is already saved', scenario([SAVE_2, SHOWN_2, SAVE_2]), 'step 10: the name number2 is already saved'],
    ["with the first save's slot name", scenario([SAVE, SHOWN, { ...SAVE, saveAs: 'number' }]), 'step 10: the name number is already saved'],
    ['used before its save', scenario([SAVE, SHOWN_2, SAVE_2]), 'step 9: {{saved:number2}} is used before a step saves number2'],
    ['whose slot name nothing saves', scenario([SAVE_2, SHOWN]), 'step 9: {{saved:number}} is used before a step saves number'],
  ])('is refused %s', (_name, s, reason) => {
    expect(reasonsOf(s)).toContain(reason);
  });

  it('is accepted with a new name on a second save of one slot', () => {
    expect(reasonsOf(scenario([SAVE, SHOWN, { ...SAVE, saveAs: 'number3' }]))).toEqual([]);
  });

  it('writes a saved name as the slot its template reads', () => {
    const slots = new Map([['number2', 'number']]);
    expect(canonical('Request {{saved:number2}} of {{saved:other}} and {number2}', slots)).toBe('Request <number> of <other> and <number2>');
    expect(canonical('Request {{saved:number2}}')).toBe('Request <number2>');
  });

  it('is credited exactly like the slot, in a text and in a scope, also when no save keeps the slot name', () => {
    const steps = (saves: Loose[], name: string) => [...signIn(), ...submit, ...saves, text(`Request {{saved:${name}}} has been submitted.`),
      step('expect', null, 'hidden', null, { within: { role: 'listitem', containing: `Your request {{saved:${name}}} has been approved.` } })];
    const traced = (saves: Loose[], name: string) => {
      const s = { ...scenario([]), requirementIds: ['SD-009', 'SD-022'], steps: steps(saves, name) };
      const t = traceScenario(s as unknown as PlannedScenario, { lookup: (id) => REGISTRY[id], sections: SECTIONS, actors: CONFIG.actors }, { remove: false });
      return t.steps.slice(-2).map(({ credits, refusals }) => ({ credits, refusals }));
    };
    const one = traced([SAVE], 'number');
    expect(one[0]).toMatchObject({ credits: [{ id: 'SD-009' }], refusals: [] });
    expect(one[1].credits.map((c) => c.id)).toContain('SD-022');
    expect(traced([SAVE, SAVE_2], 'number2')).toEqual(one);
    expect(traced([SAVE_2], 'number2')).toEqual(one);
  });

  it('is the map key and the step title of the generated save, which is unchanged without it', () => {
    const code = codeOf(scenario([SAVE, SHOWN, SAVE_2, SHOWN_2]));
    for (const [name, n] of [['number', 8], ['number2', 10]]) {
      expect(code).toContain(`await test.step('[${n}] customer1: save ${name} from "${TEMPLATE}"', async () => {`);
      expect(code).toContain(`saved.set('${name}', await readValue(page, '${name}', new RegExp('^Request\\\\s+(.+?)\\\\s+has\\\\s+been\\\\s+submitted\\\\.$')));`);
    }
    expect(code).toContain("escapeText(savedValue('number2'))");
  });

  it('lets the save repair move the save of the name that is used too early', () => {
    const { steps, adjustments } = keptOf(scenario([SHOWN_2, SAVE, SAVE_2, SHOWN]), true);
    expect(steps.slice(7).map((s: Loose) => s.saveAs ?? s.value)).toEqual(['number2', SHOWN_2.value, TEMPLATE, SHOWN.value]);
    expect(adjustments).toEqual(['step 10 moved before step 8, which uses the value it saves']);
  });
});

describe('page', () => {
  const tab = { page: 'tab' };
  const session = { page: 'session' };
  const heading = step('expect', null, 'visible', ['heading', 'My requests']);
  const LIST = step('goto', '/customer/requests');
  /** Both second pages: a tab of customer1 that shares the sign-in, and a session that signs in again. */
  const both = () => scenario([SAVE, SHOWN, { ...LIST, ...tab }, text('Submitted', { ...tab, within: { role: 'row', containing: '{{saved:number}}' } }), ...signIn(session), text('Submitted', { ...session, within: { role: 'row', containing: '{{saved:number}}' } })]);

  it('is stored only when set', () => {
    expect(keptOf(both()).steps.map((s: Loose) => s.page)).toEqual([...Array(9).fill(undefined), 'tab', 'tab', ...Array(5).fill('session')]);
    expect(keptOf(scenario([SAVE, SHOWN])).steps.some((s: Loose) => 'page' in s)).toBe(false);
  });

  it('is refused without actors', () => {
    expect(reasonsOf(withoutActors(tab))).toContain('step 8: uses page, but the scenario has no actors');
  });

  it.each(['tab', 'session'])('needs a goto as the first step on a %s, and keeps the message for the own page', (page) => {
    expect(reasonsOf(scenario([SAVE, SHOWN, text('Submitted', { page })]))).toEqual([`step 10: the first step of actor customer1 on its ${page} page must be a goto, because a new page starts empty`]);
    expect(reasonsOf(scenario([SAVE, SHOWN, text('Submitted', { actor: 'admin1' })]))).toEqual(['step 10: the first step of actor admin1 must be a goto, because a new browser context starts on an empty page']);
  });

  it('opens an unseen address only when the denied text is checked next on the same page', () => {
    const opens = step('goto', '/customer/requests/{{saved:number}}', null, null, { actor: 'customer2' });
    const denied = (goto: Loose, next: Loose) => reasonsOf(scenario([SAVE, SHOWN, ...signIn({ actor: 'customer2' }), step('goto', '/login', null, null, { actor: 'customer2', ...tab }), { ...opens, ...goto }, { ...DENIED, actor: 'customer2', ...next }], { requirementIds: ['SD-009', 'SD-010'] }));
    expect(denied(tab, tab)).toEqual([]);
    expect(denied({}, {})).toEqual([]);
    for (const [goto, next] of [[tab, {}], [{}, tab]]) expect(denied(goto, next)).toEqual(['step 15: {{saved:number}} is used in an address before actor customer2 has seen it']);
  });

  it('lets one page open what the actor has seen on another', () => {
    expect(reasonsOf(scenario([SAVE, SHOWN, step('goto', '/customer/requests/{{saved:number}}', null, null, tab), text('Submitted', tab)]))).toEqual([]);
  });

  it('gives each page its own address in the trace (D6)', () => {
    const at = (id: string, address: string) => ({ ...REGISTRY['SD-009'], requirementId: id, expectedResult: `The page \`${address}\` shows "Ready to go now".` });
    const registry: Loose = { 'SD-901': at('SD-901', '/one'), 'SD-902': at('SD-902', '/two') };
    const ready = 'Ready to go now';
    const s = { ...scenario([]), requirementIds: ['SD-901', 'SD-902'], steps: [step('goto', '/one'), step('goto', '/two', null, null, tab), text(ready, tab), text(ready)] };
    const { steps } = traceScenario(s as unknown as PlannedScenario, { lookup: (id) => registry[id], actors: CONFIG.actors }, { remove: false });
    expect(steps.map((x) => x.credits)).toEqual([[], [], [{ id: 'SD-902', rule: 'R2' }], [{ id: 'SD-901', rule: 'R2' }]]);
  });

  it('keeps the repairs on one page: no save moves over a step of another page', () => {
    const moved = (between: Loose) => check(scenario([step('goto', '/customer/requests', null, null, tab), SHOWN, between, SAVE], { requirementIds: ['SD-009', 'SD-008'] }), true);
    expect(moved(heading).scenario?.adjustments).toContain('step 11 moved before step 9, which uses the value it saves');
    expect(moved({ ...heading, ...tab }).reasons).toEqual(['step 9: {{saved:number}} is used before a step saves number']);
  });

  it('keeps the repairs on one page: no text is read as a cell of a row on another page', () => {
    const row = text('{{saved:number}}', { within: { role: 'row', containing: '{{saved:number}}' } });
    const s = (page: Loose) => scenario([SAVE, SHOWN, { ...LIST, ...tab }, row, text('Submitted', page)]);
    const checkedIn = (page: Loose) => { const result = check(s(page), true); return { reasons: result.reasons, within: result.scenario?.steps.at(-1).within }; };
    expect(checkedIn({})).toEqual({ reasons: undefined, within: { role: 'row', containing: '{{saved:number}}' } });
    expect(checkedIn(tab)).toEqual({ reasons: undefined, within: undefined });
  });

  describe('the denied-text repair', () => {
    const w2 = (more: Loose = {}) => ({ actor: 'worker2', ...more });
    const opens = step('goto', '/worker/jobs/{{saved:number}}', null, null, w2());
    const mine = step('expect', null, 'visible', ['heading', 'My requests'], w2());
    const run = (between: Loose, deniedOn: Loose) => check(scenario([SAVE, SHOWN, ...signIn(w2()), step('goto', '/login', null, null, w2(tab)), opens, between, { ...DENIED, ...w2(deniedOn) }], { requirementIds: ['SD-009', 'SD-018', 'SD-008'] }), true);
    const REFUSAL = 'step 15: {{saved:number}} is used in an address before actor worker2 has seen it; check the denied text directly after the goto, or check a text that holds the value first';

    it('moves the denied text directly after its goto on the same page', () => {
      const checked = run(mine, {});
      expect(checked.reasons).toBeUndefined();
      expect(checked.scenario?.adjustments).toContain('step 17 moved directly after step 15, whose address it checks as denied');
    });

    it('does not move it over a check on the tab, and the refusal stays', () => {
      expect(run({ ...mine, ...tab }, {}).reasons).toEqual([REFUSAL]);
    });

    it('does not move a denied text that is checked on the tab, and the refusal stays', () => {
      expect(run(mine, tab).reasons).toEqual([REFUSAL]);
    });
  });

  it('is generated as a second page of the same context or a second guarded context, and named in the titles', () => {
    const code = codeOf(both());
    expect(code).toContain("const pageOf = async (actor: string, which: '' | 'tab' | 'session'): Promise<Page> => {");
    expect(code).toContain("const context = await contextOf(which === 'session' ? key : actor);");
    // The only place that opens a context also guards it and hands it to the finally block.
    expect(code.match(/browser\.newContext\(\)/g)).toHaveLength(1);
    expect(code).toMatch(/const context = await browser\.newContext\(\);\n    contexts\.set\(key, context\);\n    await guard\(context\);/);
    expect(code).toContain('await Promise.allSettled([...contexts.values()].map((context) => context.close()));');
    for (const [title, page] of [['[1] customer1: goto /login', ''], ['[10] customer1 (tab): goto /customer/requests', 'tab'], ['[12] customer1 (session): goto /login', 'session']]) {
      expect(code).toContain(`await test.step('${title}', async () => {\n      const page = await pageOf('customer1', '${page}');`);
    }
  });

  it('counts each session, and no tab, as one more actor in the timeout', () => {
    const admin = signIn({ actor: 'admin1' });
    const timeout = (more: Loose[]) => /test\.setTimeout\((\d+)_000\)/.exec(codeOf(scenario([SAVE, SHOWN, ...more])))![1];
    expect(timeout([...admin, { ...LIST, ...tab }])).toBe('60');
    expect(timeout([...admin, ...signIn(session)])).toBe('90');
    expect(timeout([...admin, ...signIn(session), ...signIn({ actor: 'admin1', ...session })])).toBe('120');
  });

  it('leaves the code of a scenario without a second page as it was', () => {
    const code = codeOf(scenario([SAVE, SHOWN]));
    expect(code).toContain('  const pageOf = async (actor: string): Promise<Page> => {\n    const open = pages.get(actor);');
    expect(code).toContain("      const page = await pageOf('customer1');\n");
    expect(code).not.toContain('contextOf');
  });

  // `generate` starts tsc as a separate process.
  it('passes the TypeScript check, and approve names the page of each check', { timeout: 30_000 }, () => {
    let logs = '';
    for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
    const planPath = join(root, 'specs', 'candidates', `${PLAN.planId}.json`);
    writeFileSync(planPath, JSON.stringify({ ...PLAN, scenarios: [asStored(both())] }));
    expect(executeGenerateCommand({ configPath, planId: PLAN.planId, replace: false, rootDir: root }), logs).toBe(0);
    expect(logs).toContain('Candidates: 1 written, 0 skipped');
    const plan = JSON.parse(readFileSync(planPath, 'utf-8'));
    Object.assign(plan.scenarios[0], { status: 'validated', validation: {
      validatedAt: '2026-12-28T00:00:00.000Z', verdict: 'validated', reason: null, candidateSha256: createHash('sha256').update(readFileSync(join(root, plan.scenarios[0].candidateFile))).digest('hex'),
      runs: [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' })),
    } });
    writeFileSync(planPath, JSON.stringify(plan));
    expect(executeApproveCommand({ configPath, scenarioIds: ['SCN-0001'], reviewer: 'Dana Reviewer' }), logs).toBe(0);
    const checks = logs.split('\n').filter((l) => l.startsWith('    Check:'));
    expect(checks).toEqual([
      '    Check:        text "Request {{saved:number}} has been submitted." is shown (SD-009)',
      ...['tab', 'session'].map((page) => `    Check:        (${page}) text "Submitted" in row containing "{{saved:number}}" (SD-009)`),
    ]);
  });
});
