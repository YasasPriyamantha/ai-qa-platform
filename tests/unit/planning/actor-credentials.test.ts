/**
 * Unit tests for actors and public usernames in the commands (Phase 9 task P4, DEC-051 items 1 and 2).
 *
 * Each test copies a project config and its requirement registry into os.tmpdir() and writes a .env there with the
 * public demo values. The AI adapter, the MCP connection and the Playwright runner are fakes.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { CallToolResult } from '@modelcontextprotocol/client';
import { executeExploreCommand } from '../../../src/cli/explore-command.js';
import { executeGenerateCommand } from '../../../src/cli/generate-command.js';
import { executePlanCommand } from '../../../src/cli/plan-command.js';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executeRunCommand } from '../../../src/cli/run-command.js';
import { executeValidateCommand } from '../../../src/cli/validate-command.js';
import { McpConnection } from '../../../src/mcp/playwright-mcp.js';
import { ToolGateway } from '../../../src/mcp/tool-gateway.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';
import { reconcileRunResult } from '../../../src/reporting/index.js';
import { runPlaywrightTests } from '../../../src/test-execution/index.js';

vi.mock('../../../src/test-execution/index.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), runPlaywrightTests: vi.fn(), checkTargetReachable: vi.fn(async () => null),
}));
vi.mock('../../../src/reporting/index.js', async (importOriginal) => ({ ...(await importOriginal<object>()), reconcileRunResult: vi.fn() }));

/** A Service Desk demo password, read from the README's accounts table: only the demo app's own test repeats them. */
function passwordOf(account: string): string {
  const readme = readFileSync(join(process.cwd(), 'demo-apps', 'service-desk', 'README.md'), 'utf-8');
  const password = new RegExp(`^\\| ${account} +\\| \\w+ +\\| \`([^\`]+)\``, 'm').exec(readme)?.[1];
  if (!password) throw new Error(`no password for ${account} in the README`);
  return password;
}

const ENV = [
  'AI_ENABLED=true', 'OPENAI_API_KEY=sk-test-p4',
  'SAUCEDEMO_STANDARD_USER_USERNAME=standard_user', 'SAUCEDEMO_STANDARD_USER_PASSWORD=secret_sauce',
  'SAUCEDEMO_LOCKED_OUT_USERNAME=locked_out_user', 'SAUCEDEMO_LOCKED_OUT_PASSWORD=secret_sauce',
  ...[['CUSTOMER', 'customer1'], ['CUSTOMER2', 'customer2'], ['ADMIN', 'admin1'], ['WORKER1', 'worker1'], ['WORKER2', 'worker2'], ['AUDITOR', 'auditor1']]
    .flatMap(([name, account]) => [`SERVICE_DESK_${name}_USERNAME=${account}`, `SERVICE_DESK_${name}_PASSWORD=${passwordOf(account)}`]),
];

let root: string;
let workspace: string;
let configPath: string;
let logs: string;

function useProject(project: string): void {
  const source = project === 'service-desk' ? join(process.cwd(), 'tests', 'fixtures', 'service-desk-v1') : join(process.cwd(), 'project-data', project);
  for (const dir of ['requirements', 'tests/approved', 'specs/candidates', 'releases', 'docs']) mkdirSync(join(workspace, dir), { recursive: true });
  copyFileSync(join(source, 'project.config.json'), configPath);
  copyFileSync(join(source, ...(project === 'service-desk' ? [] : ['requirements']), 'registry.json'), join(workspace, 'requirements', 'registry.json'));
}
function writeAiConfig(): void {
  mkdirSync(join(root, 'config'));
  copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
  writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
    maxTotalRequests: 5, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
    maxCumulativeInputTokens: 100_000, maxCumulativeOutputTokens: 20_000, window: { type: 'rolling', durationHours: 24 },
  }));
}
const editConfig = (edit: (config: Record<string, any>) => void) => {
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  edit(config);
  writeFileSync(configPath, JSON.stringify(config));
};
/** Today's old shape: each actor of the SauceDemo config back as a role with credentials. */
const toOldShape = () => editConfig((c) => {
  c.roles = c.actors.map(({ actorId, name, credentials, storageStatePath }: Record<string, unknown>) => ({ roleId: actorId, name, credentials, storageStatePath }));
  delete c.actors;
});

const step = (action: string, target: [string, string] | null, value: string | null = null, assertion: string | null = null) =>
  ({ action, target: target && { role: target[0], name: target[1] }, value, assertion });
const signIn = (actorId: string, button: string) => [
  step('goto', null, '/'),
  step('fill', ['textbox', 'Username'], `{{credential:${actorId}.username}}`),
  step('fill', ['textbox', 'Password'], `{{credential:${actorId}.password}}`),
  step('click', ['button', button]),
];
const planned = (steps: object[], expectedResults: Array<[string, string]>, title = 'Scenario') => ({
  title, requirementIds: [...new Set(expectedResults.map(([id]) => id))], categories: ['functional'], priority: 'high', risk: 'medium', role: null,
  preconditions: [], testData: [], steps, expectedResults: expectedResults.map(([requirementId, quote]) => ({ requirementId, quote })), questions: [],
});
function writePlan(projectId: string, scenarios: Array<ReturnType<typeof planned>>): void {
  writeFileSync(join(workspace, 'specs', 'candidates', 'plan-p4.json'), JSON.stringify({
    schemaVersion: 1, planId: 'plan-p4', projectId, status: 'draft', createdAt: '2026-12-24T00:00:00.000Z',
    requirementIds: [], excluded: [], explorationIds: ['exp-1'], provider: { providerId: 'openai', modelId: 'test' },
    limits: { maxScenarios: 20, maxAiRequests: 1 }, usage: { aiRequests: 1, inputTokens: 1, outputTokens: 1 },
    stopReason: 'completed', error: null, rejected: [], notCovered: [], conflicts: [], questions: [],
    scenarios: scenarios.map((s, i) => ({
      ...s, scenarioId: `SCN-000${i + 1}`, status: 'draft', requirementVersions: Object.fromEntries(s.requirementIds.map((id) => [id, 1])),
      steps: s.steps.map((st) => ({ ...st, locatorSource: (st as { target: unknown }).target ? 'evidence' : null })),
    })),
  }));
}
const generate = () => executeGenerateCommand({ configPath, planId: 'plan-p4', replace: false, rootDir: root });
const candidate = (n = 1) => readFileSync(join(workspace, 'tests', 'candidates', `SCN-000${n}.spec.ts`), 'utf-8');

const SAUCE_LOGIN = planned([...signIn('standard_user', 'Login'), step('expect', null, 'Products', 'text')], [['REQ-001', 'the page shows the title `Products`']]);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p4-'));
  workspace = join(root, 'project');
  configPath = join(workspace, 'project.config.json');
  writeFileSync(join(root, '.env'), ENV.join('\n'));
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.mocked(runPlaywrightTests).mockReset();
  rmSync(root, { recursive: true, force: true });
});

// The TypeScript check of `generate` starts tsc as a separate process.
describe('generate', { timeout: 30_000 }, () => {
  it('generates a SauceDemo sign-in as standard_user with the committed config', () => {
    useProject('saucedemo');
    writePlan('saucedemo', [SAUCE_LOGIN]);
    expect(generate(), logs).toBe(0);
    expect(candidate()).toContain(".fill(credential(page, 'SAUCEDEMO_STANDARD_USER_USERNAME', process.env.SAUCEDEMO_STANDARD_USER_USERNAME));");
    expect(candidate()).not.toContain('secret_sauce');
  });

  it('still refuses the same scenario with the old-shape config, whose usernames are secret', () => {
    useProject('saucedemo');
    toOldShape();
    writePlan('saucedemo', [SAUCE_LOGIN]);
    expect(generate()).toBe(1);
    expect(logs).toContain('forbidden pattern: literal value of credential SAUCEDEMO_STANDARD_USER_USERNAME');
  });

  it('generates a Service Desk scenario that selects worker1 and expects "Signed in as customer1"', () => {
    useProject('service-desk');
    writePlan('service-desk', [planned(
      [...signIn('customer1', 'Sign in'), step('select', ['combobox', 'Worker'], 'worker1'), step('expect', null, 'Signed in as customer1', 'text'), step('expect', null, 'Assigned worker: worker1', 'text')],
      [['SD-003', 'Signed in as customer1'], ['SD-013', 'Assigned worker: worker1']])]);
    expect(generate(), logs).toBe(0);
    expect(candidate()).toContain(".selectOption('worker1');");
    expect(candidate()).toContain("new RegExp('(?<![\\\\p{L}\\\\p{N}_])Signed\\\\s+in\\\\s+as\\\\s+customer1(?![\\\\p{L}\\\\p{N}_])', 'u')");
  });

  it('still refuses a password value, and a placeholder of an unknown actor or key', () => {
    useProject('service-desk');
    const check = step('expect', null, 'Signed in as customer1', 'text');
    const scenario = (value: string) => planned([step('goto', null, '/'), step('fill', ['textbox', 'Username'], value), check], [['SD-003', 'Signed in as customer1']]);
    writePlan('service-desk', [
      planned([step('goto', null, '/'), check], [['SD-003', 'Signed in as customer1']], `Sign in with ${passwordOf('customer1')}`),
      scenario('{{credential:customer.username}}'), scenario('{{credential:customer1.token}}'),
    ]);
    expect(generate()).toBe(1);
    expect(logs).toMatch(/SCN-0001: .*literal value of credential SERVICE_DESK_CUSTOMER_PASSWORD/);
    expect(logs).toContain('SCN-0002: step 2: unknown credential {{credential:customer.username}}');
    expect(logs).toContain('SCN-0003: step 2: unknown credential {{credential:customer1.token}}');
    expect(existsSync(join(workspace, 'tests', 'candidates', 'SCN-0001.spec.ts'))).toBe(false);
  });

  it('validate redacts a password in a failure reason and leaves a public username', async () => {
    useProject('saucedemo');
    writePlan('saucedemo', [SAUCE_LOGIN]);
    expect(generate(), logs).toBe(0);
    vi.mocked(runPlaywrightTests).mockResolvedValue({ runId: 'run-1', runDirectory: join(root, 'run-1'), processResult: {} } as never);
    vi.mocked(reconcileRunResult).mockReturnValue({
      runStatus: 'failed', primaryMessage: 'Tests failed',
      parsedReport: { tests: [{ file: 'tests/candidates/SCN-0001.spec.ts', status: 'failed', error: 'Error: standard_user typed secret_sauce' }] },
    } as never);
    expect(await executeValidateCommand({ configPath, planId: 'plan-p4', rootDir: root })).toBe(1);
    expect(logs).toContain('Error: standard_user typed ***');
    expect(logs).not.toContain('secret_sauce');
  });
});

describe('plan', () => {
  it('lists the actors for the model and accepts a sign-in by any actor with the requirement\'s role', async () => {
    useProject('service-desk');
    editConfig((c) => { c.actors[1].aliases = ['Second customer']; });
    writeAiConfig();
    const observation = join(workspace, 'observations', 'exp-1');
    mkdirSync(observation, { recursive: true });
    writeFileSync(join(observation, 'observations.json'), JSON.stringify({ schemaVersion: 2, explorationId: 'exp-1', startUrl: 'http://localhost:4320/', pagesVisited: [], evidence: [] }));
    const requirements = JSON.parse(readFileSync(join(workspace, 'requirements', 'registry.json'), 'utf-8')).requirements;
    const sd = Object.values<{ requirementId: string; role?: string; expectedResult: string }>(requirements).find((r) => r.role === 'customer')!;
    const quote = sd.expectedResult.slice(0, 40);
    const as = (actorId: string) => planned([...signIn(actorId, 'Sign in'), step('expect', null, quote, 'text')], [[sd.requirementId, quote]], `As ${actorId}`);
    let body = '';
    const adapter = createOpenAIAdapter(() => ({ responses: { create: async (request) => {
      body = JSON.stringify(request);
      const text = JSON.stringify({ scenarios: [as('customer1'), as('customer2'), as('worker1')], conflicts: [], questions: [] });
      return { id: 'r', status: 'completed', output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } as never;
    } } }));
    expect(await executePlanCommand({ configPath, rootDir: root, adapter, requirementIds: [sd.requirementId], explorationIds: ['exp-1'] }), logs).toBe(0);

    const dir = join(workspace, 'specs', 'candidates');
    const set = JSON.parse(readFileSync(join(dir, readdirSync(dir)[0]), 'utf-8'));
    expect(set.scenarios.map((s: { title: string }) => s.title)).toEqual(['As customer1', 'As customer2']);
    expect(set.rejected).toEqual([{ title: 'As worker1', reasons: [`requirement ${sd.requirementId} has role customer, but the scenario signs in only with another role's credential placeholders`] }]);
    expect(body).toContain('- customer2: role customer; aliases: Second customer; placeholders: {{credential:customer2.username}}, {{credential:customer2.password}}');
    for (const hidden of [passwordOf('customer2'), 'SERVICE_DESK_']) expect(body).not.toContain(hidden);
  });
});

describe('explore and the gateway', () => {
  const tools = ['browser_navigate', 'browser_snapshot', 'browser_navigate_back', 'browser_wait_for', 'browser_click', 'browser_type', 'browser_select_option', 'browser_press_key']
    .map((name) => ({ name, inputSchema: { type: 'object' as const, properties: { target: { type: 'string' }, text: { type: 'string' } } } }));
  const ok = (text: string): CallToolResult => ({ content: [{ type: 'text', text }] });

  it('substitutes secret and public values, scrubs only the secret one, and refuses unknown placeholders', async () => {
    const password = passwordOf('customer1');
    const callTool = vi.fn(async () => ok(`### Page\n- Page URL: http://localhost:4320/\n### Snapshot\n- text: Signed in as customer1 with ${password}\n- textbox "Username" [ref=e1]`));
    const gateway = await ToolGateway.create({ listTools: async () => tools, callTool }, {
      allowedDomains: ['localhost'], maxToolCalls: 10, callTimeoutMs: 1000, mode: 'interactive', signInPages: ['http://localhost:4320/'],
      credentials: { customer1: { password } }, publicCredentials: { customer1: { username: 'customer1' } },
    });
    const call = async (name: string, args: object) => (await gateway.call({ id: 'c', name, arguments: JSON.stringify(args) })).result.content as string;
    expect(await call('browser_snapshot', {})).toContain('Signed in as customer1 with [REDACTED]');
    for (const [key, value] of [['username', 'customer1'], ['password', password]]) {
      await call('browser_type', { target: 'e1', text: `{{credential:customer1.${key}}}` });
      expect(callTool).toHaveBeenLastCalledWith('browser_type', { target: 'e1', text: value }, expect.anything());
    }
    for (const unknown of ['{{credential:customer9.username}}', '{{credential:customer1.token}}']) {
      expect(await call('browser_type', { target: 'e1', text: unknown })).toContain(`unknown credential placeholder ${unknown}`);
    }
    expect(callTool).toHaveBeenCalledTimes(3);
  });

  it('types a public value only on a sign-in page', async () => {
    const callTool = vi.fn(async () => ok('### Page\n- Page URL: http://localhost:4320/other\n### Snapshot\n- textbox "Username" [ref=e1]'));
    const gateway = await ToolGateway.create({ listTools: async () => tools, callTool }, {
      allowedDomains: ['localhost'], maxToolCalls: 10, callTimeoutMs: 1000, mode: 'interactive', signInPages: ['/login'], publicCredentials: { customer1: { username: 'customer1' } },
    });
    await gateway.call({ id: 'c', name: 'browser_snapshot', arguments: '{}' });
    const typed = await gateway.call({ id: 'c', name: 'browser_type', arguments: JSON.stringify({ target: 'e1', text: '{{credential:customer1.username}}' }) });
    expect(typed.result.content).toContain('is not a sign-in page');
    expect(callTool).toHaveBeenCalledTimes(1);
  });

  it('explore gives the gateway each actor\'s secret and public values apart', async () => {
    useProject('saucedemo');
    writeAiConfig();
    vi.spyOn(McpConnection, 'connect').mockResolvedValue({ close: async () => undefined } as never);
    const create = vi.spyOn(ToolGateway, 'create').mockRejectedValue(new Error('stopped by the test'));
    const explore = () => executeExploreCommand({ configPath, rootDir: root, actorId: 'standard_user', adapter: { execute: vi.fn() } as never });
    const password = { password: 'secret_sauce' };
    expect(await explore()).toBe(1);
    const optionsOf = (n: number) => { const { credentials, publicCredentials, scrubOnly } = create.mock.calls[n][1]; return { credentials, publicCredentials, scrubOnly }; };
    expect(optionsOf(0)).toEqual({
      credentials: { standard_user: password },
      publicCredentials: { standard_user: { username: 'standard_user' } },
      scrubOnly: { locked_out_user: password },
    });
    toOldShape();
    expect(await explore()).toBe(1);
    expect(optionsOf(1)).toEqual({
      credentials: { standard_user: { username: 'standard_user', ...password } },
      publicCredentials: {},
      scrubOnly: { locked_out_user: { username: 'locked_out_user', ...password } },
    });
  });
});

describe('run and requirements import', () => {
  it('run --release refuses a new-shape config with a missing variable, naming the actor', async () => {
    useProject('service-desk');
    vi.stubEnv('SERVICE_DESK_CUSTOMER2_PASSWORD', '');
    writeFileSync(join(root, '.env'), ENV.filter((l) => !l.startsWith('SERVICE_DESK_CUSTOMER2_PASSWORD')).join('\n'));
    const release = join(workspace, 'releases', 'v1.json');
    copyFileSync(join(process.cwd(), 'project-data', 'service-desk', 'releases', 'v1.json'), release);
    const before = readFileSync(release, 'utf-8');
    expect(await executeRunCommand(configPath, root, 'v1')).toBe(1);
    expect(logs).toContain('Run refused: role credential variables not set in .env or the environment: SERVICE_DESK_CUSTOMER2_PASSWORD (actor customer2)');
    expect(runPlaywrightTests).not.toHaveBeenCalled();
    expect(readFileSync(release, 'utf-8')).toBe(before);
  });

  it('requirements import reports a Role: that is not configured, and nothing for a configured one (D2d)', () => {
    useProject('saucedemo');
    rmSync(join(workspace, 'requirements', 'registry.json'));
    const doc = (id: string, role: string) => `## ${id}: Title\n\nStatus: Active\nPriority: High\nRole: ${role}\n\n### Description\n\nText.\n\n### Expected result\n\nShown.\n\n`;
    const importDoc = (content: string) => {
      writeFileSync(join(workspace, 'docs', 'requirements.md'), content);
      logs = '';
      return executeRequirementsCommand({ action: 'import', configPath, documentId: 'saucedemo-requirements' });
    };
    expect(importDoc(doc('REQ-001', 'standard_user') + doc('REQ-002', 'manager')), logs).toBe(0);
    expect(logs).toContain('Warning: REQ-002 has Role: manager, which is not a configured role (configured: standard_user, locked_out_user)');
    expect(logs).not.toContain('REQ-001 has Role');
    toOldShape();
    expect(importDoc(doc('REQ-001', 'standard_user')), logs).toBe(0);
    expect(logs).not.toContain('Warning');
  });
});
