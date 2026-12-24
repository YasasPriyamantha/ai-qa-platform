/**
 * Parser for journeys documents (Phase 9 task P11, DEC-051 item 3; docs/client-format/FORMAT.md §1 and §3).
 *
 * Reads the journeys (`## J01 — Title`) with their actors, labelled lines, numbered steps, outcome and alternative
 * paths. Pure and deterministic. What does not fit the format is reported with its line, never guessed or dropped.
 * Actor names and cited IDs are only read here; journeys.ts checks them against the project.
 */

import { foldTypography, linesWithoutComments } from './screen-parser.js';
import type { SourceReference } from './types.js';

export const JOURNEY_PROBLEM_KINDS = ['document', 'j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7', 'j8', 'j9'] as const;

export interface JourneyProblem {
  /** `document` for a problem outside every journey. */
  kind: (typeof JOURNEY_PROBLEM_KINDS)[number];
  line: number;
  message: string;
  /** The line's text. */
  text: string;
}

export interface JourneyActor {
  /** As written, without its note. */
  name: string;
  /** The text in parentheses after the name; names in it are not actors. */
  note?: string;
}

export interface JourneyStep {
  number: number;
  /** As written, continuation lines joined by a space. */
  text: string;
  action: string;
  /** The text after the first arrow; a second arrow stays in it. */
  expectedResult?: string;
  citedIds: string[];
  /** The actor the step names, else the previous step's; null when there is none. */
  actor: string | null;
}

export interface JourneyPath {
  /** Null when the path has no valid ID of its journey (j5). */
  pathId: string | null;
  title: string;
  text: string;
  citedIds: string[];
}

/** What a journey says, as written; what its content version stands for. */
export interface JourneyContent<Actor = JourneyActor, Step = JourneyStep> {
  title: string;
  /** The value of the actor line; empty without one (j9). */
  actorLine: string;
  actors: Actor[];
  goal?: string;
  preconditions?: string;
  /** Every other labelled line, and text without a label (null). */
  otherText: Array<{ label: string | null; text: string }>;
  steps: Step[];
  outcome?: { text: string; citedIds: string[] };
  paths: JourneyPath[];
}

/** Lines of the parts, for problem reports, and every actor name in a step's own text. */
export type ParsedStep = JourneyStep & { line: number; namedActors: string[] };

export interface ParsedJourney extends JourneyContent<JourneyActor, ParsedStep> {
  journeyId: string;
  /** Its ID is used more than once in the document (j4), so it is not stored. */
  duplicate: boolean;
  lineRange: NonNullable<SourceReference['lineRange']>;
  actorLineNumber: number;
  outcomeLine: number;
  pathLines: number[];
  problems: JourneyProblem[];
}

/** `found` = `stored` + `notStored`, always. Everything but `stored` counts duplicates too. */
export interface JourneyCounts {
  found: number;
  stored: number;
  notStored: number;
  withProblems: number;
  problemsByKind: Partial<Record<JourneyProblem['kind'], number>>;
  steps: number;
  paths: number;
  distinctCitedIds: number;
}

export interface JourneyDocument {
  journeys: ParsedJourney[];
  /** Every problem, those of the journeys included, in line order. */
  problems: JourneyProblem[];
  counts: JourneyCounts;
}

const JOURNEY_HEADING = /^##\s+(J\d+)\s+[—–-]\s+(\S.*)$/;
/** Numbered front sections and appendices define nothing (FORMAT §3.1, §3.8). */
const SKIPPED_HEADING = /^##\s+(?:\d+\.\s|Appendix\b)/;
/** `**Label:** value`, `**Label**: value` or a line that is only `**Label**`. */
const LABEL = /^\*\*([^*]+?)(?::\*\*|\*\*:|\*\*$)\s*(.*)$/;
const STEPS_LABEL = /^steps and expected results$/i;
const PATHS_LABEL = /^(?:alternative|negative)\b.*\bpaths?$/i;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const ID_LIKE = /(?:^|[^A-Za-z0-9-])[A-Z][A-Z0-9]*-\d+/;
/** Where a name in a step ends; a dot inside a word is no full stop. */
const NAME = String.raw`(?:the\s+)?(.+?)\s*(?=[,;(→[]|\.(?:\s|$)|\s(and)\s|$)`;
const AS_NAME = new RegExp(String.raw`^as\s+${NAME}`, 'i');
const SIGN_IN_AS = new RegExp(String.raw`\bsign in (?:again )?as\s+${NAME}`, 'gi');

/** For comparing names: typography folded, case ignored. */
export const foldName = (name: string): string => foldTypography(name).trim().toLowerCase();

/**
 * The entries of a bracket group that holds an ID. An entry that is not an ID, such as a range, is kept as written, so
 * the check against the registry reports it.
 */
const idsOf = (group: string): string[] => (ID_LIKE.test(group) ? group.replace(/[*`]/g, '').split(',').map((id) => id.trim()).filter((id) => id !== '') : []);
const allIds = (text: string): string[] => [...new Set([...text.matchAll(/\[([^[\]]*)\]/g)].flatMap((m) => idsOf(m[1])))];

/** The names of an actor line. Notes in parentheses are taken out first, so a comma or name in one is no actor. */
function parseActors(line: string): JourneyActor[] {
  const notes: string[] = [];
  const actors: JourneyActor[] = [];
  const parts = line.replace(/\(([^()]*)\)/g, (_, note: string) => `\0${notes.push(note.trim()) - 1}\0`)
    .split(/,\s*then\b|,|\+|(?<![\w-])and(?![\w-])/i);
  for (const part of parts) {
    const note = [...part.matchAll(/\0(\d+)\0/g)].map((m) => notes[Number(m[1])]).join('; ');
    const name = part.replace(/\0\d+\0/g, ' ').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (name) actors.push({ name, ...(note && { note }) });
    // A note on its own, after a comma, belongs to the name before it.
    else if (note && actors.length > 0) actors.at(-1)!.note = [actors.at(-1)!.note, note].filter(Boolean).join('; ');
  }
  return actors;
}

/** The actors a step's action names; text in double quotes or backticks never names one. */
export function namesInAction(action: string, journeyNames: ReadonlySet<string>): string[] {
  const masked = foldTypography(action).replace(/"[^"]*"|`[^`]*`/g, '\0').replace(/\*/g, '');
  const names: string[] = [];
  const as = AS_NAME.exec(masked);
  for (const m of [...(as ? [as] : []), ...masked.matchAll(SIGN_IN_AS)]) {
    names.push(m[1]);
    // "As A and B, …": what follows "and" is mostly the next action, so it counts only when it is on the actor line.
    const next = m[2] && /^\s*and\s+(?:the\s+)?([^,.;([→]+)/i.exec(masked.slice(m.index + m[0].length))?.[1].trim();
    if (next && journeyNames.has(foldName(next))) names.push(next);
  }
  return names.filter((name) => !name.includes('\0'));
}

function parseStep(number: number, text: string, line: number, journeyNames: ReadonlySet<string>): ParsedStep {
  const group = /\s*\[([^[\]]*)\]\.?$/.exec(text);
  const citedIds = group ? [...new Set(idsOf(group[1]))] : [];
  const body = citedIds.length > 0 ? text.slice(0, group!.index) : text;
  const arrow = body.indexOf('→');
  const action = (arrow === -1 ? body : body.slice(0, arrow)).trim();
  const expectedResult = arrow === -1 ? '' : body.slice(arrow + 1).trim();
  return { number, text, action, ...(expectedResult && { expectedResult }), citedIds, actor: null, line, namedActors: namesInAction(action, journeyNames) };
}

function parsePath(text: string, journeyId: string): JourneyPath {
  const [, bold = '', rest = text] = /^\*\*(.+?)\*\*\s*(.*)$/.exec(text) ?? [];
  const [, pathId, title] = /^(J\d+-[A-Z])(?![\w-])[\s:.—–-]*(.*)$/.exec(bold) ?? [];
  const own = pathId !== undefined && pathId.slice(0, -2) === journeyId;
  return { pathId: own ? pathId : null, title: (own ? title : bold).replace(/\s*:$/, ''), text: rest.replace(/^:\s*/, ''), citedIds: allIds(text) };
}

interface Line { line: number; text: string }

/** One journey from its lines (heading first); null lines are gone already. */
function parseJourney(journeyId: string, title: string, lines: Line[]): ParsedJourney {
  const problems: JourneyProblem[] = [];
  const report = (kind: JourneyProblem['kind'], at: Line, message: string) => void problems.push({ kind, line: at.line, message, text: at.text.trim() });
  type Block = Line & { label: string | null; value: string[] };
  const blocks: Block[] = [];
  const items = { steps: [] as Array<Line & { number: number; item: string }>, paths: [] as Array<Line & { number: number; item: string }> };
  let list: keyof typeof items | undefined;
  let stepsLabel: Line | undefined;
  /** Where the text of the last item starts: an item indented at least that far is part of it, as in Markdown. */
  let textIndent = Infinity;
  let block: Block | undefined;
  /** The last line was part of a list item, so a line without indentation still continues it, as in Markdown. */
  let inItem = false;
  /** The first line that should have been an item of the list. */
  const stray: Partial<Record<keyof typeof items, Line>> = {};

  for (const at of lines.slice(1)) {
    const { text } = at;
    if (text === '') {
      if (block?.value.length) block = undefined;
      inItem = false;
      continue;
    }
    const [, label, value] = LABEL.exec(text) ?? [];
    if (label !== undefined) {
      list = STEPS_LABEL.test(label) ? 'steps' : PATHS_LABEL.test(label) ? 'paths' : undefined;
      textIndent = Infinity;
      inItem = false;
      block = undefined;
      if (list === 'steps') stepsLabel ??= at;
      if (list === 'paths' && value) items.paths.push({ ...at, number: 0, item: value });
      else if (!list || value) blocks.push(block = { ...at, label, value: value ? [value] : [] });
      if (list) block = undefined;
      continue;
    }
    const [, spaces, marker, item] = LIST_ITEM.exec(text) ?? [];
    if (list) {
      const indent = spaces?.replace(/\t/g, '    ').length;
      if (marker !== undefined && (list === 'paths' || /^\d/.test(marker)) && indent < textIndent) {
        textIndent = indent + marker.length + 1;
        items[list].push({ ...at, number: parseInt(marker, 10) || 0, item });
        inItem = true;
        continue;
      }
      const last = items[list].at(-1);
      const structured = !/^\s/.test(text) && (marker !== undefined || text.startsWith('|'));
      if (last && !structured && (/^\s/.test(text) || inItem)) {
        last.item += ` ${text.trim()}`;
        inItem = true;
        continue;
      }
      inItem = false;
      if (structured) stray[list] ??= at;
    } else if (items.steps.length > 0 && parseInt(marker, 10) === items.steps.at(-1)!.number + 1) {
      stray.steps ??= at; // The step list goes on after another label.
    }
    if (!block) blocks.push(block = { ...at, label: null, value: [] });
    block.value.push(text);
  }

  const take = (name: RegExp): Block | undefined => {
    const at = blocks.findIndex((b) => b.label !== null && name.test(b.label));
    return at === -1 ? undefined : blocks.splice(at, 1)[0];
  };
  const valueOf = (b: Block | undefined) => b?.value.join('\n');
  const actorBlock = take(/^actors?$/i);
  const goal = valueOf(take(/^goal$/i));
  const preconditions = valueOf(take(/^preconditions?$/i));
  const outcomeBlock = take(/^expected outcome$/i);
  const actorLine = actorBlock?.value.join(' ') ?? '';
  const actors = parseActors(actorLine);
  if (actors.length === 0) report('j9', actorBlock ?? lines[0], 'the journey has no actor line');

  const journeyNames = new Set(actors.map((a) => foldName(a.name)));
  const steps = items.steps.map(({ number, item, line }) => parseStep(number, item, line, journeyNames));
  let actor = journeyNames.size === 1 ? actors[0].name : null;
  for (const step of steps) step.actor = actor = step.namedActors[0] ?? actor;
  if (steps.length === 0) report('j3', stepsLabel ?? lines[0], stepsLabel ? 'the steps are not a numbered list' : "the journey has no '**Steps and expected results:**' label");
  else if (stray.steps) report('j3', stray.steps, 'the steps are not one numbered list');
  if (steps.length > 0 && journeyNames.size > 1 && steps[0].actor === null) report('j1', items.steps[0], 'the first step of a journey with several actors names no actor');

  if (stray.paths) report('j5', stray.paths, 'an alternative path must be a list item with a path ID');
  const paths = items.paths.map(({ item }) => parsePath(item, journeyId));
  paths.forEach(({ pathId }, i) => {
    if (pathId === null) report('j5', items.paths[i], `the path does not start with a bold path ID of its journey, such as **${journeyId}-A Title:**`);
    else if (paths.filter((p) => p.pathId === pathId).length > 1) report('j5', items.paths[i], `path ID ${pathId} is used more than once`);
  });

  return {
    journeyId, title, duplicate: false, actorLine, actors,
    ...(goal !== undefined && { goal }),
    ...(preconditions !== undefined && { preconditions }),
    otherText: blocks.map((b) => ({ label: b.label, text: b.value.join('\n') })),
    steps,
    ...(outcomeBlock && { outcome: { text: valueOf(outcomeBlock)!, citedIds: allIds(valueOf(outcomeBlock)!) } }),
    paths,
    lineRange: { start: lines[0].line, end: lines.filter((l) => l.text !== '').at(-1)!.line },
    actorLineNumber: actorBlock?.line ?? lines[0].line,
    outcomeLine: outcomeBlock?.line ?? lines[0].line,
    pathLines: items.paths.map((p) => p.line),
    problems,
  };
}

/** The document with its problems in line order and its counts; `documentProblems` are those outside every journey. */
export function journeyDocument(journeys: ParsedJourney[], documentProblems: readonly JourneyProblem[]): JourneyDocument {
  const problems = [...documentProblems, ...journeys.flatMap((j) => j.problems)].sort((a, b) => a.line - b.line);
  const problemsByKind: JourneyCounts['problemsByKind'] = {};
  for (const kind of JOURNEY_PROBLEM_KINDS) {
    const count = problems.filter((p) => p.kind === kind).length;
    if (count > 0) problemsByKind[kind] = count;
  }
  const notStored = journeys.filter((j) => j.duplicate).length;
  return {
    journeys,
    problems,
    counts: {
      found: journeys.length,
      stored: journeys.length - notStored,
      notStored,
      withProblems: journeys.filter((j) => j.problems.length > 0).length,
      problemsByKind,
      steps: journeys.reduce((n, j) => n + j.steps.length, 0),
      paths: journeys.reduce((n, j) => n + j.paths.length, 0),
      distinctCitedIds: new Set(journeys.flatMap((j) => [...j.steps, ...j.paths, ...(j.outcome ? [j.outcome] : [])].flatMap((x) => x.citedIds))).size,
    },
  };
}

export function parseJourneyDocument(content: string): JourneyDocument {
  const found: Array<{ id: string; title: string; lines: Line[] }> = [];
  const documentProblems: JourneyProblem[] = [];
  /** Where the current line belongs: a journey, a part that is skipped, or nowhere (after a journey's `---`). */
  let state: 'journey' | 'skipped' | 'nowhere' = 'skipped';

  linesWithoutComments(content).forEach((text, i) => {
    if (text === null) return;
    const at = { line: i + 1, text };
    const problem = (message: string) => void documentProblems.push({ kind: 'document', ...at, message });
    if (/^##\s/.test(text)) {
      const [, id, title] = JOURNEY_HEADING.exec(text) ?? [];
      state = id ? 'journey' : 'skipped';
      if (id) found.push({ id, title, lines: [at] });
      else if (!SKIPPED_HEADING.test(text)) problem("not a journey heading such as '## J01 — Title', a numbered section or an appendix; its text is not imported");
    } else if (state === 'journey') {
      if (/^-{3,}$/.test(text)) state = 'nowhere';
      else found.at(-1)!.lines.push(at);
    } else if (state === 'nowhere' && text !== '' && !/^-{3,}$/.test(text)) {
      state = 'skipped';
      problem("text after a journey's '---' line belongs to no journey; it is not imported");
    }
  });

  const journeys = found.map(({ id, title, lines }) => {
    const journey = parseJourney(id, title, lines);
    const uses = found.filter((f) => f.id === id);
    if (uses.length === 1) return journey;
    const message = `journey ID ${id} is used more than once (lines ${uses.map((u) => u.lines[0].line).join(', ')}); none of them is stored`;
    return { ...journey, duplicate: true, problems: [{ kind: 'j4' as const, ...lines[0], message }, ...journey.problems] };
  });
  return journeyDocument(journeys, documentProblems);
}
