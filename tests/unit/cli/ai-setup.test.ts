/**
 * Unit tests for loadAiSetup (Task T10a): the adapter is chosen from config/ai-providers.json.
 *
 * Builds a temporary root with the platform's provider config, the example budget and a
 * .env with a test key. No network calls are made.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadAiSetup } from '../../../src/cli/ai-setup.js';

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
});
