/** Unit tests for the canonical text of docs/TRACE_RULES.md D1. */

import { describe, it, expect } from 'vitest';
import { canonical, canonicalWithPositions } from '../../../src/planning/canonical.js';

describe('canonical', () => {
  it.each([
    ['  Request   {{saved:number}}\n has been submitted. ', 'Request <number> has been submitted.'],
    ['Request {number} and <number>', 'Request <number> and <number>'],
    ['Fix kitchen tap {{run}}', 'Fix kitchen tap'],
    ['{{run}} Fix {{run}} tap', 'Fix tap'],
    ['{{run}}', ''],
    ['the heading `My requests`', 'the heading My requests'],
    ['The customer’s “first” visit – 9—17…', 'The customer\'s "first" visit - 9-17…'],
    ['{{credential:customer1.password}} {not a name}', '{{credential:customer1.password}} {not a name}'],
  ])('writes %j as %j', (raw, text) => {
    expect(canonical(raw)).toBe(text);
  });

  it('gives the position of each character in the raw text', () => {
    const raw = ' a  `b` {{saved:x}}c';
    const { text, at } = canonicalWithPositions(raw);
    expect(text).toBe('a b <x>c');
    expect(at).toEqual([1, 2, 5, 7, 8, 8, 8, 19]);
  });
});
