/**
 * Unit tests for importing a screen-requirements document (Phase 9 task P10): requirement records, the section store,
 * versions, partial import and the commands. Works only in os.tmpdir(); no AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executeProposeCommand } from '../../../src/cli/proposal-command.js';
import { executeReleaseCreateCommand } from '../../../src/cli/release-command.js';

const HOME = ['## S1. Home', '', 'The heading is "Welcome".', '', '**Acceptance criteria:**', '- **HOME-01** The page shows "Welcome".', '- **HOME-02** Clicking "Next" opens the list – at once.', ''];
const LIST = ['## S2. List', '', 'Rows are sorted.', '', '**Acceptance criteria:**', '- **LIST-01** The list shows "No rows" when it is empty.', ''];
const doc = (...parts: string[][]) => ['# App — Screen Requirements', '', '**Version:** 1', '', '---', '', ...parts.flatMap((part) => [...part, '---', ''])].join('\n');

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
const path = (...parts: string[]) => join(workspace, ...parts);
const registry = () => JSON.parse(readFileSync(path('requirements', 'registry.json'), 'utf-8')).requirements;
const sections = () => JSON.parse(readFileSync(path('requirements', 'sections.json'), 'utf-8')).sections;
const versions = () => Object.fromEntries(Object.values(registry() as Record<string, any>).map((r) => [r.requirementId, (r.history?.length ?? 0) + 1]));
const sectionVersions = () => Object.fromEntries(Object.values(sections() as Record<string, any>).map((s) => [s.sectionId, s.contentVersion]));
function importDoc(content: string): number {
  writeFileSync(path('docs', 'screens.md'), content);
  logs = '';
  return executeRequirementsCommand({ action: 'import', configPath, documentId: 'screens' });
}
const writeConfig = (kind?: string) => writeFileSync(configPath, JSON.stringify({
  projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
  allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
  documents: [{ documentId: 'screens', sourcePath: 'docs/screens.md', format: 'markdown', ...(kind && { kind }) }],
}));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p10-import-'));
  workspace = join(root, 'demo');
  configPath = path('project.config.json');
  for (const dir of ['docs', 'tests/approved']) mkdirSync(path(dir), { recursive: true });
  writeConfig('screen-requirements');
  logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('import of a screen-requirements document', () => {
  it('stores each criterion as a requirement and each section once', () => {
    expect(importDoc(doc(HOME, LIST)), logs).toBe(0);
    const sentence = 'Clicking "Next" opens the list – at once.';
    expect(registry()['HOME-02']).toMatchObject({
      title: sentence, description: sentence, expectedResult: sentence, negativeCases: [], priority: 'medium', status: 'active',
      sectionId: 'screens#S1', sourceReference: { documentId: 'screens', lineRange: { start: 13, end: 13 } },
    });
    expect(registry()['HOME-02']).not.toHaveProperty('role');
    expect(registry()['HOME-02'].sourceReference).not.toHaveProperty('section');
    expect(sections()['screens#S1']).toEqual({
      sectionId: 'screens#S1', documentId: 'screens', kind: 'screen', heading: 'S1. Home', text: '## S1. Home\n\nThe heading is "Welcome".', contentVersion: 1,
      sourceReference: { documentId: 'screens', contentHash: registry()['HOME-02'].sourceReference.contentHash, lineRange: { start: 7, end: 13 } }, status: 'active', history: [],
    });
    expect(Object.keys(sections()).sort()).toEqual(['screens#S1', 'screens#S2', 'screens#document']);
    expect(logs).toContain('Criteria: 3 items found = 3 imported + 0 criterion problems; 3 IDs found');
    expect(logs).toContain('Sections: 3 in the document; 3 added, 0 changed, 0 retired');
    expect(logs).toContain('Problems: 0');
  });

  it('raises no version when criteria and screens are reordered', () => {
    importDoc(doc(HOME, LIST));
    expect(importDoc(doc(LIST, [...HOME.slice(0, 5), HOME[6], HOME[5], ''])), logs).toBe(0);
    expect(versions()).toEqual({ 'HOME-01': 1, 'HOME-02': 1, 'LIST-01': 1 });
    expect(new Set(Object.values(sectionVersions()))).toEqual(new Set([1]));
    expect(logs).toContain('0 added, 0 changed, 0 retired');
  });

  it('raises only the version of a reworded criterion', () => {
    importDoc(doc(HOME, LIST));
    importDoc(doc(HOME.map((l) => l.replace('shows "Welcome".', 'shows "Welcome back".')), LIST));
    expect(versions()).toEqual({ 'HOME-01': 2, 'HOME-02': 1, 'LIST-01': 1 });
    expect(registry()['HOME-01'].history[0].expectedResult).toBe('The page shows "Welcome".');
    expect(new Set(Object.values(sectionVersions()))).toEqual(new Set([1]));
  });

  it('raises only the version of the section whose text changed, and keeps the old text', () => {
    importDoc(doc(HOME, LIST));
    importDoc(doc(HOME, LIST.map((l) => l.replace('sorted', 'sorted by name'))));
    expect(versions()).toEqual({ 'HOME-01': 1, 'HOME-02': 1, 'LIST-01': 1 });
    expect(sectionVersions()).toEqual({ 'screens#S1': 1, 'screens#S2': 2, 'screens#document': 1 });
    expect(sections()['screens#S2'].history).toMatchObject([{ contentVersion: 1, text: '## S2. List\n\nRows are sorted.' }]);
    expect(logs).toContain('0 added, 1 changed, 0 retired');
  });

  it('raises no version when straight quotes and dashes become curly ones, but stores the new sentence', () => {
    importDoc(doc(HOME, LIST));
    importDoc(doc(HOME, LIST).replace(/"([^"]*)"/g, '“$1”').replace('–', '—'));
    expect(versions()).toEqual({ 'HOME-01': 1, 'HOME-02': 1, 'LIST-01': 1 });
    expect(new Set(Object.values(sectionVersions()))).toEqual(new Set([1]));
    expect(registry()['HOME-02']).toMatchObject({ expectedResult: 'Clicking “Next” opens the list — at once.' });
    expect(registry()['HOME-02'].history).toBeUndefined();
  });

  it('updates the section of a criterion moved to another screen, without a version', () => {
    importDoc(doc(HOME, LIST));
    importDoc(doc(HOME.filter((l) => l !== HOME[6]), [...LIST.slice(0, 6), HOME[6], '']));
    expect(registry()['HOME-02'].sectionId).toBe('screens#S2');
    expect(versions()).toEqual({ 'HOME-01': 1, 'HOME-02': 1, 'LIST-01': 1 });
    expect(new Set(Object.values(sectionVersions()))).toEqual(new Set([1]));
  });

  it('retires the section of a removed screen, and brings it back without a new version', () => {
    importDoc(doc(HOME, LIST));
    expect(importDoc(doc(HOME))).toBe(0);
    expect(logs).toMatch(/LIST-01\s+missing from document/);
    expect(logs).toContain('0 added, 0 changed, 1 retired');
    expect(sections()['screens#S2']).toMatchObject({ status: 'retired', contentVersion: 1 });
    importDoc(doc(HOME, LIST));
    expect(sections()['screens#S2']).toMatchObject({ status: 'active', contentVersion: 1 });
  });
});

describe('partial import and refusals', () => {
  it('imports the other criteria, lists each problem with its line and exits 0', () => {
    expect(importDoc(doc(HOME, [...LIST.slice(0, 6), '- No ID here.', '']))).toBe(0);
    expect(Object.keys(registry()).sort()).toEqual(['HOME-01', 'HOME-02', 'LIST-01']);
    expect(logs).toMatch(/WARNING at line 23: criterion without an ID.*: - No ID here\./);
    expect(logs).toContain('Criteria: 4 items found = 3 imported + 1 criterion problems; 3 IDs found');
    expect(logs).toContain('Problems: 1');
  });

  it('keeps the registry record of an ID that is now defined twice, which release create calls unchanged (P9 B1)', () => {
    importDoc(doc(HOME, LIST));
    expect(executeReleaseCreateCommand({ configPath, releaseId: 'v1' }), logs).toBe(0);
    const before = registry()['HOME-01'];
    expect(importDoc(doc(HOME, [...LIST.slice(0, 6), '- **HOME-01** Something else.', '']))).toBe(0);
    expect(registry()['HOME-01']).toEqual(before);
    expect(logs).toMatch(/HOME-01\s+not imported \(see its problem\); the registry keeps version 1/);
    expect(logs).toContain('Criteria: 4 items found = 2 imported + 2 criterion problems; 4 IDs found');
    expect(executeReleaseCreateCommand({ configPath, releaseId: 'v2' }), logs).toBe(0);
    const release = JSON.parse(readFileSync(path('releases', 'v2.json'), 'utf-8'));
    expect(release.comparison.find((c: { requirementId: string }) => c.requirementId === 'HOME-01').classification).toBe('unchanged');
  });

  it('refuses a document without a screen section and leaves every stored file as it was', () => {
    importDoc(doc(HOME));
    const files = ['requirements/registry.json', 'requirements/sections.json', 'documents/documents.json'];
    const before = files.map((f) => readFileSync(path(f), 'utf-8'));
    expect(importDoc('# App\n\n## 1. Introduction\n')).toBe(1);
    expect(logs).toContain('No screen section found');
    expect(files.map((f) => readFileSync(path(f), 'utf-8'))).toEqual(before);
  });

  it('refuses an ID of another document before it writes a section', () => {
    importDoc(doc(HOME));
    const stored = JSON.parse(readFileSync(path('requirements', 'registry.json'), 'utf-8'));
    stored.requirements['HOME-01'].sourceReference.documentId = 'other';
    writeFileSync(path('requirements', 'registry.json'), JSON.stringify(stored));
    const before = readFileSync(path('requirements', 'sections.json'), 'utf-8');
    expect(importDoc(doc(HOME, LIST))).toBe(1);
    expect(logs).toContain('Cross-document ID conflict');
    expect(readFileSync(path('requirements', 'sections.json'), 'utf-8')).toBe(before);
  });

  it('never writes sections.json for a document without the new kind', () => {
    writeConfig();
    expect(importDoc('## REQ-001: Title\n\nStatus: Active\nPriority: High\n\n### Description\n\nText.\n\n### Expected result\n\nShown.\n'), logs).toBe(0);
    expect(existsSync(path('requirements', 'sections.json'))).toBe(false);
    expect(logs).not.toMatch(/Criteria:|Sections:|Problems:/);
  });

  it('refuses requirements propose, before it reads .env or ingests the document', async () => {
    writeFileSync(path('docs', 'screens.md'), doc(HOME));
    expect(await executeProposeCommand({ configPath, documentId: 'screens', rootDir: root })).toBe(1);
    expect(logs).toContain("document 'screens' is a screen-requirements document");
    expect(logs).toContain('criterion IDs are assigned by its author. Import it with: requirements import');
    expect(readdirSync(workspace)).not.toContain('documents');
  });
});
