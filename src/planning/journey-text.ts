/**
 * A journey's text as requirement text (Phase 9 task P15, DEC-051 item 5), shared by the planner and the generator, so
 * that `generate`, `validate` and `approve` accept exactly what `plan` accepted.
 */

import type { JourneyRecord } from '../requirements/index.js';
import { folded } from './scenario-rules.js';

export interface JourneyPart {
  /** `step 3`, `the outcome` or `path J01-B`. */
  readonly name: string;
  readonly text: string;
  /** The part of a step's text after its arrow, when it has one. */
  readonly expectedResult?: string;
  readonly citedIds: readonly string[];
}

/** How messages name a path; null is the main path. */
export const pathName = (pathId: string | null): string => (pathId === null ? 'main path' : `path ${pathId}`);

/**
 * The parts whose text counts for the scenario of one path: every main step, the outcome and, for an alternative path,
 * that path. The outcome also counts for a path that stops before the end.
 */
export function journeyParts(journey: Pick<JourneyRecord, 'steps' | 'outcome' | 'paths'>, pathId: string | null): JourneyPart[] {
  return [
    ...journey.steps.map(({ number, text, expectedResult, citedIds }) => ({ name: `step ${number}`, text, ...(expectedResult && { expectedResult }), citedIds })),
    ...(journey.outcome ? [{ name: 'the outcome', ...journey.outcome }] : []),
    ...journey.paths.filter((p) => pathId !== null && p.pathId === pathId).map(({ text, citedIds }) => ({ name: pathName(pathId), text, citedIds })),
  ];
}

/** The parts that contain a quote, compared with typography folded; none for an empty quote. */
export function partsWith(parts: readonly JourneyPart[], quote: string): JourneyPart[] {
  const wanted = folded(quote);
  return wanted === '' ? [] : parts.filter((p) => folded(p.text).includes(wanted));
}

/** For example "steps 13, 17 and path J01-C" or "step 5 and criteria SD-004, SD-011". */
export function partNames(parts: readonly JourneyPart[]): string {
  const named = (one: string, many: string) => {
    const names = parts.flatMap((p) => (p.name.startsWith(`${one} `) ? [p.name.slice(one.length + 1)] : []));
    return names.length > 0 ? [`${names.length > 1 ? many : one} ${names.join(', ')}`] : [];
  };
  const others = parts.filter((p) => !/^(step|criterion) /.test(p.name)).map((p) => p.name);
  return [...named('step', 'steps'), ...others, ...named('criterion', 'criteria')].join(' and ');
}
