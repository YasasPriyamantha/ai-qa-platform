/**
 * Integration test for exploring a journey (Phase 9 task P14, exit criterion 3's exploration half): real Playwright MCP
 * servers, one per actor, on the local Service Desk app, with the OpenAI adapter on a fake SDK client: no live AI.
 *
 * customer1 submits a request and stays signed in, admin1 sees it in its own browser, and customer1 comes back to its
 * kept browser. Works only in os.tmpdir(); the app runs in this process on a random localhost port.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { executeExploreCommand } from '../../../src/cli/explore-command.js';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { McpConnection } from '../../../src/mcp/playwright-mcp.js';
import { createOpenAIAdapter } from '../../../src/model-providers/index.js';

const REPO = process.cwd();
const DEMO_APP = join(REPO, 'demo-apps', 'service-desk');
const TITLE = 'Mend garden gate P14';
const JOURNEYS = `# Test journeys

## J01 — A request reaches the admin

**Actors:** customer1 (asks), admin1 (reads)
**Goal:** The admin sees the customer's request.
**Preconditions:** Signed out.

**Steps and expected results:**
1. As customer1, open \`/login\` and sign in. → The heading "My requests" is shown.
2. Click "New request", type "${TITLE}" into "Title", "The gate is stuck." into "Description" and "2027-03-01" into "Preferred date", and click "Submit request". → The table has a row with "${TITLE}".
3. As admin1, sign in. → The table has a row with "${TITLE}" and "customer1".
4. As customer1, look at "My requests" again. → The header still shows "Signed in as customer1".

**Expected outcome:** Both saw the request.
`;

type Output = Record<string, unknown>;
type Body = { input: Output[] };
const latestSnapshot = (body: Body): string => body.input.filter((i) => i.type === 'function_call_output').map((i) => String(i.output)).reverse().find((t) => t.startsWith('Evidence ID:')) ?? '';
/** The reference of an element in the latest snapshot this agent was sent. */
function refOf(body: Body, role: string, name: string): string {
  const ref = new RegExp(`- ${role} "${name}"(?: \\[(?!ref=)[^\\]]*\\])* \\[ref=([^\\]]+)\\]`).exec(latestSnapshot(body))?.[1];
  if (!ref) throw new Error(`no ${role} "${name}" in the latest snapshot:\n${latestSnapshot(body)}`);
  return ref;
}
let callId = 0;
const call = (name: string, args: object = {}): Output[] => {
  const id = `c${++callId}`;
  return [{ type: 'function_call', id: `fc_${id}`, call_id: id, name, arguments: JSON.stringify(args), status: 'completed' }];
};
const DONE = (): Output[] => [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"pages":[],"blockers":[]}', annotations: [] }] }];

describe('explore --journey (real Playwright MCP, local Service Desk, fake model)', () => {
  let root: string;
  let workspace: string;
  let configPath: string;
  let base: string;
  const servers: Server[] = [];
  let passwords: Record<string, string>;

  beforeAll(async () => {
    const { createServiceDeskHandler } = await import(pathToFileURL(join(DEMO_APP, 'server.mjs')).href) as { createServiceDeskHandler: () => RequestListener };
    const app = createServiceDeskHandler();
    const listen = async (host: string, port: number) => {
      const server = createServer(app);
      await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done); });
      servers.push(server);
      return (server.address() as AddressInfo).port;
    };
    const port = await listen('127.0.0.1', 0);
    await listen('::1', port).catch(() => undefined); // no IPv6 loopback: IPv4 only, as server.mjs does
    base = `http://localhost:${port}`;

    const readme = readFileSync(join(DEMO_APP, 'README.md'), 'utf-8');
    passwords = Object.fromEntries(['customer1', 'admin1'].map((id) => [id, new RegExp(`^\\| ${id} +\\| \\w+ +\\| \`([^\`]+)\``, 'm').exec(readme)![1]]));
    root = mkdtempSync(join(tmpdir(), 'qa-p14-it-'));
    workspace = join(root, 'project');
    configPath = join(workspace, 'project.config.json');
    for (const dir of ['config', 'project/docs', 'project/tests/approved']) mkdirSync(join(root, dir), { recursive: true });
    copyFileSync(join(REPO, 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    writeFileSync(join(root, 'config', 'ai-budget.json'), JSON.stringify({
      maxTotalRequests: 60, maxInputTokensPerRequest: 30_000, maxOutputTokensPerRequest: 4_000,
      maxCumulativeInputTokens: 1_000_000, maxCumulativeOutputTokens: 200_000, window: { type: 'rolling', durationHours: 24 },
    }));
    writeFileSync(join(root, '.env'), ['AI_ENABLED=true', 'OPENAI_API_KEY=sk-fake-p14',
      'SERVICE_DESK_CUSTOMER_USERNAME=customer1', `SERVICE_DESK_CUSTOMER_PASSWORD=${passwords.customer1}`,
      'SERVICE_DESK_ADMIN_USERNAME=admin1', `SERVICE_DESK_ADMIN_PASSWORD=${passwords.admin1}`].join('\n'));
    writeFileSync(configPath, JSON.stringify({
      ...JSON.parse(readFileSync(join(REPO, 'project-data', 'service-desk', 'project.config.json'), 'utf-8')),
      baseUrl: base, signInPages: ['/login'], exploration: { mode: 'interactive' },
      documents: [{ documentId: 'journeys', sourcePath: 'docs/journeys.md', format: 'markdown', kind: 'journeys' }],
    }));
    writeFileSync(join(workspace, 'docs', 'journeys.md'), JOURNEYS);
  }, 60_000);

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((done) => { s.closeAllConnections(); s.close(() => done()); })));
    if (root) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it("carries the request from customer1's browser to admin1's through the app alone, and keeps customer1's browser", async () => {
    let logs = '';
    for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
    const connect = vi.spyOn(McpConnection, 'connect'); // the real one, watched for its folders
    try {
      expect(executeRequirementsCommand({ action: 'import', configPath, documentId: 'journeys' }), logs).toBe(0);

      const signIn = (actorId: string): Array<(body: Body) => Output[]> => [
        () => call('browser_navigate', { url: `${base}/login` }),
        () => call('browser_snapshot'),
        (b) => call('browser_type', { target: refOf(b, 'textbox', 'Username'), text: `{{credential:${actorId}.username}}` }),
        (b) => call('browser_type', { target: refOf(b, 'textbox', 'Password'), text: `{{credential:${actorId}.password}}` }),
        (b) => call('browser_click', { target: refOf(b, 'button', 'Sign in') }),
        () => call('browser_snapshot'),
      ];
      const script = [
        ...signIn('customer1'),
        (b: Body) => call('browser_click', { target: refOf(b, 'link', 'New request') }),
        () => call('browser_snapshot'),
        (b: Body) => call('browser_type', { target: refOf(b, 'textbox', 'Title'), text: TITLE }),
        (b: Body) => call('browser_type', { target: refOf(b, 'textbox', 'Description'), text: 'The gate is stuck.' }),
        (b: Body) => call('browser_type', { target: refOf(b, 'textbox', 'Preferred date'), text: '2027-03-01' }),
        (b: Body) => call('browser_click', { target: refOf(b, 'button', 'Submit request') }),
        () => call('browser_snapshot'),
        DONE, // still signed in
        ...signIn('admin1'), DONE,
        () => call('browser_snapshot'), DONE, // customer1 again, without signing in
      ];
      const bodies: string[] = [];
      const adapter = createOpenAIAdapter(() => ({ responses: { create: async (body) => {
        bodies.push(JSON.stringify(body));
        return { id: 'r', status: 'completed', output: script.shift()!(body as unknown as Body), usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 } } as never;
      } } }));
      const code = await executeExploreCommand({ configPath, rootDir: root, adapter, journeyId: 'J01' });
      expect(code, logs).toBe(0);
      expect(script).toEqual([]);

      const observations = join(workspace, 'observations');
      const records = readdirSync(observations).map((id) => ({ dir: join(observations, id), record: JSON.parse(readFileSync(join(observations, id, 'observations.json'), 'utf-8')) }));
      expect(records.map((r) => r.record.actor).sort()).toEqual(['admin1', 'customer1']);
      const of = (actorId: string) => records.find((r) => r.record.actor === actorId)!;
      const lastSnapshot = (actorId: string) => readFileSync(join(of(actorId).dir, of(actorId).record.evidence.at(-1).file), 'utf-8');
      expect(of('customer1').record.journey.runId).toMatch(/^jrn-/);
      expect(of('admin1').record.journey.runId).toBe(of('customer1').record.journey.runId);
      expect(of('customer1').record.journey.turns.map((t: { steps: number[] }) => t.steps)).toEqual([[1, 2], [4]]);
      for (const { record } of records) expect(record.toolCalls.filter((c: { error: boolean }) => c.error)).toEqual([]);

      // customer1's last snapshot is its second turn's only call: nobody signed in again.
      expect(lastSnapshot('customer1')).toContain('Signed in as customer1');
      expect(lastSnapshot('customer1')).toContain(TITLE);
      expect(lastSnapshot('admin1')).toContain('Signed in as admin1');
      expect(lastSnapshot('admin1')).toContain(`cell "${TITLE}"`);

      const folders = connect.mock.calls.map(([launch]) => launch.cwd!);
      expect(new Set(folders).size).toBe(2);
      for (const folder of folders) expect(existsSync(folder), folder).toBe(false);
      for (const password of Object.values(passwords)) expect(bodies.join('\n')).not.toContain(password);
      process.stdout.write(`customer1, last snapshot:\n${lastSnapshot('customer1')}\nadmin1, last snapshot:\n${lastSnapshot('admin1')}\n${logs}\n`);
    } finally {
      vi.restoreAllMocks();
    }
  }, 180_000);
});
