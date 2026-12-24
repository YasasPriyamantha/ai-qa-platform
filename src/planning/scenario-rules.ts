/**
 * Scenario rules shared by the planner's checks and the generator (Phase 9 task P5, DEC-051 items 5 to 7).
 *
 * actorReasons() refuses a multi-actor scenario whose actors, markers, saved values, typed values or expected
 * texts break a rule, and a scenario without actors that uses any of them. It also holds the text helpers for
 * the markers `{{saved:<name>}}` and `{{run}}` and for save templates. A matching rule is only ever built here,
 * from requirement text; a pattern written by the AI is never used.
 */

import type { ActorProfile } from '../projects/index.js';
import type { RequirementWithHistory } from '../requirements/index.js';
import type { PlannedScenario, TestScenario } from './scenario.js';

/** Whitespace collapsed and Markdown inline-code backticks removed (§1, carry-over a). */
export const normalise = (s: string) => s.replace(/`/g, '').replace(/\s+/g, ' ').trim();

export const PLACEHOLDER = /^\{\{credential:([\w-]+)\.([\w-]+)\}\}$/;
const NAME = '[A-Za-z][A-Za-z0-9_-]*';
const MARKER = new RegExp(`(\\{\\{(?:saved:${NAME}|run)\\}\\})`);
/** Also finds a marker with a wrong name, so it is refused and not typed as it stands. */
const hasMarker = (s: string) => /\{\{(?:saved:|run\}\})/.test(s);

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

/** The normalised texts that typed values and save templates must come from. */
export const requirementTexts = (ids: readonly string[], lookup: RequirementLookup) => ids.flatMap((id) => {
  const r = lookup(id);
  return r ? [r.title, r.description, r.expectedResult ?? '', ...r.negativeCases.map((n) => `${n.condition}: ${n.expectedOutcome}`)].map(normalise) : [];
});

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

/** Why the scenario breaks the actor, marker, save or text rules; empty when it does not. */
export function actorReasons(s: PlannedScenario | TestScenario, lookup: RequirementLookup, configured: ReadonlyArray<Pick<ActorProfile, 'actorId'>>): string[] {
  const reasons: string[] = [];
  const { actors } = s;
  if (!actors) {
    s.steps.forEach((step, i) => {
      const refuse = (what: string) => reasons.push(`step ${i + 1}: ${what}, but the scenario has no actors`);
      if (step.actor != null) refuse(`names actor ${step.actor}`);
      if (step.action === 'save') refuse('saves a value');
      if ([step.value, step.target?.role, step.target?.name].some((t) => t && hasMarker(t))) refuse('uses a {{saved:<name>}} or {{run}} marker');
    });
    return reasons;
  }

  if (actors.length === 0) reasons.push('actors is empty; list at least one actor');
  if (s.role !== null) reasons.push(`role ${s.role} is set together with actors; role must be null`);
  for (const id of new Set(actors)) if (!configured.some((a) => a.actorId === id)) reasons.push(`actor ${id} is not a configured actor`);

  const source = `the text of ${s.requirementIds.join(', ')}`;
  const texts = requirementTexts(s.requirementIds, lookup);
  const inTexts = (text: string) => texts.some((t) => t.includes(normalise(text)));
  const quotes = s.expectedResults.map((e) => normalise(e.quote));
  const covered = new Set<number>();
  const acted = new Set<string>();
  const saved = new Set<string>();

  s.steps.forEach((step, i) => {
    const { actor, action, target, value, assertion } = step;
    const refuse = (reason: string) => reasons.push(`step ${i + 1}: ${reason}`);
    /** Covers every quote that holds all the parts of one alternative (§1); a text without any literal part holds nothing. */
    const trace = (expected: string, alternatives: string[][]) => {
      const wanted = alternatives.map((parts) => parts.map(normalise).filter((p) => p !== '')).filter((parts) => parts.length > 0);
      const found = quotes.flatMap((q, n) => (wanted.some((parts) => parts.every((p) => q.includes(p))) ? [n] : []));
      if (found.length === 0) refuse(`expected "${expected}" is not in an expected-result quote`);
      for (const n of found) covered.add(n);
    };

    if (actor == null) refuse('names no actor, but the scenario has actors');
    else {
      if (!actors.includes(actor)) refuse(`actor ${actor} is not in the scenario's actors`);
      if (!acted.has(actor) && action !== 'goto') refuse(`the first step of actor ${actor} must be a goto, because a new browser context starts on an empty page`);
      acted.add(actor);
    }
    if (target && hasMarker(target.role + target.name)) refuse('a target cannot hold a marker');
    if (action === 'expect' && assertion === 'visible' && target) trace(target.name, [[target.name]]);

    if (action === 'save') {
      const slots = templateSlots(value ?? '');
      if (target || assertion !== null) refuse('save takes only a template: target and assertion must be null');
      if (!value) return void refuse('save has no template');
      if (value.includes('{{')) return void refuse(`the template "${value}" cannot hold a marker or a placeholder`);
      if (slots.length !== 1) return void refuse(`the template "${value}" must have exactly one slot such as <name> or {name}, and has ${slots.length}`);
      if (!inTexts(value)) refuse(`the template "${value}" is not in ${source}`);
      if (saved.has(slots[0].name)) refuse(`the name ${slots[0].name} is already saved`);
      saved.add(slots[0].name);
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
    if (!typed && !(action === 'expect' && assertion === 'text')) {
      const address = action === 'goto' || assertion === 'url';
      if (value.includes('{{')) refuse(address ? `${value}: addresses with saved values come in P6` : `${value}: a marker is allowed only in fill and select values and in expected text`);
      else if (action === 'expect' && assertion === 'url') trace(value, [[value]]);
      return;
    }

    const parts = valueParts(value);
    for (const { kind, text } of parts) if (kind === 'saved' && !saved.has(text)) refuse(`{{saved:${text}}} is used before a step saves ${text}`);
    if (typed) {
      const literal = parts.length === 0 || parts.every((p) => p.kind === 'text') ? [value] : parts.filter((p) => p.kind === 'text').map((p) => p.text);
      for (const text of literal) if (!inTexts(text)) refuse(`value "${text}" is not in ${source}`);
    } else {
      // A placeholder in the requirement text, such as <number>, stands for the saved value of that name (DEC-051 item 6).
      const inStyle = (open: string, close: string) => parts.map((p) => (p.kind === 'text' ? p.text : p.kind === 'saved' ? `${open}${p.text}${close}` : '\0')).join('').split('\0');
      trace(value, [inStyle('<', '>'), inStyle('{', '}')]);
    }
  });
  quotes.forEach((q, i) => { if (!covered.has(i)) reasons.push(`expected result "${q}" has no expect step`); });
  return reasons;
}
