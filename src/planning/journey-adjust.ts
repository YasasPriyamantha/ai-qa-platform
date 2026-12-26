/**
 * Repairs of a model's journey scenario (Phase 9 task P16 fix 3). `plan` checks the scenario, adjustJourney() repairs the
 * small slips the checks found in a copy, and `plan` checks the copy again. Each repair is recorded as one line with the
 * model's own step number. A repair never adds an expected value that the model did not write, and never changes an
 * address, a typed value, an actor or a credential placeholder.
 */

import { partsWith, type JourneyPart } from './journey-text.js';
import type { PlannedScenario } from './scenario.js';
import { hasMarker, isDeniedOutcome, savedNameOf, type QuoteSupply, type RequirementLookup } from './scenario-rules.js';

type Quote = PlannedScenario['expectedResults'][number];
type Step = PlannedScenario['steps'][number];

/** The copy of a model scenario, with the number of the model's step each of its steps came from. */
export interface JourneyDraft {
  readonly scenario: PlannedScenario;
  readonly numbers: readonly number[];
  readonly adjustments: readonly string[];
}

/** What the checks found in the copy, by index. */
export interface JourneyFindings {
  /** The quotes whose text is not from the requirement they name. */
  readonly refusedQuotes: readonly number[];
  /** The steps with a locator that no record of their actor shows. */
  readonly unseenLocators: readonly number[];
  readonly supply: QuoteSupply;
}

export interface JourneyTexts {
  /** The parts of the scenario's path, in journey order. */
  readonly parts: readonly JourneyPart[];
  readonly plannedIds: readonly string[];
  /** Whether the text of a planned requirement holds a quote. */
  readonly holds: (requirementId: string, quote: string) => boolean;
  readonly lookup: RequirementLookup;
}

/** One pass of repairs; `adjustments` grows exactly when something changed. */
export function adjustJourney(draft: JourneyDraft, found: JourneyFindings, texts: JourneyTexts): JourneyDraft {
  const { scenario } = draft;
  const { expectedResults, requirementIds, log: quoteLog } = adjustQuotes(scenario, found, texts);
  const { steps, log: stepLog } = adjustSteps(draft, found, texts.lookup);
  return {
    scenario: { ...scenario, requirementIds, expectedResults, steps: steps.map(({ step }) => step) },
    numbers: steps.map(({ n }) => n),
    adjustments: [...draft.adjustments, ...quoteLog, ...stepLog],
  };
}

/** Re-attributes, splits or drops quotes; once none changes, removes the requirement IDs that have none left. */
function adjustQuotes(s: PlannedScenario, { refusedQuotes, supply }: JourneyFindings, { parts, plannedIds, holds }: JourneyTexts) {
  const log: string[] = [];
  /** The scenario's requirements that a quote can be recorded against: those of the journey parts that hold it, then those whose text holds it. */
  const targets = (quote: string) => [...partsWith(parts, quote).flatMap((p) => p.citedIds), ...plannedIds.filter((id) => holds(id, quote))].filter((id) => s.requirementIds.includes(id) && plannedIds.includes(id));
  const isInSomeText = (quote: string) => partsWith(parts, quote).length > 0 || plannedIds.some((id) => holds(id, quote));
  /** The double-quoted fragments of a quote written in the model's own words, when one requirement holds them all. */
  const split = ({ requirementId: own, quote }: Quote): Quote[] => {
    const fragments = [...new Set([...quote.matchAll(/["“]([^"“”]+)["”]/g)].map(([marked, bare]) => (isInSomeText(marked) ? marked : bare)))];
    const [first = [], ...rest] = fragments.map(targets);
    const shared = first.filter((id) => rest.every((ids) => ids.includes(id)));
    // Only a refused quote moves, so the fragments stay with the requirement the model named when it holds them all.
    const requirementId = shared.includes(own) ? own : shared[0];
    return requirementId === undefined ? [] : fragments.map((fragment) => ({ requirementId, quote: fragment }));
  };
  const expectedResults = s.expectedResults.flatMap((e, i): Quote[] => {
    const { requirementId, quote } = e;
    if (refusedQuotes.includes(i)) {
      const [target] = targets(quote);
      if (target !== undefined) {
        log.push(`quote "${quote}" moved from ${requirementId} to ${target}`);
        return [{ requirementId: target, quote }];
      }
      const pieces = isInSomeText(quote) ? [] : split(e);
      log.push(pieces.length > 0 ? `quote "${quote}" of ${requirementId} split into ${pieces.map((p) => p.quote).join(', ')} of ${pieces[0].requirementId}`
        : `quote "${quote}" of ${requirementId} dropped: it is not text of a requirement of this scenario`);
      return pieces;
    }
    if (supply.unchecked.includes(i)) {
      log.push(`quote "${quote}" of ${requirementId} dropped: no step checks it`);
      return [];
    }
    return [e];
  });
  // Changed quotes are checked first: the next check may add a journey quote for a requirement that has none now.
  const isEmpty = (id: string) => log.length === 0 && ![...expectedResults, ...supply.added].some((e) => e.requirementId === id);
  const emptied = new Set(s.requirementIds.filter(isEmpty));
  for (const id of emptied) log.push(`requirement ${id} removed: it has no quote left`);
  return { expectedResults, requirementIds: s.requirementIds.filter((id) => !emptied.has(id)), log };
}

/** Removes, rewrites or moves expect and save steps that can't work as written. */
function adjustSteps({ scenario, numbers }: JourneyDraft, { unseenLocators, supply }: JourneyFindings, lookup: RequirementLookup) {
  const log: string[] = [];
  const steps = scenario.steps.flatMap((step, i): Array<{ n: number; step: Step }> => {
    const { action, assertion, target, value } = step;
    const n = numbers[i];
    if (action !== 'expect') return [{ n, step }];
    // An option of a closed drop-down is always reported as hidden, so the one check never passes and the other always does.
    if (target?.role === 'option' && (assertion === 'visible' || assertion === 'hidden')) {
      log.push(`step ${n} removed: the option "${target.name}" can't be checked as ${assertion}`);
      return [];
    }
    const marked = target !== null && hasMarker(target.name);
    if (target && assertion === 'visible' && (marked || unseenLocators.includes(i))) {
      log.push(`step ${n}: visible check of ${target.role} "${target.name}" became a text check, because ${marked ? 'a target cannot hold a marker' : `actor ${step.actor} never saw it`}`);
      return [{ n, step: { ...step, assertion: 'text', value: target.name, target: null } }];
    }
    if ((assertion === 'hidden' || assertion === 'order') && value !== null) {
      log.push(`step ${n}: value "${value}" removed, because the check ${assertion} takes none`);
      return [{ n, step: { ...step, value: null } }];
    }
    return [{ n, step }];
  });

  const at = (index: number) => steps.findIndex(({ n }) => n === numbers[index]);
  /** Whether all steps from one position up to another are checks or saves (`actions`) of one actor that don't open the page again. */
  const staysOnPage = (from: number, to: number, actor: string | null, actions: ReadonlyArray<Step['action']>) =>
    steps.slice(from, to).every(({ step }) => step.actor === actor && actions.includes(step.action) && !step.wait);
  const move = (from: number, to: number) => steps.splice(to, 0, ...steps.splice(from, 1));

  // The first use of each value counts. One in an address or a click is left alone: the page may differ after it.
  const early = supply.usedEarly.filter(({ name }, i, all) => all.findIndex((u) => u.name === name) === i);
  for (const { step: index, name } of early) {
    const use = at(index);
    const save = steps.findIndex(({ step }, i) => i > use && step.action === 'save' && savedNameOf(step.value) === name);
    if (use < 0 || save < 0) continue;
    const { step: first, n: useNumber } = steps[use];
    const { step: { actor }, n: saveNumber } = steps[save];
    if (!['expect', 'fill', 'select'].includes(first.action) || first.actor !== actor || first.wait || !staysOnPage(use + 1, save, actor, ['expect', 'save'])) continue;
    move(save, use);
    log.push(`step ${saveNumber} moved before step ${useNumber}, which uses the value it saves`);
  }

  for (const index of new Set(supply.unseenAddress)) {
    const goto = at(index);
    if (goto < 0 || steps[goto].step.action !== 'goto') continue;
    const { step: { actor }, n: gotoNumber } = steps[goto];
    const denied = steps.findIndex(({ step }, i) => i > goto && step.actor === actor && step.action === 'expect' && step.assertion === 'text'
      && (step.value ?? '').trim() !== '' && isDeniedOutcome(step.value ?? '', scenario.requirementIds, lookup));
    if (denied <= goto + 1 || !staysOnPage(goto + 1, denied, actor, ['expect'])) continue;
    const { n } = steps[denied];
    move(denied, goto + 1);
    log.push(`step ${n} moved directly after step ${gotoNumber}, whose address it checks as denied`);
  }
  return { steps, log };
}
