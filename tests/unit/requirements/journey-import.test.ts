/**
 * Unit tests for importing a journeys document (Phase 9 task P11): the config kind, the checks against actors and
 * requirements, the journey store, versions and the commands. Works only in os.tmpdir(); no AI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Lets a test make the write of one file fail.
const failWrite = vi.hoisted(() => ({ file: '' }));
vi.mock('../../../src/documents/atomic-fs.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/documents/atomic-fs.js')>();
  return {
    ...actual,
    atomicWriteRegistry: ((path: string, data: unknown) => (failWrite.file && path.endsWith(failWrite.file)
      ? { success: false, error: new Error('disk full') } : actual.atomicWriteRegistry(path, data))) as typeof actual.atomicWriteRegistry,
  };
});

import { executeRequirementsCommand } from '../../../src/cli/requirements-command.js';
import { executeProposeCommand } from '../../../src/cli/proposal-command.js';
import { validatePhase2Fields } from '../../../src/projects/index.js';
import { importRequirements } from '../../../src/requirements/index.js';

const CLIENT = join(process.cwd(), 'docs', 'client-format');
const SCREENS = readFileSync(join(CLIENT, 'screen-requirements.md'), 'utf-8');
const JOURNEYS = readFileSync(join(CLIENT, 'journeys.md'), 'utf-8');
const ACTORS = [['customer1', 'customer'], ['customer2', 'customer'], ['admin1', 'admin'], ['worker1', 'worker'], ['worker2', 'worker'], ['auditor1', 'auditor']]
  .map(([actorId, roleId]) => ({ actorId, name: actorId.replace(/^(\w)(.*)(\d)$/, (_, a: string, b: string, n: string) => `${a.toUpperCase()}${b} ${n}`), roleId, credentials: {} }));

let root: string;
let workspace: string;
let configPath: string;
let logs: string;
const path = (...parts: string[]) => join(workspace, ...parts);
const read = (...parts: string[]) => JSON.parse(readFileSync(path(...parts), 'utf-8'));
const journeys = () => read('requirements', 'journeys.json').journeys;
const versions = () => Object.fromEntries(Object.entries(journeys() as Record<string, any>).map(([key, j]) => [key.replace('journeys#', ''), j.contentVersion]));
const problems = (id = 'J01') => (journeys()[`journeys#${id}`].problems as Array<{ kind: string; line: number }>).map((p) => p.kind);
const writeConfig = (actors: object[] = ACTORS) => writeFileSync(configPath, JSON.stringify({
  projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo',
  allowedDomains: ['www.example.com'], testDirectory: 'tests/approved', artifactDirectory: 'artifacts',
  documents: [
    { documentId: 'screens', sourcePath: 'docs/screens.md', format: 'markdown', kind: 'screen-requirements' },
    { documentId: 'journeys', sourcePath: 'docs/journeys.md', format: 'markdown', kind: 'journeys' },
  ],
  roles: ['customer', 'admin', 'worker', 'auditor'].map((roleId) => ({ roleId, name: roleId })), actors,
}));
function importDoc(documentId: string, content: string): number {
  writeFileSync(path('docs', `${documentId}.md`), content);
  logs = '';
  return executeRequirementsCommand({ action: 'import', configPath, documentId });
}
/** A document with one journey per entry, each with the given lines after its heading. */
const small = (parts: Record<string, string[]>) => Object.entries(parts).map(([id, lines]) => [`## ${id} — Title ${id}`, '', ...lines, '', '---', ''].join('\n')).join('\n');
const journey = (actorLine: string, ...steps: string[]) => [`**Actors:** ${actorLine}`, '**Steps and expected results:**', ...steps.map((s, i) => `${i + 1}. ${s}`)];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-p11-import-'));
  workspace = join(root, 'demo');
  configPath = path('project.config.json');
  for (const dir of ['docs', 'tests/approved']) mkdirSync(path(dir), { recursive: true });
  writeConfig();
  failWrite.file = logs = '';
  for (const method of ['log', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs += args.join(' ') + '\n'; });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('document kind journeys', () => {
  const load = (document: object) => validatePhase2Fields({ documents: [document] }).documents;
  const entry = { documentId: 'j', sourcePath: 'docs/j.md', format: 'markdown', kind: 'journeys' };

  it('loads a journeys entry, and refuses another format than markdown', () => {
    expect(load(entry)).toEqual([entry]);
    expect(() => load({ ...entry, format: 'text' })).toThrow('A journeys document must have format "markdown"');
  });
});

describe('the Service Desk journeys', () => {
  it('stores 3 journeys without a problem, every actor matched, and leaves the registry and sections alone', () => {
    importDoc('screens', SCREENS);
    const before = ['registry.json', 'sections.json'].map((f) => readFileSync(path('requirements', f), 'utf-8'));
    expect(importDoc('journeys', JOURNEYS), logs).toBe(0);
    expect(['registry.json', 'sections.json'].map((f) => readFileSync(path('requirements', f), 'utf-8'))).toEqual(before);
    const stored = Object.values(journeys() as Record<string, any>);
    expect(stored.map((j) => [j.journeyKey, j.contentVersion, j.status, j.problems, j.history])).toEqual(['J01', 'J02', 'J03'].map((id) => [`journeys#${id}`, 1, 'active', [], []]));
    for (const j of stored) {
      for (const a of j.actors) expect(a.actorId).toBe(a.name);
      for (const s of j.steps) expect(s.actorId).toBe(s.actor);
      expect(j.steps.every((s: { actorId: unknown }) => typeof s.actorId === 'string')).toBe(true);
    }
    expect(stored[0].sourceReference).toMatchObject({ documentId: 'journeys', lineRange: { start: 43 } });
    expect(stored[0].steps[3]).toEqual({
      number: 4, text: 'Click "Sign out". → `/login` shows "You have been signed out." [SD-004]', action: 'Click "Sign out".',
      expectedResult: '`/login` shows "You have been signed out."', citedIds: ['SD-004'], actor: 'customer1', actorId: 'customer1',
    });
    expect(logs).toContain('J01 (version 1) A request is approved, accepted and booked: 30 steps, 5 paths; actors: customer1, admin1, worker1, worker2, auditor1');
    expect(logs).toContain('Journeys: 3 found = 3 stored + 0 not stored (duplicate IDs); 0 with problems');
    expect(logs).toContain('Contents: 63 steps, 9 alternative paths, 25 distinct cited IDs');
    expect(logs).toContain('Changes: added J01, J02, J03; changed none; retired none');
    expect(logs).toContain('Problems: 0\n');
  });

  it('reports every cited ID before the screen document is imported, and clears that on the next import', () => {
    expect(importDoc('journeys', JOURNEYS)).toBe(0);
    expect(new Set(problems())).toEqual(new Set(['j8']));
    expect(logs).toContain('import the screen-requirements document first, then this one again');
    importDoc('screens', SCREENS);
    expect(importDoc('journeys', JOURNEYS)).toBe(0);
    expect([problems('J01'), problems('J02'), problems('J03')]).toEqual([[], [], []]);
    expect(versions()).toEqual({ J01: 1, J02: 1, J03: 1 });
    expect(logs).toContain('Changes: added none; changed none; retired none');
  });
});

describe('the checks', () => {
  it('j6: reports a name no actor has, where it is written', () => {
    expect(importDoc('journeys', small({ J01: journey('customer1, clerk', 'As customer1, open.', 'As the clerk, open.', 'Click.') }))).toBe(0);
    expect(journeys()['journeys#J01'].problems.map((p: any) => [p.kind, p.line])).toEqual([['j6', 3], ['j6', 6]]);
    expect(journeys()['journeys#J01'].actors).toEqual([{ name: 'customer1', actorId: 'customer1' }, { name: 'clerk', actorId: null }]);
    expect(journeys()['journeys#J01'].steps[2]).toMatchObject({ actor: 'clerk', actorId: null });
    expect(logs).toContain('WARNING at line 6: J01, j6: "clerk" is no actor of the project; add it to an actor\'s aliases: As the clerk, open.');
    expect(logs).toContain('Problems: 2 (j6: 2; listed above)');
  });

  it('j6: reports a name that two actors have, since names are not unique', () => {
    writeConfig(ACTORS.map((a) => (a.roleId === 'worker' ? { ...a, name: 'Worker' } : a)));
    importDoc('journeys', small({ J01: journey('worker', 'Open.') }));
    expect(problems()).toEqual(['j6']);
    expect(logs).toContain('"worker" matches more than one actor: worker1, worker2');
  });

  it('matches an ID, a name or an alias, ignoring case, and an alias that starts with "the"', () => {
    writeConfig(ACTORS.map((a) => (a.actorId === 'admin1' ? { ...a, aliases: ['Dispatcher', 'the boss'] } : a)));
    importDoc('journeys', small({ J01: journey('CUSTOMER1, dispatcher', 'As Customer 1, open.', 'As the Dispatcher, open.', 'As the boss, open.') }));
    expect(problems()).toEqual([]);
    expect(journeys()['journeys#J01'].steps.map((s: any) => s.actorId)).toEqual(['customer1', 'admin1', 'admin1']);
  });

  it('j2: reports a step of two actors, but not an alias and an ID of one actor', () => {
    writeConfig(ACTORS.map((a) => (a.actorId === 'admin1' ? { ...a, aliases: ['Dispatcher'] } : a)));
    importDoc('journeys', small({
      J01: journey('customer1, admin1', 'As customer1, sign out, then sign in as admin1.'),
      J02: journey('customer1, admin1', 'As the dispatcher, sign in as admin1.'),
    }));
    expect(problems('J01')).toEqual(['j2']);
    expect(problems('J02')).toEqual([]);
  });

  it('j7: reports a step\'s actor that is not on the actor line', () => {
    importDoc('journeys', small({ J01: journey('customer1, admin1', 'As customer1, open.', 'As worker1, open.', 'Click.') }));
    expect(problems()).toEqual(['j7']);
  });

  it('j8: reports an unknown and a retired ID in a step, the outcome and a path', () => {
    importDoc('screens', SCREENS);
    const registry = read('requirements', 'registry.json');
    registry.requirements['SD-002'].status = 'retired';
    writeFileSync(path('requirements', 'registry.json'), JSON.stringify(registry));
    importDoc('journeys', small({ J01: [...journey('customer1', 'Open. → x [SD-001, SD-002]'), '', '**Expected outcome:** Done. [SD-098]', '', '**Negative path:**', '- **J01-A Wrong:** x [SD-001]; y [SD-099]'] }));
    expect(journeys()['journeys#J01'].problems.map((p: any) => [p.kind, p.line, p.message.split(' ')[0]])).toEqual([['j8', 5, 'SD-002'], ['j8', 7, 'SD-098'], ['j8', 10, 'SD-099']]);
  });
});

describe('versions', () => {
  const A = journey('customer1', 'Open "A".', 'Close.');
  const B = journey('customer1', 'Open "B".');
  const both = small({ J01: A, J02: B });
  beforeEach(() => { importDoc('journeys', both); });

  it('raises only the version of a reworded journey, and keeps the old text', () => {
    importDoc('journeys', both.replace('Close.', 'Close it.'));
    expect(versions()).toEqual({ J01: 2, J02: 1 });
    expect(logs).toContain('Changes: added none; changed J01; retired none');
    expect(journeys()['journeys#J01'].history).toMatchObject([{ contentVersion: 1, steps: [{ text: 'Open "A".' }, { text: 'Close.' }] }]);
  });

  it('raises no version when journeys are reordered, and renews the source reference', () => {
    importDoc('journeys', small({ J02: B, J01: A }));
    expect(versions()).toEqual({ J01: 1, J02: 1 });
    expect(journeys()['journeys#J01'].sourceReference.lineRange.start).toBeGreaterThan(1);
  });

  it('raises no version for curly quotes', () => {
    importDoc('journeys', both.replace(/"([^"]*)"/g, '“$1”'));
    expect(versions()).toEqual({ J01: 1, J02: 1 });
  });

  it('renews matched actors without a version', () => {
    writeConfig(ACTORS.filter((a) => a.actorId !== 'customer1'));
    importDoc('journeys', both);
    expect(versions()).toEqual({ J01: 1, J02: 1 });
    expect(journeys()['journeys#J01'].steps[0].actorId).toBeNull();
    expect(problems()).toEqual(['j6']);
  });

  it('retires a removed journey, and brings it back without a new version', () => {
    importDoc('journeys', small({ J01: A }));
    expect(journeys()['journeys#J02']).toMatchObject({ status: 'retired', contentVersion: 1 });
    expect(logs).toContain('Changes: added none; changed none; retired J02');
    importDoc('journeys', both);
    expect(journeys()['journeys#J02']).toMatchObject({ status: 'active', contentVersion: 1 });
  });

  it('stores neither use of a duplicated ID, and keeps the earlier record', () => {
    const before = journeys()['journeys#J01'];
    expect(importDoc('journeys', `${small({ J01: B })}\n${small({ J01: A, J02: B, J03: A }).replace('J03 —', 'J04 —')}${small({ J04: B })}`)).toBe(0);
    expect(journeys()['journeys#J01']).toEqual(before);
    expect(Object.keys(journeys())).toEqual(['journeys#J01', 'journeys#J02']);
    expect(logs).toContain('Journeys: 5 found = 1 stored + 4 not stored (duplicate IDs); 4 with problems');
  });
});

describe('refusals', () => {
  it('refuses a document without a journey and leaves every stored file as it was', () => {
    importDoc('journeys', small({ J01: journey('customer1', 'Open.') }));
    const files = ['requirements/journeys.json', 'documents/documents.json'];
    const before = files.map((f) => readFileSync(path(f), 'utf-8'));
    expect(importDoc('journeys', '# App\n\n## J01: Colon\n')).toBe(1);
    expect(logs).toContain('No journey found');
    expect(logs).toContain('at line 3: not a journey heading');
    expect(files.map((f) => readFileSync(path(f), 'utf-8'))).toEqual(before);
  });

  it('restores documents.json when journeys.json cannot be written', () => {
    failWrite.file = 'journeys.json';
    expect(importDoc('journeys', small({ J01: journey('customer1', 'Open.') }))).toBe(1);
    expect(logs).toContain('Cannot save the journeys: disk full');
    expect(existsSync(path('requirements', 'journeys.json'))).toBe(false);
    expect(existsSync(path('documents', 'documents.json'))).toBe(false);
  });

  it('never writes journeys.json for another kind', () => {
    expect(importDoc('screens', SCREENS)).toBe(0);
    expect(existsSync(path('requirements', 'journeys.json'))).toBe(false);
  });

  it('refuses importRequirements for a journeys document', () => {
    importDoc('journeys', small({ J01: journey('customer1', 'Open.') }));
    const { contentHash } = read('documents', 'documents.json').documents.journeys.versions[0];
    const result = importRequirements('demo', { documentId: 'journeys', contentHash, projectServiceOptions: { workspace } });
    expect(result).toMatchObject({ success: false, error: { code: 'WRONG_DOCUMENT_KIND', message: "Document 'journeys' is a journeys document; it holds no requirements" } });
    expect(existsSync(path('requirements', 'registry.json'))).toBe(false);
  });

  it('refuses requirements propose, before it reads .env or ingests the document', async () => {
    writeFileSync(path('docs', 'journeys.md'), JOURNEYS);
    expect(await executeProposeCommand({ configPath, documentId: 'journeys', rootDir: root })).toBe(1);
    expect(logs).toContain("document 'journeys' is a journeys document");
    expect(readdirSync(workspace)).not.toContain('documents');
  });
});
