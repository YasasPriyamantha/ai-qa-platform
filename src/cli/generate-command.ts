/**
 * generate command (Task Q4, DEC-041 §2–§5)
 *
 * Writes type-checked candidate files to `tests/candidates/` from a saved plan
 * with deterministic templates (no AI), reports each skipped scenario with the
 * reasons, and marks the plan `generated` with each candidate file path.
 */

import { join, resolve } from 'node:path';
import { loadPhase2ProjectConfig, ConfigValidationError, getProjectStoragePaths, secretVariables } from '../projects/index.js';
import { loadJourneys, loadRequirementRegistry, loadSections } from '../requirements/index.js';
import { getEnvSecret, parseEnvFile } from '../provider-secrets/index.js';
import { generateCandidates } from '../planning/generator.js';
import { PLATFORM_ROOT } from '../platform-root.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

export interface GenerateCommandOptions {
  readonly configPath: string;
  readonly planId: string;
  /** Overwrite existing candidate files. */
  readonly replace: boolean;
  /** Directory holding .env (default: the platform folder). */
  readonly rootDir?: string;
}

export function executeGenerateCommand(options: GenerateCommandOptions): number {
  const refuse = (title: string, details?: string) => {
    displayError(`Generation refused: ${title}`, details);
    return EXIT_FAILURE;
  };
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(err instanceof ConfigValidationError ? 'invalid project configuration' : 'cannot load project configuration', (err as Error).message);
  }
  let requirements;
  let sections;
  let journeys;
  try {
    requirements = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath).requirements;
    sections = loadSections(config.projectWorkspace);
    journeys = loadJourneys(config.projectWorkspace);
  } catch (err) {
    return refuse('cannot read the requirement registry', (err as Error).message);
  }
  // Secret credential values are read only to refuse any candidate that contains one (never written or printed).
  const envFile = parseEnvFile(join(options.rootDir ?? PLATFORM_ROOT, '.env'));
  const credentialValues = new Map<string, string>();
  for (const variable of secretVariables(config.actors)) {
    const value = envFile.success ? getEnvSecret(envFile.values, variable) : undefined;
    if (value !== undefined) credentialValues.set(variable, value);
  }

  let result;
  try {
    result = generateCandidates(options.planId, { config, requirements, sections, journeys, credentialValues }, options.replace);
  } catch (err) {
    return refuse('cannot generate candidates', (err as Error).message);
  }
  console.log('');
  for (const g of result.generated) console.log(`  Generated:  ${g.scenarioId} -> ${g.file}`);
  for (const s of result.skipped) console.log(`  Skipped:    ${s.scenarioId}: ${s.reasons.join('; ')}`);
  console.log(`  Candidates: ${result.generated.length} written, ${result.skipped.length} skipped`);
  console.log(`  Plan:       ${result.planPath} (status ${result.set.status})`);
  console.log('');
  return result.generated.length > 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
