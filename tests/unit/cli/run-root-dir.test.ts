/**
 * Unit test: `run` reads role credentials from the platform folder's .env, never the current folder's (Task T9b, audit A16).
 *
 * The runner is a fake; everything is written to os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executeRunCommand } from '../../../src/cli/run-command.js';
import { runPlaywrightTests } from '../../../src/test-execution/index.js';

vi.mock('../../../src/test-execution/index.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), runPlaywrightTests: vi.fn(),
}));

const VARIABLE = 'T9B_RUN_DECOY_PASSWORD';
const SENTINEL = 't9b-decoy-sentinel';

let temp: string;

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'qa-t9b-run-'));
});

afterEach(() => vi.restoreAllMocks());

afterEach(() => {
  rmSync(temp, { recursive: true, force: true });
});

describe('run: default rootDir (T9b, A16)', () => {
  it('does not take role credentials from the .env of the current folder', async () => {
    // roleCredentialEnv falls back to process.env, so the variable must not be set there.
    expect(process.env[VARIABLE]).toBeUndefined();
    const decoy = join(temp, 'decoy');
    const workspace = join(temp, 'project');
    mkdirSync(decoy, { recursive: true });
    writeFileSync(join(decoy, '.env'), `${VARIABLE}=${SENTINEL}\n`);
    mkdirSync(join(workspace, 'tests', 'approved'), { recursive: true });
    const configPath = join(workspace, 'project.config.json');
    writeFileSync(configPath, JSON.stringify({
      projectId: 't9b-run', name: 'T9b run', baseUrl: 'http://localhost', environment: 'local',
      allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
      roles: [{ roleId: 'user', name: 'User', credentials: { password: VARIABLE } }],
    }));
    vi.mocked(runPlaywrightTests).mockRejectedValue(new Error('stop'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process, 'cwd').mockReturnValue(decoy);

    const exitCode = await executeRunCommand(configPath);

    expect(exitCode).toBe(1);
    expect(runPlaywrightTests).toHaveBeenCalledTimes(1);
    const extraEnv = vi.mocked(runPlaywrightTests).mock.calls[0][1]?.extraEnv ?? {};
    expect(Object.keys(extraEnv)).not.toContain(VARIABLE);
    expect(Object.values(extraEnv)).not.toContain(SENTINEL);
  });
});
