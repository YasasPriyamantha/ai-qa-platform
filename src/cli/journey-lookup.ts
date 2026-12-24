/**
 * The journey that `explore --journey` and `plan --journey` name (Phase 9 tasks P14 and P15).
 */

import { existsSync } from 'node:fs';
import { getProjectStoragePaths } from '../projects/index.js';
import { loadJourneys, type JourneyRecord } from '../requirements/index.js';

export type Refusal = { readonly title: string; readonly details?: string };

/** The active journey this ID or full key names, without stored problems and with an actor for every step, or why there is none. */
export function findJourney(projectWorkspace: string, wanted: string): Refusal | { journey: JourneyRecord } {
  if (!existsSync(getProjectStoragePaths(projectWorkspace).requirementsJourneysPath)) return { title: 'this project has no journeys', details: 'Import a journeys document first (requirements import).' };
  let journeys: JourneyRecord[];
  try {
    journeys = Object.values(loadJourneys(projectWorkspace));
  } catch (err) {
    return { title: 'cannot read the journeys or the requirement registry', details: (err as Error).message };
  }
  const named = journeys.filter((j) => j.journeyKey === wanted || j.journeyId === wanted);
  const active = named.filter((j) => j.status === 'active');
  if (named.length === 0) return { title: `unknown journey ${wanted}`, details: `Active journeys: ${journeys.filter((j) => j.status === 'active').map((j) => j.journeyKey).join(', ') || 'none'}` };
  if (active.length === 0) return { title: `journey ${wanted} is retired: it is no longer in its document` };
  if (active.length > 1) return { title: `several journeys are named ${wanted}; use the full key`, details: active.map((j) => j.journeyKey).join(', ') };

  const [journey] = active;
  if (journey.problems.length > 0) {
    return { title: `journey ${wanted} has problems; fix its document and import it again`, details: journey.problems.map((p) => `${p.kind}, line ${p.line}: ${p.message}`).join('\n') };
  }
  const unmatched = journey.steps.filter((s) => s.actorId === null).map((s) => s.number);
  if (unmatched.length > 0) return { title: `journey ${wanted} has steps without a matched actor`, details: `Steps ${unmatched.join(', ')}` };
  return { journey };
}
