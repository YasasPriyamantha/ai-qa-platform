/**
 * Unit tests for the journeys parser (Phase 9 task P11): the two frozen documents of docs/client-format/, and small
 * inline documents, one per rule.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseJourneyDocument, type JourneyDocument } from '../../../src/requirements/journey-parser.js';

const frozen = (...path: string[]) => readFileSync(join(process.cwd(), 'docs', 'client-format', ...path), 'utf-8');
const STEPS = '**Steps and expected results:**';
const PATHS = '**Alternative / negative paths:**';
/** One journey J01 whose heading is line 3; `lines` start at line 4. */
const parse = (...lines: string[]) => parseJourneyDocument(['# App — User Journeys', '', '## J01 — Order', ...lines].join('\n'));
const kinds = (doc: JourneyDocument) => doc.problems.map((p) => [p.kind, p.line, p.text]);
/** The steps of a journey of ann and bob. */
const steps = (...items: string[]) => parse('**Actors:** ann, bob', STEPS, ...items.map((item, i) => `${i + 1}. ${item}`)).journeys[0].steps;
const actors = (...items: string[]) => steps(...items).map((s) => s.actor);

describe('the frozen documents', () => {
  const desk = parseJourneyDocument(frozen('journeys.md'));
  const library = parseJourneyDocument(frozen('example', 'journeys.md'));

  it('reads the Service Desk document without a problem', () => {
    expect(desk.problems).toEqual([]);
    expect(desk.counts).toEqual({ found: 3, stored: 3, notStored: 0, withProblems: 0, problemsByKind: {}, steps: 63, paths: 9, distinctCitedIds: 25 });
    // The traceability appendix and the journey index are no journeys.
    expect(desk.journeys.map((j) => [j.journeyId, j.title, j.steps.length])).toEqual([
      ['J01', 'A request is approved, accepted and booked', 30], ['J02', 'A request is rejected', 21], ['J03', 'Two customers keep their requests apart', 12],
    ]);
    expect(desk.journeys.flatMap((j) => j.paths.map((p) => p.pathId))).toEqual(['J01-A', 'J01-B', 'J01-C', 'J01-D', 'J01-E', 'J02-A', 'J02-B', 'J03-A', 'J03-B']);
    const cited = new Set(desk.journeys.flatMap((j) => [...j.steps, ...j.paths, j.outcome!].flatMap((x) => x.citedIds)));
    expect([...cited].sort()).toEqual(Array.from({ length: 25 }, (_, i) => `SD-${String(i + 1).padStart(3, '0')}`));
  });

  it('reads actors with their notes, steps, the outcome and paths as written', () => {
    const [j01, , j03] = desk.journeys;
    expect(j01.actors).toEqual([
      { name: 'customer1', note: 'asks' }, { name: 'admin1', note: 'approves and books' }, { name: 'worker1', note: 'accepts' },
      { name: 'worker2' }, { name: 'auditor1', note: 'check what they may see' },
    ]);
    expect(j01.preconditions).toBe('Signed out. The six accounts can sign in.');
    expect(j01.goal).toMatch(/^One request goes through every step to "Booked"/);
    expect(j01.steps[10]).toMatchObject({ number: 11, text: 'Click "Home".', action: 'Click "Home".', citedIds: [], actor: 'worker1' });
    expect(j01.steps[10]).not.toHaveProperty('expectedResult');
    expect(j01.steps[3]).toMatchObject({
      text: 'Click "Sign out". → `/login` shows "You have been signed out." [SD-004]',
      action: 'Click "Sign out".', expectedResult: '`/login` shows "You have been signed out."', citedIds: ['SD-004'], actor: 'customer1',
    });
    expect(j01.outcome).toMatchObject({ citedIds: ['SD-007', 'SD-021'] });
    expect(j03.steps[0].actor).toBe('customer1');
    expect(j03.paths[0]).toEqual({
      pathId: 'J03-A', title: 'Unknown request number', citedIds: ['SD-010', 'SD-006'],
      text: 'as customer2, opening `/customer/requests/REQ-9999` (a number that does not exist) gives HTTP status 403 with "Access denied", not "Page not found". [SD-010, SD-006]',
    });
  });

  it('reports only the first step without an actor in the library example', () => {
    expect(kinds(library)).toEqual([['j1', 86, '1. Sign in, search for "Harbour" and click "Borrow". → "Loan {number} is waiting for the desk." [SHELF-03]']]);
    expect(library.counts).toEqual({ found: 3, stored: 3, notStored: 0, withProblems: 1, problemsByKind: { j1: 1 }, steps: 18, paths: 3, distinctCitedIds: 12 });
    expect(library.journeys.map((j) => j.steps.length)).toEqual([6, 7, 5]);
    expect(library.journeys.flatMap((j) => j.paths).map((p) => [p.pathId, p.citedIds])).toEqual([['J01-A', ['MEMBER-02']], ['J02-A', ['LOAN-03']], ['J02-B', []]]);
    expect(new Set(library.journeys[0].steps.map((s) => s.actor))).toEqual(new Set(['member1']));
    expect(library.journeys[2].steps.map((s) => s.actor)).toEqual([null, null, 'member2', 'member2', 'member2']);
    expect(JSON.stringify(library.journeys)).not.toMatch(/deliberate|<!--|-->/);
  });

  it('reads CRLF line endings the same', () => {
    expect(parseJourneyDocument(frozen('journeys.md').replace(/\n/g, '\r\n'))).toEqual(desk);
  });
});

describe('problems', () => {
  it('j1: reports only the first step, and later steps take the next named actor', () => {
    const doc = parse('**Actors:** ann, bob', STEPS, '1. Open `/`.', '2. Click "A".', '3. As bob, click "B".', '4. Click "C".');
    expect(kinds(doc)).toEqual([['j1', 6, '1. Open `/`.']]);
    expect(doc.journeys[0].steps.map((s) => s.actor)).toEqual([null, null, 'bob', 'bob']);
  });

  it('j3: reports cases in a table, cases in bullets, and a missing steps label', () => {
    expect(kinds(parse('**Actor:** ann', STEPS, '| Situation | Expected |', '|---|---|', '| a | b |'))).toEqual([['j3', 5, STEPS]]);
    expect(kinds(parse('**Actor:** ann', STEPS, '- Open `/`.'))).toEqual([['j3', 5, STEPS]]);
    const doc = parse('**Actor:** ann', '| Situation | Expected |');
    expect(kinds(doc)).toEqual([['j3', 3, '## J01 — Order']]);
    expect(doc.problems[0].message).toContain('no \'**Steps and expected results:**\' label');
  });

  it('j3: reports steps that are only partly one numbered list', () => {
    expect(kinds(parse('**Actor:** ann', STEPS, '1. Open.', '', '| a | b |'))).toEqual([['j3', 8, '| a | b |']]);
    expect(kinds(parse('**Actor:** ann', STEPS, '1. Open.', '', '**Note:** wait.', '', '2. Close.'))).toEqual([['j3', 10, '2. Close.']]);
  });

  it('j4: reports each use of a journey ID, and stores neither', () => {
    const journey = (id: string) => [`## ${id} — Title`, '**Actor:** ann', STEPS, '1. Open.', '---'];
    const doc = parseJourneyDocument([...journey('J01'), ...journey('J02'), ...journey('J01')].join('\n'));
    expect(kinds(doc)).toEqual([['j4', 1, '## J01 — Title'], ['j4', 11, '## J01 — Title']]);
    expect(doc.counts).toMatchObject({ found: 3, stored: 1, notStored: 2, withProblems: 2, problemsByKind: { j4: 2 } });
    expect(doc.journeys.map((j) => j.duplicate)).toEqual([true, false, true]);
  });

  it('j5: reports a path without an ID, with another journey\'s ID, and each use of an ID used twice', () => {
    const doc = parse('**Actor:** ann', STEPS, '1. Open.', '', PATHS, '- No ID.', '- **J02-A Other:** x', '- **J01-A One:** x', '- **J01-A Two:** x', '- **J01-B Fine:** x');
    expect(kinds(doc).map(([kind, line]) => [kind, line])).toEqual([['j5', 9], ['j5', 10], ['j5', 11], ['j5', 12]]);
    expect(doc.journeys[0].paths.map((p) => [p.pathId, p.title])).toEqual([[null, ''], [null, 'J02-A Other'], ['J01-A', 'One'], ['J01-A', 'Two'], ['J01-B', 'Fine']]);
  });

  it('j9: reports a journey without an actor line', () => {
    expect(kinds(parse(STEPS, '1. Open.'))).toEqual([['j9', 3, '## J01 — Order']]);
    expect(kinds(parse('**Actor:**', '', STEPS, '1. Open.'))).toEqual([['j9', 4, '**Actor:**']]);
  });

  it('reports headings that are no journey, and text after a journey\'s separator', () => {
    const doc = parse('**Actor:** ann', STEPS, '1. Open.', '---', 'Lost text.', 'More.', '', '## J02: Colon', 'x', '## Glossary', '## 2. Data', '## Appendix B', 'y');
    expect(kinds(doc)).toEqual([['document', 8, 'Lost text.'], ['document', 11, '## J02: Colon'], ['document', 13, '## Glossary']]);
    expect(doc.counts).toMatchObject({ found: 1, withProblems: 0, problemsByKind: { document: 3 } });
  });

  it('finds no journey in a document without a journey heading', () => {
    expect(parseJourneyDocument('# App\n\n## 1. Introduction\n').counts.found).toBe(0);
  });
});

describe('structure', () => {
  it('accepts an en dash and a hyphen in a journey heading', () => {
    const doc = parseJourneyDocument('## J01 – First (a – b)\n## J02 - Second\n');
    expect(doc.journeys.map((j) => [j.journeyId, j.title])).toEqual([['J01', 'First (a – b)'], ['J02', 'Second']]);
  });

  it('keeps other labelled lines, blocks under a label and text without a label', () => {
    const [journey] = parse('**Actor:** ann', '**Preconditions:**', '- Signed out.', '- One order.', '', '**Data:** none.', '', 'Free text.', '', STEPS, '1. Open.').journeys;
    expect(journey.preconditions).toBe('- Signed out.\n- One order.');
    expect(journey.otherText).toEqual([{ label: 'Data', text: 'none.' }, { label: null, text: 'Free text.' }]);
  });

  it('removes comments from every stored text', () => {
    const doc = parse('**Actor:** ann <!-- who -->', STEPS, '<!-- two', 'lines -->', '1. Open <!-- x --> it.', '<!-- between -->', '2. Close.');
    expect(doc.problems).toEqual([]);
    expect(doc.journeys[0].steps.map((s) => s.text)).toEqual(['Open it.', 'Close.']);
    expect(JSON.stringify(doc.journeys)).not.toContain('<!--');
  });
});

describe('steps', () => {
  it('splits at the first arrow; the expected result and the IDs may be missing', () => {
    const [none, idsOnly, two, middle] = steps('As ann, open.', 'Choose [A-1]', 'Do → done; again. → twice [A-1, B2-02]', 'Order A-9 [A-1] → shown');
    expect(none).toMatchObject({ action: 'As ann, open.', citedIds: [] });
    expect(idsOnly).toMatchObject({ text: 'Choose [A-1]', action: 'Choose', citedIds: ['A-1'] });
    expect(idsOnly).not.toHaveProperty('expectedResult');
    expect(two).toMatchObject({ action: 'Do', expectedResult: 'done; again. → twice', citedIds: ['A-1', 'B2-02'] });
    // Only the group at the end of the line cites.
    expect(middle).toMatchObject({ expectedResult: 'shown', citedIds: [] });
  });

  it('keeps an entry of the bracket group that is no ID, so the registry check reports it', () => {
    expect(steps('As ann, open. [A-1…03, B-2]')[0].citedIds).toEqual(['A-1…03', 'B-2']);
    expect(steps('As ann, choose [optional]')[0]).toMatchObject({ action: 'As ann, choose [optional]', citedIds: [] });
  });

  it('joins continuation lines and nested items to their step', () => {
    const doc = parse('**Actor:** ann', STEPS, '1. Open the', '   order → it', '   - is shown', '   [A-1]', ' 2. Close.');
    expect(doc.journeys[0].steps.map((s) => s.text)).toEqual(['Open the order → it - is shown [A-1]', 'Close.']);
    expect(doc.journeys[0].steps[0].citedIds).toEqual(['A-1']);
  });

  it('reads the actor from "As <name>,", "As the <alias>," and "Sign in (again) as <name>"', () => {
    expect(actors('As ann, open.', 'Click.', 'As the desk clerk, open.', 'Click "Out", then sign in as bob and open.', 'Sign in again as ann. → x', 'Sign in AS bob [A-1]'))
      .toEqual(['ann', 'ann', 'desk clerk', 'bob', 'ann', 'bob']);
  });

  it('takes no actor from quoted text, backticks or the expected result', () => {
    expect(actors('As ann, assign "bob".', 'Type "Sign in as bob" and `sign in as bob`.', 'Open. → "Signed in as bob"', 'Sign in as "bob".', 'Open. → As bob, sign in as bob'))
      .toEqual(['ann', 'ann', 'ann', 'ann', 'ann']);
  });

  it('finds every actor a step names', () => {
    expect(steps('As ann, sign out and sign in as bob.', 'As ann and bob, open.', 'As ann and then alone, open.').map((s) => s.namedActors)).toEqual([['ann', 'bob'], ['ann', 'bob'], ['ann']]);
  });
});

describe('the actor line', () => {
  const names = (line: string) => parse(`**Actors:** ${line}`, STEPS, '1. As ann, open.').journeys[0].actors;

  it('splits on commas, "and", "+" and ", then"', () => {
    expect(names('ann, bob and cid + dan, then eve, and Sandy Anderson').map((a) => a.name)).toEqual(['ann', 'bob', 'cid', 'dan', 'eve', 'Sandy Anderson']);
  });

  it('keeps a note with its name, and takes no actor from it', () => {
    expect(names('ann (run twice, the second time as bob and cid), **dan**')).toEqual([{ name: 'ann', note: 'run twice, the second time as bob and cid' }, { name: 'dan' }]);
  });
});

describe('alternative paths', () => {
  it('reads the variations of the bold part, and every bracket group', () => {
    const doc = parse('**Actor:** ann', STEPS, '1. Open.', '', '**Negative path:**',
      '- **J01-A Colon outside**: at step 1, a → b [A-1, A-2]; c [A-3].', '- **J01-B No colon** (noted elsewhere) while signed in → x', '- **J01-C** Only the ID: y', '  and more [A-1]');
    expect(doc.problems).toEqual([]);
    expect(doc.journeys[0].paths).toEqual([
      { pathId: 'J01-A', title: 'Colon outside', text: 'at step 1, a → b [A-1, A-2]; c [A-3].', citedIds: ['A-1', 'A-2', 'A-3'] },
      { pathId: 'J01-B', title: 'No colon', text: '(noted elsewhere) while signed in → x', citedIds: [] },
      { pathId: 'J01-C', title: '', text: 'Only the ID: y and more [A-1]', citedIds: ['A-1'] },
    ]);
  });
});
