/**
 * Unit tests for exploring as one actor (Phase 9 task P13, DEC-051 items 1, 2 and 7; exit criterion 5, exploration half).
 *
 * The real explore command, tool gateway and loop on a fake MCP connection and a fake SDK client: no network, no
 * browser, no live AI. The frozen Service Desk config and registry and a fake .env are written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { CallToolResult } from '@modelcontextprotocol/client';
import { parseArgs } from '../../../src/cli/args.js';
import { explorationSetup } from '../../../src/cli/exploration-setup.js';
import { executeExploreCommand } from '../../../src/cli/explore-command.js';
import { McpConnection } from '../../../src/mcp/playwright-mcp.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { loadPhase2ProjectConfig } from '../../../src/projects/index.js';

const SOURCE = join(process.cwd(), 'tests', 'fixtures', 'service-desk-v1');
/** Variable part, actor ID (also the username) and role of the fixture's six accounts. */
const ACCOUNTS = [['CUSTOMER', 'customer1', 'customer'], ['CUSTOMER2', 'customer2', 'customer'], ['ADMIN', 'admin1', 'admin'],
  ['WORKER1', 'worker1', 'worker'], ['WORKER2', 'worker2', 'worker'], ['AUDITOR', 'auditor1', 'auditor']] as const;
const ALL_IDS = ACCOUNTS.map(([, id]) => id).join(', ');
const passwordOf = (actorId: string) => `pw-SENTINEL-${actorId}-x7`;
const ENV = Object.fromEntries(ACCOUNTS.flatMap(([name, id]) =>
  [[`SERVICE_DESK_${name}_USERNAME`, id], [`SERVICE_DESK_${name}_PASSWORD`, passwordOf(id)]]));
/** Actor A, whose values must never be typed, and actor B, who explores. */
const A = 'customer1';
const B = 'worker1';

const TOOLS = ['browser_navigate', 'browser_snapshot', 'browser_navigate_back', 'browser_wait_for', 'browser_click', 'browser_type', 'browser_select_option', 'browser_press_key']
  .map((name) => ({ name, inputSchema: { type: 'object' as const, properties: { target: { type: 'string' }, text: { type: 'string' }, url: { type: 'string' } } } }));
const page = (tree: string): CallToolResult => ({ content: [{ type: 'text', text: `### Page\n- Page URL: http://localhost:4320/\n### Snapshot\n${tree}` }] });
const SIGN_IN = '- textbox "Username" [ref=e1]\n- textbox "Password" [ref=e2]';

type Output = Record<string, unknown>;
const call = (id: string, name: string, args: object = {}): Output =>
  ({ type: 'function_call', id: `fc_${id}`, call_id: id, name, arguments: JSON.stringify(args), status: 'completed' });
const SUMMARY: Output = { type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"pages":[],"blockers":[]}', annotations: [] }] };

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
/** Every request body the fake AI received. */
let bodies: Array<{ input: Output[] }>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p13-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  for (const dir of ['requirements', 'tests/approved']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(SOURCE, 'project.config.json'), configPath);
  copyFileSync(join(SOURCE, 'registry.json'), join(workspace, 'requirements', 'registry.json'));
  editConfig((c) => { c.exploration = { mode: 'interactive' }; });
  mkdirSync(join(root, 'config'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 10, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 300_000, maxCumulativeOutputTokens: 80_000, window: { type: 'rolling', durationHours: 24 },
  }));
  writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-test-p13', ...Object.entries(ENV).map(([k, v]) => `${k}=${v}`)].join('\n'));
  logs = '';
  bodies = [];
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function editConfig(edit: (config: Record<string, any>) => void): void {
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  edit(config);
  writeFileSync(configPath, JSON.stringify(config));
}
/** The old shape: each actor as a role that holds the credentials, all of them secret. */
const toOldShape = () => editConfig((c) => {
  c.roles = c.actors.map(({ actorId, name, credentials }: Record<string, unknown>) => ({ roleId: actorId, name, credentials }));
  delete c.actors;
});

/** Run explore with the fake AI's turns; the fake browser answers snapshots with `snapshots` in turn, then with the sign-in page. */
async function explore(actorId?: string, turns: Output[][] = [], snapshots: string[] = []) {
  const callTool = vi.fn(async (name: string, _args: Record<string, unknown>) => page(name === 'browser_snapshot' ? snapshots.shift() ?? SIGN_IN : SIGN_IN));
  const connect = vi.spyOn(McpConnection, 'connect').mockResolvedValue({ listTools: async () => TOOLS, callTool, close: async () => undefined } as never);
  const script = [...turns, [SUMMARY]];
  const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
    bodies.push(JSON.parse(JSON.stringify(body)));
    return { id: 'r', status: 'completed', output: script.shift()!, usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
  } } }));
  const code = await executeExploreCommand({ configPath, rootDir: root, adapter, requirementIds: ['SD-002'], ...(actorId === undefined ? {} : { actorId }) });
  return { code, callTool, connect };
}
/** The one saved observation record. */
function savedRecord(): Record<string, unknown> {
  const dir = join(workspace, 'observations');
  const ids = readdirSync(dir);
  expect(ids).toHaveLength(1);
  return JSON.parse(readFileSync(join(dir, ids[0], 'observations.json'), 'utf-8'));
}
/** The first message of the first AI request, and the last tool result with this call ID. */
const firstMessage = () => JSON.stringify(bodies[0].input[0]);
const resultOf = (callId: string) => String(bodies.flatMap((b) => b.input).filter((i) => i.type === 'function_call_output' && i.call_id === callId)[0]?.output);

describe('exit criterion 5: an exploration belongs to one actor', () => {
  it("refuses actor A's placeholder in actor B's exploration, types B's, and scrubs A's password from what the AI reads", async () => {
    const { code, callTool } = await explore(B, [
      [call('c1', 'browser_snapshot')],
      [call('c2', 'browser_type', { target: 'e2', text: `{{credential:${A}.password}}` })],
      [call('c3', 'browser_type', { target: 'e2', text: `{{credential:${B}.password}}` })],
      [call('c4', 'browser_snapshot')],
    ], [SIGN_IN, `- text: Seen ${A} with ${passwordOf(A)} and ${B} with ${passwordOf(B)}`]);
    expect(code, logs).toBe(0);

    expect(resultOf('c2')).toContain(`unknown credential placeholder {{credential:${A}.password}}: not this exploration's actor, or no such key, or its value is not set in .env`);
    expect(callTool.mock.calls.filter(([name]) => name === 'browser_type').map(([, args]) => args)).toEqual([{ target: 'e2', text: passwordOf(B) }]);
    expect(JSON.stringify(callTool.mock.calls)).not.toContain(passwordOf(A));
    expect(resultOf('c4')).toContain(`Seen ${A} with [REDACTED] and ${B} with [REDACTED]`);

    const first = firstMessage();
    expect(first).toContain(`You explore as actor ${B} (role worker); its public values: username: ${B}.`);
    expect(first).toContain(`Credential placeholders: {{credential:${B}.username}}, {{credential:${B}.password}}\\n`);
    for (const [, id] of ACCOUNTS.filter(([, other]) => other !== B)) expect(first).not.toContain(`{{credential:${id}.`);
    for (const [, id] of ACCOUNTS) expect(JSON.stringify(bodies)).not.toContain(passwordOf(id));

    expect(savedRecord()).toMatchObject({ schemaVersion: 3, actor: B });
    expect(logs).toMatch(new RegExp(`Actor: +${B}\n`));
  });
});

describe('choosing the actor', () => {
  it.each([[undefined, 'this project has several actors; choose one with --actor: '], ['nobody', 'unknown actor nobody; choose one with --actor: '], ['Worker1', 'unknown actor Worker1; choose one with --actor: ']])(
    'refuses --actor %s in a project with several actors, before .env is read or MCP starts', async (actorId, message) => {
      rmSync(join(root, '.env'));
      const { code, connect } = await explore(actorId);
      expect(code).toBe(1);
      expect(logs).toContain(message + ALL_IDS);
      expect(connect).not.toHaveBeenCalled();
      expect(existsSync(join(workspace, 'observations'))).toBe(false);
    });

  it('also requires --actor for old-shape roles without credentials', async () => {
    editConfig((c) => { c.roles = [{ roleId: 'reader', name: 'Reader', credentials: {} }, { roleId: 'writer', name: 'Writer', credentials: {} }]; delete c.actors; });
    const { code, connect } = await explore();
    expect(code).toBe(1);
    expect(logs).toContain('choose one with --actor: reader, writer');
    expect(connect).not.toHaveBeenCalled();
  });

  it('uses the only actor of a project, and refuses another ID', async () => {
    editConfig((c) => { c.actors = c.actors.slice(0, 1); });
    expect((await explore('worker1')).code).toBe(1);
    expect(logs).toContain(`unknown actor worker1; choose one with --actor: ${A}`);
    expect((await explore()).code, logs).toBe(0);
    expect(firstMessage()).toContain(`You explore as actor ${A} (role customer); its public values: username: ${A}.`);
    expect(savedRecord()).toMatchObject({ schemaVersion: 3, actor: A });
  });

  it('refuses --actor in a project without actors, which explores without placeholders and names no actor', async () => {
    editConfig((c) => { delete c.actors; delete c.roles; });
    expect((await explore(A)).code).toBe(1);
    expect(logs).toContain('this project has no actors');
    expect((await explore()).code, logs).toBe(0);
    expect(firstMessage()).toContain('Credential placeholders: none');
    expect(firstMessage()).not.toContain('You explore as');
    expect(savedRecord()).toMatchObject({ schemaVersion: 3 });
    expect(savedRecord()).not.toHaveProperty('actor');
    expect(logs).toMatch(/Actor: +none\n/);
  });

  it('parses --actor', () => {
    expect(parseArgs(['explore', '-c', 'p.json', '--actor', B])).toEqual({ command: 'explore', exploreOptions: { configPath: 'p.json', actorId: B }, errors: [] });
    for (const bad of [['--actor'], ['--actor', '--start', 'x']]) {
      expect(parseArgs(['explore', '-c', 'p.json', ...bad]).errors).toEqual(['--actor requires an actor ID']);
    }
  });
});

describe('explorationSetup', () => {
  const setupOf = (actorId?: string, env: Record<string, string> = ENV) => explorationSetup(loadPhase2ProjectConfig(configPath), actorId, env);
  const placeholders = [`{{credential:${B}.username}}`, `{{credential:${B}.password}}`];
  const others = ACCOUNTS.map(([, id]) => id).filter((id) => id !== B);

  it('gives actor B its own values, and the secret values of the others only to scrub', () => {
    expect(setupOf(B)).toEqual({
      actorId: B, roleId: 'worker', placeholders,
      credentials: { [B]: { password: passwordOf(B) } },
      publicCredentials: { [B]: { username: B } },
      scrubOnly: Object.fromEntries(others.map((id) => [id, { password: passwordOf(id) }])),
      publicValues: { username: B },
    });
  });

  it('keeps every value of an old-shape config secret', () => {
    toOldShape();
    expect(setupOf(B)).toEqual({
      actorId: B, roleId: B, placeholders,
      credentials: { [B]: { username: B, password: passwordOf(B) } },
      publicCredentials: {},
      scrubOnly: Object.fromEntries(others.map((id) => [id, { username: id, password: passwordOf(id) }])),
      publicValues: {},
    });
  });

  it('is empty without actors, leaves out a value that is not set, and never shows a public value that holds a secret', () => {
    expect(setupOf(B, { ...ENV, SERVICE_DESK_WORKER1_USERNAME: `me-${passwordOf(A)}` })).toMatchObject({ placeholders, publicValues: {} });
    expect(setupOf(B, { ...ENV, SERVICE_DESK_WORKER1_PASSWORD: '' })).toMatchObject({ placeholders: [placeholders[0]], credentials: {} });
    editConfig((c) => { delete c.actors; delete c.roles; });
    expect(setupOf()).toEqual({ credentials: {}, publicCredentials: {}, scrubOnly: {}, placeholders: [], publicValues: {} });
  });
});
