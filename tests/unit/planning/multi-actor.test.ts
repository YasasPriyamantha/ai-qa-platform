/**
 * Unit tests for multi-actor scenarios (Phase 9 task P5, DEC-051 items 1, 2, 6 and 7).
 *
 * The hand-written plan of tests/fixtures/service-desk-multi-actor/ over the Service Desk config and registry,
 * copied into os.tmpdir(). The planner runs on a fake SDK client: no network, no live AI. Each refused case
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
import { getProjectStoragePaths, loadPhase2ProjectConfig, validatePhase2Fields } from '../../../src/projects/index.js';
import { loadRequirementRegistry } from '../../../src/requirements/index.js';

const SOURCE = join(process.cwd(), 'tests', 'fixtures', 'service-desk-v1');
const PASSWORD = 'unit-test-password';
/** The fixture's scenario, loosely typed: the refused cases break it on purpose. */
type Step = { actor?: string | null; action: string; target: { role: string; name: string } | null; value: string | null; assertion: string | null; locatorSource: string | null };
type Scenario = Record<string, any> & { steps: Step[] };
const fixture = (): { scenarios: Scenario[] } => JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'service-desk-multi-actor', 'plan.json'), 'utf-8'));
const changed = (edit: (s: Scenario) => void): Scenario => { const s = fixture().scenarios[0]; edit(s); return s; };
/** 1-based, as in the reasons. */
const SAVE = 10, TITLE = 6, ADMIN_GOTO = 12, ADMIN_PASSWORD = 14;

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
let request: { text: { format: { strict: boolean; schema: any } } };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p5-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['requirements', 'tests/approved', 'specs/candidates']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(SOURCE, 'project.config.json'), configPath);
  copyFileSync(join(SOURCE, 'registry.json'), join(workspace, 'requirements', 'registry.json'));
  mkdirSync(join(root, 'config'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-test-p5',
    'SERVICE_DESK_CUSTOMER_USERNAME=customer1', `SERVICE_DESK_CUSTOMER_PASSWORD=${PASSWORD}`, 'SERVICE_DESK_ADMIN_USERNAME=admin1', `SERVICE_DESK_ADMIN_PASSWORD=${PASSWORD}`,
    `SERVICE_DESK_WORKER1_USERNAME=me-${PASSWORD}`].join('\n'));
  observe('exp-1', fixture().scenarios[0].steps);
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const editConfig = (edit: (config: Record<string, any>) => void) => {
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  edit(config);
  writeFileSync(configPath, JSON.stringify(config));
};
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

/** A stored scenario as the model returns it: no platform fields, and the P5 fields null when absent. */
const asAnswer = ({ scenarioId: _id, status: _status, requirementVersions: _versions, steps, ...s }: Scenario) =>
  ({ actors: null, ...s, steps: steps.map(({ locatorSource: _source, ...step }) => ({ actor: null, ...step })) });
async function plan(scenarios: object[], explorationIds = ['exp-1']) {
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    request = body as never;
    const text = JSON.stringify({ scenarios, conflicts: [], questions: [] });
    return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  const code = await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: ['SD-009', 'SD-011'], explorationIds });
  const dir = join(workspace, 'specs', 'candidates');
  const file = readdirSync(dir)[0];
  return { code, planId: file.replace('.json', ''), set: JSON.parse(readFileSync(join(dir, file), 'utf-8')) };
}

/** A scenario of today's shape: one role, no actors. */
const ONE_ROLE = changed((s) => {
  delete s.actors;
  s.requirementIds = ['SD-009'];
  s.requirementVersions = { 'SD-009': 1 };
  s.steps = [...s.steps.slice(0, 5), { action: 'expect', target: { role: 'heading', name: 'New request' }, value: null, assertion: 'visible', locatorSource: 'needs-observation' }];
  for (const step of s.steps) delete step.actor;
  s.expectedResults = [{ requirementId: 'SD-009', quote: 'shows the heading `New request`' }];
});
const oneRole = (edit: (s: Scenario) => void) => { const s = structuredClone(ONE_ROLE); edit(s); return s; };

const REFUSED: Array<[string, Scenario, string]> = [
  ['an unknown actor', changed((s) => { s.actors.push('manager1'); }), 'actor manager1 is not a configured actor'],
  ['a step whose actor is not in actors', changed((s) => { s.steps[4].actor = 'worker1'; }), "step 5: actor worker1 is not in the scenario's actors"],
  ['an empty actors list', changed((s) => { s.actors = []; }), 'actors is empty'],
  ['a step without an actor', changed((s) => { s.steps[4].actor = null; }), 'step 5: names no actor, but the scenario has actors'],
  ['a step actor in a scenario without actors', oneRole((s) => { s.steps[1].actor = 'customer1'; }), 'step 2: names actor customer1, but the scenario has no actors'],
  ['a save in a scenario without actors', oneRole((s) => { s.steps.push({ ...fixture().scenarios[0].steps[SAVE - 1], actor: null }); }), 'step 7: saves a value, but the scenario has no actors'],
  ['a marker in a scenario without actors', oneRole((s) => { s.steps[1].value = '{{run}}'; }), 'step 2: uses a {{saved:<name>}} or {{run}} marker, but the scenario has no actors'],
  ['a role together with actors', changed((s) => { s.role = 'customer'; }), 'role customer is set together with actors; role must be null'],
  ['an actor whose first step is not a goto', changed((s) => { s.steps.splice(ADMIN_GOTO - 1, 1); }), 'step 12: the first step of actor admin1 must be a goto'],
  ['a saved value used before its save', changed((s) => { s.steps[TITLE - 1].value = 'Fix kitchen tap {{saved:number}}'; }), 'step 6: {{saved:number}} is used before a step saves number'],
  ['a name saved twice', changed((s) => { s.steps.splice(SAVE, 0, s.steps[SAVE - 1]); }), 'step 11: the name number is already saved'],
  ['a template not in the requirement text', changed((s) => { s.steps[SAVE - 1].value = 'Ticket <number> has been created.'; }), 'step 10: the template "Ticket <number> has been created." is not in the text of SD-009, SD-011'],
  ['a template with no slot', changed((s) => { s.steps[SAVE - 1].value = 'has been submitted.'; }), 'step 10: the template "has been submitted." must have exactly one slot such as <name> or {name}, and has 0'],
  ['a template with two slots', changed((s) => { s.steps[SAVE - 1].value = 'Request <number> has <state>'; }), 'and has 2'],
  ['a save with a target', changed((s) => { s.steps[SAVE - 1].target = { role: 'button', name: 'Sign in' }; }), 'step 10: save takes only a template'],
  ['a marker in a goto', changed((s) => { s.steps[ADMIN_GOTO - 1].value = '/admin/requests/{{saved:number}}'; }), 'step 12: {{saved:number}} is used in an address before actor admin1 has seen it'],
  ['a marker in a target', changed((s) => { s.steps[4].target!.name = '{{saved:number}}'; }), 'step 5: a target cannot hold a marker'],
  ["another actor's placeholder", changed((s) => { s.steps[ADMIN_PASSWORD - 1].value = '{{credential:customer1.password}}'; }), 'step 14: actor admin1 types {{credential:customer1.password}}, a credential placeholder of actor customer1'],
  ['a credential placeholder mixed with a marker', changed((s) => { s.steps[1].value = '{{credential:customer1.username}} {{run}}'; }), 'step 2: credential placeholder mixed with other text'],
  ['a typed value not in the requirement text', changed((s) => { s.steps[TITLE - 1].value = 'Mend the roof {{run}}'; }), 'step 6: value "Mend the roof " is not in the text of SD-009, SD-011'],
  ['an expected text in no requirement text', changed((s) => { s.steps[SAVE].value = 'Order {{saved:number}} has been submitted.'; }), 'step 11: expected "Order {{saved:number}} has been submitted." is not in the text of SD-0'],
  ['an expected text that is only the run marker', changed((s) => { s.steps[16].value = '{{run}}'; }), 'step 17: expected "{{run}}" is not in the text of SD-0'],
  ['a required role that never signs in', changed((s) => { s.steps.splice(ADMIN_GOTO, 3); }), 'requirement SD-011 has role admin, but the scenario signs in only with another role\'s credential placeholders'],
];

describe('refused scenarios', () => {
  it.each(REFUSED)('the generator refuses %s', (_name, s, reason) => {
    expect(reasonsOf(s).join('\n')).toContain(reason);
  });

  it('the generator compares no stored quote with the checks (DEC-053)', () => {
    expect(reasonsOf(changed((s) => { s.steps.splice(SAVE, 1); s.expectedResults[0].quote = 'Order lunch'; }))).toEqual([]);
  });

  it('the planner refuses the same scenarios with the same reasons', async () => {
    const { set } = await plan(REFUSED.map(([title, s]) => ({ ...asAnswer(s), title })));
    expect(set.scenarios).toEqual([]);
    const rejected = new Map(set.rejected.map((r: { title: string; reasons: string[] }) => [r.title, r.reasons.join('\n')]));
    for (const [title, , reason] of REFUSED) expect(rejected.get(title), title).toContain(reason);
  });

  it("a locator observed only in another actor's record needs observation", async () => {
    const { steps } = fixture().scenarios[0];
    observe('exp-customer', steps.filter((s) => s.target?.name !== 'New request'), 'customer1');
    observe('exp-admin', steps, 'admin1');
    const { set, planId } = await plan([asAnswer(fixture().scenarios[0])], ['exp-customer', 'exp-admin']);
    expect(set.scenarios[0].steps.flatMap((s: Step, i: number) => (s.locatorSource === 'needs-observation' ? [i + 1] : []))).toEqual([5]);
    expect(executeGenerateCommand({ configPath, planId, replace: false, rootDir: root })).toBe(1);
    expect(logs).toContain('step 5: locator link "New request" needs observation');
    // The actor's own record supplies it.
    observe('exp-customer', steps, 'customer1');
    rmSync(join(workspace, 'specs', 'candidates', `${planId}.json`));
    expect(JSON.stringify((await plan([asAnswer(fixture().scenarios[0])], ['exp-customer', 'exp-admin'])).set.scenarios)).not.toContain('needs-observation');
  });
});

describe('the planner', () => {
  it('accepts the fixture and stores it with its actors, derived quotes and requirement IDs', async () => {
    const { code, set } = await plan([asAnswer(fixture().scenarios[0])]);
    expect(code, logs).toBe(0);
    const { expectedResults, steps, ...stored } = fixture().scenarios[0];
    expect(set).toMatchObject({ rejected: [], scenarios: [{ ...stored, steps }] });
    expect(set.scenarios[0].steps.flatMap((s: Step & { requirementIds?: string[] }, i: number) => (s.requirementIds ? [[i + 1, s.requirementIds]] : []))).toEqual([[11, ['SD-009']], [16, ['SD-011']], [17, ['SD-011']]]);
    // Each quote is now the whole clause.
    for (const { requirementId, quote } of expectedResults) expect(set.scenarios[0].expectedResults.some((e: { requirementId: string; quote: string }) => e.requirementId === requirementId && e.quote.includes(quote)), quote).toBe(true);
  });

  it('stores a scenario without actors exactly as before: no actors and no step actor', async () => {
    const { set } = await plan([asAnswer(oneRole((s) => { s.role = 'customer'; }))]);
    expect(set.rejected).toEqual([]);
    expect(set.scenarios[0]).not.toHaveProperty('actors');
    for (const step of set.scenarios[0].steps) expect(Object.keys(step)).toEqual(['action', 'target', 'value', 'assertion', 'locatorSource']);
  });

  it('still accepts an answer without the new fields', async () => {
    const { actors: _actors, steps, ...s } = asAnswer(ONE_ROLE);
    const { set } = await plan([{ ...s, steps: steps.map(({ actor: _actor, ...step }) => step) }]);
    expect(set).toMatchObject({ stopReason: 'completed', rejected: [], scenarios: [{ scenarioId: 'SCN-0001' }] });
  });

  it('sends the plan request in strict mode, with every scenario and step property required', async () => {
    await plan([asAnswer(ONE_ROLE)]);
    const { strict, schema } = request.text.format;
    expect(strict).toBe(true);
    const scenario = schema.properties.scenarios.items;
    for (const object of [scenario, scenario.properties.steps.items]) expect([...object.required].sort()).toEqual(Object.keys(object.properties).sort());
  });

  it("tells the model each actor's public values, never a secret one", async () => {
    await plan([asAnswer(fixture().scenarios[0])]);
    const body = JSON.stringify(request);
    expect(body).toContain('{{credential:customer1.password}}; public values: username: customer1');
    expect(body).toContain('public values: username: admin1');
    for (const hidden of [PASSWORD, 'SERVICE_DESK_']) expect(body).not.toContain(hidden);
    editConfig((c) => { c.actors[0].publicKeys = []; });
    await plan([asAnswer(fixture().scenarios[0])]);
    expect(JSON.stringify(request)).not.toContain('username: customer1');
  });
});

describe('the generated test', () => {
  it('opens a guarded context per actor and names every step after its actor', () => {
    const code = codeOf(fixture().scenarios[0]);
    expect(code).toContain("test('SCN-0001: A submitted request reaches the admin', async ({ browser }) => {\n  test.setTimeout(60_000);");
    for (const actor of ['customer1', 'admin1']) expect(code).toContain(`await pageOf('${actor}')`);
    expect(code).toContain('const context = await browser.newContext();\n    contexts.set(actor, context);\n    await guard(context);\n    const page = await context.newPage();');
    expect(code).toContain('} finally {\n    await Promise.allSettled([...contexts.values()].map((context) => context.close()));');
    expect(code).toContain('test.beforeEach(() => {\n  leftAllowedHosts = undefined;\n});');
    expect(code).toContain('if (leftAllowedHosts) throw new Error(`A page left the allowed hosts');
    expect(code).not.toContain('async ({ page })');
    expect(forbiddenCode(code)).toEqual([]);

    const titles = [...code.matchAll(/test\.step\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    expect(titles).toHaveLength(17);
    expect(titles.slice(0, 5)).toEqual(['[1] customer1: goto /login', '[2] customer1: fill textbox "Username"', '[3] customer1: fill textbox "Password"', '[4] customer1: click button "Sign in"', '[5] customer1: click link "New request"']);
    expect(titles[SAVE - 1]).toBe('[10] customer1: save number from "Request <number> has been submitted."');
    expect(titles.slice(15)).toEqual(['[16] admin1: expect text "{{saved:number}}" (SD-011)', '[17] admin1: expect text "Fix kitchen tap {{run}}" (SD-011)']);
    expect(titles.join()).not.toContain('drips');
  });

  it('types and checks saved values and the run marker, built when the test runs', () => {
    const code = codeOf(fixture().scenarios[0]);
    expect(code.match(/const RUN = 'qa-run-' \+ Date\.now\(\)/g)).toHaveLength(1);
    expect(code).toContain(".fill('Fix kitchen tap ' + RUN);");
    expect(code).toContain("saved.set('number', await readValue(page, 'number', new RegExp('^Request\\\\s+(.+?)\\\\s+has\\\\s+been\\\\s+submitted\\\\.$')));");
    expect(code).toContain("new RegExp('(?<![\\\\p{L}\\\\p{N}_])Request\\\\s+' + escapeText(savedValue('number')) + '\\\\s+has\\\\s+been\\\\s+submitted\\\\.', 'u')");
    expect(code).toContain("page.getByText(savedValue('number'), { exact: true })");
    expect(code).toContain("new RegExp('(?<![\\\\p{L}\\\\p{N}_])Fix\\\\s+kitchen\\\\s+tap\\\\s+' + escapeText(RUN) + '(?!\\\\w)', 'u')");
    expect(codeOf(fixture().scenarios[0])).toBe(code);
  });

  it('matches a slot at the end of a template as one word, and accepts the {name} style', () => {
    const registry = join(workspace, 'requirements', 'registry.json');
    writeFileSync(registry, readFileSync(registry, 'utf-8').replaceAll('Request <number> has been submitted.', 'Your request is {number}'));
    const code = codeOf(changed((s) => {
      s.steps[SAVE - 1].value = 'request is {number}';
      s.steps[SAVE].value = 'Your request is {{saved:number}}';
      s.expectedResults[0].quote = 'In general the message is `Your request is {number}`';
    }));
    expect(code).toContain("new RegExp('^request\\\\s+is\\\\s+(\\\\S+)$')");
    // REQ-0001 at the end of a text never matches REQ-00010.
    expect(code).toContain("'(?<![\\\\p{L}\\\\p{N}_])Your\\\\s+request\\\\s+is\\\\s+' + escapeText(savedValue('number')) + '(?!\\\\w)'");
  });

  it('allows 30 seconds per actor and uses the configured marker label', () => {
    editConfig((c) => { c.runMarkerLabel = 'My QA-1'; });
    const code = codeOf(changed((s) => { s.actors.push('worker1'); s.steps.push({ ...s.steps[0], actor: 'worker1' }); }));
    expect(code).toContain('test.setTimeout(90_000);');
    expect(code).toContain("const RUN = 'My QA-1-' + ");
  });

  it.each(['', ' qa', 'x'.repeat(31), "qa'run", 5])('refuses the marker label %j', (runMarkerLabel) => {
    expect(() => validatePhase2Fields({ runMarkerLabel })).toThrow(/^runMarkerLabel: /);
  });

  // The TypeScript check starts tsc as a separate process; it fails on an unused helper (noUnusedLocals).
  it('passes the TypeScript check with every, some and none of the helpers', { timeout: 30_000 }, () => {
    const set = fixture();
    const [full] = set.scenarios;
    const signInOnly = changed((s) => {
      s.scenarioId = 'SCN-0002';
      s.title = 'RUN savedValue( escapeText(';
      s.steps = [...s.steps.slice(0, 5), { ...s.steps[SAVE], value: 'New request' }];
      s.actors = ['customer1'];
      s.requirementIds = ['SD-009'];
      s.expectedResults = [{ requirementId: 'SD-009', quote: 'shows the heading `New request`' }];
    });
    const saveNotUsed = structuredClone(signInOnly);
    Object.assign(saveNotUsed, { scenarioId: 'SCN-0003', steps: [...signInOnly.steps, full.steps[SAVE - 1]] });
    set.scenarios.push(signInOnly, saveNotUsed);
    writeFileSync(join(workspace, 'specs', 'candidates', 'plan-multi-actor.json'), JSON.stringify(set));
    expect(executeGenerateCommand({ configPath, planId: 'plan-multi-actor', replace: false, rootDir: root }), logs).toBe(0);
    expect(logs).toContain('Candidates: 3 written, 0 skipped');
    expect(readFileSync(join(workspace, 'tests', 'candidates', 'SCN-0002.spec.ts'), 'utf-8')).not.toMatch(/const RUN|function escapeText|new Map<string, string>/);
  });
});
