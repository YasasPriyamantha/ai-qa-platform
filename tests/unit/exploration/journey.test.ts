/**
 * Unit tests for exploring a journey (Phase 9 task P14, DEC-051 items 1, 2, 7 and 10).
 *
 * The real explore command, journey runner, agents and tool gateways on fake MCP connections and a fake SDK client: no
 * network, no browser, no live AI. The frozen Service Desk config, registry and J01, a fake .env and a budget file are
 * written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { CallToolResult } from '@modelcontextprotocol/client';
import { getHelpText, parseArgs } from '../../../src/cli/args.js';
import { loadAiSetup } from '../../../src/cli/ai-setup.js';
import { explorationSetup } from '../../../src/cli/exploration-setup.js';
import { executeExploreCommand, type ExploreOptions } from '../../../src/cli/explore-command.js';
import { ExplorationAgent } from '../../../src/exploration/agent.js';
import { runJourneyExploration } from '../../../src/exploration/journey.js';
import { McpConnection } from '../../../src/mcp/playwright-mcp.js';
import { ToolGateway } from '../../../src/mcp/tool-gateway.js';
import { createInitialBudgetState, createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';
import type { JourneyRecord } from '../../../src/requirements/index.js';

const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const KEY = 'service-desk-journeys#J01';
const J01: JourneyRecord = JSON.parse(readFileSync(join(FIXTURES, 'journey-exploration', 'journeys.json'), 'utf-8')).journeys[KEY];
const ACCOUNTS = [['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']] as const;
const passwordOf = (actorId: string) => `pw-SENTINEL-${actorId}-x7`;
const ENV = Object.fromEntries(ACCOUNTS.flatMap(([name, id]) => [[`SERVICE_DESK_${name}_USERNAME`, id], [`SERVICE_DESK_${name}_PASSWORD`, passwordOf(id)]]));
const BUDGET = {
  maxTotalRequests: 100, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 1_000,
  maxCumulativeInputTokens: 3_000_000, maxCumulativeOutputTokens: 300_000, window: { type: 'rolling', durationHours: 24 },
};

type Step = JourneyRecord['steps'][number];
const step = (number: number, actorId: string, text = `As ${actorId}, do part ${number}.`, citedIds: string[] = []): Step =>
  ({ number, text, action: text, citedIds, actor: actorId, actorId });
/** customer1 (steps 1–2), admin1 (3), customer1 again (4). */
const STEPS = [step(1, 'customer1', undefined, ['SD-009', 'SD-002']), step(2, 'customer1'), step(3, 'admin1', undefined, ['SD-011']), step(4, 'customer1', undefined, ['SD-008', 'SD-002'])];

const TOOLS = ['browser_navigate', 'browser_snapshot', 'browser_navigate_back', 'browser_wait_for', 'browser_click', 'browser_type', 'browser_select_option', 'browser_press_key']
  .map((name) => ({ name, inputSchema: { type: 'object' as const, properties: { target: { type: 'string' }, text: { type: 'string' }, url: { type: 'string' } } } }));
const page = (tree: string): CallToolResult => ({ content: [{ type: 'text', text: `### Page\n- Page URL: http://localhost:4320/login\n### Snapshot\n${tree}` }] });
const SIGN_IN = '- textbox "Username" [ref=e1]\n- textbox "Password" [ref=e2]';

type Output = Record<string, unknown>;
type Body = { instructions: string; input: Output[]; tools?: unknown };
/** One answer of the fake AI, in request order over all agents; a function sees the request. */
type Answer = Output[] | Error | ((body: Body) => Output[] | Promise<Output[]>);
let callId = 0;
const call = (name: string, args: object = {}): Output => {
  const id = `c${++callId}`;
  return { type: 'function_call', id: `fc_${id}`, call_id: id, name, arguments: JSON.stringify(args), status: 'completed' };
};
const snapshots = (n: number) => Array.from({ length: n }, () => call('browser_snapshot'));
/** A final answer whose one blocker is `note`, so that it can be found again. */
const summary = (note: string): Output[] => [{ type: 'message', id: 'm', role: 'assistant', status: 'completed',
  content: [{ type: 'output_text', text: JSON.stringify({ pages: [], blockers: [{ description: note, evidenceIds: [] }] }), annotations: [] }] }];

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
let bodies: Body[];
/** The fake browsers in the order they were opened, with their output folder. */
let browsers: Array<{ dir: string; callTool: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }>;
/** Every fake-browser call and every tool call the fake AI asked for, over all agents. */
let browserCalls: Array<[string, unknown]>;
let requestedCalls: Array<[string, unknown]>;
/** Snapshot texts by the browser's index. */
let shown: Record<number, string>;

const editConfig = (edit: (config: Record<string, any>) => void) => {
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  edit(config);
  writeFileSync(configPath, JSON.stringify(config));
};
const journeyOf = (changes: Partial<JourneyRecord> = {}): JourneyRecord => ({ ...J01, steps: STEPS, paths: [], ...changes });
const writeJourneys = (...journeys: JourneyRecord[]) =>
  writeFileSync(join(workspace, 'requirements', 'journeys.json'), JSON.stringify({ schemaVersion: '1.0', journeys: Object.fromEntries(journeys.map((j) => [j.journeyKey, j])) }));
const writeBudget = (changes: Partial<typeof BUDGET> = {}) => writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({ ...BUDGET, ...changes }));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p14-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['project/requirements', 'project/tests/approved', 'config']) mkdirSync(join(root, dir), { recursive: true });
  copyFileSync(join(FIXTURES, 'service-desk-v1', 'project.config.json'), configPath);
  copyFileSync(join(FIXTURES, 'service-desk-v1', 'registry.json'), join(workspace, 'requirements', 'registry.json'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  editConfig((c) => { c.exploration = { mode: 'interactive' }; c.signInPages = ['/login']; });
  writeJourneys(journeyOf());
  writeBudget();
  writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-test-p14', ...Object.entries(ENV).map(([k, v]) => `${k}=${v}`)].join('\n'));
  logs = '';
  bodies = [];
  browsers = [];
  browserCalls = [];
  requestedCalls = [];
  shown = {};
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  mockConnect();
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/** Every connect opens a fake browser; the one at `failAt` throws instead. */
function mockConnect(failAt = -1) {
  return vi.spyOn(McpConnection, 'connect').mockImplementation(async (launch) => {
    const index = browsers.length;
    const browser = {
      dir: launch.cwd!,
      callTool: vi.fn(async (name: string, args: Record<string, unknown>) => {
        browserCalls.push([name, args]);
        return page(shown[index] ?? SIGN_IN);
      }),
      // A folder may only go once its server has stopped.
      close: vi.fn(async () => { expect(existsSync(launch.cwd!)).toBe(true); }),
    };
    browsers.push(browser);
    if (index === failAt) throw new Error('the server did not start');
    return { listTools: async () => TOOLS, ...browser } as never;
  });
}

const fakeAdapter = (script: Answer[]) => createOpenAIAdapter(() => ({ responses: { create: async (body) => {
  const request = JSON.parse(JSON.stringify(body)) as Body;
  bodies.push(request);
  const next = script.shift() ?? new Error('script exhausted');
  if (next instanceof Error) throw next;
  const output = typeof next === 'function' ? await next(request) : next;
  for (const o of output) if (o.type === 'function_call') requestedCalls.push([String(o.name), JSON.parse(String(o.arguments))]);
  return { id: 'r', status: 'completed', output, usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } } as never;
} } }));
const explore = (script: Answer[] = [], options: Partial<ExploreOptions> = {}) =>
  executeExploreCommand({ configPath, rootDir: root, adapter: fakeAdapter(script), journeyId: 'J01', ...options });

/** The saved records in saving order, by actor. */
function records(): Record<string, any> {
  const dir = join(workspace, 'observations');
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).map((id) => JSON.parse(readFileSync(join(dir, id, 'observations.json'), 'utf-8'))).map((r) => [r.actor, r]));
}
/** Everything one actor's AI was sent; its first goal names it. */
const sentTo = (actorId: string) => bodies.filter((b) => String(b.input[0].content).includes(`You explore as actor ${actorId} `));
const goalsOf = (body: Body) => body.input.filter((i) => i.role === 'user').map((i) => String(i.content));
const resultOf = (id: unknown) => String(bodies.flatMap((b) => b.input).find((i) => i.type === 'function_call_output' && i.call_id === id)?.output);

function expectCleanedUp(count: number): void {
  expect(browsers).toHaveLength(count);
  expect(new Set(browsers.map((b) => b.dir)).size).toBe(count);
  for (const { dir } of browsers) expect(existsSync(dir), dir).toBe(false);
}

const HAPPY = (): Answer[] => [
  snapshots(1), summary('note-customer-1'),
  [...snapshots(1), call('browser_click', { target: 'e1' })], summary('note-admin'),
  snapshots(2), summary('note-customer-2'),
];

describe('agents and browsers', () => {
  it('runs one agent per actor, kept with its browser and conversation when the actor comes back', async () => {
    const listeners = process.listenerCount('SIGINT');
    expect(await explore(HAPPY()), logs).toBe(0);
    expect(McpConnection.connect).toHaveBeenCalledTimes(2);
    expect(browsers.map((b) => b.callTool.mock.calls.length)).toEqual([3, 2]);
    expectCleanedUp(2);
    for (const { close } of browsers) expect(close).toHaveBeenCalledTimes(1);
    expect(process.listenerCount('SIGINT')).toBe(listeners);

    // The second turn of customer1 (request 5) holds its first goal, calls and summary, then its new goal.
    const second = bodies[4];
    expect(goalsOf(second)).toHaveLength(2);
    expect(goalsOf(second)[0]).toBe(goalsOf(bodies[0])[0]);
    expect(goalsOf(second)[1]).toContain('Your steps now: 4\n4. As customer1, do part 4.');
    expect(goalsOf(second)[1]).toContain('3. [admin1] As admin1, do part 3.');
    expect(goalsOf(second)[1]).not.toContain('You explore as');
    expect(JSON.stringify(second.input)).toContain('note-customer-1');
    expect(second.input.filter((i) => i.type === 'function_call_output')).toHaveLength(1);
    expect(JSON.stringify(sentTo('admin1'))).not.toContain('note-customer');
    expect(JSON.stringify(sentTo('customer1'))).not.toContain('note-admin');
    for (const { instructions } of bodies) {
      expect(instructions).toContain('including submitting the forms');
      expect(instructions).not.toContain('Never submit a form');
    }
  });

  it('explores the whole stored J01: seven turns, five browsers', async () => {
    writeJourneys(J01);
    expect(await explore(Array.from({ length: 7 }, (_, i) => summary(`turn-${i + 1}`))), logs).toBe(0);
    expect(logs).toContain('turn 3: worker1, steps 9–14: completed (0/36 tool calls, 1/30 AI requests, 1 blockers)');
    expect(logs).toContain('turn 7: auditor1, steps 28–30: completed (0/30 tool calls, 1/15 AI requests, 1 blockers)');
    expect(Object.keys(records()).sort()).toEqual(['admin1', 'auditor1', 'customer1', 'worker1', 'worker2']);
    expectCleanedUp(5);
  });

  it('makes no browser call of its own: the browsers got exactly the calls the AI asked for, in order', async () => {
    expect(await explore([[call('browser_navigate', { url: 'http://localhost:4320/login' }), ...snapshots(1)], ...HAPPY().slice(1)]), logs).toBe(0);
    expect(browserCalls).toHaveLength(6);
    expect(browserCalls).toEqual(requestedCalls);
  });

  it('gives a kept gateway as many calls in the second turn as in the first', async () => {
    const connection = await McpConnection.connect({ cwd: root } as never);
    const gateway = await ToolGateway.create(connection, { allowedDomains: ['localhost'], maxToolCalls: 200, callTimeoutMs: 1_000, mode: 'interactive', signInPages: ['/login'] });
    const ai = loadAiSetup(root);
    if (!ai.ok) throw new Error(ai.title);
    const { secretContext, provider, budget } = ai.setup;
    const state = { budgetState: createInitialBudgetState(budget.window), toolCalls: 0, deadline: AbortSignal.timeout(60_000) };
    const agent = new ExplorationAgent({
      providerId: provider.providerId, modelId: provider.defaultModelId, secretContext, budgetConfig: budget, gateway, instructions: 'x', state,
      adapter: fakeAdapter([snapshots(3), summary('a'), snapshots(3), summary('b')]),
    });
    const limits = { toolCalls: { max: 3, reason: 'turn_tool_limit', refusal: 'no more' }, aiRequests: { max: 9, reason: 'turn_request_limit' } } as const;
    for (const goal of ['first', 'second']) expect(await agent.turn(goal, limits)).toMatchObject({ stopReason: 'completed', toolCalls: 3, aiRequests: 2 });
    expect(browserCalls).toHaveLength(6);
    expect(agent.result!.toolLog.map((t) => [t.error, t.evidenceId])).toEqual([1, 2, 3, 4, 5, 6].map((n) => [false, `ev-00${n}`]));
    expect(state).toMatchObject({ toolCalls: 6, budgetState: { requestCount: 4 } });
    expect(browsers[0].close).not.toHaveBeenCalled();
  });
});

describe('placeholders and secrets', () => {
  it("types only the agent's own placeholder, and scrubs another actor's password from its page", async () => {
    shown[0] = `${SIGN_IN}\n- text: Seen ${passwordOf('admin1')}`;
    const wrong = call('browser_type', { target: 'e2', text: '{{credential:admin1.password}}' });
    const look = snapshots(1);
    expect(await explore([look, [wrong], [call('browser_type', { target: 'e2', text: '{{credential:customer1.password}}' })], summary('a'), summary('b'), summary('c')]), logs).toBe(0);
    expect(resultOf(wrong.call_id)).toContain('unknown credential placeholder {{credential:admin1.password}}');
    expect(resultOf(look[0].call_id)).toContain('Seen [REDACTED]');
    expect(browserCalls.filter(([name]) => name === 'browser_type')).toEqual([['browser_type', { target: 'e2', text: passwordOf('customer1') }]]);
    for (const [, id] of ACCOUNTS) expect(JSON.stringify(bodies)).not.toContain(passwordOf(id));
  });

  it("scrubs the journey's text for every AI, and offers no other actor's placeholder", async () => {
    // admin1's username is secret and equals its actor ID: its own placeholders must stay usable.
    editConfig((c) => { c.actors.find((a: { actorId: string }) => a.actorId === 'admin1').publicKeys = []; });
    writeJourneys(journeyOf({ steps: STEPS.map((s) => (s.number === 3 ? step(3, 'admin1', `As the admin, type ${passwordOf('admin1')} or {{credential:worker1.password}}.`) : s)) }));
    expect(await explore([summary('a'), summary('b'), summary('c')]), logs).toBe(0);
    for (const body of bodies) {
      expect(JSON.stringify(body)).not.toContain(passwordOf('admin1'));
      expect(goalsOf(body).at(-1)).toContain('As the admin, type [REDACTED] or [REDACTED].');
    }
    const placeholders = bodies.map((b) => [...new Set(goalsOf(b).join().match(/\{\{credential:[^}]+\}\}/g))]);
    const of = (id: string) => [`{{credential:${id}.username}}`, `{{credential:${id}.password}}`];
    expect(placeholders).toEqual([of('customer1'), of('admin1'), of('customer1')]);
  });
});

describe('limits', () => {
  it('stops a turn at its tool limit: the call past it never reaches the browser, and the summary is asked for', async () => {
    const calls = snapshots(31); // a two-step turn has 30
    expect(await explore([calls, summary('partial')])).toBe(1);
    expect(browserCalls).toHaveLength(30);
    expect(resultOf(calls[30].call_id)).toBe('Tool error: turn tool call limit (30) reached');
    expect(bodies[1].tools).toBeUndefined();
    expect(goalsOf(bodies[1]).at(-1)).toContain('An exploration limit has been reached.');
    expect(records().customer1).toMatchObject({ stopReason: 'turn_tool_limit', summary: { blockers: [{ description: 'partial' }] }, usage: { toolCalls: 31, aiRequests: 2 } });
    expect(logs).toContain('turn 1: customer1, steps 1–2: turn_tool_limit (31/30 tool calls, 2/15 AI requests, 1 blockers)');
    expect(logs).toContain('turn 2: admin1, step 3: not run');
    expect(logs).toContain('turn 3: customer1, step 4: not run');
    expectCleanedUp(1);
  });

  it('stops a turn at its request limit, which follows its step count', async () => {
    writeJourneys(journeyOf({ steps: [1, 2, 3, 4].map((n) => step(n, 'customer1')) }));
    expect(await explore([...Array.from({ length: 19 }, () => snapshots(1)), summary('partial')])).toBe(1);
    expect(logs).toContain('turn 1: customer1, steps 1–4: turn_request_limit (19/30 tool calls, 20/20 AI requests, 1 blockers)');
    expect(records().customer1).toMatchObject({ stopReason: 'turn_request_limit', limits: { maxAiRequests: 20 } });
  });

  it('takes the turn limits of the command instead of the defaults, for every turn (Phase 10 T3)', async () => {
    expect(await explore([snapshots(1), snapshots(1), summary('partial')], { maxTurnRequests: 3 })).toBe(1);
    expect(logs).toContain('turn 1: customer1, steps 1–2: turn_request_limit (2/30 tool calls, 3/3 AI requests, 1 blockers)');
    const calls = snapshots(3);
    expect(await explore([snapshots(2), summary('a'), calls, summary('b')], { maxTurnToolCalls: 2 })).toBe(1);
    expect(logs).toContain('turn 1: customer1, steps 1–2: completed (2/2 tool calls,');
    expect(logs).toContain('turn 2: admin1, step 3: turn_tool_limit (3/2 tool calls, 2/15 AI requests, 1 blockers)');
    expect(resultOf(calls[2].call_id)).toBe('Tool error: turn tool call limit (2) reached');
  });

  it('still caps the turn limits of the command by the journey and the budget (Phase 10 T3)', async () => {
    writeBudget({ maxTotalRequests: 20 });
    const calls = snapshots(101);
    expect(await explore([calls, summary('partial')], { maxTurnRequests: 60, maxTurnToolCalls: 200, maxToolCalls: 100 })).toBe(1);
    expect(logs).toContain('turn 1: customer1, steps 1–2: journey_tool_limit (101/100 tool calls, 2/20 AI requests, 1 blockers)');
    expect(resultOf(calls[100].call_id)).toBe('Tool error: journey tool call limit (100) reached');
  });

  it("stops the journey at its tool limit, counted over all agents", async () => {
    const last = snapshots(3);
    expect(await explore([snapshots(3), summary('a'), last, summary('b')], { maxToolCalls: 5 })).toBe(1);
    expect(browserCalls).toHaveLength(5);
    expect(resultOf(last[2].call_id)).toBe('Tool error: journey tool call limit (5) reached');
    expect(logs).toContain('turn 2: admin1, step 3: journey_tool_limit (3/2 tool calls,');
    expect(logs).toContain('turn 3: customer1, step 4: not run');
    expect(logs).toMatch(/Tool calls: +6\/5\n/);
    expect(records()).toMatchObject({ customer1: { stopReason: 'completed', limits: { maxToolCalls: 5 } }, admin1: { stopReason: 'journey_tool_limit' } });
  });

  it('stops the journey at its time limit', async () => {
    const ai = loadAiSetup(root);
    if (!ai.ok) throw new Error(ai.title);
    const { secretContext, provider, budget } = ai.setup;
    const config = loadPhase2ProjectConfig(configPath);
    const late = async () => { await new Promise((r) => setTimeout(r, 300)); return snapshots(1); };
    const run = await runJourneyExploration({
      config, journey: journeyOf(), requirements: JSON.parse(readFileSync(join(workspace, 'requirements', 'registry.json'), 'utf-8')).requirements,
      setupOf: (id) => explorationSetup(config, id, ENV), providerId: provider.providerId, modelId: provider.defaultModelId,
      adapter: fakeAdapter([late, summary('partial')]), secretContext, budgetConfig: budget, maxToolCalls: 200, maxDurationMs: 100, onTurn: () => undefined,
    });
    expect(run.finished.map((f) => [f.turn.turn, f.result.stopReason])).toEqual([[1, 'time_limit']]);
    expect(run.records.map((r) => r.record.stopReason)).toEqual(['time_limit']);
    expect(browserCalls).toEqual([]);
    expectCleanedUp(1);
  });

  it('counts the requests of all agents against one budget', async () => {
    writeBudget({ maxTotalRequests: 4 });
    expect(await explore([snapshots(1), summary('a'), snapshots(1), summary('b')])).toBe(1);
    expect(logs).toContain('Shared budget: 4 AI requests, tokens: input 3000000, output 300000');
    expect(logs).toContain('turn 1: customer1, steps 1–2: completed (1/30 tool calls, 2/4 AI requests');
    expect(logs).toContain('turn 2: admin1, step 3: budget_limit (1/30 tool calls, 2/2 AI requests');
    expect(logs).toMatch(/AI requests: +4\/4\n/);
    expect(records()).toMatchObject({ customer1: { usage: { aiRequests: 2, inputTokens: 20 } }, admin1: { stopReason: 'budget_limit', usage: { aiRequests: 2 } } });
  });

  it('stops with budget_limit when the token budget refuses a request', async () => {
    writeBudget({ maxCumulativeInputTokens: 50 });
    expect(await explore()).toBe(1);
    expect(logs).toMatch(/turn 1: customer1, steps 1–2: budget_limit \(0\/30 tool calls, 0\/15 AI requests, 0 blockers\): QUOTA_EXCEEDED/);
    expect(bodies).toEqual([]);
  });
});

describe('failures and cleanup', () => {
  it('stops at a failing turn and keeps the records so far', async () => {
    expect(await explore([snapshots(1), summary('a'), new Error('the AI is down')])).toBe(1);
    expect(logs).toContain('turn 2: admin1, step 3: ai_error');
    expect(logs).toContain('turn 3: customer1, step 4: not run');
    expect(records()).toMatchObject({ customer1: { stopReason: 'completed' }, admin1: { stopReason: 'ai_error', summary: null } });
    expectCleanedUp(2);
    for (const { close } of browsers) expect(close).toHaveBeenCalledTimes(1);
  });

  it('saves the records of agents with a finished turn when an error is thrown inside a turn', async () => {
    const original = ToolGateway.prototype.call;
    vi.spyOn(ToolGateway.prototype, 'call').mockImplementation(function (this: ToolGateway, ...args) {
      if (browserCalls.length === 1) throw new Error('broken gateway');
      return original.apply(this, args);
    });
    expect(await explore(HAPPY())).toBe(1);
    expect(logs).toContain('turn 2: admin1, step 3: failed: broken gateway');
    expect(logs).toContain('turn 3: customer1, step 4: not run');
    expect(Object.keys(records())).toEqual(['customer1']);
    expectCleanedUp(2);
    for (const { close } of browsers) expect(close).toHaveBeenCalledTimes(1);
  });

  it("removes every folder when a later actor's browser does not start", async () => {
    vi.mocked(McpConnection.connect).mockRestore();
    mockConnect(1);
    expect(await explore(HAPPY())).toBe(1);
    expect(logs).toContain('turn 2: admin1, step 3: failed: the server did not start');
    expect(records().customer1.stopReason).toBe('completed');
    expectCleanedUp(2);
    expect(browsers[0].close).toHaveBeenCalledTimes(1);
  });

  it('closes every browser and removes every folder on Ctrl+C before it exits', async () => {
    const existing = process.listeners('SIGINT');
    const foldersAtExit: boolean[] = [];
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => { foldersAtExit.push(...browsers.map((b) => existsSync(b.dir))); }) as never);
    const interrupt = () => {
      const [handler, ...more] = process.listeners('SIGINT').filter((l) => !existing.includes(l));
      expect(more).toEqual([]); // registered once, for all browsers
      handler('SIGINT');
      return summary('b');
    };
    await explore([summary('a'), interrupt, summary('c')]);
    expect(exit).toHaveBeenCalledWith(130);
    expect(foldersAtExit).toEqual([false, false]);
    for (const { close } of browsers) expect(close).toHaveBeenCalledTimes(1);
    expect(bodies).toHaveLength(2); // no further turn
  });
});

describe('records', () => {
  it("names the actor, the run and the agent's own turns, evidence, usage and requirements", async () => {
    expect(await explore(HAPPY()), logs).toBe(0);
    const { customer1, admin1 } = records();
    const { runId } = customer1.journey;
    expect(runId).toMatch(/^jrn-\d{8}T\d{6}Z-[0-9a-f]{6}$/);
    expect(customer1).toMatchObject({
      schemaVersion: 3, startUrl: 'http://localhost:4320', requirementIds: ['SD-002', 'SD-008', 'SD-009'], stopReason: 'completed',
      usage: { aiRequests: 4, toolCalls: 3, inputTokens: 40, outputTokens: 20 },
      limits: { maxToolCalls: 200, maxDurationMs: 1_800_000, maxAiRequests: 15, budget: { maxTotalRequests: 100 } },
      summary: { blockers: [{ description: 'note-customer-2' }] },
    });
    const about = { runId, key: KEY, journeyId: 'J01', contentVersion: 1 };
    expect(customer1.journey).toEqual({ ...about, turns: [{ turn: 1, steps: [1, 2], stopReason: 'completed' }, { turn: 3, steps: [4], stopReason: 'completed' }] });
    expect(customer1.evidence.map((e: { id: string }) => e.id)).toEqual(['ev-001', 'ev-002', 'ev-003']);
    expect(admin1.journey).toEqual({ ...about, turns: [{ turn: 2, steps: [3], stopReason: 'completed' }] });
    expect(admin1).toMatchObject({ requirementIds: ['SD-011'], usage: { aiRequests: 2, toolCalls: 2 }, evidence: [{ id: 'ev-001' }] });

    expect(logs).toContain('turn 1: customer1, steps 1–2: completed (1/30 tool calls, 2/15 AI requests, 1 blockers)');
    expect(logs).toMatch(/Tool calls: +5\/200\n/);
    expect(logs).toMatch(/Time: +0\.\d\/30 minutes\n/);
    expect(logs).toMatch(/AI requests: +6\/100\n/);
    expect(logs).toMatch(/Tokens: +input 60\/3000000, output 30\/300000\n/);
    expect(logs).toContain(`Run ID:        ${runId}`);
    expect(logs).toContain(`--observations ${customer1.explorationId},${admin1.explorationId}`);
  });

  it('leaves a plain exploration without a journey field', async () => {
    expect(await explore([summary('a')], { journeyId: undefined, actorId: 'admin1' }), logs).toBe(0);
    expect(records().admin1).not.toHaveProperty('journey');
  });
});

describe('refusals before AI setup and MCP start', () => {
  const twin = (changes: Partial<JourneyRecord>) => journeyOf({ journeyKey: 'other-doc#J01', documentId: 'other-doc', ...changes });
  it.each<[string, () => void, string, string?]>([
    ['no journeys.json', () => rmSync(join(workspace, 'requirements', 'journeys.json')), 'this project has no journeys'],
    ['an unknown journey', () => undefined, 'unknown journey J99', 'J99'],
    ['a retired journey', () => writeJourneys(journeyOf({ status: 'retired' })), 'journey J01 is retired'],
    ['an ambiguous ID', () => writeJourneys(journeyOf(), twin({})), `use the full key\n\n  Details: ${KEY}, other-doc#J01`],
    ['a journey with problems', () => writeJourneys(journeyOf({ problems: [{ kind: 'j6', line: 40, message: '"Bob" is no actor', text: 'x' }] })), 'j6, line 40: "Bob" is no actor'],
    ['a step without a matched actor', () => writeJourneys(journeyOf({ steps: [...STEPS, { ...step(5, 'x'), actorId: null }] })), 'steps without a matched actor\n\n  Details: Steps 5'],
    ['an actor that left the config', () => writeJourneys(journeyOf({ steps: [...STEPS, step(5, 'worker9')] })), 'not in the project configuration\n\n  Details: worker9'],
    ['a retired requirement', () => writeJourneys(journeyOf({ steps: [step(1, 'customer1', 'x', ['SD-002', 'SD-999'])] })), 'cites unknown or retired requirements\n\n  Details: SD-999'],
    ['read-only exploration', () => editConfig((c) => { delete c.exploration; }), 'journey exploration needs exploration.mode interactive'],
  ])('refuses %s', async (_name, prepare, message, journeyId = 'J01') => {
    rmSync(join(root, '.env')); // reading it would refuse with another message
    prepare();
    expect(await explore([], { journeyId })).toBe(1);
    expect(logs.replace(/\n +ERROR\n═+\n/, '')).toContain(message);
    expect(McpConnection.connect).not.toHaveBeenCalled();
  });

  it('accepts the full key, and the ID that only one active journey has', async () => {
    writeJourneys(journeyOf({ steps: [step(1, 'customer1')] }), twin({ status: 'retired' }));
    for (const journeyId of [KEY, 'J01']) expect(await explore([summary('a')], { journeyId }), logs).toBe(0);
  });
});

describe('options', () => {
  const parse = (...args: string[]) => parseArgs(['explore', '-c', 'p.json', ...args]);
  it('parses --journey and its limits', () => {
    expect(parse('--journey', 'J01')).toEqual({ command: 'explore', exploreOptions: { configPath: 'p.json', journeyId: 'J01' }, errors: [] });
    expect(parse('--max-minutes', '120', '--journey', KEY, '--max-tool-calls', '500').exploreOptions).toEqual({ configPath: 'p.json', journeyId: KEY, maxToolCalls: 500, maxMinutes: 120 });
    expect(parse('--max-turn-requests', '60', '--journey', 'J01', '--max-turn-tool-calls', '200').exploreOptions).toEqual({ configPath: 'p.json', journeyId: 'J01', maxTurnRequests: 60, maxTurnToolCalls: 200 });
    for (const flag of ['--journey <journeyId>', '--max-tool-calls <n>', '--max-minutes <n>', '--max-turn-requests <n>', '--max-turn-tool-calls <n>']) expect(getHelpText()).toContain(flag);
  });

  it.each<[string[], string]>([
    [['--journey'], '--journey requires a journey ID'],
    [['--journey', 'J01', '--actor', 'admin1'], '--journey cannot be combined with --actor'],
    [['--journey', 'J01', '--requirement', 'SD-001'], '--journey cannot be combined with --requirement'],
    [['--start', 'http://localhost/', '--journey', 'J01'], '--journey cannot be combined with --start'],
    [['--max-tool-calls', '10'], '--max-tool-calls is only valid with --journey'],
    [['--max-minutes', '10', '--actor', 'admin1'], '--max-minutes is only valid with --journey'],
    ...['0', '501', '1.5', '-3', 'ten', ''].map((n): [string[], string] => [['--journey', 'J01', '--max-tool-calls', n], '--max-tool-calls requires a whole number from 1 to 500']),
    ...['0', '121'].map((n): [string[], string] => [['--journey', 'J01', '--max-minutes', n], '--max-minutes requires a whole number from 1 to 120']),
    ...(['requests', 'tool-calls'] as const).flatMap((what): Array<[string[], string]> => {
      const [flag, max] = [`--max-turn-${what}`, what === 'requests' ? 60 : 200];
      return [[[flag, '10'], `${flag} is only valid with --journey`], ...['0', String(max + 1), 'ten'].map((n): [string[], string] => [['--journey', 'J01', flag, n], `${flag} requires a whole number from 1 to ${max}`])];
    }),
  ])('refuses %j', (args, message) => {
    expect(parse(...args).errors[0]).toContain(message);
  });

  it('applies --max-minutes to the journey', async () => {
    expect(await explore(HAPPY(), { maxMinutes: 2 }), logs).toBe(0);
    expect(records().admin1.limits.maxDurationMs).toBe(120_000);
  });
});
