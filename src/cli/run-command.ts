/**
 * Run command implementation
 *
 * Executes Playwright tests for a configured project.
 * Reuses the shared config loader, runner, and report reconciliation.
 *
 * DEC-032: Validates both Phase 1 and Phase 2 configuration before execution.
 * - Phase 1: execution fields (baseUrl, testDirectory, etc.)
 * - Phase 2: role profiles, credential references, document references
 *
 * Actor credentials (DEC-042 §3.2, DEC-051): each actor's credential variable is passed to
 * Playwright from the parsed root .env, otherwise the inherited environment value.
 * Missing names are warned about; the run still goes ahead, except with --release (audit B5).
 * Values are never printed. Every run also warns about approved scenarios whose test file is missing (P2).
 */

import { existsSync } from 'node:fs';
import { resolve, isAbsolute, join } from 'node:path';
import {
  loadPhase2ProjectConfig,
  ConfigValidationError,
  checkCredentialPresence,
  secretVariables,
  type ActorProfile,
} from '../projects/index.js';
import { parseEnvFile, getEnvSecret } from '../provider-secrets/index.js';
import { credentialForms } from '../provider-secrets/credential-forms.js';
import {
  runPlaywrightTests,
  ProcessStartupError,
  createCollisionSafeRunDirectory,
  checkTargetReachable,
} from '../test-execution/index.js';
import {
  reconcileRunResult,
  shouldExitNonZero,
} from '../reporting/index.js';
import {
  displayRunStart,
  displayRunComplete,
  displayStartupError,
  displayError,
  displaySpawnFailure,
} from './output.js';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { PLATFORM_ROOT } from '../platform-root.js';
import { approvedFileOf, listPlans } from '../planning/plan-store.js';
import { RELEASE_ID_PATTERN, RELEASE_RECORD, isCiRunUrl, loadReleases, releasePath, summarizeRun, type ReleaseRun } from '../releases/release.js';

/**
 * Default runner timeout: 30 minutes.
 *
 * This is supplied through RunOptions.timeoutMs, not hard-coded in the runner
 * or added to project.config.json.
 */
export const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Exit codes for the CLI.
 */
export const EXIT_SUCCESS = 0;
export const EXIT_FAILURE = 1;

/**
 * Actor credential values for Playwright (DEC-042 §3.2): the root .env value wins, otherwise the
 * inherited value (CI secrets). Only actors' variables; empty values count as missing. Never printed.
 */
export function roleCredentialEnv(actors: ReadonlyArray<{ credentials: Record<string, string> }>, rootDir: string): Record<string, string> {
  const envFile = parseEnvFile(join(rootDir, '.env'));
  const credentialEnv: Record<string, string> = {};
  for (const variable of actors.flatMap((a) => Object.values(a.credentials))) {
    const value = (envFile.success ? getEnvSecret(envFile.values, variable) : undefined) ?? process.env[variable];
    if (value !== undefined && value.trim() !== '') credentialEnv[variable] = value;
  }
  return credentialEnv;
}

/** Every form of the actors' secret credential values, to remove from error text; public ones stay visible. */
export function secretCredentialForms(actors: readonly ActorProfile[], credentialEnv: Readonly<Record<string, string>>): string[] {
  const secret = secretVariables(actors);
  return credentialForms(Object.entries(credentialEnv).filter(([variable]) => secret.has(variable)).map(([, value]) => value));
}

/**
 * Add a run summary to an existing release record (DEC-043 §3.5), in place of the run `placeholderId`;
 * `placeholderId` is null when `summary` is itself the placeholder (audit B7). Prints the outcome.
 * Re-reads the record so decisions recorded while the run was going are kept.
 */
function recordReleaseRun(workspace: string, releaseId: string, summary: ReleaseRun, placeholderId: string | null): boolean {
  let release;
  try {
    release = loadReleases(workspace).find((r) => r.releaseId === releaseId);
  } catch (err) {
    displayError(`Run not recorded in release ${releaseId}`, (err as Error).message);
    return false;
  }
  if (!release) {
    displayError(`Run not recorded: release ${releaseId} no longer exists`);
    return false;
  }
  const target = releasePath(workspace, releaseId);
  const runs = release.runs.filter((r) => r.runId !== placeholderId);
  const written = atomicWriteRegistry(target, RELEASE_RECORD.parse({ ...release, runs: [...runs, summary] }));
  if (!written.success) {
    displayError(`Run not recorded: cannot write ${target}`, written.error?.message);
    return false;
  }
  console.log(placeholderId === null
    ? `  Run recorded in release ${releaseId} as unfinished until it ends: ${target}`
    : `  Run ${summary.runId} recorded in release ${releaseId} (${summary.runStatus}, ${summary.tests.length} tests): ${target}`);
  console.log('');
  return true;
}

/**
 * Execute the run command.
 *
 * @param configPath - Path to the project configuration file
 * @param rootDir - Directory holding the root .env (default: the platform folder)
 * @param releaseId - Release to record the run in (`run --release`, DEC-043 §3.5); the release must exist
 * @param ciRunUrl - With `releaseId` only: the CI run's address, saved in every summary this run writes (DEC-050)
 * @returns Exit code (0 for success, non-zero for failure)
 */
export async function executeRunCommand(configPath: string, rootDir: string = PLATFORM_ROOT, releaseId?: string, ciRunUrl?: string): Promise<number> {
  if (ciRunUrl !== undefined && releaseId === undefined) {
    displayError('Run refused: --ci-run-url is only valid with --release');
    return EXIT_FAILURE;
  }
  // The address is not printed: a rejected one may hold a user name or password.
  if (ciRunUrl !== undefined && !isCiRunUrl(ciRunUrl)) {
    displayError('Run refused: --ci-run-url must be an https: address without a user name or password');
    return EXIT_FAILURE;
  }
  const ci = ciRunUrl === undefined ? {} : { ciRunUrl };

  // Resolve config path to absolute
  const absoluteConfigPath = isAbsolute(configPath)
    ? configPath
    : resolve(process.cwd(), configPath);

  // Load and validate project configuration (Phase 1 + Phase 2)
  // DEC-032: Validates both execution fields and role/credential structure
  // before Playwright starts. Does not require credential values to be present.
  let config;
  try {
    config = loadPhase2ProjectConfig(absoluteConfigPath);
  } catch (err) {
    if (err instanceof ConfigValidationError) {
      displayError('Invalid project configuration', err.message);
    } else {
      displayStartupError(err as Error);
    }
    return EXIT_FAILURE;
  }

  // Actor credentials: .env value wins, otherwise the inherited value (CI secrets). Only actors' variables.
  const credentialEnv = roleCredentialEnv(config.actors, rootDir);
  const presence = checkCredentialPresence(config.actors.map((a) => ({ ...a, roleId: a.actorId })), credentialEnv);
  // Name the actors that miss a variable, except those that are roles of an old-shape config: that message is unchanged.
  const oldShape = (config.roles ?? []).some((r) => Object.keys(r.credentials).length > 0);
  const missingNames = presence.missingVariables.map((variable) => (oldShape ? variable
    : `${variable} (${config.actors.filter((a) => Object.values(a.credentials).includes(variable)).map((a) => `actor ${a.actorId}`).join(', ')})`));
  const missingCredentials = `role credential variables not set in .env or the environment: ${missingNames.join(', ')}`;

  // run --release: the release must exist before anything runs.
  let placeholderId: string | null = null;
  if (releaseId !== undefined) {
    let releases;
    try {
      releases = RELEASE_ID_PATTERN.test(releaseId) ? loadReleases(config.projectWorkspace) : [];
    } catch (err) {
      displayError('Run refused: cannot read the release records', (err as Error).message);
      return EXIT_FAILURE;
    }
    const release = releases.find((r) => r.releaseId === releaseId);
    if (!release) {
      displayError(`Run refused: release ${releaseId} does not exist`, 'Create it first with release create.');
      return EXIT_FAILURE;
    }
    // A run added to an older release would replace the baseline of the release after it (audit B6).
    const newer = releases.filter((r) => r.createdAt > release.createdAt).map((r) => r.releaseId);
    if (newer.length > 0) {
      displayError(`Run refused: release ${releaseId} already has a newer release: ${newer.join(', ')}`, 'Record runs in the most recent release.');
      return EXIT_FAILURE;
    }
    // Missing credentials would record failures that the report calls regressions (audit B5); record nothing.
    if (!presence.allPresent) {
      displayError(`Run refused: ${missingCredentials}`);
      return EXIT_FAILURE;
    }
    // Pre-flight: an unreachable target would record every test as failed; refuse and record nothing.
    const unreachable = await checkTargetReachable(config.baseUrl);
    if (unreachable) {
      displayError(`Run refused: ${unreachable}`);
      return EXIT_FAILURE;
    }
    // Until the run ends, the release holds it as blocked, so a killed CLI leaves no older run standing in (audit B7).
    const startedAt = new Date().toISOString();
    const placeholder: ReleaseRun = { runId: `unfinished-${startedAt}`, finishedAt: startedAt, runStatus: 'infrastructure_error', reportStatus: 'failed', ...ci, tests: [] };
    if (!recordReleaseRun(config.projectWorkspace, releaseId, placeholder, null)) return EXIT_FAILURE;
    placeholderId = placeholder.runId;
  }

  // Display run start information
  displayRunStart(config);

  if (!presence.allPresent) {
    console.log(`  Warning: ${missingCredentials}`);
    console.log('');
  }

  // An approved test whose file is missing silently stops running (P2); the run itself is unchanged.
  let plans: ReturnType<typeof listPlans> = new Map();
  try {
    plans = listPlans(config);
  } catch (err) {
    console.log(`  Warning: cannot check for missing approved test files: ${(err as Error).message}`);
    console.log('');
  }
  const missingApproved = [...plans.values()].flatMap((p) => p.scenarios).filter((s) => s.status === 'approved')
    .map((s) => ({ id: s.scenarioId, file: approvedFileOf(config, s.scenarioId) }))
    .filter((s) => !existsSync(join(config.projectWorkspace, s.file)));
  for (const s of missingApproved) console.log(`  Warning: approved test file of ${s.id} is missing: ${s.file}`);
  if (missingApproved.length > 0) {
    console.log('  release report lists approved tests whose file is missing as not run.');
    console.log('');
  }

  // Execute tests with default timeout
  let metadata;
  try {
    metadata = await runPlaywrightTests(config, {
      timeoutMs: DEFAULT_TIMEOUT_MS,
      extraEnv: credentialEnv,
      // Stream output to console for progress visibility
      onStdout: (chunk) => process.stdout.write(chunk),
      onStderr: (chunk) => process.stderr.write(chunk),
    });
  } catch (err) {
    if (err instanceof ProcessStartupError) {
      // Process startup failed - create a minimal run directory for artifacts
      const { runId, runDirectory } = createCollisionSafeRunDirectory(
        config.resolvedArtifactDirectory
      );

      displaySpawnFailure(
        config.projectId,
        runId,
        runDirectory,
        err
      );
      // A run that never started is still recorded, as blocked, so an older run cannot stand in for it.
      if (releaseId !== undefined) {
        recordReleaseRun(config.projectWorkspace, releaseId, { runId, finishedAt: new Date().toISOString(), runStatus: 'infrastructure_error', reportStatus: 'failed', ...ci, tests: [] }, placeholderId);
      }
      return EXIT_FAILURE;
    }
    displayStartupError(err as Error);
    return EXIT_FAILURE;
  }

  // Reconcile process evidence with report evidence
  const result = reconcileRunResult({
    processResult: metadata.processResult,
    runDir: metadata.runDirectory,
    secretForms: secretCredentialForms(config.actors, credentialEnv),
  });

  // Display completion information with final status
  displayRunComplete(metadata, result);

  if (releaseId !== undefined) {
    const summary = { ...summarizeRun(metadata.runId, metadata.processResult.endTime, result), ...ci };
    // A target that went down during the run makes its results untrustworthy: blocked, not failed (audit B8).
    const down = await checkTargetReachable(config.baseUrl);
    if (down) displayError(`Run recorded as infrastructure_error: ${down}`);
    if (!recordReleaseRun(config.projectWorkspace, releaseId, down ? { ...summary, runStatus: 'infrastructure_error' } : summary, placeholderId) || down) {
      return EXIT_FAILURE;
    }
  }

  // Determine exit code
  if (shouldExitNonZero(result, metadata.processResult)) {
    return EXIT_FAILURE;
  }

  return EXIT_SUCCESS;
}
