/**
 * Unit test: the runner uses the platform's Playwright config and folder, never the current folder's (Task T9b, audit A16).
 *
 * The Playwright process is a fake; everything is written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectConfig } from '../../../src/projects/loader.js';
import { runPlaywrightTests } from '../../../src/test-execution/runner.js';
import { launchPlaywrightProcess } from '../../../src/test-execution/process-manager.js';

vi.mock('../../../src/test-execution/process-manager.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), launchPlaywrightProcess: vi.fn(),
}));

/** The platform folder, from this file's own location (tests/unit/test-execution/). */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

let temp: string;

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'qa-t9b-runner-'));
});

afterEach(() => vi.restoreAllMocks());

afterEach(() => {
  rmSync(temp, { recursive: true, force: true });
});

describe('runPlaywrightTests: platform folder (T9b, A16)', () => {
  it('passes the platform playwright.config.ts and runs Playwright in the platform folder, whatever the current folder is', async () => {
    const decoy = join(temp, 'decoy');
    const workspace = join(temp, 'project');
    mkdirSync(decoy, { recursive: true });
    mkdirSync(join(workspace, 'tests', 'approved'), { recursive: true });
    const configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      projectId: 't9b-runner', name: 'T9b runner', baseUrl: 'http://localhost', environment: 'local',
      allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
    }));
    const config = loadProjectConfig(configPath);
    const now = new Date().toISOString();
    vi.mocked(launchPlaywrightProcess).mockResolvedValue({
      exitCode: 0, signal: null, stdout: '', stderr: '', startTime: now, endTime: new Date().toISOString(), duration: 0, timedOut: false,
    });
    vi.spyOn(process, 'cwd').mockReturnValue(decoy);

    await runPlaywrightTests(config);

    expect(launchPlaywrightProcess).toHaveBeenCalledTimes(1);
    const options = vi.mocked(launchPlaywrightProcess).mock.calls[0][0];
    expect(options.args).toContain('--config=' + join(root, 'playwright.config.ts'));
    expect(options.cwd).toBe(root);
  });
});
