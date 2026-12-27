/**
 * Scenario rules shared by the planner's checks and the generator (Phase 9 tasks P5 and P6, DEC-051 items 5 to 10 and 12).
 *
 * actorReasons() refuses a multi-actor scenario whose actors, markers, saved values, typed values or expected
 * texts, rows, addresses, checks or waits break a rule, and a scenario without actors that uses any of them. It
 * also holds the text helpers for the markers `{{saved:<name>}}` and `{{run}}` and for save templates. A matching rule is only ever built here,
 * from requirement text; a pattern written by the AI is never used.
 */

import type { ActorProfile } from '../projects/index.js';
import type { RequirementWithHistory, SectionRecords } from '../requirements/index.js';
import { foldTypography } from '../requirements/screen-parser.js';
import { documentSectionId } from '../requirements/sections.js';
import type { JourneyPart } from './journey-text.js';
import type { PlannedScenario, TestScenario } from './scenario.js';

/** Whitespace collapsed and Markdown inline-code backticks removed (§1, carry-over a). */
export const normalise = (s: string) => s.replace(/`/g, '').replace(/\s+/g, ' ').trim();

export const PLACEHOLDER = /^\{\{credential:([\w-]+)\.([\w-]+)\}\}$/;
const NAME = '[A-Za-z][A-Za-z0-9_-]*';
const MARKER = new RegExp(`(\\{\\{(?:saved:${NAME}|run)\\}\\})`);
/** Also finds a marker with a wrong name, so it is refused and not typed as it stands. */
export const hasMarker = (s: string) => /\{\{(?:saved:|run\}\})/.test(s);

/** A piece of a typed value or an expected text: literal text, a saved value (`text` is its name) or the run marker. */
export interface ValuePart { readonly kind: 'text' | 'saved' | 'run'; readonly text: string }

export const valueParts = (value: string): ValuePart[] => value.split(MARKER).flatMap((text, i): ValuePart[] =>
  (text === '' ? [] : i % 2 === 0 ? [{ kind: 'text', text }] : text === '{{run}}' ? [{ kind: 'run', text }] : [{ kind: 'saved', text: text.slice(8, -2) }]));

/** Regular-expression source for literal text: escaped, any whitespace between words. */
export const textPattern = (text: string) => text.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');

/** The named slots of a save template, in the document's own placeholder style: `<name>` or `{name}`. */
const templateSlots = (template: string) => [...normalise(template).matchAll(new RegExp(`<(${NAME})>|\\{(${NAME})\\}`, 'g'))]
  .map((m) => ({ name: m[1] ?? m[2], start: m.index, end: m.index + m[0].length }));

/** The name a valid template saves and the anchored pattern whose one group reads it (DEC-051 item 6). */
export function templatePattern(template: string): { name: string; pattern: string } {
  const text = normalise(template);
  const { name, start, end } = templateSlots(template)[0];
  const slot = start === 0 || end === text.length ? '(\\S+)' : '(.+?)';
  return { name, pattern: `^${textPattern(text.slice(0, start))}${slot}${textPattern(text.slice(end))}$` };
}

export type RequirementLookup = (id: string) => RequirementWithHistory | undefined;

/** Journey text, and what is compared with it: typographic characters folded, whatever the requirement (P15). */
export const folded = (text: string) => foldTypography(normalise(text));

/** Text of a requirement as it is compared: a criterion of a screen-requirements document has its typographic characters folded (DEC-051 item 4). */
export const comparable = (r: RequirementWithHistory, text: string) => (r.sectionId ? folded(text) : normalise(text));

/** The screen or appendix text and the document-level text of a criterion; none for another requirement or without stored sections. */
export const sectionsOf = (r: RequirementWithHistory, sections: SectionRecords = {}) => (r.sectionId
  ? [...new Set([r.sectionId, documentSectionId(r.sourceReference.documentId)])].flatMap((id) => (sections[id] ? [sections[id]] : [])) : []);

/**
 * Whether a text is in the requirement text that typed values and save templates must come from. For a scenario planned
 * from a journey, `journeyTexts` (journeyParts in journey-text.ts) count too (DEC-051 item 5).
 */
export function requirementTextCheck(ids: readonly string[], lookup: RequirementLookup, sections?: SectionRecords, journeyTexts: readonly string[] = []): (text: string) => boolean {
  const sources = ids.flatMap((id) => {
    const r = lookup(id);
    return r ? [{ r, texts: [r.title, r.description, r.expectedResult ?? '', ...r.negativeCases.map((n) => `${n.condition}: ${n.expectedOutcome}`), ...sectionsOf(r, sections).map((s) => s.text)].map((t) => comparable(r, t)) }] : [];
  });
  const journey = journeyTexts.map(folded);
  return (text) => sources.some(({ r, texts }) => texts.some((t) => t.includes(comparable(r, text)))) || journey.some((t) => t.includes(folded(text)));
}

/**
 * A role's sign-in is required only to check the expected result; a negative case may use its own test data (S5, D3).
 * Any actor with the role satisfies it (DEC-051 item 1); without an actor list, the role ID is the account.
 */
export function roleReasons(s: PlannedScenario | TestScenario, lookup: RequirementLookup, actors: ReadonlyArray<Pick<ActorProfile, 'actorId' | 'roleId'>> | undefined): string[] {
  const reasons: string[] = [];
  for (const id of s.requirementIds) {
    const r = lookup(id);
    const expected = normalise(r?.expectedResult ?? '');
    if (!r?.role || !s.expectedResults.some((e) => e.requirementId === id && normalise(e.quote) !== '' && expected.includes(normalise(e.quote)))) continue;
    const signIns = s.steps.flatMap((st) => (st.action === 'fill' && st.value?.startsWith('{{credential:') ? [st.value] : []));
    const accounts = actors ? actors.filter((a) => a.roleId === r.role).map((a) => a.actorId) : [r.role];
    if (signIns.length === 0) reasons.push(`requirement ${id} has role ${r.role}, but the scenario never signs in`);
    else if (!signIns.some((v) => accounts.some((account) => v.startsWith(`{{credential:${account}.`)))) reasons.push(`requirement ${id} has role ${r.role}, but the scenario signs in only with another role's credential placeholders`);
  }
  return reasons;
}

type Step = (PlannedScenario | TestScenario)['steps'][number];

/** The checks that need actors (DEC-051 item 8): whether each takes a target (absent: with or without) and a value. */
const ACTOR_CHECKS: Readonly<Record<string, { readonly target?: boolean; readonly value: boolean }>> = {
  hidden: { value: false },
  disabled: { target: true, value: false },
  value: { target: true, value: true },
  count: { value: true },
  order: { target: false, value: false },
};

/** What is wrong with the shape of a P6 check, `back`, `within`, `items` or `wait`. */
function shapeReasons({ action, target, value, assertion, within, items, wait }: Step): string[] {
  const reasons: string[] = [];
  const isExpect = action === 'expect';
  const check = ACTOR_CHECKS[assertion ?? ''];
  if (action === 'back' && (target || value !== null || assertion !== null)) reasons.push('back takes no target, value or assertion');
  if (check) {
    const needs = (part: string, needed: boolean) => reasons.push(`the check ${assertion} ${needed ? 'needs' : 'takes no'} ${part}`);
    if (!isExpect) reasons.push(`the check ${assertion} is allowed only on expect`);
    if (check.target !== undefined && check.target !== (target !== null)) needs('target', check.target);
    if (check.value !== (value !== null)) needs('value', check.value);
    if (!target && !within) needs('within', true);
  }
  const hasScope = isExpect
    ? (target ? assertion !== 'text' && assertion !== 'url' : ['text', 'hidden', 'count', 'order'].includes(assertion ?? ''))
    : target !== null && ['fill', 'click', 'select', 'press'].includes(action);
  if (within && !hasScope) reasons.push('within is allowed only on a step with a target and on text, hidden, count and order checks');
  if (assertion === 'order' ? (items?.length ?? 0) < 2 : items != null) reasons.push(assertion === 'order' ? 'the check order needs two or more items' : 'items are allowed only for the check order');
  if (wait && !isExpect) reasons.push('wait is allowed only on expect');
  return reasons;
}

/** The name a save template saves; undefined unless it has exactly one slot. */
export function savedNameOf(template: string | null): string | undefined {
  const slots = templateSlots(template ?? '');
  return slots.length === 1 ? slots[0].name : undefined;
}

/** Whether a text is a denied outcome: from a negative case, or from a criterion's sentence, which holds its negative clauses. */
export const isDeniedOutcome = (text: string, ids: readonly string[], lookup: RequirementLookup): boolean => ids.some((id) => {
  const r = lookup(id);
  const outcomes = r ? [...r.negativeCases.map((n) => n.expectedOutcome), ...(r.sectionId ? [r.expectedResult ?? ''] : [])] : [];
  return r !== undefined && outcomes.some((o) => comparable(r, o).includes(comparable(r, text)));
});

/**
 * What only `plan` passes for a journey scenario (P16 fix 2): the parts of its path, the chosen path first. The rules fill
 * in the quotes that the model left out, at most one per part or case, and where they found what journey-adjust.ts can repair
 * (P16 fix 3); each finding is also a reason. Quotes and steps are given by their index.
 */
export interface QuoteSupply {
  readonly parts: readonly JourneyPart[];
  /** The cases of the scenario's listed criteria, each named `criterion <ID>` (P16 fix 5). */
  readonly cases: readonly JourneyPart[];
  readonly added: Array<{ requirementId: string; quote: string; part: string }>;
  /** The quotes that no step checks. */
  readonly unchecked: number[];
  /** Each use of a saved value before its save. */
  readonly usedEarly: Array<{ step: number; name: string }>;
  /** The steps with an address that holds a value the actor has not seen. */
  readonly unseenAddress: number[];
}

/**
 * Why the scenario breaks the actor, marker, save, text, row, address or check rules; empty when it does not. With
 * `supply`, an expected text without a quote may come from a citing journey part, or else from a case of a listed criterion.
 */
export function actorReasons(s: PlannedScenario | TestScenario, lookup: RequirementLookup, configured: ReadonlyArray<Pick<ActorProfile, 'actorId'>>, sections?: SectionRecords, journeyTexts?: readonly string[], supply?: QuoteSupply): string[] {
  const reasons: string[] = [];
  const { actors } = s;
  if (!actors) {
    s.steps.forEach((step, i) => {
      const refuse = (what: string) => reasons.push(`step ${i + 1}: ${what}, but the scenario has no actors`);
      if (step.actor != null) refuse(`names actor ${step.actor}`);
      if (step.action === 'save') refuse('saves a value');
      if (step.action === 'back') refuse('goes back');
      if (ACTOR_CHECKS[step.assertion ?? '']) refuse(`uses the check ${step.assertion}`);
      if (step.within) refuse('uses within');
      if (step.items != null) refuse('uses items');
      if (step.wait) refuse('waits');
      if ([step.value, step.target?.role, step.target?.name].some((t) => t && hasMarker(t))) refuse('uses a {{saved:<name>}} or {{run}} marker');
    });
    return reasons;
  }

  if (actors.length === 0) reasons.push('actors is empty; list at least one actor');
  if (s.role !== null) reasons.push(`role ${s.role} is set together with actors; role must be null`);
  for (const id of new Set(actors)) if (!configured.some((a) => a.actorId === id)) reasons.push(`actor ${id} is not a configured actor`);

  const source = `the text of ${s.requirementIds.join(', ')}${journeyTexts ? ' or the journey' : ''}`;
  const inTexts = requirementTextCheck(s.requirementIds, lookup, sections, journeyTexts);
  /** How expected texts and quotes are compared. */
  const read = journeyTexts ? folded : normalise;
  const quotes = s.expectedResults.map((e) => read(e.quote));
  const covered = new Set<number>();
  /** Adds the shortest case, the most specific one, of a listed criterion that holds an expected text as a quote; false when there is none. */
  const suppliedByCase = (holds: (text: string) => boolean): boolean => {
    const [shortest] = (supply?.cases ?? []).filter((c) => holds(read(c.text))).sort((a, b) => a.text.length - b.text.length);
    if (!supply || !shortest) return false;
    const { name: part, text: quote, citedIds: [requirementId] } = shortest;
    if (!supply.added.some((a) => a.requirementId === requirementId && a.quote === quote)) supply.added.push({ requirementId, quote, part });
    return true;
  };
  /** Adds the first citing journey part that holds an expected text as a quote, else a criterion's case; false when there is none. */
  const supplied = (holds: (text: string) => boolean): boolean => {
    const cited = (p: JourneyPart) => p.citedIds.find((id) => s.requirementIds.includes(id));
    const part = supply?.parts.find((p) => holds(read(p.text)) && cited(p) !== undefined);
    if (!supply || !part) return suppliedByCase(holds);
    const earlier = supply.added.find((a) => a.part === part.name);
    if (!earlier) supply.added.push({ requirementId: cited(part)!, quote: part.expectedResult && holds(read(part.expectedResult)) ? part.expectedResult : part.text, part: part.name });
    // The whole text holds every expected text of this part, so the later commands find each of them in the one quote.
    else if (!holds(read(earlier.quote))) earlier.quote = part.text;
    return true;
  };
  const acted = new Set<string>();
  const saved = new Set<string>();
  /** `<actor> <name>` of each saved value that an actor has seen on its own screen (DEC-051 item 10). */
  const seen = new Set<string>();
  const savedNames = (text: string) => valueParts(text).flatMap((p) => (p.kind === 'saved' ? [p.text] : []));

  s.steps.forEach((step, i) => {
    const { actor, action, target, value, assertion, within, items } = step;
    const refuse = (reason: string) => reasons.push(`step ${i + 1}: ${reason}`);
    const cover = (expected: string, holds: (quote: string) => boolean) => {
      const found = quotes.flatMap((q, n) => (holds(q) ? [n] : []));
      if (found.length === 0) refuse(`expected "${expected}" is not in an expected-result quote`);
      for (const n of found) covered.add(n);
    };
    /**
     * Covers every quote that holds all the literal parts of `expected` (§1); a text without any holds nothing. A placeholder
     * in the requirement text, such as <number>, stands for the saved value of that name (DEC-051 item 6). Without such a
     * quote, `plan` takes one from the journey or a listed criterion.
     */
    const trace = (expected: string) => {
      const inStyle = (open: string, close: string) => valueParts(expected).map((p) => (p.kind === 'text' ? p.text : p.kind === 'saved' ? `${open}${p.text}${close}` : '\0')).join('').split('\0');
      const wanted = [inStyle('<', '>'), inStyle('{', '}')].map((parts) => parts.map(read).filter((p) => p !== '')).filter((parts) => parts.length > 0);
      const holds = (text: string) => wanted.some((parts) => parts.every((p) => text.includes(p)));
      if (quotes.some(holds) || !supplied(holds)) cover(expected, holds);
    };
    const needSaved = (text: string) => {
      for (const name of savedNames(text)) {
        if (saved.has(name)) continue;
        refuse(`{{saved:${name}}} is used before a step saves ${name}`);
        supply?.usedEarly.push({ step: i, name });
      }
    };
    /** The literal parts of a typed value or a row's text are requirement text. */
    const needSource = (text: string) => {
      const parts = valueParts(text);
      const literal = parts.every((p) => p.kind === 'text') ? [text] : parts.filter((p) => p.kind === 'text').map((p) => p.text);
      for (const part of literal) if (!inTexts(part)) refuse(`value "${part}" is not in ${source}`);
    };

    if (actor == null) refuse('names no actor, but the scenario has actors');
    else {
      if (!actors.includes(actor)) refuse(`actor ${actor} is not in the scenario's actors`);
      if (!acted.has(actor) && action !== 'goto') refuse(`the first step of actor ${actor} must be a goto, because a new browser context starts on an empty page`);
      acted.add(actor);
    }
    if (target && hasMarker(target.role + target.name)) refuse('a target cannot hold a marker');
    if (action === 'expect' && target && ['visible', 'hidden', 'disabled'].includes(assertion ?? '')) trace(target.name);

    for (const reason of shapeReasons(step)) refuse(reason);
    if (step.wait && !s.steps.slice(0, i).some((earlier) => earlier.actor !== actor)) refuse('wait needs an earlier step by another actor');
    if (within && !(assertion === 'order' && within.containing === '')) {
      if (valueParts(within.containing).every((p) => p.kind === 'text')) refuse(`the ${within.role} must contain a {{saved:<name>}} or {{run}} marker, and "${within.containing}" has none`);
      needSource(within.containing);
      needSaved(within.containing);
    }
    for (const item of assertion === 'order' ? items ?? [] : []) {
      trace(item);
      needSaved(item);
    }
    // A check that passes when nothing is there, such as hidden, 0 or "at most", does not show the value to the actor.
    const showsScope = assertion !== 'hidden' && (assertion !== 'count' || /^[1-9]\d*$/.test(value ?? ''));
    for (const name of [...(action === 'expect' && assertion === 'text' ? savedNames(value ?? '') : []), ...(within && showsScope ? savedNames(within.containing) : [])]) seen.add(`${actor} ${name}`);

    if (action === 'save') {
      const slots = templateSlots(value ?? '');
      if (target || assertion !== null) refuse('save takes only a template: target and assertion must be null');
      if (!value) return void refuse('save has no template');
      if (value.includes('{{')) return void refuse(`the template "${value}" cannot hold a marker or a placeholder`);
      if (slots.length !== 1) return void refuse(`the template "${value}" must have exactly one slot such as <name> or {name}, and has ${slots.length}`);
      if (!inTexts(value)) refuse(`the template "${value}" is not in ${source}`);
      if (saved.has(slots[0].name)) refuse(`the name ${slots[0].name} is already saved`);
      saved.add(slots[0].name);
      seen.add(`${actor} ${slots[0].name}`);
      return;
    }
    if (value === null) return;

    const typed = action === 'fill' || action === 'select';
    const owner = PLACEHOLDER.exec(value)?.[1];
    if (typed && owner !== undefined) {
      if (owner !== actor) refuse(`actor ${actor ?? '(none)'} types ${value}, a credential placeholder of actor ${owner}`);
      return;
    }
    if (value.includes('{{credential:')) return void refuse(typed ? 'credential placeholder mixed with other text' : 'a credential placeholder is allowed only as a typed value');
    if (action === 'expect' && assertion === 'count') {
      const [, atMost, number] = /^(at most )?(0|[1-9]\d*)$/.exec(value) ?? [];
      if (number === undefined) return void refuse(`the count "${value}" must be a whole number or "at most <number>"`);
      if (!atMost && target) refuse('an exact count is allowed only for the rows or list items of a within, without a target');
      // 0 or 1 of the run's own rows needs no quote; any other number stands in one as a whole number, not inside a date or a record number.
      if (atMost || Number(number) > 1) cover(value, (q) => new RegExp(`(?<!\\w|\\w[-:./,])${number}(?!\\w|[-:./,]\\w)`).test(q));
      return;
    }
    if (action === 'goto' || (action === 'expect' && assertion === 'url')) {
      const names = savedNames(value);
      if (valueParts(value).some((p) => p.kind === 'run' || (p.kind === 'text' && p.text.includes('{{')))) refuse(`${value}: an address can hold only {{saved:<name>}} markers`);
      else if (names.length > 0 && !/^\/[^/\\?#{\s]/.test(value)) refuse(`${value}: an address with a saved value must start with a literal path`);
      else if (action === 'expect' && /[?#].*\{\{/.test(value)) refuse(`${value}: a url check compares the path only, so a saved value cannot stand after it`);
      needSaved(value);
      // Only a check that access is denied may open the address of a record the actor has not seen.
      const next = s.steps[i + 1];
      const nextText = normalise(next?.value ?? '');
      const denied = action === 'goto' && next?.actor === actor && next?.action === 'expect' && next.assertion === 'text' && nextText !== '' && isDeniedOutcome(nextText, s.requirementIds, lookup);
      for (const name of denied ? [] : names) {
        if (seen.has(`${actor} ${name}`)) continue;
        refuse(`{{saved:${name}}} is used in an address before actor ${actor} has seen it`);
        supply?.unseenAddress.push(i);
      }
      if (action === 'expect') trace(value);
      return;
    }
    if (!typed && !(action === 'expect' && (assertion === 'text' || assertion === 'value'))) {
      if (value.includes('{{')) refuse(`${value}: a marker is allowed only in typed values, expected texts and field values, addresses and rows`);
      return;
    }

    needSaved(value);
    if (typed) needSource(value);
    else trace(value);
  });
  quotes.forEach((q, i) => {
    if (covered.has(i)) return;
    reasons.push(`expected result "${q}" has no expect step`);
    supply?.unchecked.push(i);
  });
  return reasons;
}

/** Every whole number in a text: 3 in "Notifications (3)" and 0001 in REQ-0001, but none in worker1. */
const wholeNumbers = (text: string) => [...text.matchAll(/(?<!\w)\d+(?!\w)/g)].map((m) => m[0]);

/**
 * The test-data rule for a journey scenario (DEC-051 item 12): a number in expected text comes from a saved value, the
 * run marker or a value typed earlier. A url check may also hold the numbers of an address opened earlier. Counts have a rule of their own.
 */
export function testDataReasons(steps: readonly Step[]): string[] {
  const reasons: string[] = [];
  const typed = new Set<string>();
  const opened = new Set<string>();
  const numbersIn = (text: string) => valueParts(text).flatMap((p) => (p.kind === 'text' ? wholeNumbers(p.text) : []));
  steps.forEach(({ action, target, value, assertion, items }, i) => {
    if ((action === 'fill' || action === 'select') && value !== null && !PLACEHOLDER.test(value)) for (const n of numbersIn(value)) typed.add(n);
    if (action === 'goto' && value !== null) for (const n of numbersIn(value)) opened.add(n);
    if (action !== 'expect') return;
    const expected = [
      ...(['text', 'value', 'url'].includes(assertion ?? '') && value !== null ? [value] : []),
      ...(assertion === 'order' ? items ?? [] : []),
      ...(['visible', 'hidden', 'disabled'].includes(assertion ?? '') && target ? [target.name] : []),
    ];
    for (const text of expected) {
      for (const n of new Set(numbersIn(text))) {
        if (typed.has(n) || (assertion === 'url' && opened.has(n))) continue;
        reasons.push(`step ${i + 1}: the number "${n}" in "${text}" must come from a saved value, the run marker or a value typed earlier (DEC-051 item 12)`);
      }
    }
  });
  return reasons;
}
