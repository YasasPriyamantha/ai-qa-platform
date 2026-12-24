/**
 * Unit tests for the screen-requirements parser (Phase 9 task P10): the two frozen documents of docs/client-format/, and
 * one small inline document per rule.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { foldTypography, parseScreenDocument, parseScreenRequirements } from '../../../src/requirements/screen-parser.js';

const frozen = (...path: string[]) => readFileSync(join(process.cwd(), 'docs', 'client-format', ...path), 'utf-8');
const ids = (doc: ReturnType<typeof parseScreenDocument>) => doc.criteria.map((c) => c.id);
const kinds = (doc: ReturnType<typeof parseScreenDocument>) => doc.problems.map((p) => [p.kind, p.line, p.text]);
const textOf = (doc: ReturnType<typeof parseScreenDocument>, key: string) => doc.sections.find((s) => s.key === key)?.text;
/** A document whose line 5 is the first line of `body`. */
const screen = (...body: string[]) => parseScreenDocument(['# App — Screen Requirements', '', '## S1. Home', '', ...body].join('\n'));
const LABEL = '**Acceptance criteria:**';

describe('the frozen documents', () => {
  it('reads the Service Desk document without a problem', () => {
    const doc = parseScreenDocument(frozen('screen-requirements.md'));
    expect(doc.sections.filter((s) => s.kind === 'screen').map((s) => s.key)).toEqual(Array.from({ length: 13 }, (_, i) => `S${i + 1}`));
    expect(doc.sections.filter((s) => s.kind === 'appendix')).toMatchObject([{ key: 'appendix-A', heading: 'Appendix A — Cross-screen rules', text: '## Appendix A — Cross-screen rules' }]);
    expect(doc.sections.filter((s) => s.kind === 'document')).toMatchObject([{ key: 'document', heading: 'Service Desk — Screen Requirements' }]);
    expect(ids(doc).sort()).toEqual(Array.from({ length: 25 }, (_, i) => `SD-${String(i + 1).padStart(3, '0')}`));
    expect(doc.criteria.find((c) => c.id === 'SD-007')).toMatchObject({ sectionKey: 'appendix-A', lineRange: { start: 414, end: 414 } });
    expect(doc.problems).toEqual([]);
    expect(doc.counts).toEqual({ itemsFound: 25, imported: 25, criterionProblems: 0, idsFound: 25 });
  });

  it('keeps screen text and document text apart from the criteria', () => {
    const doc = parseScreenDocument(frozen('screen-requirements.md'));
    expect(textOf(doc, 'S8')).toContain('| Approve | "Choose a worker" is selected | "Choose a worker to assign." |');
    expect(textOf(doc, 'S8')).not.toContain('**SD-012**');
    expect(textOf(doc, 'S8')).not.toContain(LABEL);
    expect(textOf(doc, 'document')).toContain('| Rejection reason | "We do not cover your area." |');
    expect(textOf(doc, 'document')).not.toContain('## S1.');
  });

  it('reports only the item without an ID in the library example', () => {
    const doc = parseScreenDocument(frozen('example', 'screen-requirements.md'));
    expect(ids(doc)).toEqual(['MEMBER', 'SHELF', 'LOAN'].flatMap((prefix) => [1, 2, 3, 4].map((n) => `${prefix}-0${n}`)));
    expect(doc.problems).toEqual([{
      kind: 'criterion', line: 113, message: expect.stringContaining('criterion without an ID'),
      text: '- As librarian1, clicking "Mark returned" on a lent loan shows "Loan {number} is returned." and the line "Status: Returned".',
    }]);
    expect(doc.counts).toEqual({ itemsFound: 13, imported: 12, criterionProblems: 1, idsFound: 12 });
    const stored = JSON.stringify([doc.sections, doc.criteria]);
    expect(stored).toContain('please collect LOAN-2048 at the desk');
    expect(stored).not.toMatch(/deliberate|<!--|-->/);
  });
});

describe('criterion problems', () => {
  it('p1: reports an item without an ID, or with no sentence', () => {
    const doc = screen(LABEL, '- **HOME-01** The page opens.', '- The page closes.', '- **HOME-02**');
    expect(ids(doc)).toEqual(['HOME-01']);
    expect(kinds(doc)).toEqual([['criterion', 7, '- The page closes.'], ['criterion', 8, '- **HOME-02**']]);
    expect(doc.counts).toEqual({ itemsFound: 3, imported: 1, criterionProblems: 2, idsFound: 2 });
  });

  it('p2: reports every occurrence of an ID defined twice, and imports none', () => {
    const doc = screen(LABEL, '- **HOME-01** One.', '- **HOME-02** Two.', '', '## S2. Other', LABEL, '- **HOME-01** Three.');
    expect(ids(doc)).toEqual(['HOME-02']);
    expect(doc.problems.map((p) => [p.line, p.id])).toEqual([[6, 'HOME-01'], [11, 'HOME-01']]);
    expect(doc.counts).toEqual({ itemsFound: 3, imported: 1, criterionProblems: 2, idsFound: 3 });
  });

  it('p3: reports an item with a bold ID outside any criteria list', () => {
    const doc = screen('**Rules:**', '- **HOME-01** Looks like one.', '1. **HOME-02** So does this.', '', LABEL, '- **HOME-03** A criterion.', 'A line that ends the list.', '- **HOME-04** Too late.');
    expect(ids(doc)).toEqual(['HOME-03']);
    expect(doc.problems.map((p) => [p.kind, p.line, p.message])).toEqual([6, 7, 12].map((line) => ['criterion', line, 'looks like a criterion outside a criteria list']));
    expect(doc.counts).toEqual({ itemsFound: 4, imported: 1, criterionProblems: 3, idsFound: 4 });
  });

  it('p3: reports a criterion under a heading that is not a screen', () => {
    const doc = parseScreenDocument(`# App\n\n## S1. Home\n\n## S2 Missing full stop\n\n${LABEL}\n- **HOME-01** Lost otherwise.`);
    expect(kinds(doc)).toEqual([['document', 7, LABEL], ['criterion', 8, '- **HOME-01** Lost otherwise.']]);
  });
});

describe('document problems', () => {
  it('reports a second criteria list in one section, and still imports its criteria', () => {
    const doc = screen(LABEL, '- **HOME-01** One.', '', '### S1.1 More', LABEL, '- **HOME-02** Two.');
    expect(kinds(doc)).toEqual([['document', 9, LABEL]]);
    expect(doc.counts).toEqual({ itemsFound: 2, imported: 2, criterionProblems: 0, idsFound: 2 });
  });

  it('reports a screen number used twice, and keeps both texts', () => {
    const doc = screen('First.', '', '## S1. Again', '', 'Second.');
    expect(kinds(doc)).toEqual([['document', 7, '## S1. Again']]);
    expect(textOf(doc, 'S1')).toBe('## S1. Home\n\nFirst.\n\n## S1. Again\n\nSecond.');
  });

  it('refuses a document without a screen section with an error diagnostic', () => {
    const { diagnostics } = parseScreenRequirements('# App\n\n## 1. Introduction\n', { projectId: 'p', documentId: 'd', contentHash: 'h' });
    expect(diagnostics).toMatchObject([{ severity: 'error', message: expect.stringContaining('No screen section found') }]);
  });
});

describe('criteria lists', () => {
  it('joins an indented continuation line to its sentence', () => {
    expect(screen(LABEL, '- **HOME-01** The page', '  opens. <!-- soon -->', '- **HOME-02** Two.').criteria).toMatchObject([
      { sentence: 'The page opens.', lineRange: { start: 6, end: 7 } }, { sentence: 'Two.', lineRange: { start: 8, end: 8 } },
    ]);
  });

  it('ignores a comment of one or several lines between items', () => {
    const doc = screen(LABEL, '- **HOME-01** One.', '<!-- a', '- **HOME-09** old', '-->', '', '- **HOME-02** Two.');
    expect(ids(doc)).toEqual(['HOME-01', 'HOME-02']);
    expect(doc.problems).toEqual([]);
  });

  it('treats "see ABC-04" in screen text and in a sentence as ordinary text', () => {
    const doc = screen('- See ABC-04.', '', LABEL, '- **HOME-01** Works as in ABC-04.');
    expect(ids(doc)).toEqual(['HOME-01']);
    expect(doc.problems).toEqual([]);
    expect(textOf(doc, 'S1')).toBe('## S1. Home\n\n- See ABC-04.');
  });

  it('reads the criteria of an appendix with and without the label', () => {
    const doc = parseScreenDocument(`## S1. Home\n\n## Appendix A — Rules\n\nText.\n\n- **RULE-01** One.\n\n## Appendix B — More\n\n${LABEL}\n- **RULE-02** Two.`);
    expect(doc.criteria.map((c) => [c.id, c.sectionKey])).toEqual([['RULE-01', 'appendix-A'], ['RULE-02', 'appendix-B']]);
    expect(doc.problems).toEqual([]);
  });

  it('keeps an ordinary list with bold labels in an appendix as text', () => {
    const doc = parseScreenDocument('## S1. Home\n\n## Appendix A — Words\n\n- **Open** means visible.\n- **Closed** means hidden.');
    expect(doc.counts.itemsFound).toBe(0);
    expect(textOf(doc, 'appendix-A')).toContain('- **Closed** means hidden.');
  });

  it('reads CRLF line endings as LF', () => {
    const text = frozen('example', 'screen-requirements.md');
    expect(parseScreenDocument(text.replace(/\n/g, '\r\n'))).toEqual(parseScreenDocument(text));
  });
});

describe('typography', () => {
  it('stores curly quotes and dashes as written and folds them only for comparing; an ellipsis stays', () => {
    const [criterion] = screen(LABEL, '- **HOME-01** Shows “Tom’s list” – or — nothing…').criteria;
    expect(criterion.sentence).toBe('Shows “Tom’s list” – or — nothing…');
    expect(foldTypography(criterion.sentence)).toBe('Shows "Tom\'s list" - or - nothing…');
  });

  it('cuts the title of a long sentence at a word boundary', () => {
    const words = 'word '.repeat(30).trim();
    const { requirements } = parseScreenRequirements(`## S1. Home\n\n${LABEL}\n- **HOME-01** ${words}\n- **HOME-02** Short.`, { projectId: 'p', documentId: 'd', contentHash: 'h' });
    expect(requirements.map((r) => r.requirement.title)).toEqual([`${'word '.repeat(16).trim()}...`, 'Short.']);
    expect(requirements[1].requirement).toMatchObject({ description: 'Short.', expectedResult: 'Short.', negativeCases: [], priority: 'medium', status: 'active', sectionId: 'd#S1' });
    expect(requirements[1].requirement.role).toBeUndefined();
  });
});
