/**
 * Unit tests for the explore command's refusals (Task P4).
 *
 * Each refusal happens before the MCP server is started: no exploration folder
 * is created and the adapter is never called.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { executeExploreCommand } from '../../../src/cli/explore-command.js';
import { McpConnection } from '../../../src/mcp/playwright-mcp.js';
import { globalAdapterRegistry, type ProviderAdapter } from '../../../src/model-providers/index.js';

describe('executeExploreCommand refusals', () => {
  let root: string;
  let configPath: string;
  let errors: string;
  const adapter = { adapterType: 'openai-responses', displayName: 'Never called', execute: vi.fn() } as unknown as ProviderAdapter;

  beforeEach(() => {
    root = join(tmpdir(), `qa-explore-cmd-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(join(root, 'config'), { recursive: true });
    mkdirSync(join(root, 'project', 'tests', 'approved'), { recursive: true });
    copyFileSync(join(process.cwd(), 'config', 'ai-providers.json'), join(root, 'config', 'ai-providers.json'));
    copyFileSync(join(process.cwd(), 'config', 'ai-budget.example.json'), join(root, 'config', 'ai-budget.json'));
    configPath = join(root, 'project', 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
      allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
    }));
    errors = '';
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { errors += args.join(' ') + '\n'; });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalAdapterRegistry.clear();
    rmSync(root, { recursive: true, force: true });
  });

  const explore = (startUrl?: string) => executeExploreCommand({ configPath, rootDir: root, adapter, ...(startUrl ? { startUrl } : {}) });
  const expectNothingStarted = () => {
    expect(existsSync(join(root, 'project', 'observations'))).toBe(false);
    expect(adapter.execute).not.toHaveBeenCalled();
  };

  it('refuses when AI is disabled, the key is missing or the budget is missing', async () => {
    writeFileSync(join(root, '.env'), 'AI_ENABLED=false\nOPENAI_API_KEY=sk-test-explore\n');
    expect(await explore()).toBe(1);
    expect(errors).toMatch(/Exploration refused: AI is disabled/);

    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\n');
    expect(await explore()).toBe(1);
    expect(errors).toMatch(/Exploration refused: API key missing/);

    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-explore\n');
    rmSync(join(root, 'config', 'ai-budget.json'));
    expect(await explore()).toBe(1);
    expect(errors).toMatch(/Exploration refused: no valid budget/);
    expectNothingStarted();
  });

  it('refuses an unknown or retired --requirement before starting (Task Q2)', async () => {
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-explore\n');
    const requirement = (requirementId: string, status: string) => ({ requirementId, status, title: 't', description: 'd' });
    mkdirSync(join(root, 'project', 'requirements'), { recursive: true });
    writeFileSync(join(root, 'project', 'requirements', 'registry.json'), JSON.stringify({
      schemaVersion: '1.0', updatedAt: new Date().toISOString(),
      requirements: { 'REQ-001': requirement('REQ-001', 'active'), 'REQ-002': requirement('REQ-002', 'retired') },
    }));
    const run = (requirementIds: string[]) => executeExploreCommand({ configPath, rootDir: root, adapter, requirementIds });
    expect(await run(['REQ-001', 'REQ-002', 'REQ-404'])).toBe(1);
    expect(errors).toMatch(/Exploration refused: unknown or retired requirement.*REQ-002, REQ-404/s);
    expect(errors).not.toMatch(/REQ-001,/);
    expectNothingStarted();
  });

  it('refuses a --start URL that fails the domain rule', async () => {
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-explore\n');
    expect(await explore('https://evil.example/')).toBe(1);
    expect(errors).toMatch(/Exploration refused: start URL is not allowed.*not in allowedDomains/s);
    expect(await explore('http://www.example.com/')).toBe(1);
    expect(errors).toMatch(/HTTP is only allowed for localhost/);
    expectNothingStarted();
  });

  it('keeps the MCP output folder outside the project and removes it, also from its signal handler (Task S2)', async () => {
    writeFileSync(join(root, '.env'), 'AI_ENABLED=true\nOPENAI_API_KEY=sk-test-explore\n');
    const before = { SIGINT: process.listeners('SIGINT'), SIGTERM: process.listeners('SIGTERM') };
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const seen = { outputDir: '', existed: false, sameHandler: false, removedBySignal: false };
    // No server is started: the fake connect simulates Ctrl+C, then fails the start.
    vi.spyOn(McpConnection, 'connect').mockImplementation(async (launch) => {
      seen.outputDir = launch.cwd;
      seen.existed = existsSync(launch.cwd);
      const handler = process.listeners('SIGINT').find((l) => !before.SIGINT.includes(l));
      seen.sameHandler = handler !== undefined && process.listeners('SIGTERM').some((l) => l === handler && !before.SIGTERM.includes(l));
      handler?.('SIGINT');
      seen.removedBySignal = !existsSync(launch.cwd);
      throw new Error('MCP not started in this test');
    });

    expect(await explore()).toBe(1);
    expect(errors).toMatch(/Exploration failed.*MCP not started in this test/s);
    const fromProject = relative(join(root, 'project'), seen.outputDir);
    expect(fromProject.startsWith('..') || isAbsolute(fromProject)).toBe(true);
    expect(seen.outputDir.startsWith(tmpdir())).toBe(true);
    expect(seen).toMatchObject({ existed: true, sameHandler: true, removedBySignal: true });
    expect(exit).toHaveBeenCalledWith(130);
    expect(existsSync(seen.outputDir)).toBe(false);
    expect(existsSync(join(root, 'project', 'observations'))).toBe(false);
    expect(process.listeners('SIGINT')).toEqual(before.SIGINT);
    expect(process.listeners('SIGTERM')).toEqual(before.SIGTERM);
  });
});
