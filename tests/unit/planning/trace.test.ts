/**
 * Unit tests for the trace and coverage rules (docs/TRACE_RULES.md, DEC-053; Phase 10 task T2).
 *
 * The recorded live plans, the two hand-written plans and the pipeline test's answer are traced and compared with the golden files
 * of tests/fixtures/trace-golden/, which are snapshots of this code checked by hand against the pinned facts below. The IDs that
 * the old quote rule Q5 removed are listed again in the input, as the AI listed them. No test writes into tests/fixtures.
 */

import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeApproveCommand } from '../../../src/cli/approve-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { renderScenario, type GenerateContext } from '../../../src/planning/generator.js';
import { journeyParts, type JourneyPart } from '../../../src/planning/journey-text.js';
import { checkScenario, loadObservation } from '../../../src/planning/planner.js';
import type { PlannedScenario, ScenarioSet, TestScenario } from '../../../src/planning/scenario.js';
import { traceScenario, type Trace } from '../../../src/planning/trace.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';

type Loose = Record<string, any>;
const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const json = (...path: string[]): Loose => JSON.parse(readFileSync(join(FIXTURES, ...path), 'utf-8'));
const CONFIG = json('service-desk-v1', 'project.config.json');
const REGISTRY = json('journey-planning', 'registry.json').requirements;
const SECTIONS = json('journey-planning', 'sections.json').sections;
const JOURNEYS: Loose = { ...json('journey-exploration', 'journeys.json').journeys, ...json('live-j02', 'journeys.json').journeys };
const PLAN_11E24E = 'live-j01/approved/plan-20261227T021538Z-11e24e.json';
const PLAN_B1D581 = 'live-j02/approved/plan-20261227T134629Z-b1d581.json';
const RECORDED = [
  PLAN_11E24E, PLAN_B1D581, 'live-j01/plans/plan-20261226T080338Z-27d5ed.json', 'live-j01/plans/plan-20261226T090414Z-85cfd0.json',
  'live-j01/plans/plan-20261226T094037Z-7fc0aa.json', 'live-j02/plans/plan-20261227T023745Z-9f6ec2.json', 'live-j02/plans/plan-20261227T025025Z-b6a7ad.json',
];

/** A stored scenario that lists again what the old rule Q5 removed. */
const restored = (s: Loose): Loose => ({ ...s, requirementIds: [...s.requirementIds, ...(s.adjustments ?? []).flatMap((line: string) => /^requirement (\S+) removed/.exec(line)?.[1] ?? [])] });
const STORED: Record<string, Loose> = Object.fromEntries(RECORDED.flatMap((file) => json(file).scenarios.map((s: Loose) => [s.scenarioId, restored(s)])));
const scn = (id: string, edit: (s: Loose) => void = () => undefined): Loose => { const s = structuredClone(STORED[id]); edit(s); return s; };
const partsOf = (s: Loose): JourneyPart[] | undefined => s.journey && journeyParts(JOURNEYS[s.journey.key], s.journey.pathId);
const trace = (s: Loose, { remove = false, registry = REGISTRY, sections = SECTIONS as Loose | null } = {}): Trace =>
  traceScenario(s as TestScenario, { lookup: (id) => registry[id], sections: (sections ?? undefined) as never, parts: partsOf(s), actors: CONFIG.actors }, { remove });
/** The IDs of a step by its 1-based stored position. */
const idsAt = (t: Trace, n: number) => [...t.steps[n - 1].requirementIds].sort();

const step = (actor: string, action: string, value: string | null, assertion: string | null = null, target: [string, string] | null = null, more: Loose = {}): Loose =>
  ({ actor, action, target: target && { role: target[0], name: target[1] }, value, assertion, locatorSource: null, ...more });
const signIn = (actor: string) => [
  step(actor, 'goto', '/login'), step(actor, 'fill', `{{credential:${actor}.username}}`, null, ['textbox', 'Username']),
  step(actor, 'fill', `{{credential:${actor}.password}}`, null, ['textbox', 'Password']), step(actor, 'click', null, null, ['button', 'Sign in']),
];
/** The first `kept` steps of a scenario, then more. */
const cutWith = (id: string, kept: number, ...more: Loose[]) => scn(id, (s) => { s.steps = [...s.steps.slice(0, kept), ...more]; });
const lastIds = (s: Loose) => idsAt(trace(s), s.steps.length);
const DENIED = 'You do not have permission to open this page.';

let root: string;
/** The registry that importing the pipeline test's document gives. */
let pipelineRegistry: Loose;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-trace-'));
  const project = join(root, 'pipeline');
  for (const dir of ['docs', 'tests/approved']) mkdirSync(join(project, dir), { recursive: true });
  copyFileSync(join(FIXTURES, 'service-desk-pipeline', 'requirements.md'), join(project, 'docs', 'requirements.md'));
  const documentId = 'service-desk-requirements';
  const configPath = join(project, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({ ...CONFIG, documents: [{ documentId, sourcePath: 'docs/requirements.md', format: 'markdown' }] }));
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const code = executeRequirementsCommand({ action: 'import', configPath, documentId });
  log.mockRestore();
  expect(code).toBe(0);
  pipelineRegistry = JSON.parse(readFileSync(join(project, 'requirements', 'registry.json'), 'utf-8')).requirements;
});
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

describe('the golden files', () => {
  const files = readdirSync(join(FIXTURES, 'trace-golden')).map((file) => [file, json('trace-golden', file)] as const);

  it('cover the seven recorded plans, the two hand-written plans and the pipeline answer', () => {
    expect(files.map(([, golden]) => golden.input).sort()).toEqual([...RECORDED, 'service-desk-multi-actor-rows/plan.json', 'service-desk-multi-actor/plan.json', 'service-desk-pipeline/model-output.json'].sort());
  });

  it.each(files)('%s: credits, refusals, log lines, kept requirements and coverage', (_file, golden) => {
    const isPipeline = golden.input.startsWith('service-desk-pipeline/');
    const options = golden.input.startsWith('live-') ? {} : { registry: isPipeline ? pipelineRegistry : json('service-desk-v1', 'registry.json').requirements, sections: null };
    const scenarios = json(golden.input).scenarios.map((raw: Loose) => {
      const s = restored(raw);
      const t = trace(s, { remove: true, ...options });
      return {
        scenario: s.scenarioId ?? s.title, requirementIds: t.requirementIds, coverage: t.coverage.items,
        steps: t.steps.flatMap(({ credits, refusals, log }, i) => (s.steps[i].action === 'expect' ? [{ step: i + 1, credits: credits.map((c) => `${c.id} ${c.rule}`), refusals, log }] : [])),
      };
    });
    expect(scenarios).toEqual(golden.scenarios);
  });
});

describe('the credited requirements of the recorded scenarios', () => {
  const ids = (numbers: number[]) => numbers.map((n) => `SD-${String(n).padStart(3, '0')}`);
  it.each<[string, string[]]>([
    ['SCN-0005', ids([1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 21, 22, 24, 25])],
    ['SCN-0010', ids([2, 3, 4, 7, 8, 9, 10, 11, 12, 14, 16, 18, 19, 20, 21, 23])],
    ['SCN-0008', ['SD-009']],
    ['SCN-0007', ['SD-014']],
  ])('%s', (id, expected) => {
    expect([...trace(scn(id), { remove: true }).requirementIds].sort()).toEqual(expected);
  });

  it.each(['SCN-0001', 'SCN-0002', 'SCN-0003', 'SCN-0004', 'SCN-0006', 'SCN-0009'])('%s loses none of its stored and restored requirements', (id) => {
    expect(trace(scn(id), { remove: true }).requirementIds).toEqual(STORED[id].requirementIds);
  });

  it('a requirement with a crediting check is never removed, and one without is logged', () => {
    for (const s of Object.values(STORED)) {
      const t = trace(s, { remove: true });
      const credited = new Set(t.steps.flatMap((x) => x.requirementIds));
      expect(t.requirementIds, s.scenarioId).toEqual(s.requirementIds.filter((id: string) => credited.has(id)));
      const gone = s.requirementIds.filter((id: string) => !credited.has(id));
      expect(t.log.filter((l) => l.startsWith('requirement ')).sort()).toEqual(gone.map((id: string) => `requirement ${id} removed: no check credits it`).sort());
    }
  });

  it("removes SD-010 from the pipeline answer's J02 scenario and nothing else", () => {
    const removed = json('service-desk-pipeline', 'model-output.json').scenarios.map((s: Loose) => {
      const kept = trace(s, { remove: true, registry: pipelineRegistry, sections: null }).requirementIds;
      return s.requirementIds.filter((id: string) => !kept.includes(id));
    });
    expect(removed).toEqual([[], ['SD-010'], []]);
  });
});

describe('the credits per check', () => {
  it.each<[string, number, string, string[]]>([
    ['SCN-0005', 6, 'My requests', ['SD-002', 'SD-008']],
    ['SCN-0005', 17, 'Submitted', ['SD-007', 'SD-009']],
    ['SCN-0005', 24, 'All requests', ['SD-002', 'SD-011']],
    ['SCN-0005', 34, 'Assigned worker: worker1', ['SD-012', 'SD-013']],
    ['SCN-0005', 65, 'Assigned worker: worker1', ['SD-012', 'SD-013']],
    ['SCN-0005', 81, 'Your request {{saved:number}} has been approved.', ['SD-022', 'SD-025']],
    ['SCN-0005', 105, 'Request audit', ['SD-002', 'SD-019']],
    ['SCN-0010', 6, 'My requests', ['SD-002', 'SD-008']],
    ['SCN-0010', 16, 'Submitted', ['SD-007', 'SD-009']],
    ['SCN-0005', 99, 'hidden', ['SD-021', 'SD-022', 'SD-024', 'SD-025']],
    ['SCN-0010', 64, 'hidden', ['SD-016', 'SD-018']],
    ['SCN-0010', 77, 'hidden', ['SD-016', 'SD-018']],
    ['SCN-0010', 70, 'hidden', ['SD-021', 'SD-023']],
    ['SCN-0010', 83, 'hidden', ['SD-021', 'SD-023']],
  ])('%s step %i, %s', (id, n, shown, expected) => {
    expect(JSON.stringify(STORED[id].steps[n - 1])).toContain(shown);
    expect(idsAt(trace(scn(id)), n)).toEqual(expected);
  });

  it('credits SD-024 and SD-023, which the old quote rules lost', () => {
    expect(STORED['SCN-0005'].steps[59].value).toBe('Job {{saved:number}} has been accepted by worker1.');
    expect(idsAt(trace(scn('SCN-0005')), 60)).toContain('SD-024');
    expect(STORED['SCN-0010'].steps[51].value).toBe('Your request {{saved:number}} has been rejected. Reason: We do not cover your area.');
    expect(idsAt(trace(scn('SCN-0010')), 52)).toContain('SD-023');
  });
});

describe('the negative cases', () => {
  it('refuses a placeholder value that is no actor, alias or typed value', () => {
    const s = scn('SCN-0005', (x) => { x.steps[59].value = 'Job {{saved:number}} has been accepted by worker9.'; });
    expect(trace(s).steps[59].refusals).toEqual([`expected "Job {{saved:number}} has been accepted by worker9." is not in the text of ${s.requirementIds.join(', ')} or the journey`]);
  });

  it("credits worker2's denied text inside a path scenario to SD-018, not SD-005", () => {
    const s = scn('SCN-0002', (x) => {
      x.requirementIds.push('SD-018');
      x.actors.push('worker2');
      x.steps.push(...signIn('worker2'), step('worker2', 'goto', '/worker/jobs/{{saved:number}}'), step('worker2', 'expect', DENIED, 'text'));
    });
    expect(lastIds(s)).toEqual(['SD-018']);
  });

  it('credits the denied text of SCN-0005 to SD-018 also with SD-005 listed', () => {
    const s = scn('SCN-0005', (x) => { x.requirementIds.push('SD-005'); });
    expect(s.steps[95].value).toBe(DENIED);
    expect(idsAt(trace(s), 96)).toEqual(['SD-018']);
  });

  it('credits the heading "Notifications" to SD-021 only; without it, the screen text lets the check stand', () => {
    expect(idsAt(trace(scn('SCN-0010')), 51)).toEqual(['SD-021']);
    const { requirementIds, refusals, log } = trace(scn('SCN-0010', (s) => { s.requirementIds = s.requirementIds.filter((id: string) => id !== 'SD-021'); })).steps[50];
    expect({ requirementIds, refusals, log }).toEqual({ requirementIds: [], refusals: [], log: ['no requirement holds it: stored step 51'] });
  });

  it('gives a text of two words no extra credit', () => {
    expect(trace(scn('SCN-0010')).steps[24]).toEqual({ requirementIds: ['SD-011'], credits: [{ id: 'SD-011', rule: 'R2' }], refusals: [], log: ['also matches SD-002: stored step 25'] });
  });

  it('never matches a check that is one typed value with a bare placeholder', () => {
    const registry = { 'SD-900': { ...REGISTRY['SD-009'], requirementId: 'SD-900', expectedResult: 'The page shows "<title>" and "Title: <title>".' } };
    const check = (value: string) => trace({
      requirementIds: ['SD-900'], actors: ['customer1'], expectedResults: [],
      steps: [step('customer1', 'fill', 'Fix kitchen tap {{run}}', null, ['textbox', 'Title']), step('customer1', 'expect', value, 'text')],
    }, { registry, sections: null }).steps[1];
    expect(check('Fix kitchen tap').refusals).toEqual(['expected "Fix kitchen tap" is not in the text of SD-900']);
    expect(check('Title: Fix kitchen tap').requirementIds).toEqual(['SD-900']);
    expect(check('Title: Fix kitchen').refusals).toHaveLength(1);
  });
});

describe('checks added to a recorded scenario', () => {
  it('credits "Booked date" on the job page to SD-017', () => {
    expect(lastIds(cutWith('SCN-0005', 72, ...signIn('worker1'), step('worker1', 'goto', '/worker/jobs/{{saved:number}}'), step('worker1', 'expect', 'Booked date: 2027-01-15', 'text')))).toEqual(['SD-017']);
  });

  it('credits the assigned worker to SD-012 and SD-013, also after opening the page again', () => {
    const check = step('admin1', 'expect', 'Assigned worker: worker1', 'text');
    expect(lastIds(cutWith('SCN-0005', 72, check))).toEqual(['SD-012', 'SD-013']);
    expect(lastIds(cutWith('SCN-0005', 72, step('admin1', 'goto', '/admin/requests/{{saved:number}}'), check))).toEqual(['SD-012', 'SD-013']);
  });

  it('credits a check of absence with what its scope text and its journey part give together', () => {
    const s = scn('SCN-0010', (x) => { for (const n of [70, 83]) x.steps[n - 1].within.containing = 'Your request {{saved:number}} has been rejected. Reason: We do not cover your area.'; });
    const t = trace(s);
    for (const n of [70, 83]) expect(idsAt(t, n)).toEqual(['SD-021', 'SD-023']);
    const accepted = step('worker2', 'expect', null, 'hidden', null, { within: { role: 'listitem', containing: 'Job {{saved:number}} has been accepted by worker1.' } });
    expect(lastIds(cutWith('SCN-0005', 60, ...signIn('worker2'), step('worker2', 'goto', '/notifications'), accepted))).toEqual(['SD-021', 'SD-022', 'SD-024', 'SD-025']);
  });

  it('gives an absence check without a page or a credited check before it no requirement, and never refuses it', () => {
    const s = cutWith('SCN-0005', 60, ...signIn('worker2'), step('worker2', 'expect', null, 'hidden', null, { within: { role: 'row', containing: 'Order lunch {{saved:number}}' } }));
    expect(trace(s).steps.at(-1)).toEqual({ requirementIds: [], credits: [], refusals: [], log: ['absence check without requirement: stored step 65'] });
  });

  it('needs no holder for a count of 1, and refuses a number that only a list number holds', () => {
    const count = (value: string) => scn('SCN-0005', (s) => { s.steps.splice(17, 0, step('customer1', 'expect', value, 'count', null, { within: { role: 'row', containing: '{{saved:number}}' } })); });
    expect(trace(count('1')).steps[17]).toEqual({ requirementIds: [], credits: [], refusals: [], log: [] });
    const s = count('at most 10');
    expect(trace(s).steps[17].refusals).toEqual([`expected "at most 10" is not in the text of ${s.requirementIds.join(', ')} or the journey`]);
  });
});

describe('the coverage', () => {
  const items = (id: string) => trace(scn(id), { remove: true }).coverage.items;

  it.each([['SCN-0005', 255, 136], ['SCN-0010', 165, 87]])('%s has %i items, %i of them covered', (id, all, covered) => {
    expect([items(id).length, items(id).filter((x) => x.covered).length]).toEqual([all, covered]);
  });

  it("shows SD-017's booked date and the history events of SD-020 as uncovered in SCN-0005", () => {
    const uncovered = items('SCN-0005').filter((x) => !x.covered);
    expect(uncovered).toContainEqual(expect.objectContaining({ owner: 'SD-017', item: 'Booked date: <date>', address: null }));
    for (const event of ['customer1 submitted the request.', 'admin1 approved the request and assigned it to worker1.', 'worker1 accepted the job.', 'admin1 booked the visit for 2027-01-15 at 10:00.']) {
      expect(uncovered.filter((x) => x.owner === 'SD-020').map((x) => x.item)).toContain(event);
    }
  });

  it('is derived only for plan', () => {
    expect(trace(scn('SCN-0005')).coverage.items).toEqual([]);
  });
});

describe('through plan', () => {
  it.each<[string, string, string[]]>([[PLAN_11E24E, 'SCN-0005', []], [PLAN_B1D581, 'SCN-0010', []]])('%s stores the derived IDs, quotes and coverage of %s', (file, id) => {
    const { requirementIds, explorationIds } = json(file);
    const { scenarioId: _id, requirementVersions: _rv, sectionVersions: _sv, status: _s, candidateFile: _c, validation: _v, adjustments: _a, journey, steps, ...rest } = scn(id);
    const model = { ...rest, journeyPath: 'main', steps: steps.map(({ locatorSource: _l, ...x }: Loose) => ({ within: null, items: null, wait: null, ...x })) };
    const observations = explorationIds.map((e: string) => loadObservation(join(FIXTURES, file.split('/')[0]), e));
    const checked = checkScenario(model as unknown as PlannedScenario, new Map(requirementIds.map((r: string) => [r, REGISTRY[r]])), observations, CONFIG.actors, SECTIONS as never, { journey: JOURNEYS[journey.key], pathIds: [] }, []) as Loose;
    expect(checked.reasons ?? []).toEqual([]);
    const t = trace(scn(id), { remove: true });
    expect(checked.scenario).toMatchObject({ requirementIds: t.requirementIds, expectedResults: t.expectedResults, coverage: t.coverage });
    expect(checked.scenario.steps.map((x: Loose) => x.requirementIds)).toEqual(t.steps.map((x, i) => (steps[i].action === 'expect' ? x.requirementIds : undefined)));
  });
});

describe('the recorded scenarios at render time, with their derived quotes and IDs', () => {
  let project: string;
  let configPath: string;
  let ctx: GenerateContext;
  const plan = json(PLAN_11E24E) as unknown as ScenarioSet;
  /** The scenario as plan stores it: a draft with the derived requirements, quotes, versions, step IDs and coverage. */
  const asDraft = (id: string): Loose => {
    const { candidateFile: _c, validation: _v, adjustments: _a, ...s } = scn(id);
    const t = trace(s, { remove: true });
    return {
      ...s, status: 'draft', requirementIds: t.requirementIds, expectedResults: t.expectedResults, coverage: t.coverage,
      requirementVersions: Object.fromEntries(t.requirementIds.map((r) => [r, (REGISTRY[r].history?.length ?? 0) + 1])),
      steps: s.steps.map((x: Loose, i: number) => (x.action === 'expect' ? { ...x, requirementIds: t.steps[i].requirementIds } : x)),
    };
  };

  beforeAll(() => {
    project = join(root, 'recorded');
    configPath = join(project, 'project.config.json');
    for (const dir of ['requirements', 'specs/candidates', 'tests/approved', 'platform']) mkdirSync(join(project, dir), { recursive: true });
    // The credentials are unset, so validate stops after its render check.
    const actors = CONFIG.actors.map((a: Loose) => ({ ...a, credentials: Object.fromEntries(Object.keys(a.credentials).map((k) => [k, `SERVICE_DESK_T2_UNSET_${a.actorId}_${k}`.toUpperCase()])) }));
    writeFileSync(configPath, JSON.stringify({ ...CONFIG, actors, signInPages: ['/login'] }));
    for (const file of ['registry.json', 'sections.json']) copyFileSync(join(FIXTURES, 'journey-planning', file), join(project, 'requirements', file));
    writeFileSync(join(project, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: JOURNEYS }));
    ctx = { config: loadPhase2ProjectConfig(configPath), requirements: REGISTRY, sections: SECTIONS as never, journeys: JOURNEYS as never, credentialValues: new Map() };
  });

  const render = (s: Loose) => renderScenario(s as unknown as TestScenario, plan, ctx);

  it.each(Object.keys(STORED).filter((id) => id !== 'SCN-0003').sort())('%s renders', (id) => {
    expect(render(asDraft(id))).toHaveProperty('code');
  });

  it('SCN-0003 is refused only for its recorded needs-observation step, a rule older than T2, and renders once that step is observed', () => {
    expect(render(asDraft('SCN-0003'))).toEqual({ reasons: ['step 109: locator heading "Access denied" needs observation'] });
    const observed = asDraft('SCN-0003');
    observed.steps[108].locatorSource = 'summary';
    expect(render(observed)).toHaveProperty('code');
  });

  it('is refused for a stored ID that the rules do not give, and not for a listed requirement without a check', () => {
    const s = asDraft('SCN-0005');
    const wrong = structuredClone(s);
    wrong.steps[5].requirementIds = ['SD-002'];
    expect(render(wrong)).toEqual({ reasons: ['step 6: stored requirement IDs differ from the trace rules'] });
    s.requirementIds.push('SD-014');
    s.requirementVersions['SD-014'] = (REGISTRY['SD-014'].history?.length ?? 0) + 1;
    expect(trace(s).steps.some((x) => x.requirementIds.includes('SD-014'))).toBe(false);
    expect(render(s)).toHaveProperty('code');
  });

  // `generate` starts tsc as a separate process. SCN-0003 is left out: its recorded step 109 still needs an observation.
  it('the other nine pass generate, the check of validate and approve', { timeout: 60_000 }, async () => {
    const scenarios = Object.keys(STORED).sort().filter((id) => id !== 'SCN-0003').map(asDraft);
    expect(scenarios).toHaveLength(9);
    const { tries: _t, repair: _r, ...set } = plan as Loose;
    const path = join(project, 'specs', 'candidates', `${plan.planId}.json`);
    writeFileSync(path, JSON.stringify({ ...set, status: 'draft', scenarios }));
    let logs = '';
    for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
    expect(executeGenerateCommand({ configPath, planId: plan.planId, replace: false, rootDir: root }), logs).toBe(0);
    expect(logs).toContain('Candidates: 9 written, 0 skipped');
    await executeValidateCommand({ configPath, planId: plan.planId, rootDir: root });
    const stored = JSON.parse(readFileSync(path, 'utf-8'));
    for (const s of stored.scenarios) {
      expect(s.validation.reason, s.scenarioId).toContain('credential variables not set');
      const candidateSha256 = createHash('sha256').update(readFileSync(join(project, s.candidateFile))).digest('hex');
      const runs = [1, 2, 3].map((n) => ({ runId: `run-${n}`, runStatus: 'passed', testStatus: 'passed' }));
      Object.assign(s, { status: 'validated', validation: { ...s.validation, verdict: 'validated', reason: null, candidateSha256, runs } });
    }
    writeFileSync(path, JSON.stringify(stored));
    logs = '';
    expect(executeApproveCommand({ configPath, scenarioIds: scenarios.map((s) => s.scenarioId), reviewer: 'Dana Reviewer' }), logs).toBe(0);
    expect(readdirSync(join(project, 'tests', 'approved'))).toHaveLength(9);
  });
});
