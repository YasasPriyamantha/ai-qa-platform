/**
 * Unit tests for roles and actors in the project config (Phase 9 task P4, DEC-051 items 1 and 2).
 * Configs are written to os.tmpdir(); the four committed configs are only read.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ConfigValidationError, loadPhase2ProjectConfig } from '../../../src/projects/index.js';

let root: string;
let configPath: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qa-actors-'));
  mkdirSync(join(root, 'tests', 'approved'), { recursive: true });
  configPath = join(root, 'project.config.json');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function load(fields: object) {
  writeFileSync(configPath, JSON.stringify({
    projectId: 'demo', name: 'Demo', baseUrl: 'https://www.example.com/', environment: 'demo', allowedDomains: ['www.example.com'],
    testDirectory: 'tests/approved', artifactDirectory: 'artifacts', ...fields,
  }));
  return loadPhase2ProjectConfig(configPath);
}
/** The validation error of a refused config. */
function refused(fields: object): ConfigValidationError {
  try {
    load(fields);
  } catch (err) {
    if (err instanceof ConfigValidationError) return err;
    throw err;
  }
  throw new Error('the config was accepted');
}

const ROLES = [{ roleId: 'customer', name: 'Customer' }, { roleId: 'worker', name: 'Worker' }];
const credentials = { username: 'DEMO_USER', password: 'DEMO_PASS' };
const actor = (extra: object = {}) => ({ actorId: 'ann', name: 'Ann', roleId: 'customer', credentials, ...extra });
const withActors = (...actors: object[]) => ({ roles: ROLES, actors });

describe('config shapes', () => {
  it('loads 6 roles and 8 actors, two pairs sharing a role', () => {
    const roles = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((roleId) => ({ roleId, name: roleId, description: `Role ${roleId}` }));
    const roleOf = ['r1', 'r1', 'r2', 'r2', 'r3', 'r4', 'r5', 'r6'];
    const actors = roleOf.map((roleId, i) => actor({ actorId: `a${i + 1}`, roleId, credentials: { username: `DEMO_A${i + 1}_USERNAME`, password: `DEMO_A${i + 1}_PASSWORD` } }));
    const config = load({ roles, actors });
    expect(config.roles).toHaveLength(6);
    expect(config.actors.map((a) => [a.actorId, a.roleId, a.credentials.username, a.publicKeys])).toEqual(
      roleOf.map((roleId, i) => [`a${i + 1}`, roleId, `DEMO_A${i + 1}_USERNAME`, ['username']]));
  });

  it('turns each old-shape role into one actor with the same ID and only secret keys', () => {
    const config = load({ roles: [{ roleId: 'admin', name: 'Admin', credentials, storageStatePath: '.auth/admin.json' }] });
    expect(config.actors).toEqual([{ actorId: 'admin', name: 'Admin', roleId: 'admin', aliases: [], credentials, publicKeys: [], storageStatePath: '.auth/admin.json' }]);
    expect(load({}).actors).toEqual([]);
  });

  it.each([
    ['credentials', { credentials }],
    ['storageStatePath', { storageStatePath: '.auth/x.json' }],
  ])('refuses %s on a role when actors is present, even an empty list', (field, extra) => {
    for (const actors of [[], [actor()]]) {
      const err = refused({ roles: [{ ...ROLES[0], ...extra }], actors });
      expect(err.field).toBe(`roles[0].${field}`);
      expect(err.message).toContain('when the config has an actors list');
    }
    expect(load({ roles: ROLES, actors: [] }).actors).toEqual([]);
  });
});

describe('actor validation', () => {
  it.each<[string, object[], string, RegExp]>([
    ['an actor ID outside the DEC-033 rules', [actor({ actorId: 'Ann' })], 'actors[0].actorId', /Actor ID must be lowercase/],
    ['a repeated actor ID', [actor(), actor()], 'actors[1].actorId', /Duplicate actor ID/],
    ['an unknown role', [actor({ roleId: 'admin' })], 'actors[0].roleId', /not a configured role/],
    ['missing credentials', [actor({ credentials: undefined })], 'actors[0].credentials', /required for actors/],
    ['an empty alias', [actor({ aliases: [' '] })], 'actors[0].aliases[0]', /non-empty/],
    ['an alias equal to a later actor ID, ignoring case', [actor({ aliases: ['BOB'] }), actor({ actorId: 'bob' })], 'actors[0].aliases[0]', /already names actor bob/],
    ['an alias of another actor, ignoring case', [actor({ aliases: ['Boss'] }), actor({ actorId: 'bob', aliases: ['boss'] })], 'actors[1].aliases[0]', /already names actor ann/],
    ['an AI provider key (DEC-035)', [actor({ credentials: { key: 'OPENAI_API_KEY' } })], 'actors[0].credentials.key', /built-in AI provider key/],
    ['another project\'s variable (DEC-048)', [actor(), actor({ actorId: 'bob', credentials: { username: 'OTHER_USER' } })], 'actors[1].credentials.username', /prefix DEMO_/],
    ['a storageStatePath outside .auth/', [actor({ storageStatePath: 'state.json' })], 'actors[0].storageStatePath', /inside the \.auth\/ directory/],
    ['a raw password field', [actor({ password: 'x' })], 'actors[0].password', /sensitive data/],
  ])('refuses %s', (_label, actors, field, message) => {
    const err = refused(withActors(...actors));
    expect(err.field).toBe(field);
    expect(err.message).toMatch(message);
  });

  it('accepts aliases, one of them equal to the actor\'s own ID', () => {
    expect(load(withActors(actor({ aliases: ['Ann', 'Customer A'] }))).actors[0].aliases).toEqual(['Ann', 'Customer A']);
  });
});

describe('publicKeys', () => {
  const publicKeysOf = (extra: object) => load(withActors(actor(extra))).actors[0].publicKeys;

  it('makes username public by default, and nothing with an empty list', () => {
    expect(publicKeysOf({})).toEqual(['username']);
    expect(publicKeysOf({ publicKeys: [] })).toEqual([]);
    expect(publicKeysOf({ credentials: { password: 'DEMO_PASS' } })).toEqual([]);
    expect(publicKeysOf({ credentials: { email: 'DEMO_EMAIL' }, publicKeys: ['email'] })).toEqual(['email']);
  });

  it('keeps a username secret by default when its variable name says password', () => {
    expect(publicKeysOf({ credentials: { username: 'DEMO_PASSWORD' } })).toEqual([]);
  });

  it.each([
    ['password', 'DEMO_PASS'], ['adminPassword', 'DEMO_ADMIN'], ['login', 'DEMO_LOGIN_PASSWORD'], ['login', 'DEMO_SECRET_LOGIN'], ['login', 'DEMO_TOKEN'],
  ])('refuses the public key %s with the variable %s', (key, variable) => {
    const err = refused(withActors(actor({ credentials: { [key]: variable }, publicKeys: [key] })));
    expect(err.field).toBe('actors[0].publicKeys[0]');
    expect(err.message).toContain('cannot be public');
  });

  it('refuses a public key that is not one of the actor\'s credentials', () => {
    expect(refused(withActors(actor({ publicKeys: ['email'] }))).message).toContain("Must be a key of this actor's credentials");
  });
});

describe('committed configs', () => {
  const vars = (prefix: string) => ({ username: `${prefix}_USERNAME`, password: `${prefix}_PASSWORD` });
  const PUBLIC = ['username'];
  it.each<[string, unknown[][]]>([
    ['release-demo', [['demo_user', 'demo_user', vars('RELEASE_DEMO'), '.auth/demo_user.json', []]]],
    ['the-internet', [['standard', 'standard', vars('THE_INTERNET'), undefined, []]]],
    ['saucedemo', [
      ['standard_user', 'standard_user', vars('SAUCEDEMO_STANDARD_USER'), '.auth/standard_user.json', PUBLIC],
      ['locked_out_user', 'locked_out_user', vars('SAUCEDEMO_LOCKED_OUT'), '.auth/locked_out_user.json', PUBLIC],
    ]],
    ['service-desk', [
      ['customer1', 'customer', vars('SERVICE_DESK_CUSTOMER'), undefined, PUBLIC],
      ['customer2', 'customer', vars('SERVICE_DESK_CUSTOMER2'), undefined, PUBLIC],
      ['admin1', 'admin', vars('SERVICE_DESK_ADMIN'), undefined, PUBLIC],
      ['worker1', 'worker', vars('SERVICE_DESK_WORKER1'), undefined, PUBLIC],
      ['worker2', 'worker', vars('SERVICE_DESK_WORKER2'), undefined, PUBLIC],
      ['auditor1', 'auditor', vars('SERVICE_DESK_AUDITOR'), undefined, PUBLIC],
    ]],
  ])('%s has its expected actors', (project, expected) => {
    const { actors } = loadPhase2ProjectConfig(join(process.cwd(), 'project-data', project, 'project.config.json'));
    expect(actors.map((a) => [a.actorId, a.roleId, a.credentials, a.storageStatePath, a.publicKeys])).toEqual(expected);
  });
});
