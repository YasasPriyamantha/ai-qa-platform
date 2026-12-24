/** Unit tests for the rule that finds a requirement's source text in a later document version (P9, audit B1). */

import { describe, it, expect } from 'vitest';
import { isSourceTextPresent } from '../../../src/releases/release.js';

/** The block under test is lines 3-5: two text lines around a blank one. */
const OLD = 'Intro\n\nFirst line.\n\nLast line.\n\nOutro\n';
const RANGE = { start: 3, end: 5 };

describe('isSourceTextPresent', () => {
  it.each([
    ['the same lines at other line numbers', 'New\nIntro\n\nFirst line.\n\nLast line.\n'],
    ['other spacing inside and around the lines', '\tFirst   line. \n \t\nLast\tline.'],
    ['CRLF line breaks', 'Intro\r\nFirst line.\r\n\r\nLast line.\r\n'],
    ['a first line that also appears earlier', 'First line.\nFirst line.\n\nLast line.\n'],
  ])('present: %s', (_name, current) => {
    expect(isSourceTextPresent(OLD, RANGE, current)).toBe(true);
  });

  it.each([
    ['a reworded line', 'First line.\n\nFinal line.\n'],
    ['a re-wrapped paragraph', 'First\nline.\n\nLast line.\n'],
    ['all lines, but not consecutive', 'First line.\n\nAnother line.\nLast line.\n'],
    ['all lines, in another order', 'Last line.\n\nFirst line.\n'],
    ['a line that only contains the text', 'Not the First line.\n\nLast line. More.\n'],
    ['text cut off at the end of the document', 'Intro\nFirst line.\n'],
    ['curly instead of straight punctuation', 'First line…\n\nLast line.\n'],
    ['an empty document', ''],
  ])('missing: %s', (_name, current) => {
    expect(isSourceTextPresent(OLD, RANGE, current)).toBe(false);
  });

  it('ignores blank lines at the start and end of the block', () => {
    expect(isSourceTextPresent(OLD, { start: 2, end: 6 }, 'First line.\n\nLast line.')).toBe(true);
  });

  it.each([
    ['no line range', undefined],
    ['a range past the last line (the final line break adds none)', { start: 7, end: 8 }],
    ['a range that starts before line 1', { start: 0, end: 1 }],
    ['a block of only blank lines', { start: 2, end: 2 }],
  ])('missing, even in the same text: %s', (_name, range) => {
    expect(isSourceTextPresent(OLD, range, OLD)).toBe(false);
  });
});
