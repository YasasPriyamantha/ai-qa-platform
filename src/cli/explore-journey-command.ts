/**
 * explore --journey (Phase 9 task P14, DEC-051 items 1, 2 and 7)
 *
 * Checks one stored journey, then explores it with one AI agent per actor (src/exploration/journey.ts) and prints each
 * turn, the totals and the saved records. Everything about the journey is refused before AI setup and before MCP starts.
 */

import { getProjectStoragePaths, type ResolvedPhase2Config } from '../projects/index.js';
import { loadRequirementRegistry, type JourneyRecord, type Requirement } from '../requirements/index.js';
import { citedIdsOf, journeyTurns, type JourneyTurn } from '../exploration/journey-goals.js';
import { JOURNEY_LIMITS, runJourneyExploration } from '../exploration/journey.js';
import { loadAiSetup } from './ai-setup.js';
import { explorationSetup } from './exploration-setup.js';
import type { ExploreOptions } from './explore-command.js';
import { findJourney, type Refusal } from './journey-lookup.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

/** The journey this ID or full key names and the requirements its steps may cite, or why it cannot be explored. */
function loadJourney(config: ResolvedPhase2Config, wanted: string): Refusal | { journey: JourneyRecord; requirements: Record<string, Requirement> } {
  if (config.exploration?.mode !== 'interactive') return { title: 'journey exploration needs exploration.mode interactive' };
  const found = findJourney(config.projectWorkspace, wanted);
  if ('title' in found) return found;
  const { journey } = found;
  let requirements: Record<string, Requirement>;
  try {
    requirements = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath).requirements;
  } catch (err) {
    return { title: 'cannot read the journeys or the requirement registry', details: (err as Error).message };
  }
  const actorIds = new Set(config.actors.map((a) => a.actorId));
  const gone = [...new Set(journey.steps.map((s) => s.actorId!))].filter((id) => !actorIds.has(id));
  if (gone.length > 0) return { title: `journey ${wanted} names actors that are not in the project configuration`, details: gone.join(', ') };
  const inactive = citedIdsOf(journey.steps).filter((id) => requirements[id]?.status !== 'active');
  if (inactive.length > 0) return { title: `journey ${wanted} cites unknown or retired requirements`, details: inactive.join(', ') };
  return { journey, requirements };
}

const stepRange = ({ steps }: JourneyTurn): string => (steps.length === 1 ? `step ${steps[0].number}` : `steps ${steps[0].number}–${steps.at(-1)!.number}`);

export async function executeExploreJourney(options: ExploreOptions & { readonly journeyId: string }, config: ResolvedPhase2Config, rootDir: string): Promise<number> {
  const refuse = ({ title, details }: Refusal) => {
    displayError(`Exploration refused: ${title}`, details);
    return EXIT_FAILURE;
  };
  const loaded = loadJourney(config, options.journeyId);
  if ('title' in loaded) return refuse(loaded);
  const { journey, requirements } = loaded;
  const ai = loadAiSetup(rootDir);
  if (!ai.ok) return refuse(ai);
  const { secretContext, provider, budget } = ai.setup;
  const { envFile } = secretContext;

  const turns = journeyTurns(journey.steps);
  const actorIds = [...new Set(turns.map((t) => t.actorId))];
  const maxToolCalls = options.maxToolCalls ?? JOURNEY_LIMITS.toolCalls;
  const minutes = options.maxMinutes ?? JOURNEY_LIMITS.minutes;
  const name = (turn: JourneyTurn) => `  turn ${turn.turn}: ${turn.actorId}, ${stepRange(turn)}:`;
  console.log('');
  console.log(`  Exploring journey ${journey.journeyKey} (${config.projectId}, ${turns.length} turns, actors ${actorIds.join(', ')}, ${provider.providerId} ${provider.defaultModelId})...`);
  console.log(`  Shared budget: ${budget.maxTotalRequests} AI requests, tokens: input ${budget.maxCumulativeInputTokens}, output ${budget.maxCumulativeOutputTokens}`);
  const started = Date.now();
  let run;
  try {
    run = await runJourneyExploration({
      config, journey, requirements, secretContext,
      setupOf: (actorId) => explorationSetup(config, actorId, envFile.success ? envFile.values : {}),
      providerId: provider.providerId,
      modelId: provider.defaultModelId,
      adapter: options.adapter ?? ai.setup.adapter,
      budgetConfig: budget,
      maxToolCalls,
      maxDurationMs: minutes * 60_000,
      turnAiRequests: options.maxTurnRequests,
      turnToolCalls: options.maxTurnToolCalls,
      onTurn: ({ turn, limits, result: r }) => console.log(`${name(turn)} ${r.stopReason} (${r.toolCalls}/${limits.toolCalls} tool calls, ${r.aiRequests}/${limits.aiRequests} AI requests, ${r.summary?.blockers.length ?? 0} blockers)${r.error ? `: ${r.error}` : ''}`),
    });
  } catch (err) {
    displayError('Cannot save the observation records', (err as Error).message);
    return EXIT_FAILURE;
  }

  const { finished, records, state, error, cleanupProblems } = run;
  const rest = turns.slice(finished.length);
  if (error !== undefined && rest.length > 0) console.log(`${name(rest.shift()!)} failed: ${error}`);
  for (const turn of rest) console.log(`${name(turn)} not run`);
  const used = state.budgetState;
  console.log('');
  console.log(`  Tool calls:    ${state.toolCalls}/${maxToolCalls}`);
  console.log(`  Time:          ${((Date.now() - started) / 60_000).toFixed(1)}/${minutes} minutes`);
  console.log(`  AI requests:   ${used.requestCount}/${budget.maxTotalRequests}`);
  console.log(`  Tokens:        input ${used.cumulativeInputTokens}/${budget.maxCumulativeInputTokens}, output ${used.cumulativeOutputTokens}/${budget.maxCumulativeOutputTokens}`);
  console.log(`  Run ID:        ${run.runId}`);
  for (const { record, recordPath } of records) console.log(`  Record:        ${record.actor}: ${record.explorationId} (${recordPath})`);
  if (records.length > 0) console.log(`  For plan:      --observations ${records.map((r) => r.record.explorationId).join(',')}`);
  console.log('');
  if (cleanupProblems.length > 0) displayError('Cannot clean up every browser; remove its temporary folder by hand', cleanupProblems.join('\n'));
  return finished.length === turns.length && finished.every((f) => f.result.stopReason === 'completed') ? EXIT_SUCCESS : EXIT_FAILURE;
}
