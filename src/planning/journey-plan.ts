/**
 * What `plan --journey` adds to a plan (Phase 9 task P15, DEC-051 items 3, 5 and 17): the check that the observation
 * records are one complete run of the journey's current version, and the journey block of the planner's message.
 */

import type { ObservationRecord } from '../exploration/record.js';
import { journeyTurns } from '../exploration/journey-goals.js';
import type { JourneyRecord } from '../requirements/index.js';

/** The journey to plan, and its alternative paths to plan. */
export interface JourneyPlan {
  readonly journey: JourneyRecord;
  readonly pathIds: readonly string[];
  /** Whether the plan includes the main path; true when absent. `plan --paths` plans only its paths (Phase 10 T3). */
  readonly mainPath?: boolean;
}

/** The planned paths as journeyPath names them. */
export const plannedPathNames = ({ pathIds, mainPath = true }: JourneyPlan): string[] => [...(mainPath ? ['main'] : []), ...pathIds];

/** The IDs cited by the steps, the outcome and the chosen paths: the requirements a journey plan covers. */
export const plannedIdsOf = ({ journey, pathIds }: JourneyPlan): string[] =>
  [...new Set([...journey.steps, ...(journey.outcome ? [journey.outcome] : []), ...journey.paths.filter((p) => p.pathId !== null && pathIds.includes(p.pathId))].flatMap((x) => x.citedIds))].sort();

/**
 * The run ID of the records, or why they are not one complete run of this journey. A turn may be missing although its
 * agent's record says `completed`: an error thrown inside a later turn leaves the earlier result in the record (P14).
 */
export function journeyRunOf(journey: JourneyRecord, records: readonly ObservationRecord[]): { runId: string } | { problems: string[] } {
  const problems = records.flatMap((r) => (r.journey && r.journey.key !== journey.journeyKey ? [`${r.explorationId} is a record of another journey, ${r.journey.key}`] : []));
  const own = records.flatMap((r) => (r.journey?.key === journey.journeyKey ? [{ id: r.explorationId, actor: r.actor, ...r.journey }] : []));
  for (const r of own) {
    if (r.contentVersion !== journey.contentVersion) problems.push(`${r.id} explored version ${r.contentVersion} of the journey, which is now at version ${journey.contentVersion}`);
  }
  const runIds = [...new Set(own.map((r) => r.runId))];
  if (runIds.length === 0) problems.push(`no record of journey ${journey.journeyKey}; run explore --journey first`);
  if (runIds.length > 1) problems.push(`the records are of several runs: ${own.map((r) => `${r.id} of ${r.runId}`).join(', ')}`);
  if (runIds.length === 1) {
    for (const { turn, actorId, steps } of journeyTurns(journey.steps)) {
      const numbers = steps.map((s) => s.number).join(', ');
      const name = `turn ${turn} (${actorId}, steps ${numbers})`;
      const found = own.filter((r) => r.actor === actorId).flatMap((r) => r.turns).find((t) => t.turn === turn && t.steps.join(', ') === numbers);
      if (!found) problems.push(`${name} is in no record`);
      else if (found.stopReason !== 'completed') problems.push(`${name} did not complete: ${found.stopReason}`);
    }
  }
  return problems.length > 0 ? { problems } : { runId: runIds[0] };
}

/** The journey block of the planner's message, with the rules that hold only for journey scenarios. */
export function journeyLines({ journey, pathIds, mainPath = true }: JourneyPlan): string[] {
  const cites = (ids: readonly string[]) => (ids.length > 0 ? `cites ${ids.join(', ')}` : 'cites nothing');
  return [
    '', `Journey ${journey.journeyKey}: ${journey.title}`,
    ...(journey.goal ? [`Goal: ${journey.goal}`] : []),
    ...(journey.preconditions ? [`Preconditions: ${journey.preconditions}`] : []),
    `Actor line: ${journey.actorLine}`,
    'Steps:',
    ...journey.steps.map((s) => `${s.number}. (actor ${s.actorId}; ${cites(s.citedIds)}) ${s.text}`),
    ...(journey.outcome ? [`Expected outcome (${cites(journey.outcome.citedIds)}): ${journey.outcome.text}`] : []),
    ...(pathIds.length > 0 ? ['Alternative paths:'] : []),
    ...journey.paths.filter((p) => p.pathId !== null && pathIds.includes(p.pathId)).map((p) => `- ${p.pathId} ${p.title} (${cites(p.citedIds)}): ${p.text}`),
    '',
    mainPath
      ? 'Plan exactly one scenario for the main path and one for each listed path. Set journeyPath to "main" or to the path ID.'
      : 'Plan exactly one scenario for each listed path, and none for the main path, which is planned separately. Set journeyPath to the path ID.',
    "In a journey scenario, set actors and each step's actor, even when only one actor takes part.",
    "A path's scenario follows the main path up to the step the path names, then the path.",
    "A target can't hold a saved value. To open a record that another actor created (for example 'click the request number from step 3'), the actor first checks, on its own screen, a text or a row that holds {{saved:<name>}}, then uses goto with that address. Open a link whose name holds a changing number, such as 'Notifications (<count>)', with goto to its address; never check a fixed count such as 'Notifications (0)'.",
    'A "hidden" check without a target checks that something is not shown or not received (for example "worker1 receives no notification for this request"): use it on the row or list item that contains {{saved:<name>}} (within, no target), and keep the requirement ID listed; the platform credits checks of absence.',
    "Journey step, outcome and path text counts as requirement text for typed values and checks.",
    'Check a row by its visible title or text, not only by a saved number.',
    'When you check that another account did not receive a notification, put the notification\'s text in the row or list item\'s "containing", not only the number.',
    'Add {{run}} to the data a journey scenario creates, for example to the title, and check that text with {{run}} too.',
    'The agents performed only the main path; plan a path only with elements the observations show, otherwise add a question.',
    `Plan only the scenarios of ${mainPath ? 'the main path and the listed paths' : 'the listed paths'}, and no other scenario: never set journeyPath to null in this plan. This replaces the instruction to plan every requirement's expected result and negative case; cases outside the journey are planned later, in a separate plan.`,
    "Never plan a step that acts on an email or SMS; add a question that starts with 'Manual step:' instead.",
  ];
}
