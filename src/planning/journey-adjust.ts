/**
 * Repairs of a model's journey scenario (Phase 9 tasks P16 fix 3 to fix 5). `plan` checks the scenario, adjustJourney() repairs the
 * small slips the checks found in a copy, and `plan` checks the copy again. Each repair is recorded as one line with the
 * model's own step number. A repair never adds an expected value that the model did not write, and never changes an
 * address, a typed value, an actor or a credential placeholder.
 */

import type { PlannedScenario } from './scenario.js';
import { actorPageOf, effectiveNameOf, hasMarker, isDeniedOutcome, valueParts, type RepairFindings, type RequirementLookup } from './scenario-rules.js';

type Step = PlannedScenario['steps'][number];

/** The copy of a model scenario, with the number of the model's step each of its steps came from. */
export interface JourneyDraft {
  readonly scenario: PlannedScenario;
  readonly numbers: readonly number[];
  readonly adjustments: readonly string[];
}

/** What the checks found in the copy, by index. */
export interface JourneyFindings {
  /** The steps with a locator that no record of their actor shows; for a heading, no record at all. */
  readonly unseenLocators: readonly number[];
  readonly supply: RepairFindings;
}

export interface JourneyTexts {
  readonly lookup: RequirementLookup;
  /**
   * Whose record shows a heading of this name: null for a record of the step's actor or of no actor, otherwise the actor
   * of the first record that shows it; undefined when no record does.
   */
  readonly headingSeenBy: (name: string, actor: string | null) => string | null | undefined;
}

/** One pass of repairs; `adjustments` grows exactly when something changed. Only the first pass reads the steps as the model wrote them. */
export function adjustJourney(draft: JourneyDraft, found: JourneyFindings, texts: JourneyTexts, isFirstPass: boolean): JourneyDraft {
  const { scenario } = draft;
  const { steps, log } = adjustSteps(draft, found, texts, isFirstPass);
  return {
    scenario: { ...scenario, steps: steps.map(({ step }) => step) },
    numbers: steps.map(({ n }) => n),
    adjustments: [...draft.adjustments, ...log],
  };
}

/** Whether a text holds the marker of a saved value: of the one named, or of any. */
const holdsSaved = (text: string | null, name?: string) => valueParts(text ?? '').some((p) => p.kind === 'saved' && (name === undefined || p.text === name));

/** Whether two steps act on the same page of the same actor: a repair never reads or moves a step across pages. */
const isSamePage = (a: Step, b: Step) => actorPageOf(a) === actorPageOf(b);

/** Whether step `i` is checked on the page that a goto to an address with a saved value opened: the rule for a denied address and S4 read these steps. */
function isInAddressWindow(steps: readonly Step[], i: number): boolean {
  let before = i - 1;
  while (before >= 0 && isSamePage(steps[before], steps[i]) && steps[before].action === 'expect' && !steps[before].wait) before--;
  return before >= 0 && isSamePage(steps[before], steps[i]) && steps[before].action === 'goto' && holdsSaved(steps[before].value);
}

/** The name of the saved value that a scope holds alone. */
function loneSavedName(within: Step['within']): string | undefined {
  const [part, ...others] = valueParts(within?.containing.trim() ?? '');
  return part?.kind === 'saved' && others.length === 0 ? part.text : undefined;
}

/**
 * The index of the row check whose row an unscoped text without a marker belongs to: the first scoped check on the same
 * actor's page, going back over that page's unscoped checks only (S9).
 */
function rowCheckBefore(steps: readonly Step[], i: number): number | undefined {
  const { target, value, assertion, within } = steps[i];
  if (assertion !== 'text' || target || within || value === null || hasMarker(value)) return undefined;
  let before = i - 1;
  while (before >= 0 && isSamePage(steps[before], steps[i]) && steps[before].action === 'expect' && !steps[before].within) before--;
  if (before < 0) return undefined;
  const row = steps[before];
  return isSamePage(row, steps[i]) && row.action === 'expect' && row.within?.role === 'row' && loneSavedName(row.within) !== undefined ? before : undefined;
}

/** The name of the saved value that a check's list-item scope holds alone, when the checked text does not hold it (S8). */
function idleScopeName(steps: readonly Step[], i: number): string | undefined {
  const { actor, target, value, assertion, within, items } = steps[i];
  const name = loneSavedName(within);
  if (target || within?.role !== 'listitem' || name === undefined) return undefined;
  const texts = assertion === 'text' && value !== null ? [value] : assertion === 'order' ? items ?? [] : [];
  if (texts.length === 0 || texts.some((t) => holdsSaved(t, name))) return undefined;
  // The scope may be how the actor saw the value, which an address needs (DEC-051 item 10).
  const isOpenedLater = steps.slice(i + 1).some((s) => s.actor === actor && (s.action === 'goto' || (s.action === 'expect' && s.assertion === 'url')) && holdsSaved(s.value, name));
  return isOpenedLater ? undefined : name;
}

/** Removes, rewrites, scopes or moves expect and save steps that can't work as written. */
function adjustSteps({ scenario, numbers }: JourneyDraft, { unseenLocators, supply }: JourneyFindings, { lookup, headingSeenBy }: JourneyTexts, isFirstPass: boolean) {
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
    const idle = idleScopeName(scenario.steps, i);
    if (idle !== undefined) {
      const isOrder = assertion === 'order';
      log.push(`step ${n}: list item containing "{{saved:${idle}}}" ${isOrder ? 'became any list item, because no item holds that value' : 'removed, because the text doesn\'t hold that value'}`);
      return [{ n, step: { ...step, within: isOrder ? { role: 'listitem', containing: '' } : null } }];
    }
    // Not after the first pass: a list item's text that S8 unscoped is no cell of a row.
    const row = isFirstPass ? rowCheckBefore(scenario.steps, i) : undefined;
    if (row !== undefined) {
      const { within } = scenario.steps[row];
      log.push(`step ${n}: text "${value}" checked inside the row containing "${within!.containing}", like step ${numbers[row]}`);
      return [{ n, step: { ...step, within } }];
    }
    if (assertion === 'text' && !target && !step.within && value !== null && !hasMarker(value) && !isInAddressWindow(scenario.steps, i)) {
      const name = value.replace(/\s+/g, ' ').trim();
      const seenBy = headingSeenBy(name, step.actor);
      if (seenBy !== undefined) {
        log.push(`step ${n}: text "${name}" checked as heading "${name}"${seenBy === null ? '' : ` (seen by ${seenBy})`}`);
        return [{ n, step: { ...step, target: { role: 'heading', name }, assertion: 'visible', value: null } }];
      }
    }
    return [{ n, step }];
  });

  const at = (index: number) => steps.findIndex(({ n }) => n === numbers[index]);
  /** Whether all steps from one position up to another are checks or saves (`actions`) on the page of the step `like` that don't open the page again. */
  const staysOnPage = (from: number, to: number, like: Step, actions: ReadonlyArray<Step['action']>) =>
    steps.slice(from, to).every(({ step }) => isSamePage(step, like) && actions.includes(step.action) && !step.wait);
  const move = (from: number, to: number) => steps.splice(to, 0, ...steps.splice(from, 1));

  // The first use of each value counts. One in an address or a click is left alone: the page may differ after it.
  const early = supply.usedEarly.filter(({ name }, i, all) => all.findIndex((u) => u.name === name) === i);
  for (const { step: index, name } of early) {
    const use = at(index);
    const save = steps.findIndex(({ step }, i) => i > use && step.action === 'save' && effectiveNameOf(step) === name);
    if (use < 0 || save < 0) continue;
    const { step: first, n: useNumber } = steps[use];
    const { step: saving, n: saveNumber } = steps[save];
    if (!['expect', 'fill', 'select'].includes(first.action) || !isSamePage(first, saving) || first.wait || !staysOnPage(use + 1, save, saving, ['expect', 'save'])) continue;
    move(save, use);
    log.push(`step ${saveNumber} moved before step ${useNumber}, which uses the value it saves`);
  }

  for (const index of new Set(supply.unseenAddress)) {
    const goto = at(index);
    if (goto < 0 || steps[goto].step.action !== 'goto') continue;
    const { step: opening, n: gotoNumber } = steps[goto];
    const denied = steps.findIndex(({ step }, i) => i > goto && isSamePage(step, opening) && step.action === 'expect' && step.assertion === 'text'
      && (step.value ?? '').trim() !== '' && isDeniedOutcome(step.value ?? '', scenario.requirementIds, lookup));
    if (denied <= goto + 1 || !staysOnPage(goto + 1, denied, opening, ['expect'])) continue;
    const { n } = steps[denied];
    move(denied, goto + 1);
    log.push(`step ${n} moved directly after step ${gotoNumber}, whose address it checks as denied`);
  }
  return { steps, log };
}
