/**
 * explore command (Task P4, DEC-040)
 *
 * Runs one AI exploration (P3 loop, P2 gateway, P1 connection) of a project's
 * baseUrl or --start URL and saves the observation record. The project's
 * exploration.mode decides whether it is read-only or interactive, and
 * --requirement guides it to the pages those requirements describe (Q2). It belongs
 * to one actor, --actor when the project has several (P13, DEC-051 item 2). Refuses
 * before starting MCP unless AI is enabled, the API key is present and a
 * valid budget exists. The MCP server's output directory is a temporary folder
 * outside the project, deleted when the exploration ends or is interrupted,
 * because the server writes it without credential scrubbing (Q3 fix, S2).
 * --journey is another exploration, with one agent per actor: explore-journey-command.ts (P14).
 */

import { join, resolve } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { loadPhase2ProjectConfig, ConfigValidationError, getProjectStoragePaths } from '../projects/index.js';
import { validateBaseUrl } from '../projects/loader.js';
import { signInPagesOf } from '../projects/sign-in-pages.js';
import { loadRequirementRegistry, type Requirement } from '../requirements/index.js';
import type { ProviderAdapter } from '../model-providers/index.js';
import { buildPlaywrightMcpLaunch, McpConnection } from '../mcp/playwright-mcp.js';
import { ToolGateway } from '../mcp/tool-gateway.js';
import { runExploration } from '../exploration/loop.js';
import { newExplorationId, recordedBudget, saveExplorationRecord, type ExplorationContext } from '../exploration/record.js';
import { loadAiSetup } from './ai-setup.js';
import { explorationSetup } from './exploration-setup.js';
import { executeExploreJourney } from './explore-journey-command.js';
import { PLATFORM_ROOT } from '../platform-root.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

/** Fixed exploration limits; the AI request and token limits come from config/ai-budget.json. */
const MAX_TOOL_CALLS = 30;
const MAX_DURATION_MS = 10 * 60_000;
const CALL_TIMEOUT_MS = 30_000;

export interface ExploreOptions {
  readonly configPath: string;
  /** Start page instead of the project's baseUrl; must pass the domain rule. */
  readonly startUrl?: string;
  /** The actor who explores; required when the project has several, else its only one. */
  readonly actorId?: string;
  /** Directory holding .env and config/ (default: the platform folder). */
  readonly rootDir?: string;
  /** Requirement IDs whose pages the exploration should reach. */
  readonly requirementIds?: readonly string[];
  /** Explore this journey (ID or full key) instead, with one agent per actor; not with startUrl, actorId or requirementIds. */
  readonly journeyId?: string;
  /** Overrides of the whole journey's limits; only with journeyId. */
  readonly maxToolCalls?: number;
  readonly maxMinutes?: number;
  /** Overrides of each turn's own limits; only with journeyId. */
  readonly maxTurnRequests?: number;
  readonly maxTurnToolCalls?: number;
  /** Adapter override; tests inject a fake. Default: the OpenAI adapter. */
  readonly adapter?: ProviderAdapter;
}

export async function executeExploreCommand(options: ExploreOptions): Promise<number> {
  const rootDir = options.rootDir ?? PLATFORM_ROOT;
  const refuse = (title: string, details?: string) => {
    displayError(`Exploration refused: ${title}`, details);
    return EXIT_FAILURE;
  };

  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    const title = err instanceof ConfigValidationError ? 'Invalid project configuration' : 'Cannot load project configuration';
    displayError(title, (err as Error).message);
    return EXIT_FAILURE;
  }
  if (options.journeyId !== undefined) return executeExploreJourney({ ...options, journeyId: options.journeyId }, config, rootDir);
  const actorIds = config.actors.map((a) => a.actorId);
  const actorId = options.actorId ?? (actorIds.length === 1 ? actorIds[0] : undefined);
  if (actorId === undefined && actorIds.length > 1) {
    return refuse(`this project has several actors; choose one with --actor: ${actorIds.join(', ')}`);
  }
  if (actorId !== undefined && !actorIds.includes(actorId)) {
    return refuse(actorIds.length === 0 ? 'this project has no actors' : `unknown actor ${actorId}; choose one with --actor: ${actorIds.join(', ')}`);
  }
  const requirementIds = options.requirementIds ?? [];
  let requirements: Requirement[] = [];
  if (requirementIds.length > 0) {
    let stored;
    try {
      stored = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath).requirements;
    } catch (err) {
      return refuse('cannot read the requirement registry', (err as Error).message);
    }
    const unknown = requirementIds.filter((id) => stored[id]?.status !== 'active');
    if (unknown.length > 0) return refuse('unknown or retired requirement', unknown.join(', '));
    requirements = requirementIds.map((id) => stored[id]);
  }
  const startUrl = options.startUrl ?? config.baseUrl;
  try {
    validateBaseUrl(startUrl, config.allowedDomains);
  } catch (err) {
    return refuse('start URL is not allowed', `${startUrl}: ${(err as Error).message.replace(/^baseUrl: /, '')}`);
  }

  const ai = loadAiSetup(rootDir);
  if (!ai.ok) return refuse(ai.title, ai.details);
  const { secretContext, provider, budget } = ai.setup;
  const { envFile } = secretContext;

  // Actor credential values from the parsed root .env (never process.env); the model only sees placeholders (DEC-041 §7).
  // Only the exploring actor's values can be typed; every actor's secret values are scrubbed (DEC-051 item 2).
  const setup = explorationSetup(config, actorId, envFile.success ? envFile.values : {});
  const mode = config.exploration?.mode ?? 'read-only';
  const signInPages = signInPagesOf(config);

  const b = budget;
  const context: ExplorationContext = {
    explorationId: newExplorationId(),
    projectId: config.projectId,
    ...(setup.actorId && { actor: setup.actorId }),
    startUrl,
    requirementIds,
    providerId: provider.providerId,
    modelId: provider.defaultModelId,
    startedAt: new Date().toISOString(),
    limits: {
      maxAiRequests: b.maxTotalRequests,
      maxToolCalls: MAX_TOOL_CALLS,
      maxDurationMs: MAX_DURATION_MS,
      callTimeoutMs: CALL_TIMEOUT_MS,
      budget: recordedBudget(b),
    },
  };
  // The server's own output (page text, console logs, off-domain pages) is never scrubbed, so it is kept outside
  // the project and none of it is kept: removed in `finally`, or on Ctrl+C or a kill before exiting (DEC-041 §7, A9).
  const mcpOutputDir = mkdtempSync(join(tmpdir(), 'qa-mcp-output-'));
  const removeMcpOutput = () => rmSync(mcpOutputDir, { recursive: true, force: true });
  const onSignal = (signal: NodeJS.Signals) => {
    removeMcpOutput();
    process.exit(128 + constants.signals[signal]);
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  console.log('');
  console.log(`  Exploring ${startUrl} (${config.projectId}, ${mode}, ${provider.providerId} ${provider.defaultModelId})...`);
  let result;
  try {
    const connection = await McpConnection.connect(
      buildPlaywrightMcpLaunch({ allowedDomains: config.allowedDomains, requestHosts: config.exploration?.requestHosts, outputDir: mcpOutputDir, baseEnv: process.env })
    );
    let gateway: ToolGateway;
    try {
      gateway = await ToolGateway.create(connection, {
        allowedDomains: config.allowedDomains,
        maxToolCalls: MAX_TOOL_CALLS,
        callTimeoutMs: CALL_TIMEOUT_MS,
        mode,
        credentials: setup.credentials,
        publicCredentials: setup.publicCredentials,
        scrubOnly: setup.scrubOnly,
        signInPages,
      });
    } catch (err) {
      await connection.close();
      throw err;
    }
    result = await runExploration({
      startUrl,
      providerId: provider.providerId,
      modelId: provider.defaultModelId,
      adapter: options.adapter ?? ai.setup.adapter,
      secretContext,
      budgetConfig: b,
      gateway,
      mcp: connection,
      maxAiRequests: context.limits.maxAiRequests,
      maxDurationMs: MAX_DURATION_MS,
      requirements,
      credentialPlaceholders: setup.placeholders,
      ...(setup.actorId && setup.roleId && { actor: { actorId: setup.actorId, roleId: setup.roleId, publicValues: setup.publicValues } }),
      signInPages,
    });
  } catch (err) {
    displayError('Exploration failed', (err as Error).message);
    return EXIT_FAILURE;
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    removeMcpOutput();
  }

  let saved;
  try {
    saved = saveExplorationRecord(config.projectWorkspace, context, result);
  } catch (err) {
    displayError('Cannot save the observation record', (err as Error).message);
    return EXIT_FAILURE;
  }
  const { record, recordPath } = saved;
  const limits = context.limits.budget;
  console.log('');
  console.log(`  Actor:         ${record.actor ?? 'none'}`);
  console.log(`  Stop reason:   ${record.stopReason}${record.error ? ` (${record.error})` : ''}`);
  console.log(`  Pages visited: ${record.pagesVisited.length}`);
  for (const page of record.pagesVisited) console.log(`    - ${page}`);
  console.log(`  Tool calls:    ${record.usage.toolCalls}/${MAX_TOOL_CALLS} (snapshots: ${record.evidence.length})`);
  console.log(`  AI requests:   ${record.usage.aiRequests}/${context.limits.maxAiRequests}`);
  console.log(`  Tokens:        input ${record.usage.inputTokens}/${limits.maxCumulativeInputTokens}, output ${record.usage.outputTokens}/${limits.maxCumulativeOutputTokens}`);
  console.log(`  Record:        ${recordPath}`);
  console.log('');
  return record.summary ? EXIT_SUCCESS : EXIT_FAILURE;
}
