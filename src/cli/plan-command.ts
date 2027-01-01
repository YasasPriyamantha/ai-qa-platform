/**
 * plan command (Task Q3, DEC-041 §1–§5)
 *
 * Plans requirement-traced test scenarios from requirements and saved
 * observation records, and saves the checked scenario set to
 * `specs/candidates/<plan-id>.json`. Unknown or retired requirements and
 * unreadable observation records are refused before any AI request;
 * unresolved requirements are excluded and listed with the reason. With a journey (P15), the
 * requirements are those its chosen paths cite, and the journey is checked again against the project.
 */

import { resolve } from 'node:path';
import { loadPhase2ProjectConfig, ConfigValidationError, getProjectStoragePaths, secretVariables } from '../projects/index.js';
import { checkJourney, isActionable, loadRequirementRegistry, loadSections, type SectionRecords } from '../requirements/index.js';
import { getEnvSecret } from '../provider-secrets/index.js';
import type { ProviderAdapter } from '../model-providers/index.js';
import { journeyRunOf, plannedIdsOf, plannedPathNames, type JourneyPlan } from '../planning/journey-plan.js';
import { pathName } from '../planning/journey-text.js';
import { loadObservation, planScenarios, type LoadedObservation } from '../planning/planner.js';
import { loadAiSetup } from './ai-setup.js';
import { findJourney } from './journey-lookup.js';
import { PLATFORM_ROOT } from '../platform-root.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

export interface PlanCommandOptions {
  readonly configPath: string;
  /** Required without a journey. */
  readonly requirementIds?: readonly string[];
  /** Plan this imported journey instead, by ID or full key (P15). */
  readonly journeyId?: string;
  /** Alternative paths of the journey to plan instead of its main path. */
  readonly pathIds?: readonly string[];
  readonly explorationIds: readonly string[];
  /** Directory holding .env and config/ (default: the platform folder). */
  readonly rootDir?: string;
  /** Adapter override; tests inject a fake. Default: the OpenAI adapter. */
  readonly adapter?: ProviderAdapter;
}

export async function executePlanCommand(options: PlanCommandOptions): Promise<number> {
  const refuse = (title: string, details?: string) => {
    displayError(`Planning refused: ${title}`, details);
    return EXIT_FAILURE;
  };
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(err instanceof ConfigValidationError ? 'invalid project configuration' : 'cannot load project configuration', (err as Error).message);
  }

  let registry: ReturnType<typeof loadRequirementRegistry>;
  let sections: SectionRecords;
  try {
    registry = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath);
    sections = loadSections(config.projectWorkspace);
  } catch (err) {
    return refuse('cannot read the requirement registry', (err as Error).message);
  }
  const stored = registry.requirements;
  let plan: JourneyPlan | undefined;
  if (options.journeyId !== undefined) {
    const found = findJourney(config.projectWorkspace, options.journeyId);
    if ('title' in found) return refuse(found.title, found.details);
    const { journey } = found;
    const problems = checkJourney(journey, config.actors, registry);
    if (problems.length > 0) return refuse(`journey ${options.journeyId} no longer fits the project`, problems.join('\n'));
    const pathIds = options.pathIds ?? [];
    const others = pathIds.filter((id) => !journey.paths.some((p) => p.pathId === id));
    if (others.length > 0) return refuse(`not a path of journey ${options.journeyId}: ${others.join(', ')}`, `Its paths: ${journey.paths.map((p) => p.pathId).join(', ') || 'none'}`);
    plan = { journey, pathIds, mainPath: pathIds.length === 0 };
  }
  const requirementIds = plan ? plannedIdsOf(plan) : options.requirementIds ?? [];
  const unknown = requirementIds.filter((id) => stored[id]?.status !== 'active');
  if (unknown.length > 0) return refuse('unknown or retired requirement', unknown.join(', '));
  const requested = requirementIds.map((id) => stored[id]);
  const requirements = requested.filter(isActionable);
  const excluded = requested.filter((r) => !isActionable(r))
    .map((r) => ({ requirementId: r.requirementId, reason: r.unresolved?.reason ?? 'no expected result' }));
  for (const e of excluded) console.log(`  Excluded ${e.requirementId} (unresolved): ${e.reason}`);
  if (requirements.length === 0) return refuse('no active, resolved requirement to plan');

  let observations: LoadedObservation[];
  try {
    observations = options.explorationIds.map((id) => loadObservation(config.projectWorkspace, id));
  } catch (err) {
    return refuse('cannot use the observation record', (err as Error).message);
  }
  const run = plan && journeyRunOf(plan.journey, observations.map((o) => o.record));
  if (run && 'problems' in run) return refuse(`the observation records are not one complete run of journey ${options.journeyId}`, run.problems.join('\n'));

  const ai = loadAiSetup(options.rootDir ?? PLATFORM_ROOT);
  if (!ai.ok) return refuse(ai.title, ai.details);
  const { secretContext, provider, budget } = ai.setup;
  const credentialPlaceholders = config.actors.flatMap((actor) =>
    Object.keys(actor.credentials).map((k) => `{{credential:${actor.actorId}.${k}}}`));
  // The model is told the values that are not secret (DEC-051 item 1), and never one that holds a secret value.
  const { envFile } = secretContext;
  const secret = secretVariables(config.actors);
  const valueOf = (variable: string) => (envFile.success ? getEnvSecret(envFile.values, variable) : undefined);
  const secretValues = [...secret].flatMap((variable) => valueOf(variable) || []);
  const actors = config.actors.map((actor) => ({
    ...actor,
    publicValues: Object.fromEntries(Object.entries(actor.credentials).flatMap(([key, variable]) => {
      const value = secret.has(variable) ? undefined : valueOf(variable);
      return value && !secretValues.some((hidden) => value.includes(hidden)) ? [[key, value]] : [];
    })),
  }));

  console.log(`  Planning ${requirements.map((r) => r.requirementId).join(', ')} (${config.projectId}, ${provider.providerId} ${provider.defaultModelId})...`);
  if (plan && run) {
    console.log(`  Journey:      ${plan.journey.journeyKey} (version ${plan.journey.contentVersion})`);
    console.log(`  Paths:        ${plannedPathNames(plan).join(', ')}`);
    console.log(`  Run ID:       ${run.runId}`);
  }
  let saved;
  try {
    saved = await planScenarios({
      projectId: config.projectId,
      projectWorkspace: config.projectWorkspace,
      resolvedTestDirectory: config.resolvedTestDirectory,
      requirements,
      sections,
      excluded,
      observations,
      credentialPlaceholders,
      actors,
      ...(plan && { journey: plan }),
      providerId: provider.providerId,
      modelId: provider.defaultModelId,
      adapter: options.adapter ?? ai.setup.adapter,
      secretContext,
      budgetConfig: budget,
    });
  } catch (err) {
    displayError('Planning failed', (err as Error).message);
    return EXIT_FAILURE;
  }
  const { set, path } = saved;
  console.log('');
  console.log(`  Stop reason:  ${set.stopReason}${set.error ? ` (${set.error})` : ''}`);
  console.log(`  Scenarios:    ${set.scenarios.length}/${set.limits.maxScenarios}`);
  for (const s of set.scenarios) {
    const unobserved = s.steps.filter((step) => step.locatorSource === 'needs-observation').length;
    console.log(`    - ${s.scenarioId}${s.journey ? ` (${pathName(s.journey.pathId)})` : ''} [${s.requirementIds.join(', ')}] ${s.title}${unobserved ? ` (needs-observation: ${unobserved} step(s))` : ''}`);
    if (s.coverage) console.log(`      coverage: ${s.coverage.items.filter((x) => x.covered).length} of ${s.coverage.items.length} items covered`);
    for (const line of s.adjustments ?? []) console.log(`      ${line}`);
  }
  if (set.repair) {
    const { status, detail, sent, kept, rounds = 1 } = set.repair;
    console.log(`  Repair:       ${status === 'done' ? `sent ${sent} rejected scenario(s) back${rounds > 1 ? ` in ${rounds} rounds` : ''}; kept ${kept}` : `${status} (${detail})`}`);
  }
  for (const r of set.rejected) console.log(`  Rejected:     ${r.title}: ${r.reasons.join('; ')}`);
  for (const n of set.notCovered) console.log(`  Not covered:  ${n.requirementId} ${n.case}`);
  for (const c of set.conflicts) console.log(`  Conflict:     ${c}`);
  for (const q of set.questions) console.log(`  Question:     ${q}`);
  console.log(`  Tokens:       input ${set.usage.inputTokens}, output ${set.usage.outputTokens} (${set.usage.aiRequests} request(s))`);
  console.log(`  Plan:         ${path}`);
  console.log('');
  if (set.scenarios.length === 0) {
    displayError('Planning failed: no scenario was kept', `stop reason ${set.stopReason}; ${set.rejected.length} scenario(s) rejected`);
    return EXIT_FAILURE;
  }
  return set.stopReason === 'completed' || set.stopReason === 'scenario_limit' ? EXIT_SUCCESS : EXIT_FAILURE;
}
