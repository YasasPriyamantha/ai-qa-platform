/** Unit tests for the `kind` of a document entry in the project config (Phase 9 task P10, DEC-051 item 4). */

import { describe, it, expect } from 'vitest';
import { validatePhase2Fields } from '../../../src/projects/index.js';

const entry = { documentId: 'reqs', sourcePath: 'docs/reqs.md', format: 'markdown' };
const load = (document: object) => validatePhase2Fields({ documents: [document] }).documents;

describe('document kind', () => {
  it('loads an entry without kind as before, and keeps a known kind', () => {
    expect(load(entry)).toEqual([entry]);
    expect(load({ ...entry, kind: 'requirements' })).toEqual([{ ...entry, kind: 'requirements' }]);
    expect(load({ ...entry, kind: 'screen-requirements' })).toEqual([{ ...entry, kind: 'screen-requirements' }]);
  });

  it('refuses screen-requirements in another format than markdown', () => {
    expect(() => load({ ...entry, format: 'text', kind: 'screen-requirements' })).toThrow('A screen-requirements document must have format "markdown"');
  });

  it('refuses an unknown kind, journeys included', () => {
    for (const kind of ['journeys', '', null, 1]) expect(() => load({ ...entry, kind }), String(kind)).toThrow('kind must be "requirements" or "screen-requirements"');
  });
});
