/**
 * Soft checks, traceable step titles and exact texts in the generated code (Phase 10 task T4).
 *
 * Renders the hand-written four-actor plan of tests/fixtures/service-desk-multi-actor-rows/ and small scenarios over the
 * Service Desk registry, and evaluates the rendered patterns in Node. No files, no browser, no AI.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderScenario, stepTitle, type GenerateContext } from '../../../src/planning/generator.js';
import type { ScenarioSet } from '../../../src/planning/scenario.js';
import { traceScenario } from '../../../src/planning/trace.js';

/** Plan data, loosely typed. */
type Loose = Record<string, any>;
const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const json = (...path: string[]): Loose => JSON.parse(readFileSync(join(FIXTURES, ...path), 'utf-8'));
const CONFIG = { ...json('service-desk-v1', 'project.config.json'), signInPages: ['/login'] } as Loose;
const REGISTRY = json('service-desk-v1', 'registry.json').requirements;
const PLAN = json('service-desk-multi-actor-rows', 'plan.json');
const ROWS = PLAN.scenarios[0];

const step = (fields: Loose): Loose => ({ actor: 'customer1', action: 'expect', target: null, value: null, assertion: null, locatorSource: null, ...fields });
const text = (value: string, more: Loose = {}) => step({ value, assertion: 'text', ...more });
const row = (containing = '{{saved:number}}') => ({ role: 'row', containing });

/** The code of a scenario; `words` are more text of SD-009. */
function codeOf(s: Loose, words = ''): string {
  const requirements = { ...REGISTRY, 'SD-009': { ...REGISTRY['SD-009'], expectedResult: `${REGISTRY['SD-009'].expectedResult} ${words}` } };
  const set = { ...PLAN, scenarios: [s] } as unknown as ScenarioSet;
  const rendered = renderScenario(set.scenarios[0], set, { config: CONFIG, requirements, credentialValues: new Map() } as unknown as GenerateContext);
  if (!('code' in rendered)) throw new Error(rendered.reasons.join('; '));
  return rendered.code;
}
/** The title and the statement of every step of a test with actors. */
const stepsOf = (code: string) => code.split('    await test.step(').slice(1).map((block) => {
  const [title, , statement] = block.split('\n');
  return { title: title.replace(/^'(.*)', async \(\) => \{$/, '$1').replace(/\\'/g, "'"), statement: statement.trim() };
});
/** The fixture with more steps of customer1 at its end. */
const withSteps = (...steps: Loose[]): Loose => ({ ...ROWS, steps: [...ROWS.steps, ...steps] });

/** The statement of one added step: in the fixture with actors, or in a scenario of one person without them. */
const STATEMENT: Record<string, (check: Loose, words: string) => string> = {
  'with actors': (check, words) => stepsOf(codeOf(withSteps(check), `\`${words}\``)).at(-1)!.statement,
  'single-actor': ({ actor: _a, ...check }, words) => {
    const { actors: _b, ...s } = ROWS;
    const code = codeOf({ ...s, requirementIds: ['SD-009'], steps: [{ action: 'goto', target: null, value: '/', assertion: null, locatorSource: null }, check], expectedResults: [{ requirementId: 'SD-009', quote: words }] });
    return code.split('\n').at(-3)!.trim();
  },
};
/** Evaluates every `new RegExp(...)` of a statement as the generated test does; the saved number is REQ-0001. */
const patternsOf = (statement: string): RegExp[] => [...statement.matchAll(/new RegExp\((?:[^()']|'(?:[^'\\]|\\.)*'|\((?:[^()']|'(?:[^'\\]|\\.)*'|\([^()]*\))*\))*\)/g)]
  .map(([expression]) => new Function('escapeText', 'savedValue', 'RUN', `return ${expression};`)((value: string) => value, () => 'REQ-0001', 'qa-run-1') as RegExp);

describe.each(Object.keys(STATEMENT))('the pattern of a text, %s', (path) => {
  const patternOf = (value: string) => patternsOf(STATEMENT[path](text(value), value))[0];

  it.each([
    ['Total: 10', 'Total: 100'], ['Total: 10', 'SubTotal: 10'], ['worker1', 'worker12'], ['worker1', 'coworker1'],
    ['worker1', 'worker1_old'], ['Café', 'Cafés'], ['Gerät', 'Gerätä'], ['déjà vu', 'ödéjà vu'],
  ])('"%s" passes as a whole and fails on "%s"', (value, nearMiss) => {
    const pattern = patternOf(value);
    for (const shown of [value, `(${value})`, `- ${value}.`, ` ${value} ×`]) expect(pattern.test(shown), shown).toBe(true);
    expect(pattern.test(nearMiss)).toBe(false);
  });

  it('leaves an edge next to punctuation open: a message that shares its element with a close "×" passes', () => {
    const pattern = patternOf('Request REQ-0001 has been submitted.');
    for (const shown of ['Request REQ-0001 has been submitted. ×', 'Request REQ-0001 has been submitted.Close']) expect(pattern.test(shown), shown).toBe(true);
    expect(patternOf('(optional)').flags).toBe('');
  });

  it('keeps a text under 4 characters exact', () => {
    expect(STATEMENT[path](text('10'), '10')).toContain("page.getByText('10', { exact: true })");
  });

  it.each(['worker1 and…', '...worker1'])('keeps "%s" a fragment', (value) => {
    const pattern = patternOf(value);
    expect(pattern.flags).toBe('');
    expect(pattern.test(`co${value}more`)).toBe(true);
  });

  it('writes no ">" into an anchored pattern, because Playwright splits a selector at ">>" there', () => {
    const pattern = patternOf('Next >>');
    expect(pattern.flags).toBe('u');
    expect(pattern.source).not.toContain('>');
    expect(pattern.test('Next >>')).toBe(true);
    expect(pattern.test('ANext >>')).toBe(false);
  });
});

describe('the pattern of a text with markers, a row and an order', () => {
  const statement = (check: Loose, words = '') => STATEMENT['with actors'](check, words);

  it('anchors the literal edge of a text with a marker, and keeps the lookaround of a saved value', () => {
    const [pattern] = patternsOf(statement(text('Request {{saved:number}}'), 'Request <number>'));
    expect(pattern.test('Request REQ-0001')).toBe(true);
    expect(pattern.test('Request REQ-00010')).toBe(false);
    expect(pattern.test('PreRequest REQ-0001')).toBe(false);
  });

  it('keeps the pattern of a text whose edges are both markers', () => {
    const code = statement(text('{{saved:number}} - {{saved:number}}'), '<number> - <number>');
    expect(code).toContain(String.raw`new RegExp('(?<!\\w)' + escapeText(savedValue('number')) + '\\s+-\\s+' + escapeText(savedValue('number')) + '(?!\\w)')`);
  });

  it('escapes ">" in a saved value too, for the same reason', () => {
    const helper = /function escapeText[^]*?\n\}/.exec(codeOf(ROWS))![0].replaceAll(': string', '');
    const escapeText = new Function(`${helper} return escapeText;`)() as (value: string) => string;
    expect(escapeText('a >> b.')).toBe(String.raw`a\s+\x3E\x3E\s+b\.`);
  });

  it('anchors the text that finds a row, and each item of an order; a short one stays a part', () => {
    const [found] = patternsOf(statement(text('Submitted', { within: row('Fix kitchen tap {{run}}') })));
    expect([found.test('Fix kitchen tap qa-run-1'), found.test('PreFix kitchen tap qa-run-1')]).toEqual([true, false]);
    const [long, short] = patternsOf(statement(step({ assertion: 'order', within: row(''), items: ['worker1', 'tap'] }), 'worker1` and `tap'));
    expect([long.test('worker1'), long.test('worker12')]).toEqual([true, false]);
    expect(short.source).toBe('tap');
  });
});

describe('the generated test of a scenario with actors', () => {
  const button = { target: { role: 'button', name: 'Submit request' }, locatorSource: 'evidence' };
  const title = { target: { role: 'textbox', name: 'Title' }, locatorSource: 'evidence' };
  /** Every kind of check. */
  const CHECKS = [
    step({ ...button, assertion: 'visible' }), step({ ...button, assertion: 'hidden' }), step({ assertion: 'hidden', within: row() }), step({ ...button, assertion: 'disabled' }),
    step({ ...title, value: 'Fix kitchen tap', assertion: 'value' }), step({ value: '1', assertion: 'count', within: row() }), step({ value: 'at most 3', assertion: 'count', within: row() }),
    step({ assertion: 'order', within: row(''), items: ['Submitted', 'Assigned'] }), step({ value: '/customer/requests', assertion: 'url' }), text('Assigned'), text('{{saved:number}}'), text('Request {{saved:number}} has been submitted.'),
  ];
  const s = withSteps(...CHECKS, ...CHECKS.map((check) => ({ ...check, wait: true })));
  const WORDS = '`Up to 3 drafts`';
  const code = codeOf(s, WORDS);
  const steps = stepsOf(code);

  it('makes the outermost assertion of every check soft, and the one inside toPass hard', () => {
    expect(steps).toHaveLength(s.steps.length);
    steps.forEach(({ statement }, i) => {
      const { action, wait } = s.steps[i];
      if (action !== 'expect') expect(statement).not.toContain('expect');
      else if (wait) {
        expect(statement).toMatch(/^await expect\.soft\(async \(\) => \{ await page\.goto\(page\.url\(\)\); await expect(?:\.poll)?\(.*; \}\)\.toPass\(\{ intervals: \[1_000\], timeout: 10_000 \}\);$/);
        expect(statement.match(/expect\.soft/g)).toHaveLength(1);
      } else {
        expect(statement).toMatch(/^await expect\.soft(?:\.poll)?\(/);
        expect(statement.match(/\bexpect\b/g)).toHaveLength(1);
      }
    });
    // readValue, which a save step calls.
    expect(code).toContain('await expect(element, ');
  });

  it('starts each title with its step number, and ends the title of a check with its requirement IDs', () => {
    const requirements = { ...REGISTRY, 'SD-009': { ...REGISTRY['SD-009'], expectedResult: `${REGISTRY['SD-009'].expectedResult} ${WORDS}` } };
    const derived = traceScenario(s as never, { lookup: (id) => requirements[id], actors: CONFIG.actors }, { remove: false }).steps.map((x) => x.requirementIds);
    expect(steps.map((x) => x.title)).toEqual(s.steps.map((x: Loose, i: number) =>
      `[${i + 1}] ${x.actor}: ${stepTitle(x as never)}${x.action === 'expect' ? ` (${derived[i].join(', ') || 'no requirement'})` : ''}`));
    expect(steps[21].title).toBe('[22] admin1: expect text "Request {{saved:number}} has been approved and assigned to" (SD-013)');
    expect(steps[33].title).toBe('[34] worker2: expect row containing "{{saved:number}}" hidden (no requirement)');
  });

  it('lists in its header the requirements of its steps, in listed order, and not one that no step proves', () => {
    const header = /^\/\/ Requirements: (.*)$/m.exec(codeOf(ROWS))![1];
    expect(ROWS.requirementIds).toContain('SD-002');
    expect(header).toBe(['SD-007', 'SD-008', 'SD-009', 'SD-011', 'SD-013', 'SD-016', 'SD-018'].map((id) => `${id} (version 1)`).join(', '));
  });
});
