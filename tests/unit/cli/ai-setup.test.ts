/**
 * Unit tests for loadAiSetup (Task T10a): the adapter is chosen from config/ai-providers.json.
 *
 * Builds a temporary root with the platform's provider config, the example budget and a
 * .env with a test key. No network calls are made.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectAiSetup, loadAiSetup } from '../../../src/cli/ai-setup.js';

describe('loadAiSetup', () => {
  let root: string;

  beforeEach(() => {
    root = join(tmpdir(), `qa-ai-setup-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(join(root, 'config'), { recursive: true });
    copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    copyFileSync(join(process.cwd(), 'config', 'ai-budget.example.json'), join(root, 'config', 'ai-budget.json'));
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-ai-setup-key\n');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(root, { recursive: true, force: true });
  });

  it('returns the adapter for the configured openai-responses provider', () => {
    const result = loadAiSetup(root);

    expect(result.ok ? result.setup.adapter?.adapterType : result.title).toBe('openai-responses');
  });

  it('refuses another adapter type, after the budget check', () => {
    const configPath = join(root, 'config', 'ai-providers.json');
    const config = JSON.parse(readFileSync(configPath, 'utf-8'));
    config.providers[0].adapterType = 'anthropic-messages';
    writeFileSync(configPath, JSON.stringify(config));

    expect(loadAiSetup(root)).toEqual({ ok: false, title: 'only the openai-responses adapter is supported, not anthropic-messages' });

    rmSync(join(root, 'config', 'ai-budget.json'));
    expect(loadAiSetup(root)).toMatchObject({ ok: false, title: 'no valid budget' });
  });

  it('refuses a baseUrl in config/ai-providers.json (DEC-047)', () => {
    const configPath = join(root, 'config', 'ai-providers.json');
    const config = JSON.parse(readFileSync(configPath, 'utf-8'));
    config.providers[0].baseUrl = 'https://proxy.example/v1';
    writeFileSync(configPath, JSON.stringify(config));

    expect(loadAiSetup(root)).toEqual({
      ok: false,
      title: 'config/ai-providers.json may not set baseUrl; set AI_PROVIDER_OPENAI_BASE_URL in .env instead',
    });
  });

  it('refuses an AI_PROVIDER_OPENAI_BASE_URL in .env that is not https://', () => {
    appendFileSync(join(root, '.env'), 'AI_PROVIDER_OPENAI_BASE_URL=http://proxy.example/v1\n');

    expect(loadAiSetup(root)).toEqual({
      ok: false,
      title: 'AI_PROVIDER_OPENAI_BASE_URL in .env must be an https:// address without a user name, password, query or fragment',
    });
  });

  it('sends the request to the https:// address set in .env, the address it reports', async () => {
    appendFileSync(join(root, '.env'), 'AI_PROVIDER_OPENAI_BASE_URL=https://proxy.example/v1\n');
    const inspected = inspectAiSetup(root);
    if (!inspected.ok) throw new Error(inspected.title);
    const { facts } = inspected;

    expect(facts.adapter).toMatchObject({
      ok: true,
      baseURL: 'https://proxy.example/v1',
      baseURLSource: 'from .env AI_PROVIDER_OPENAI_BASE_URL',
    });
    if (!facts.adapter.ok) throw new Error(facts.adapter.reason);

    const fetchStub = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify({ id: 'r', object: 'response', status: 'completed', output: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchStub);
    await facts.adapter.adapter.execute(
      { providerId: 'openai', messages: [{ role: 'user', content: 'Hi' }] },
      {
        providerConfig: facts.provider,
        apiKey: 'sk-test',
        signal: new AbortController().signal,
        isCancellation: false,
        options: {},
        platformRequestId: 'p1',
        attemptNumber: 1,
      }
    );

    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(String(fetchStub.mock.calls[0][0])).toMatch(/^https:\/\/proxy\.example\/v1\//);
  });
});
