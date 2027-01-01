/**
 * Which requirements each check of a journey or actor scenario proves, and what the scenario leaves uncovered, derived from
 * the documents by docs/TRACE_RULES.md (DEC-053), whose rule names (D1 to D8, R1 to R7, C1, C2) the comments use.
 */

import type { ActorProfile } from '../projects/index.js';
import type { SectionRecords } from '../requirements/index.js';
import { foldTypography } from '../requirements/screen-parser.js';
import { canonical, canonicalWithPositions } from './canonical.js';
import type { JourneyPart } from './journey-text.js';
import type { PlannedScenario, TestScenario } from './scenario.js';
import { actorPageOf, NAME, savedNameOf, sectionsOf, type RequirementLookup } from './scenario-rules.js';

type Rule = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R7' | 'count';
type Quote = TestScenario['expectedResults'][number];

/** What the rules give one step; all empty for a step that is no check. */
export interface StepTrace {
  /** The credited IDs, in the scenario's listed order (R6). */
  readonly requirementIds: readonly string[];
  readonly credits: ReadonlyArray<{ readonly id: string; readonly rule: Rule }>;
  /** Why the check is refused, without its step number (R4). */
  readonly refusals: readonly string[];
  readonly log: readonly string[];
}

export interface Trace {
  readonly steps: readonly StepTrace[];
  /** The listed IDs; with `remove`, without those that no check credits. */
  readonly requirementIds: readonly string[];
  /** The derived quotes. */
  readonly expectedResults: readonly Quote[];
  /** The lines for `adjustments`: those of the steps, the ignored quotes and the removals. */
  readonly log: readonly string[];
  readonly coverage: NonNullable<TestScenario['coverage']>;
}

export interface TraceSources {
  readonly lookup: RequirementLookup;
  readonly sections?: SectionRecords;
  /** The journey's parts for the scenario's path (journeyParts); absent without a journey. */
  readonly parts?: readonly JourneyPart[];
  readonly actors: ReadonlyArray<Pick<ActorProfile, 'actorId'> & Partial<Pick<ActorProfile, 'aliases'>>>;
}

interface Span { readonly start: number; readonly end: number }
/** A document text with its clauses, quoted texts, addresses and example spans, as positions in the canonical text. */
interface DocumentText {
  readonly raw: string;
  readonly text: string;
  readonly clauses: ReadonlyArray<Span & { readonly raw: string }>;
  readonly quoted: ReadonlyArray<Span & { readonly text: string; readonly isAddress: boolean }>;
  readonly examples: readonly Span[];
}
/** A check text as it is looked for. */
interface CheckText {
  readonly text: string;
  /** The text as a refusal shows it. */
  readonly shown: string;
  /** The values an unsaved placeholder may stand for (D2); none when the whole text is one of them. */
  readonly values: readonly string[];
  readonly isCount: boolean;
}

const SLOT = new RegExp(`<(${NAME})>`, 'y');
const WORD = /[\p{L}\p{N}_]/u;
export const isWord = (c: string | undefined) => c !== undefined && WORD.test(c);
/** Sources of the word boundaries of a text, for a pattern with the u flag: no word character before its start, none after its end. */
export const WORD_START = `(?<!${WORD.source})`;
export const WORD_END = `(?!${WORD.source})`;
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordCount = (text: string) => text.split(' ').length;
const isInside = (inner: Span, outer: Span) => outer.start <= inner.start && inner.end <= outer.end;
const ABSENCE = /(?<![\p{L}\p{N}_])(?:never|nobody else|no other|nothing else|does not list|not listed|does not change|do not change)(?![\p{L}\p{N}_])/iu;

function slotAt(text: string, i: number): { name: string; end: number } | undefined {
  if (text[i] !== '<') return undefined;
  SLOT.lastIndex = i;
  const match = SLOT.exec(text);
  return match ? { name: match[1], end: SLOT.lastIndex } : undefined;
}

/** Splits a text into clauses at `.` and `;` outside quotes and backticks, and finds its quoted texts and example spans (D5). */
function parse(raw: string): DocumentText {
  const { text, at } = canonicalWithPositions(raw);
  const folded = foldTypography(raw);
  const position = (rawIndex: number) => {
    const found = at.findIndex((from) => from >= rawIndex);
    return found < 0 ? text.length : found;
  };
  const span = (from: number, to: number): Span => {
    let [start, end] = [position(from), position(to)];
    while (start < end && text[start] === ' ') start++;
    while (end > start && text[end - 1] === ' ') end--;
    return { start, end };
  };
  const marks: Array<[from: number, to: number]> = [];
  const ends: number[] = [];
  for (let i = 0; i < folded.length; i++) {
    const c = folded[i];
    const close = c === '"' || c === '`' ? folded.indexOf(c, i + 1) : -1;
    if (close > 0) {
      marks.push([i, close]);
      i = close;
    } else if (c === '.' || c === ';') ends.push(i + 1);
  }
  const isMarked = (i: number) => marks.some(([from, to]) => from <= i && i <= to);
  const clauses: Array<Span & { raw: string }> = [];
  const examples: Span[] = [];
  let from = 0;
  for (const to of [...ends, folded.length]) {
    const clause = raw.slice(from, to).trim();
    if (clause !== '') clauses.push({ ...span(from, to), raw: clause });
    let after = from;
    for (const { index } of folded.slice(from, to).matchAll(/(?<!\w)for\s+example(?!\w)/gi)) {
      const start = from + index;
      if (start < after || isMarked(start)) continue;
      after = to;
      if (folded[start - 1] === '(') for (let i = start; i < to; i++) if (folded[i] === ')' && !isMarked(i)) { after = i; break; }
      examples.push(span(start, after));
    }
    from = to;
  }
  const quoted = marks.map(([open, close]) => ({ ...span(open + 1, close), isAddress: folded[open] === '`' && folded.slice(open + 1, close).trim().startsWith('/') }))
    .filter(({ start, end }) => start < end).map((mark) => ({ ...mark, text: text.slice(mark.start, mark.end) }));
  return { raw, text, clauses, quoted, examples };
}

/** An address or a page without its host, query, fragment and trailing slash. */
const pathOf = (address: string, slots?: ReadonlyMap<string, string>) => canonical(address, slots).replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';

/** Whole paths, segment by segment; a placeholder or a record number matches exactly one segment (D8). */
function isSamePath(a: string, b: string): boolean {
  const [left, right] = [pathOf(a).split('/'), pathOf(b).split('/')];
  const isAny = (segment: string) => slotAt(segment, 0)?.end === segment.length || /^[A-Za-z]+-\d+$/.test(segment);
  return left.length === right.length && left.every((segment, i) => segment === right[i] || (segment !== '' && right[i] !== '' && (isAny(segment) || isAny(right[i]))));
}

/** Derives the trace of a scenario with actors. With `remove` (`plan`), requirements that no check credits are removed, until none is. */
export function traceScenario(s: PlannedScenario | TestScenario, { lookup, sections, parts = [], actors }: TraceSources, { remove }: { remove: boolean }): Trace {
  const parsed = new Map<string, DocumentText>();
  const read = (raw: string): DocumentText => {
    const known = parsed.get(raw) ?? parse(raw);
    parsed.set(raw, known);
    return known;
  };
  /** A requirement's own text: its expected result, then its negative cases (D4). */
  const ownText = (id: string) => {
    const r = lookup(id);
    return r ? [r.expectedResult ?? '', ...r.negativeCases.map((n) => `${n.condition}: ${n.expectedOutcome}`)].map(read) : [];
  };
  const chosenPath = parts.find((p) => p.name.startsWith('path '));
  /** The slots of the save templates, also of a save that stores its value under another name. */
  const savedNames = new Set(s.steps.flatMap((step) => (step.action === 'save' ? savedNameOf(step.value) ?? [] : [])));
  /** From each `saveAs` to the slot its template reads: the documents know only the slot. */
  const slots = new Map(s.steps.flatMap(({ action, value, saveAs }): Array<[string, string]> => {
    const slot = action === 'save' && saveAs != null ? savedNameOf(value) : undefined;
    return slot === undefined ? [] : [[saveAs!, slot]];
  }));
  const isUnsaved = (slot: { name: string } | undefined) => slot !== undefined && !savedNames.has(slot.name);
  const namesOf = (id: string) => [id, ...(actors.find((a) => a.actorId === id)?.aliases ?? [])];
  const actorNames = [...new Set(s.actors ?? [])].flatMap(namesOf).map((name) => canonical(name));
  const typedBy = (steps: typeof s.steps) => steps.flatMap(({ action, value }) =>
    ((action === 'fill' || action === 'select') && value !== null && !value.includes('{{credential:') && canonical(value, slots) !== '' ? [canonical(value, slots)] : []));
  /** Whether a text is made only of placeholders: of saved ones, or of any. */
  const isOnlySlots = (text: string, onlySaved: boolean) => {
    for (let i = 0; i < text.length;) {
      const slot = slotAt(text, i);
      if (!slot ? text[i] !== ' ' : onlySaved && isUnsaved(slot)) return false;
      i = slot?.end ?? i + 1;
    }
    return true;
  };

  /** Where a match of the whole check text that starts at `from` ends in a document text; with `whole`, only at its end (D1, D2). */
  const matchEnd = (text: string, from: number, { text: wanted, values }: CheckText, whole: boolean): number | undefined => {
    const walk = (start: number, done: number): number | undefined => {
      let [i, j] = [start, done];
      while (j < wanted.length) {
        const slot = slotAt(text, i);
        if (slot && isUnsaved(slot)) {
          for (const value of values) {
            const end = wanted.startsWith(value, j) ? walk(slot.end, j + value.length) : undefined;
            if (end !== undefined) return end;
          }
          return undefined;
        }
        if (text[i] !== wanted[j]) return undefined;
        i++;
        j++;
      }
      return whole && i !== text.length ? undefined : i;
    };
    return walk(from, 0);
  };
  /** Where a document text holds a check text (D3); for a count, where it holds the number. */
  const hitsIn = (doc: DocumentText, check: CheckText): readonly Span[] => {
    if (check.text === '') return [];
    if (check.isCount) {
      return [...doc.text.matchAll(new RegExp(`(?<!\\w|\\w[-:./,])${check.text}(?!\\w|[-:./,]\\w)`, 'g'))].map((m) => ({ start: m.index, end: m.index + check.text.length }));
    }
    if (wordCount(check.text) < 3 && !isOnlySlots(check.text, true)) return doc.quoted.filter((q) => matchEnd(q.text, 0, check, true) !== undefined);
    const hits: Span[] = [];
    for (let start = 0; start < doc.text.length; start++) {
      const end = matchEnd(doc.text, start, check, false);
      // A match never starts or ends inside a word; a placeholder at an edge counts as a word.
      if (end === undefined || (isWord(doc.text[start - 1]) && (isWord(doc.text[start]) || slotAt(doc.text, start)))) continue;
      if (isWord(doc.text[end]) && (isWord(doc.text[end - 1]) || doc.text[end - 1] === '>')) continue;
      hits.push({ start, end });
    }
    return hits;
  };
  const holds = (doc: DocumentText, check: CheckText) => hitsIn(doc, check).length > 0;
  /** The first clause that holds a check text, as the document writes it; the whole text when the match spans clauses. */
  const clauseIn = (docs: readonly DocumentText[], check: CheckText): string | undefined => {
    const found = docs.map((doc) => ({ doc, hits: hitsIn(doc, check) }));
    return found.flatMap(({ doc, hits }) => doc.clauses.filter((c) => hits.some((hit) => isInside(hit, c))))[0]?.raw ?? found.find(({ hits }) => hits.length > 0)?.doc.raw.trim();
  };
  const isExample = (doc: DocumentText, span: Span) => doc.examples.some((example) => isInside(span, example));

  /** Whether a requirement's expected result holds a check text at an address of the check's page, or in a clause that names its actor (D7, D8). */
  const fits = (id: string, check: CheckText, actor: string, page: string | undefined): boolean => {
    const [doc] = ownText(id);
    return doc !== undefined && hitsIn(doc, check).some((hit) => {
      const clause = doc.clauses.find((c) => isInside(hit, c));
      if (!clause) return false;
      const before = doc.quoted.find((q) => !q.isAddress && isInside(hit, q))?.start ?? hit.start;
      const address = doc.quoted.filter((q) => q.isAddress && q.end <= before && !isExample(doc, q)).at(-1);
      if (address) return page !== undefined && isSamePath(address.text, page);
      const names = new RegExp(`(?<![\\w-])(?:${namesOf(actor).map((name) => escaped(canonical(name))).join('|')})(?![\\w-])`, 'g');
      return [...doc.text.matchAll(names)].some((m) => {
        const named = { start: m.index, end: m.index + m[0].length };
        return isInside(named, clause) && !isExample(doc, named);
      });
    });
  };

  interface Credited { credits: Array<{ id: string; rule: Rule; quote: string }>; part?: JourneyPart; refusal?: string; log: string[] }

  /** The credit of one check text under R1 to R5, or for a count under its own rule. */
  const creditOf = (check: CheckText, actor: string, page: string | undefined, listed: readonly string[], step: number): Credited => {
    const partHolds = (p: JourneyPart) => p.citedIds.some((id) => listed.includes(id)) && holds(read(p.text), check);
    const holders = listed.filter((id) => ownText(id).some((doc) => holds(doc, check)));
    const byLength = [...holders].sort((a, b) => (lookup(a)?.expectedResult ?? '').length - (lookup(b)?.expectedResult ?? '').length);
    const own = (id: string, rule: Rule) => ({ id, rule: check.isCount ? 'count' as const : rule, quote: clauseIn(ownText(id), check)! });
    const chosenHolds = chosenPath && partHolds(chosenPath) ? chosenPath : undefined;
    const ofActor = parts.find((p) => p.actorId === actor && partHolds(p));

    const first = ofActor ?? chosenHolds;
    const result: Credited = { credits: first ? holders.filter((id) => first.citedIds.includes(id)).map((id) => own(id, 'R1')) : [], log: [] };
    if (result.credits.length > 0) result.part = first;
    const fitting = byLength.find((id) => fits(id, check, actor, page));
    if (result.credits.length === 0 && fitting !== undefined) result.credits.push(own(fitting, 'R2'));
    const part = first ?? parts.find(partHolds);
    if (result.credits.length === 0 && part) {
      const id = part.citedIds.filter((cited) => listed.includes(cited)).at(-1)!;
      const quote = (part.expectedResult && clauseIn([read(part.expectedResult)], check)) ?? clauseIn([read(part.text)], check)!;
      result.credits.push({ id, rule: check.isCount ? 'count' : 'R3', quote });
      result.part = part;
      result.log.push(`credited by ${part.name}'s last cited ID: stored step ${step}`);
    }
    if (result.credits.length === 0 && byLength.length > 0) result.credits.push(own(byLength[0], 'R4'));
    if (result.credits.length === 0) {
      const isScreenText = !check.isCount && listed.some((id) => {
        const r = lookup(id);
        return r !== undefined && sectionsOf(r, sections).some((section) => holds(read(section.text), check));
      });
      if (isScreenText) result.log.push(`no requirement holds it: stored step ${step}`);
      else result.refusal = `expected "${check.shown}" is not in the text of ${listed.join(', ')}${parts.length > 0 ? ' or the journey' : ''}`;
    }
    if (!check.isCount && wordCount(check.text) >= 3) {
      for (const id of holders) if (!result.credits.some((c) => c.id === id) && fits(id, check, actor, page)) result.credits.push(own(id, 'R5'));
    }
    result.log.push(...holders.filter((id) => !result.credits.some((c) => c.id === id)).map((id) => `also matches ${id}: stored step ${step}`));
    return result;
  };

  /** The texts of a check, by its assertion. */
  const textsOf = ({ action, assertion, target, value, items }: (typeof s.steps)[number], values: readonly string[]): CheckText[] => {
    if (action !== 'expect') return [];
    if (assertion === 'count') {
      const [, atMost, number] = /^(at most )?(0|[1-9]\d*)$/.exec(value ?? '') ?? [];
      return number !== undefined && (atMost || Number(number) > 1) ? [{ text: number, shown: value!, values: [], isCount: true }] : [];
    }
    const texts = assertion === 'order' ? items ?? [] : assertion === 'text' || assertion === 'value' || assertion === 'url' ? [value] : [target?.name ?? null];
    // Another rule refuses a credential placeholder in an expected text.
    return texts.flatMap((shown) => (shown === null || shown.includes('{{credential:') ? [] : [checkText(shown, values)]));
  };
  const checkText = (shown: string, values: readonly string[]): CheckText => {
    const text = canonical(shown, slots);
    return { text, shown, values: values.includes(text) ? [] : values, isCount: false };
  };
  /** Whether a scope's text says more than saved values, the run marker and typed values (R7.1). */
  const hasLiteral = (scope: string, typed: readonly string[]) => {
    let rest = scope.replace(new RegExp(`<(${NAME})>`, 'g'), (slot, name: string) => (savedNames.has(name) ? ' ' : slot));
    for (const value of [...typed].sort((a, b) => b.length - a.length)) rest = rest.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${escaped(value)}(?![\\p{L}\\p{N}_])`, 'gu'), ' ');
    return /[\p{L}\p{N}]/u.test(rest);
  };
  const absenceClause = (id: string): string | undefined => {
    const [doc] = ownText(id);
    return doc?.clauses.find((clause) => [...doc.text.matchAll(new RegExp(ABSENCE, 'giu'))].some((m) => {
      const words = { start: m.index, end: m.index + m[0].length };
      return isInside(words, clause) && !isExample(doc, words);
    }))?.raw;
  };

  /** One round over the steps, with a list of IDs. */
  const derive = (listed: readonly string[]) => {
    /** Per actor's page (actorPageOf): the address (D6), whether it was opened after the last click, press or back, and the part that credited the previous check. */
    const states = new Map<string, { page?: string; isOpened: boolean; part?: JourneyPart }>();
    const quotes: Quote[] = [];
    const checks: Array<{ actor: string; ids: readonly string[]; texts: readonly CheckText[] }> = [];
    const steps = s.steps.map((step, i): StepTrace => {
      const { action, assertion, target, value, within } = step;
      const actor = step.actor ?? '';
      const state = states.get(actorPageOf(step)) ?? { isOpened: false };
      states.set(actorPageOf(step), state);
      if (value !== null && (action === 'goto' || (action === 'expect' && assertion === 'url'))) Object.assign(state, { page: pathOf(value, slots), isOpened: true });
      if (['click', 'press', 'back'].includes(action)) state.isOpened = false;
      if (['goto', 'click', 'press', 'back'].includes(action)) state.part = undefined;
      if (action !== 'expect') return { requirementIds: [], credits: [], refusals: [], log: [] };

      const typed = typedBy(s.steps.slice(0, i));
      const values = [...new Set([...actorNames, ...typed])];
      const texts = textsOf(step, values);
      const found = texts.map((text) => creditOf(text, actor, state.page, listed, i + 1));
      const isAbsence = assertion === 'hidden' && !target;
      if (isAbsence) {
        const { page, isOpened, part: previous } = state;
        const scope = checkText(within?.containing ?? '', values);
        if (hasLiteral(scope.text, typed)) found.push({ ...creditOf(scope, actor, page, listed, i + 1), refusal: undefined });
        const named = isOpened && page !== undefined ? parts.find((p) => p.actorId === actor && read(p.text).quoted.some((q) => q.isAddress && isSamePath(q.text, page))) : undefined;
        const ids = ((named ?? previous)?.citedIds ?? []).filter((id) => listed.includes(id));
        found.push({ log: [], credits: ids.flatMap((id) => {
          const quote = absenceClause(id);
          return quote === undefined ? [] : [{ id, rule: 'R7' as const, quote }];
        }) });
      }
      state.part = found.find((f) => f.part)?.part;

      const all = found.flatMap((f) => f.credits);
      for (const { id, quote } of all) if (!quotes.some((q) => q.requirementId === id && q.quote === quote)) quotes.push({ requirementId: id, quote });
      const requirementIds = listed.filter((id) => all.some((c) => c.id === id));
      checks.push({ actor, ids: requirementIds, texts });
      return {
        requirementIds,
        credits: requirementIds.map((id) => ({ id, rule: all.find((c) => c.id === id)!.rule })),
        refusals: found.flatMap((f) => f.refusal ?? []),
        log: [
          ...new Set(found.flatMap((f) => f.log).filter((line) => !requirementIds.some((id) => line.startsWith(`also matches ${id}:`)))),
          ...(isAbsence && requirementIds.length === 0 ? [`absence check without requirement: stored step ${i + 1}`] : []),
        ],
      };
    });
    return { steps, checks, quotes: listed.flatMap((id) => quotes.filter((q) => q.requirementId === id)) };
  };

  let requirementIds: readonly string[] = [...new Set(s.requirementIds)];
  let round = derive(requirementIds);
  const removed: string[] = [];
  while (remove) {
    const kept = requirementIds.filter((id) => round.steps.some((step) => step.requirementIds.includes(id)));
    if (kept.length === requirementIds.length) break;
    removed.push(...requirementIds.filter((id) => !kept.includes(id)));
    requirementIds = kept;
    round = derive(requirementIds);
  }
  const { steps, checks, quotes } = round;

  /** The model's quotes that hold no check text; a quote that is exactly a check text holds it. */
  const ignored = remove ? s.expectedResults.filter(({ quote }) => !checks.some(({ texts }) => texts.some((t) => holds(read(quote), t) || holds(read(`"${quote}"`), t)))) : [];

  /** The quoted texts that the checks should show, and whether one does (C1, C2). */
  const coverageItems = () => {
    const typed = typedBy(s.steps);
    const owners: Array<{ owner: string; docs: DocumentText[]; actorId?: string | null; id?: string }> = [
      ...requirementIds.map((id) => ({ owner: id, docs: ownText(id), id })),
      ...parts.filter((p) => p.citedIds.some((id) => requirementIds.includes(id))).flatMap((p) => {
        const text = p.actorId === undefined ? p.text : p.expectedResult;
        return text === undefined ? [] : [{ owner: p.name, docs: [read(text)], actorId: p.actorId }];
      }),
    ];
    const acted = s.steps.flatMap(({ actor, action, target }) => (target && ['click', 'fill', 'select', 'press'].includes(action) ? [{ actor, name: canonical(target.name) }] : []));
    const contains = ({ text, values }: CheckText, item: string) => {
      const pattern = item.split(new RegExp(`(<${NAME}>)`)).map((piece) => (isUnsaved(slotAt(piece, 0)) ? `(?:${values.map(escaped).join('|') || '(?!)'})` : escaped(piece))).join('');
      const isEdge = (c: string) => isWord(c) || c === '<' || c === '>';
      return new RegExp(`${isEdge(item[0]) ? WORD_START : ''}${pattern}${isEdge(item.at(-1)!) ? WORD_END : ''}`, 'u').test(text);
    };
    return owners.flatMap(({ owner, docs, actorId, id }) => {
      const listed = new Set<string>();
      return docs.flatMap((doc) => doc.clauses.flatMap((clause) => {
        const marks = doc.quoted.filter((q) => isInside(q, clause) && !isExample(doc, q));
        return marks.flatMap((mark) => {
          const { text: item, isAddress, start } = mark;
          const address = marks.filter((m) => m.isAddress && m.end <= start).at(-1)?.text ?? null;
          const key = JSON.stringify([item, address]);
          if (isAddress || listed.has(key) || isOnlySlots(item, false) || /(?<![\p{L}\p{N}_])[A-Za-z]+-\d+(?![\p{L}\p{N}_])/u.test(item) || typed.includes(item)) return [];
          listed.add(key);
          const isBy = (actor: string | null | undefined) => id !== undefined || actorId === undefined || actor === actorId;
          const covered = checks.some((c) => isBy(c.actor) && (id === undefined || c.ids.includes(id)) && c.texts.some((t) => contains(t, item)))
            || acted.some((a) => isBy(a.actor) && a.name === item);
          return [{ owner, item, clause: clause.raw, address, covered }];
        });
      }));
    });
  };

  return {
    steps, requirementIds, expectedResults: quotes,
    log: [...steps.flatMap((step) => step.log), ...new Set(ignored.map(({ quote }) => `quote ignored: "${quote}" (no check needs it)`)), ...removed.map((id) => `requirement ${id} removed: no check credits it`)],
    // Only `plan` stores the coverage.
    coverage: { items: remove ? coverageItems() : [] },
  };
}
