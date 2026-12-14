/**
 * Unit tests for the ai-check command (Task N4).
 *
 * The adapter is mocked; no network calls are made.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeAiCheckCommand } from '../../../src/cli/ai-check-command.js';
import { loadAiSetup } from '../../../src/cli/ai-setup.js';
import {
  ResponseBuilder,
  createObservedUsage,
  type AdapterContext,
  type AdapterResult,
  type ModelRequest,
  type ProviderAdapter,
} from '../../../src/model-providers/index.js';

const TEST_KEY = 'sk-test-ai-check-secret-value';

function makeRoot(): string {
  const root = join(tmpdir(), `qa-ai-check-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(join(root, 'config'), { recursive: true });
  copyFileSync(
    join(process.cwd(), 'config', 'ai-providers.json'),
    join(root, 'config', 'ai-providers.json')
  );
  return root;
}

/** Makes the platform's provider, with these changes, the only provider in the config. */
function setProvider(root: string, changes: Record<string, unknown>): void {
  const path = join(root, 'config', 'ai-providers.json');
  const config = JSON.parse(readFileSync(path, 'utf-8'));
  config.providers = [{ ...config.providers[0], ...changes }];
  writeFileSync(path, JSON.stringify(config));
}

function writeEnv(root: string, lines: string[]): void {
  writeFileSync(join(root, '.env'), lines.join('\n') + '\n');
}

function writeBudget(root: string): void {
  copyFileSync(
    join(process.cwd(), 'config', 'ai-budget.example.json'),
    join(root, 'config', 'ai-budget.json')
  );
}

function mockAdapter(): ProviderAdapter & { execute: ReturnType<typeof vi.fn> } {
  const execute = vi.fn(async (request: ModelRequest, context: AdapterContext): Promise<AdapterResult> => {
    const usage = createObservedUsage({ inputTokens: 30, outputTokens: 8, totalTokens: 38 });
    const response = new ResponseBuilder()
      .identity({ providerId: request.providerId, adapterType: 'openai-responses', modelId: request.modelId! })
      .message({ role: 'assistant', content: [{ type: 'text', text: '{"status":"ok"}' }] })
      .finishReason('stop')
      .usage(usage)
      .providerRequestId('req_mock_1')
      .timing({ totalMs: 5, requestedAt: new Date().toISOString(), completedAt: new Date().toISOString() })
      .structuredOutput({ status: 'ok' }, true)
      .build();
    expect(context.apiKey).toBe(TEST_KEY);
    return { success: true, response, observedUsage: usage, sdkRetriesDisabled: true };
  });
  return { adapterType: 'openai-responses', displayName: 'Mock OpenAI', execute };
}

describe('executeAiCheckCommand', () => {
  let root: string;
  let output: string;

  beforeEach(() => {
    root = makeRoot();
    output = '';
    const capture = (...args: unknown[]) => { output += args.join(' ') + '\n'; };
    vi.spyOn(console, 'log').mockImplementation(capture);
    vi.spyOn(console, 'error').mockImplementation(capture);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it('AI disabled: status is printed without a network call, and --live refuses', async () => {
    writeEnv(root, ['AI_ENABLED=false', `OPENAI_API_KEY=${TEST_KEY}`]);
    writeBudget(root);
    const adapter = mockAdapter();

    expect(await executeAiCheckCommand({ live: false, rootDir: root, adapter })).toBe(0);
    expect(output).toContain('openai');
    expect(output).toContain('gpt-6-luna');
    expect(output).toContain('AI enabled:  no');
    expect(output).toContain('OPENAI_API_KEY present');
    expect(output).toContain('Output tokens per request: 1024');

    expect(await executeAiCheckCommand({ live: true, rootDir: root, adapter })).toBe(1);
    expect(output).toContain('AI is disabled');
    expect(adapter.execute).not.toHaveBeenCalled();
    expect(output).not.toContain(TEST_KEY);
  });

  it('missing key: --live refuses before any request', async () => {
    writeEnv(root, ['AI_ENABLED=true']);
    writeBudget(root);
    const adapter = mockAdapter();

    expect(await executeAiCheckCommand({ live: true, rootDir: root, adapter })).toBe(1);
    expect(output).toContain('OPENAI_API_KEY missing');
    expect(output).toContain('API key missing');
    expect(adapter.execute).not.toHaveBeenCalled();
  });

  it('missing budget file: --live refuses before any request', async () => {
    writeEnv(root, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]);
    const adapter = mockAdapter();

    expect(await executeAiCheckCommand({ live: true, rootDir: root, adapter })).toBe(1);
    expect(output).toContain('Budget:      not configured');
    expect(output).toContain('no valid budget');
    expect(adapter.execute).not.toHaveBeenCalled();
  });

  it('successful mocked --live: one request, validated result, usage and duration printed', async () => {
    writeEnv(root, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]);
    writeBudget(root);
    const adapter = mockAdapter();

    expect(await executeAiCheckCommand({ live: true, rootDir: root, adapter })).toBe(0);
    expect(adapter.execute).toHaveBeenCalledTimes(1);
    const request = adapter.execute.mock.calls[0][0] as ModelRequest;
    expect(request.structuredOutput?.schema.id).toBe('ai-check');
    expect(request.options?.maxTokens).toBe(1024);

    expect(output).toContain('Live check passed');
    expect(output).toContain('{"status":"ok"} (validated locally)');
    expect(output).toContain('input 30, output 8, total 38');
    expect(output).toMatch(/Duration:\s+\d+ms/);
    expect(output).toContain('1/1 requests');
    expect(output).not.toContain(TEST_KEY);
  });

  it('shows the address the API key is sent to and where it came from, without --live (DEC-047)', async () => {
    const env = ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`];
    writeEnv(root, env);
    writeBudget(root);
    expect(await executeAiCheckCommand({ live: false, rootDir: root })).toBe(0);
    expect(output).toContain('  API key:     OPENAI_API_KEY present\n  Endpoint:    https://api.openai.com/v1 (official)\n');

    output = '';
    writeEnv(root, [...env, 'AI_PROVIDER_OPENAI_BASE_URL=https://proxy.example/v1']);
    expect(await executeAiCheckCommand({ live: false, rootDir: root })).toBe(0);
    expect(output).toContain('  Endpoint:    https://proxy.example/v1 (from .env AI_PROVIDER_OPENAI_BASE_URL)\n');

    output = '';
    writeEnv(root, [...env, 'AI_PROVIDER_OPENAI_BASE_URL=http://proxy.example/v1']);
    expect(await executeAiCheckCommand({ live: false, rootDir: root })).toBe(0);
    expect(output).toContain(
      '  Endpoint:    not usable (AI_PROVIDER_OPENAI_BASE_URL in .env must be an https:// address without a user name, password, query or fragment)\n'
    );
  });

  it('shared setup: --live refuses with the title and details of loadAiSetup, the status alone exits 0', async () => {
    const cases: Array<[string, (dir: string) => void]> = [
      ['AI disabled', (dir) => { writeEnv(dir, ['AI_ENABLED=false', `OPENAI_API_KEY=${TEST_KEY}`]); writeBudget(dir); }],
      ['key missing', (dir) => { writeEnv(dir, ['AI_ENABLED=true']); writeBudget(dir); }],
      ['budget file missing', (dir) => { writeEnv(dir, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]); }],
      ['unsupported adapter', (dir) => {
        writeEnv(dir, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]);
        writeBudget(dir);
        setProvider(dir, { adapterType: 'anthropic-messages' });
      }],
      ['baseUrl in config', (dir) => {
        writeEnv(dir, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]);
        writeBudget(dir);
        setProvider(dir, { baseUrl: 'https://proxy.example/v1' });
      }],
      ['http:// address in .env', (dir) => {
        writeEnv(dir, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`, 'AI_PROVIDER_OPENAI_BASE_URL=http://proxy.example/v1']);
        writeBudget(dir);
      }],
    ];
    for (const [name, prepare] of cases) {
      const dir = makeRoot();
      try {
        prepare(dir);
        const adapter = mockAdapter();
        expect(await executeAiCheckCommand({ live: false, rootDir: dir }), name).toBe(0);

        output = '';
        expect(await executeAiCheckCommand({ live: true, rootDir: dir, adapter }), name).toBe(1);
        expect(adapter.execute, name).not.toHaveBeenCalled();
        const setup = loadAiSetup(dir);
        if (setup.ok) throw new Error(`${name}: loadAiSetup did not refuse`);
        expect(output, name).toContain(`  Live check refused: ${setup.title}\n`);
        if (setup.details) expect(output, name).toContain(`  Details: ${setup.details}\n`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('shared setup: no enabled provider refuses with the loadAiSetup title, also without --live', async () => {
    writeEnv(root, ['AI_ENABLED=true', `OPENAI_API_KEY=${TEST_KEY}`]);
    writeBudget(root);
    setProvider(root, { enabled: false });

    const setup = loadAiSetup(root);
    if (setup.ok) throw new Error('loadAiSetup did not refuse');
    expect(setup.title).toBe('no valid enabled provider in config/ai-providers.json');
    expect(await executeAiCheckCommand({ live: false, rootDir: root })).toBe(1);
    expect(output).toContain(`  AI check refused: ${setup.title}\n`);
  });
});
