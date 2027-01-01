/**
 * Journey runner (Phase 9 task P14, DEC-051 items 1, 2, 7 and 10): one AI agent per actor, taking turns in journey order.
 *
 * Each agent has its own conversation, browser (MCP connection), gateway and temporary output folder, opened at its
 * actor's first turn and kept until the journey ends. The runner sets the order and the limits, saves one record per
 * agent and cleans up; it calls no browser tool itself. The journey stops at the first turn that does not complete.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExplorationSetup } from '../cli/exploration-setup.js';
import { buildPlaywrightMcpLaunch, McpConnection } from '../mcp/playwright-mcp.js';
import { ToolGateway } from '../mcp/tool-gateway.js';
import { createInitialBudgetState } from '../model-providers/index.js';
import type { ResolvedPhase2Config } from '../projects/index.js';
import { signInPagesOf } from '../projects/sign-in-pages.js';
import { credentialForms } from '../provider-secrets/credential-forms.js';
import type { JourneyRecord, Requirement } from '../requirements/index.js';
import { ExplorationAgent, type ExplorationAgentOptions, type SharedExplorationState, type TurnLimits, type TurnResult } from './agent.js';
import { citedIdsOf, goalMessage, JOURNEY_INSTRUCTIONS, journeyTurns, scrubGoal, type JourneyTurn } from './journey-goals.js';
import { newExplorationId, recordedBudget, saveExplorationRecord, type JourneyContext, type ObservationRecord } from './record.js';

/** Default limits (D14b). AI requests and tokens of the whole journey are limited by config/ai-budget.json. */
export const JOURNEY_LIMITS = {
  turnToolCalls: { least: 30, perStep: 6 },
  turnAiRequests: { least: 15, perStep: 5 },
  /** Whole journey; `explore --journey` can override these two and each turn's own limits. */
  toolCalls: 200,
  minutes: 30,
  callTimeoutMs: 30_000,
} as const;

/** A turn's own limits, before the cap by what is left of the journey. */
export function defaultTurnLimits(steps: number): { toolCalls: number; aiRequests: number } {
  const of = ({ least, perStep }: { least: number; perStep: number }) => Math.max(least, perStep * steps);
  return { toolCalls: of(JOURNEY_LIMITS.turnToolCalls), aiRequests: of(JOURNEY_LIMITS.turnAiRequests) };
}

export interface JourneyExplorationOptions extends Pick<ExplorationAgentOptions, 'providerId' | 'modelId' | 'adapter' | 'secretContext' | 'budgetConfig'> {
  readonly config: Pick<ResolvedPhase2Config, 'projectId' | 'projectWorkspace' | 'baseUrl' | 'allowedDomains' | 'exploration' | 'signInPages'>;
  /** Without problems, every step with an actor of the project (the command checks it). */
  readonly journey: JourneyRecord;
  /** The registry's requirements by ID, for the text of those the steps cite. */
  readonly requirements: Readonly<Record<string, Requirement>>;
  /** What each actor's agent may type and is told, and what is scrubbed (P13). */
  readonly setupOf: (actorId: string) => ExplorationSetup;
  readonly maxToolCalls: number;
  readonly maxDurationMs: number;
  /** For every turn, instead of its own limits from defaultTurnLimits(). */
  readonly turnAiRequests?: number;
  readonly turnToolCalls?: number;
  /** Called after each finished turn, for progress. */
  readonly onTurn: (finished: FinishedTurn) => void;
}

export interface FinishedTurn {
  readonly turn: JourneyTurn;
  readonly limits: { readonly toolCalls: number; readonly aiRequests: number };
  readonly result: TurnResult;
}

export interface JourneyRunResult {
  readonly runId: string;
  /** In order; the turns after them did not run, or the first of those threw `error`. */
  readonly finished: readonly FinishedTurn[];
  readonly records: ReadonlyArray<{ readonly recordPath: string; readonly record: ObservationRecord }>;
  /** What all agents used together. */
  readonly state: SharedExplorationState;
  /** An error thrown while opening a browser or inside a turn. */
  readonly error?: string;
  /** Browsers that could not be closed and folders that could not be removed. */
  readonly cleanupProblems: readonly string[];
}

interface Browser { readonly dir: string; connection?: Promise<McpConnection> }

/** Close every connection, one still starting included, then remove every folder: on Windows a running server holds its folder. */
async function closeBrowsers(browsers: readonly Browser[]): Promise<string[]> {
  const problems: string[] = [];
  const failed = (err: unknown) => void problems.push((err as Error).message);
  await Promise.all(browsers.map(({ connection }) => connection?.then((c) => c.close().catch(failed), () => undefined)));
  for (const { dir } of browsers) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (err) {
      failed(err);
    }
  }
  return problems;
}

/** The turn's limits, capped by what is left of the journey; a cap that applies is the reason the turn stops with. */
function cappedLimits(steps: number, state: SharedExplorationState, { maxToolCalls, budgetConfig: budget, turnToolCalls, turnAiRequests }: JourneyExplorationOptions): TurnLimits & Required<Pick<TurnLimits, 'toolCalls'>> {
  const defaults = defaultTurnLimits(steps);
  const own = { toolCalls: turnToolCalls ?? defaults.toolCalls, aiRequests: turnAiRequests ?? defaults.aiRequests };
  const toolsLeft = Math.max(0, maxToolCalls - state.toolCalls);
  const requestsLeft = budget.maxTotalRequests - state.budgetState.requestCount;
  return {
    toolCalls: toolsLeft <= own.toolCalls
      ? { max: toolsLeft, reason: 'journey_tool_limit', refusal: `journey tool call limit (${maxToolCalls}) reached` }
      : { max: own.toolCalls, reason: 'turn_tool_limit', refusal: `turn tool call limit (${own.toolCalls}) reached` },
    aiRequests: requestsLeft <= own.aiRequests ? { max: requestsLeft, reason: 'budget_limit' } : { max: own.aiRequests, reason: 'turn_request_limit' },
  };
}

/** @throws Error when a record cannot be written; the browsers are cleaned up first */
export async function runJourneyExploration(options: JourneyExplorationOptions): Promise<JourneyRunResult> {
  const { config, journey, budgetConfig, providerId, modelId, adapter, secretContext, maxToolCalls, maxDurationMs } = options;
  const { allowedDomains, baseUrl: startUrl } = config;
  const signInPages = signInPagesOf(config);
  const runId = newExplorationId(new Date(), 'jrn');
  const state: SharedExplorationState = { budgetState: createInitialBudgetState(budgetConfig.window), toolCalls: 0, deadline: AbortSignal.timeout(maxDurationMs) };
  const finished: FinishedTurn[] = [];
  const browsers: Browser[] = [];

  /** Open the actor's browser and start its agent. The browser is known to the cleanup before anything can fail. */
  const openAgent = async (actorId: string) => {
    const setup = options.setupOf(actorId);
    const startedAt = new Date().toISOString();
    const browser: Browser = { dir: mkdtempSync(join(tmpdir(), 'qa-mcp-output-')) };
    browsers.push(browser);
    browser.connection = McpConnection.connect(buildPlaywrightMcpLaunch({ allowedDomains, requestHosts: config.exploration?.requestHosts, outputDir: browser.dir, baseEnv: process.env }));
    const gateway = await ToolGateway.create(await browser.connection, {
      allowedDomains, signInPages, maxToolCalls, callTimeoutMs: JOURNEY_LIMITS.callTimeoutMs, mode: 'interactive',
      credentials: setup.credentials, publicCredentials: setup.publicCredentials, scrubOnly: setup.scrubOnly,
    });
    const requirementIds = citedIdsOf(journey.steps.filter((s) => s.actorId === actorId));
    return {
      agent: new ExplorationAgent({ providerId, modelId, adapter, secretContext, budgetConfig, gateway, instructions: JOURNEY_INSTRUCTIONS, state }),
      actorId, setup, startedAt, requirementIds,
      secretForms: credentialForms([setup.credentials, setup.scrubOnly].flatMap((source) => Object.values(source).flatMap((values) => Object.values(values)))),
      introduction: {
        startUrl, signInPages, placeholders: setup.placeholders, requirements: requirementIds.map((id) => options.requirements[id]),
        actor: { actorId, roleId: setup.roleId ?? '', publicValues: setup.publicValues },
      },
    };
  };
  const agents = new Map<string, Awaited<ReturnType<typeof openAgent>>>();

  const saveRecords = () => [...agents.values()].flatMap(({ agent, actorId, startedAt, requirementIds }) => {
    if (!agent.result) return [];
    const own = finished.filter((f) => f.turn.actorId === actorId);
    const context: JourneyContext = {
      runId, key: journey.journeyKey, journeyId: journey.journeyId, contentVersion: journey.contentVersion,
      turns: own.map(({ turn, result }) => ({ turn: turn.turn, steps: turn.steps.map((s) => s.number), stopReason: result.stopReason })),
    };
    return [saveExplorationRecord(config.projectWorkspace, {
      explorationId: newExplorationId(), projectId: config.projectId, actor: actorId, startUrl, requirementIds, providerId, modelId, startedAt, journey: context,
      limits: {
        maxAiRequests: Math.max(...own.map((f) => f.limits.aiRequests)), maxToolCalls, maxDurationMs,
        callTimeoutMs: JOURNEY_LIMITS.callTimeoutMs, budget: recordedBudget(budgetConfig),
      },
    }, agent.result)];
  });

  let cleaning: Promise<string[]> | undefined;
  const cleanUp = () => (cleaning ??= closeBrowsers(browsers));
  const onSignal = (signal: NodeJS.Signals) => void cleanUp().finally(() => process.exit(128 + constants.signals[signal]));
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  let records: JourneyRunResult['records'] = [];
  let cleanupProblems: string[] = [];
  let error: string | undefined;
  try {
    try {
      for (const turn of journeyTurns(journey.steps)) {
        if (cleaning) break; // interrupted: open no further browser
        const known = agents.get(turn.actorId);
        const entry = known ?? await openAgent(turn.actorId);
        agents.set(turn.actorId, entry);
        const limits = cappedLimits(turn.steps.length, state, options);
        const goal = scrubGoal(goalMessage(journey, turn, known ? undefined : entry.introduction), entry.secretForms, entry.setup.placeholders);
        const result = await entry.agent.turn(goal, limits);
        finished.push({ turn, result, limits: { toolCalls: limits.toolCalls.max, aiRequests: limits.aiRequests.max } });
        options.onTurn(finished.at(-1)!);
        if (result.stopReason !== 'completed') break;
      }
    } catch (err) {
      error = (err as Error).message;
    }
    records = saveRecords();
  } finally {
    cleanupProblems = await cleanUp();
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
  return { runId, finished, records, state, cleanupProblems, ...(error !== undefined && { error }) };
}
