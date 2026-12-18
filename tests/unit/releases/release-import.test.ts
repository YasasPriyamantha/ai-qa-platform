/**
 * Unit tests for release import-run (Task T16, DEC-050): the new runs of a release record downloaded
 * from a CI Release run are appended to the local record after checks.
 *
 * Each test builds a temporary workspace and a download folder outside it, both in os.tmpdir().
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeReleaseImportRunCommand, executeReleaseReportCommand } from '../../../src/cli/release-command.js';
import { parseArgs } from '../../../src/cli/args.js';
import { RELEASE_RECORD, loadReleases } from '../../../src/releases/release.js';

const CI = 'https://github.com/owner/repo/actions/runs/42';

let root: string;
let workspace: string;
let configPath: string;
let downloadPath: string;
let logs: string;
const releaseFile = (id: string) => join(workspace, 'releases', `${id}.json`);
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));

type Run = { runId: string; finishedAt: string; runStatus: string; reportStatus: string; ciRunUrl?: string; tests: object[] };
const run = (runId: string, finishedAt: string, extra: Partial<Run> = {}): Run => ({
  runId, finishedAt, runStatus: 'passed', reportStatus: 'complete',
  tests: [{ file: 'SCN-0001.spec.ts', title: 'SCN-0001.spec.ts > checks it', scenarioId: 'SCN-0001', status: 'passed' }], ...extra,
});
const localRun = run('local-1', '2026-12-10T00:00:00.000Z');
const ciRun = run('ci-1', '2026-12-11T00:00:00.000Z', { ciRunUrl: CI });

const record = (releaseId: string, previousReleaseId: string | null, runs: Run[], extra: object = {}) => ({
  schemaVersion: 1, releaseId, projectId: 'demo', createdAt: releaseId === 'v1' ? '2026-12-01T00:00:00.000Z' : '2026-12-02T00:00:00.000Z',
  previousReleaseId, target: { baseUrl: 'http://localhost:4310', environment: 'local' }, documents: [], requirements: [],
  comparison: [], affectedTests: [], needsTests: [], reviews: [], runs, ...extra,
});
/** The v2 record of a CI Release run started from the committed v2 (which held `local-1`). */
const download = (runs: Run[] = [localRun, ciRun], extra: object = {}) => record('v2', 'v1', runs, extra);
const writeLocal = (rec: { releaseId: string }) => writeFileSync(releaseFile(rec.releaseId), `${JSON.stringify(rec, null, 2)}\n`);
const writeDownload = (content: object | string) => writeFileSync(downloadPath, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
const importRun = (releaseId = 'v2') => executeReleaseImportRunCommand({ configPath, releaseId, file: downloadPath });
const report = () => executeReleaseReportCommand({ configPath, releaseId: 'v2' });

beforeEach(() => {
  root = join(tmpdir(), `qa-import-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  workspace = join(root, 'project');
  for (const dir of [join('specs', 'candidates'), join('tests', 'approved'), 'releases']) mkdirSync(join(workspace, dir), { recursive: true });
  mkdirSync(join(root, 'download', 'releases'), { recursive: true });
  downloadPath = join(root, 'download', 'releases', 'v2.json');
  configPath = join(workspace, 'project.config.json');
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'http://localhost:4310', environment: 'local',
    allowedDomains: ['localhost'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts', roles: [],
  }));
  writeLocal(record('v1', null, [run('v1-run', '2026-12-01T01:00:00.000Z')]));
  writeLocal(record('v2', 'v1', [localRun]));
  logs = '';
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('release import-run (T16, DEC-050)', () => {
  it('parses release import-run and requires --file', () => {
    expect(parseArgs(['release', 'import-run', '--config', 'p.json', '--release', 'v2', '--file', 'dl/v2.json'])).toEqual({
      command: 'release', releaseOptions: { action: 'import-run', configPath: 'p.json', releaseId: 'v2', file: 'dl/v2.json' }, errors: [],
    });
    expect(parseArgs(['release', 'import-run', '--config', 'p.json', '--release', 'v2']).errors).toEqual(['--file requires a value']);
  });

  it('appends the new run, which becomes the latest run that release report then uses; nothing else changes', () => {
    const before = readJson(releaseFile('v2'));
    writeDownload(download());
    expect(importRun()).toBe(0);
    const after = readJson(releaseFile('v2'));
    expect(after.runs).toEqual([localRun, ciRun]);
    expect({ ...after, runs: [] }).toEqual({ ...before, runs: [] });
    expect(logs).toContain(`Imported run ci-1 (passed, 1 tests, CI: ${CI})`);
    expect(logs).toContain('Next: run release report');
    expect(logs).not.toContain('rest of the local record was kept');

    expect(report()).toBe(0);
    expect(logs).toContain('Latest run: ci-1 (passed)');
    expect(logs).toContain(`Latest run CI address: ${CI}`);
  });

  const v1Download = () => record('v1', null, [run('v1-run', '2026-12-01T01:00:00.000Z'), run('ci-v1', '2026-12-12T00:00:00.000Z', { ciRunUrl: CI })]);
  it.each([
    ['the file is not valid JSON', () => '{ "runs": [', 'v2', 'is not valid JSON'],
    ['the file is larger than 5 MB', () => ' '.repeat(5 * 1024 * 1024 + 1), 'v2', 'is larger than 5 MB'],
    ['the file is not a valid release record (a CI address over http:)', () => download([localRun, { ...ciRun, ciRunUrl: 'http://github.com/owner/repo/actions/runs/42' }]), 'v2', 'is not a valid release record'],
    ['its project differs', () => ({ ...download(), projectId: 'other' }), 'v2', 'Import refused: the file is a record of project other, not demo'],
    ['its release differs from --release', () => ({ ...download(), releaseId: 'v3' }), 'v2', 'Import refused: the file is a record of release v3, not v2'],
    ['the release does not exist locally', () => ({ ...download(), releaseId: 'v3' }), 'v3', 'Import refused: release v3 does not exist locally'],
    ['it is another release with the same ID', () => ({ ...download(), createdAt: '2026-12-05T00:00:00.000Z' }), 'v2',
      'Import refused: release v2 in the file was created at 2026-12-05T00:00:00.000Z, the local one at 2026-12-02T00:00:00.000Z'],
    ['the local release already has a newer release', v1Download, 'v1', 'Import refused: release v1 already has a newer release: v2'],
    ['a run differs from the local run with the same ID', () => download([{ ...localRun, runStatus: 'failed' }, ciRun]), 'v2',
      'Import refused: run local-1 in the file differs from the local run with the same ID'],
    ['a new run finished before the local latest run', () => download([localRun, run('ci-0', '2026-12-09T00:00:00.000Z', { ciRunUrl: CI })]), 'v2',
      'Import refused: run ci-0 finished before the local latest run local-1 (2026-12-10T00:00:00.000Z); start a new Release run.'],
  ])('refuses, writing nothing, when %s', (_case, content, releaseId, message) => {
    const before = [readFileSync(releaseFile('v1')), readFileSync(releaseFile('v2'))];
    writeDownload(content());
    expect(importRun(releaseId)).toBe(1);
    expect(logs).toContain(message);
    expect(logs).not.toContain('Imported run');
    expect([readFileSync(releaseFile('v1')), readFileSync(releaseFile('v2'))]).toEqual(before);
  });

  it('imports nothing from the same file a second time and leaves the record unchanged', () => {
    writeDownload(download());
    expect(importRun()).toBe(0);
    const once = readFileSync(releaseFile('v2'), 'utf-8');
    logs = '';
    expect(importRun()).toBe(0);
    expect(readFileSync(releaseFile('v2'), 'utf-8')).toBe(once);
    expect(logs).toContain('Nothing imported: release v2 already has every run in');
    expect(logs).not.toContain('Imported run');
  });

  it('keeps a review recorded locally after CI started, imports only the runs and says the rest was kept', () => {
    const review = { itemId: 'SCN-0001', action: 'keep', reviewer: 'Dana', decidedAt: '2026-12-10T12:00:00.000Z', reason: 'Still valid.' };
    writeLocal(record('v2', 'v1', [localRun], { reviews: [review] }));
    writeDownload(download());
    expect(importRun()).toBe(0);
    const after = readJson(releaseFile('v2'));
    expect(after.reviews).toEqual([review]);
    expect(after.runs).toEqual([localRun, ciRun]);
    expect(logs).toContain('only its runs were imported, and the rest of the local record was kept');
  });

  it('imports a placeholder left by a stopped CI job like any run, so release report fails until the next run', () => {
    const placeholder = { runId: 'unfinished-2026-12-11T00:00:00.000Z', finishedAt: '2026-12-11T00:00:00.000Z', runStatus: 'infrastructure_error', reportStatus: 'failed', ciRunUrl: CI, tests: [] };
    writeDownload(download([localRun, placeholder]));
    expect(importRun()).toBe(0);
    expect(logs).toContain(`Imported run unfinished-2026-12-11T00:00:00.000Z (infrastructure_error, 0 tests, CI: ${CI})`);
    expect(report()).toBe(1);
    expect(logs).toContain('Latest run: unfinished-2026-12-11T00:00:00.000Z (blocked)');
  });

  it('still loads release records whose runs have no CI address (made before T16)', () => {
    expect(loadReleases(workspace).find((r) => r.releaseId === 'v2')!.runs[0]).not.toHaveProperty('ciRunUrl');
    // The committed Release Demo v1 record predates T16 and can get no more runs (it has a newer release); read only.
    const v1 = RELEASE_RECORD.parse(readJson(join(process.cwd(), 'project-data', 'release-demo', 'releases', 'v1.json')));
    expect(v1.runs.length).toBeGreaterThan(0);
    expect(v1.runs.every((r) => !('ciRunUrl' in r))).toBe(true);
  });
});
