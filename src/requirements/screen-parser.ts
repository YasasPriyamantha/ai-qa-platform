/**
 * Parser for screen-requirements documents (Phase 9 task P10, DEC-051 item 4; docs/client-format/FORMAT.md §1 and §2).
 *
 * Reads screens (`## S1. Name`), appendices (`## Appendix A — Title`) and the text around them, and the acceptance
 * criteria with the IDs their author gave them. Pure and deterministic. What looks like a criterion but cannot be
 * imported is reported with its line, never guessed or dropped.
 */

import { normalizeInputContent, type ParseContext, type ParseDiagnostic, type ParseResult } from './parser.js';
import type { SourceReference } from './types.js';

type LineRange = NonNullable<SourceReference['lineRange']>;

export interface ScreenSection {
  /** `S<n>`, `appendix-<letter>` or `document`; unique in the document. */
  key: string;
  kind: 'screen' | 'appendix' | 'document';
  /** The heading's text; the document's title for the document-level section. */
  heading: string;
  /** Heading line and lines as written, without the criteria list, comments and `---` separators. */
  text: string;
  /** First to last line; other sections may lie between those of the document-level one. */
  lineRange: LineRange;
}

export interface ScreenCriterion {
  id: string;
  /** The criterion sentence as written, continuation lines joined by a space. */
  sentence: string;
  sectionKey: string;
  lineRange: LineRange;
}

export interface ScreenProblem {
  /** Only a `criterion` problem counts as a criterion item that was found and not imported. */
  kind: 'criterion' | 'document';
  line: number;
  message: string;
  /** The line's text. */
  text: string;
  /** The ID at the start of the item, if it has one. */
  id?: string;
}

/** `itemsFound` = `imported` + `criterionProblems`, always (Phase 9 exit criterion 1). */
export interface ScreenCounts {
  /** Every item in a criteria list, and every list item outside one that starts with a bold ID. */
  itemsFound: number;
  imported: number;
  criterionProblems: number;
  /** Items found that start with a bold ID, each occurrence counted. */
  idsFound: number;
}

export interface ScreenDocument {
  sections: ScreenSection[];
  criteria: ScreenCriterion[];
  problems: ScreenProblem[];
  counts: ScreenCounts;
}

const SCREEN_HEADING = /^##\s+(S\d+)\.\s+\S/;
const APPENDIX_HEADING = /^##\s+Appendix\s+([A-Z])\s+[—–-]\s+\S/;
const CRITERIA_LABEL = /^\s*\*\*Acceptance criteria:\*\*$/;
/** Indentation, the bullet (absent for a numbered item) and the item's text. */
const LIST_ITEM = /^(\s*)(?:([-*+])|\d+[.)])\s+(.*)$/;
const BOLD_ID = /^\*\*([A-Z][A-Z0-9]*-\d+)\*\*\s*(.*)$/;

/** Curly quotes and en and em dashes as their plain forms, for comparing only; an ellipsis stays (DEC-051 item 4). */
export const foldTypography = (text: string): string => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');

/** The lines without HTML comments; null for a line that holds nothing but (part of) a comment. */
export function linesWithoutComments(content: string): Array<string | null> {
  const marked = normalizeInputContent(content).replace(/<!--[\s\S]*?-->/g, (comment) => comment.split('\n').map(() => '\0').join('\n'));
  return marked.split('\n').map((line) => (line.includes('\0') && line.replace(/\0/g, '').trim() === '' ? null
    : line.replace(/ \0(?= )/g, '').replace(/\0/g, '').trimEnd()));
}

interface OpenSection extends Omit<ScreenSection, 'text'> { lines: string[]; hasList: boolean }
interface Item { id?: string; sentence: string; sectionKey: string; lineRange: LineRange; text: string }

export function parseScreenDocument(content: string): ScreenDocument {
  const documentSection: OpenSection = { key: 'document', kind: 'document', heading: '', lines: [], lineRange: { start: 1, end: 1 }, hasList: false };
  const sections = new Map([[documentSection.key, documentSection]]);
  const items: Item[] = [];
  const problems: ScreenProblem[] = [];
  let section = documentSection;
  /** The criteria list being read: the indentation of its items. */
  let list: { indent: number } | undefined;
  /** An `**Acceptance criteria:**` line whose list has not started, and its place in the section's lines. */
  let label: { line: number; text: string; at: number } | undefined;
  /** Inside a list of an appendix that is ordinary text. */
  let inTextList = false;

  linesWithoutComments(content).forEach((text, i) => {
    const line = i + 1;
    if (text === null) return;
    if (/^-{3,}$/.test(text)) {
      list = label = undefined;
      inTextList = false;
      return;
    }
    if (text === '') return void section.lines.push('');

    if (/^##\s/.test(text)) {
      list = label = undefined;
      inTextList = false;
      const screen = SCREEN_HEADING.exec(text)?.[1];
      const appendix = SCREEN_HEADING.test(text) ? undefined : APPENDIX_HEADING.exec(text)?.[1];
      const key = screen ?? (appendix && `appendix-${appendix}`) ?? 'document';
      const known = sections.get(key);
      section = known ?? { key, kind: screen ? 'screen' : 'appendix', heading: text.replace(/^##\s+/, ''), lines: [], lineRange: { start: line, end: line }, hasList: false };
      sections.set(key, section);
      if (known && key !== 'document') problems.push({ kind: 'document', line, text, message: `${screen ? `screen ${screen}` : `appendix ${appendix}`} is defined more than once; its texts are kept together as one section` });
      section.lines.push('', text);
      section.lineRange.end = line;
      return;
    }
    section.lineRange.end = line;
    if (section.kind === 'document' && section.heading === '' && /^#\s/.test(text)) section.heading = text.replace(/^#\s+/, '');

    if (CRITERIA_LABEL.test(text)) {
      list = undefined;
      inTextList = false;
      const at = section.lines.push(text) - 1;
      if (section.kind === 'document') problems.push({ kind: 'document', line, text, message: 'acceptance criteria outside a screen or appendix' });
      else label = { line, text, at };
      return;
    }

    const [, indent, bullet, itemText] = LIST_ITEM.exec(text) ?? [];
    const [, id, sentence] = BOLD_ID.exec(itemText ?? '') ?? [];
    if (!list && bullet && (label || (section.kind === 'appendix' && id && !inTextList))) {
      if (section.hasList) problems.push({ kind: 'document', line: label?.line ?? line, text: label?.text ?? text, message: 'a second criteria list in one section' });
      if (label) section.lines.splice(label.at, 1);
      section.hasList = true;
      list = { indent: indent.length };
    }
    label = undefined;
    if (list) {
      // An item with an ID counts at any indentation, so a nested criterion is not read into another one's sentence.
      if (id || (bullet && indent.length <= list.indent)) {
        items.push({ id, sentence: sentence ?? '', sectionKey: section.key, lineRange: { start: line, end: line }, text });
        return;
      }
      const item = items.at(-1);
      if (/^\s/.test(text) && item) {
        item.sentence = `${item.sentence} ${text.trim()}`.trim();
        item.lineRange.end = line;
        return;
      }
      list = undefined;
    }
    if (itemText !== undefined) inTextList = true;
    else if (!/^\s/.test(text)) inTextList = false;
    if (id) problems.push({ kind: 'criterion', line, text, id, message: 'looks like a criterion outside a criteria list' });
    section.lines.push(text);
  });

  const outsideList = problems.filter((p) => p.kind === 'criterion').length;
  const occurrences = new Map<string, number[]>();
  for (const { id, lineRange } of items) if (id) occurrences.set(id, [...(occurrences.get(id) ?? []), lineRange.start]);
  const criteria: ScreenCriterion[] = [];
  for (const { id, sentence, sectionKey, lineRange, text } of items) {
    const lines = id ? occurrences.get(id)! : [];
    const message = !id ? 'criterion without an ID: a criteria-list item must start with a bold ID such as **ABC-01**'
      : lines.length > 1 ? `criterion ${id} is defined more than once (lines ${lines.join(', ')}); none is imported`
        : sentence === '' ? `criterion ${id} has no sentence` : undefined;
    if (message) problems.push({ kind: 'criterion', line: lineRange.start, text, message, ...(id && { id }) });
    else criteria.push({ id: id!, sentence, sectionKey, lineRange });
  }

  return {
    sections: [...sections.values()].map(({ lines, hasList: _hasList, ...rest }) => ({ ...rest, text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() })),
    criteria,
    problems: problems.sort((a, b) => a.line - b.line),
    counts: {
      itemsFound: items.length + outsideList,
      imported: criteria.length,
      criterionProblems: problems.filter((p) => p.kind === 'criterion').length,
      idsFound: items.filter((item) => item.id).length + outsideList,
    },
  };
}

/** The first 80 characters of a sentence, cut at a word boundary. Never the screen's name, which may change. */
function titleOf(sentence: string): string {
  if (sentence.length <= 80) return sentence;
  const boundary = sentence.slice(0, 81).lastIndexOf(' ');
  return `${sentence.slice(0, boundary > 0 ? boundary : 80).trimEnd()}...`;
}

/** `<documentId>#<key>`, the ID of a stored section. */
export const sectionIdOf = (documentId: string, key: string): string => `${documentId}#${key}`;

/**
 * The document as the import reads it. A criterion has no role, so the role check (roleReasons) does not apply to it, and
 * no negative cases: its sentence holds them. Problems are warnings, so the other criteria are still imported.
 */
export function parseScreenRequirements(content: string, context: ParseContext): ParseResult & { screens: ScreenDocument } {
  const screens = parseScreenDocument(content);
  const { projectId, documentId, contentHash } = context;
  const diagnostics: ParseDiagnostic[] = screens.problems.map(({ line, message, text, id }) =>
    ({ line, severity: 'warning', message: `${message}: ${text.trim()}`, sourceText: text, ...(id && { requirementId: id }) }));
  if (!screens.sections.some((s) => s.kind === 'screen')) {
    diagnostics.unshift({ line: 1, severity: 'error', message: "No screen section found: a screen-requirements document needs at least one heading such as '## S1. Sign-in page'" });
  }
  return {
    screens,
    diagnostics,
    totalLines: normalizeInputContent(content).split('\n').length,
    requirements: screens.criteria.map(({ id, sentence, sectionKey, lineRange }) => ({
      isComplete: true,
      lineRange,
      unknownContent: [],
      requirement: {
        projectId,
        requirementId: id,
        title: titleOf(sentence),
        description: sentence,
        expectedResult: sentence,
        negativeCases: [],
        priority: 'medium',
        status: 'active',
        sourceReference: { documentId, contentHash, lineRange },
        sectionId: sectionIdOf(documentId, sectionKey),
        createdAt: '',
        updatedAt: '',
      },
    })),
  };
}
