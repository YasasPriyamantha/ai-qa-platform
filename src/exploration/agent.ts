/**
 * Resumable exploration agent (Phase 9 task P14, DEC-051 item 1).
 *
 * One AI conversation on one tool gateway. A turn adds a goal to the conversation and runs the request–tool loop (P3)
 * until the model answers with its summary or a limit is close; the last request is then sent without tools and asks
 * only for the summary. The conversation, evidence and tool log stay for the agent's next turn. `runExploration` (P3)
 * is one agent with one turn; a journey (P14) runs one agent per actor. A turn never closes the MCP connection.
 */

import {
  countRunRequest,
  createInitialBudgetState,
  DEFAULT_ESTIMATION_CONFIG,
  DEFAULT_LIFECYCLE_CONFIG,
  estimateInputSize,
  executeRequest,
  isMalformedResponseError,
  toolResultMessage,
  userMessage,
  type BudgetConfig,
  type BudgetState,
  type ConversationMessage,
  type ModelRequest,
  type ModelResponse,
  type ProviderAdapter,
} from '../model-providers/index.js';
import type { ToolCall } from '../model-providers/messages.js';
import type { SecretResolutionContext } from '../provider-secrets/index.js';
import { pageUrls, type Evidence, type GatewayCallOutcome, type GatewayStopReason, type ToolGateway } from '../mcp/tool-gateway.js';
import { checkEvidence, EXPLORATION_SUMMARY_SCHEMA, type CheckedSummary } from './summary.js';

export type ExplorationStopReason =
  | 'completed'
  | 'ai_request_limit'
  | 'time_limit'
  | 'budget_limit'
  /** Journeys only (P14): the turn's tool calls, the turn's AI requests, the journey's tool calls. */
  | 'turn_tool_limit'
  | 'turn_request_limit'
  | 'journey_tool_limit'
  | GatewayStopReason
  | 'ai_error'
  | 'invalid_summary';

/** One tool call as logged in the observation record (P4): no page text. */
export interface ToolCallLogEntry {
  readonly tool: string;
  /** The arguments the model sent, as the gateway checked them; null when they were not a JSON object. */
  readonly arguments: Record<string, unknown> | null;
  readonly durationMs: number;
  /** The call was refused or failed (`Tool error: …`). */
  readonly error: boolean;
  readonly evidenceId?: string;
  /** The page the browser was on after a successful call. */
  readonly pageUrl?: string;
}

export interface ExplorationResult {
  readonly stopReason: ExplorationStopReason;
  /** Set when a valid summary was returned. */
  readonly summary?: CheckedSummary;
  /** Set for `ai_error`, `invalid_summary` and a budget refusal. */
  readonly error?: string;
  readonly evidence: readonly Evidence[];
  readonly toolCalls: number;
  readonly toolLog: readonly ToolCallLogEntry[];
  readonly budgetState: BudgetState;
}

/** What all agents of one run share, passed by reference: budget states are immutable, so agents replace it here. */
export interface SharedExplorationState {
  budgetState: BudgetState;
  toolCalls: number;
  /** The run's time limit; a turn creates none of its own. */
  readonly deadline: AbortSignal;
}

export interface TurnLimits {
  /** The turn's last allowed AI request is its summary request. */
  readonly aiRequests: { readonly max: number; readonly reason: ExplorationStopReason };
  /** Calls past `max` never reach the gateway and get `refusal` as their result. Absent: only the gateway limits calls. */
  readonly toolCalls?: { readonly max: number; readonly reason: ExplorationStopReason; readonly refusal: string };
}

export interface TurnResult extends Pick<ExplorationResult, 'stopReason' | 'summary' | 'error'> {
  /** Every requested tool call, refused ones included. */
  readonly toolCalls: number;
  readonly aiRequests: number;
}

export interface ExplorationAgentOptions {
  readonly providerId: string;
  readonly modelId: string;
  /** Used for every request; agents may share one. */
  readonly adapter: ProviderAdapter;
  readonly secretContext: SecretResolutionContext;
  readonly budgetConfig: BudgetConfig;
  readonly gateway: Pick<ToolGateway, 'tools' | 'call'>;
  readonly instructions: string;
  readonly state: SharedExplorationState;
}

const SUMMARY_NOW = 'An exploration limit has been reached. Do not call any tools. Answer now with the summary of what you have observed.';

/** Replace every snapshot result except the latest with a note pointing to its evidence ID. */
function compactSnapshots(
  messages: readonly ConversationMessage[],
  evidenceByCall: ReadonlyMap<string, string>
): ConversationMessage[] {
  const latest = [...messages].reverse().find((m) => m.role === 'tool' && evidenceByCall.has(m.toolCallId));
  return messages.map((m) => {
    if (m.role !== 'tool' || m === latest) return m;
    const id = evidenceByCall.get(m.toolCallId);
    if (id === undefined) return m;
    return toolResultMessage(m.toolCallId, m.toolName, `Evidence ID: ${id}\n[Older snapshot omitted; it is kept as evidence ${id}. Take a new snapshot to see the page again.]`);
  });
}

function parseArguments(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text || '{}');
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export class ExplorationAgent {
  private readonly messages: ConversationMessage[] = [];
  private readonly evidence: Evidence[] = [];
  private readonly evidenceByCall = new Map<string, string>();
  private readonly toolLog: ToolCallLogEntry[] = [];
  private toolCalls = 0;
  /** This agent's own usage; the run's budget is checked against the shared state. */
  private budgetState: BudgetState;
  private lastTurn?: TurnResult;

  constructor(private readonly options: ExplorationAgentOptions) {
    this.budgetState = createInitialBudgetState(options.budgetConfig.window);
  }

  /** Everything the agent did, with the stop reason and summary of its last finished turn; undefined before one finished. */
  get result(): ExplorationResult | undefined {
    if (!this.lastTurn) return undefined;
    const { stopReason, summary, error } = this.lastTurn;
    return {
      stopReason, ...(summary && { summary }), ...(error !== undefined && { error }),
      evidence: this.evidence, toolCalls: this.toolCalls, toolLog: this.toolLog, budgetState: this.budgetState,
    };
  }

  /** Give the agent a goal and run it until it answers with a summary or a limit is reached. */
  async turn(goalMessage: string, limits: TurnLimits): Promise<TurnResult> {
    const { budgetConfig, state } = this.options;
    const maxOutputTokens = budgetConfig.maxOutputTokensPerRequest;
    const before = { toolCalls: this.toolCalls, aiRequests: this.budgetState.requestCount };
    const aiRequests = () => this.budgetState.requestCount - before.aiRequests;
    let limit: ExplorationStopReason | undefined;
    this.messages.push(userMessage(goalMessage));

    const end = (stopReason: ExplorationStopReason, extra: { summary?: CheckedSummary; error?: string } = {}): TurnResult =>
      (this.lastTurn = { stopReason, ...extra, toolCalls: this.toolCalls - before.toolCalls, aiRequests: aiRequests() });

    /** The limit this next request would reach, if any: it must then be the summary request. */
    const closeLimit = (next: ModelRequest): ExplorationStopReason | undefined => {
      if (aiRequests() + 1 >= limits.aiRequests.max) return limits.aiRequests.reason;
      if (state.deadline.aborted) return 'time_limit';
      const input = estimateInputSize(next, DEFAULT_ESTIMATION_CONFIG).estimatedTokens ?? 0;
      // After this request, another one of at least the same size must still fit.
      if (state.budgetState.cumulativeOutputTokens + 2 * maxOutputTokens > budgetConfig.maxCumulativeOutputTokens ||
          state.budgetState.cumulativeInputTokens + 2 * input > budgetConfig.maxCumulativeInputTokens) return 'budget_limit';
      return undefined;
    };

    for (;;) {
      limit ??= closeLimit(this.request(false));
      if (limit !== undefined) this.messages.push(userMessage(SUMMARY_NOW));
      const outcome = await executeRequest(this.request(limit !== undefined), {
        secretContext: this.options.secretContext,
        adapter: this.options.adapter,
        budgetConfig,
        budgetState: state.budgetState,
        // One attempt per request, so the per-run counter counts every request sent.
        config: { ...DEFAULT_LIFECYCLE_CONFIG, maxAttempts: 1 },
      });
      state.budgetState = countRunRequest(state.budgetState, outcome, maxOutputTokens);
      this.budgetState = countRunRequest(this.budgetState, outcome, maxOutputTokens);

      if (!outcome.result.success) {
        const { error } = outcome.result;
        const message = `${error.code}: ${error.message}`;
        if (isMalformedResponseError(error) && error.code === 'STRUCTURED_OUTPUT_INVALID') {
          return end('invalid_summary', { error: `${message}: ${(error.validationErrors ?? []).join('; ')}` });
        }
        return end(outcome.finalAttemptNumber === 0 && error.code === 'QUOTA_EXCEEDED' ? 'budget_limit' : 'ai_error', { error: message });
      }
      const { response } = outcome.result;
      if (limit !== undefined || !response.hasToolCalls) {
        const stopReason = limit ?? 'completed';
        const checked = this.checkSummary(response);
        if (!response.hasToolCalls) this.messages.push(response.message); // tool calls without results would break the conversation
        return 'summary' in checked ? end(stopReason, checked)
          : end('invalid_summary', { error: `The exploration summary is invalid (${checked.why}); stopped after ${stopReason}.` });
      }

      this.messages.push(response.message);
      for (const call of response.toolCalls) {
        this.toolCalls++;
        state.toolCalls++;
        const over = limits.toolCalls && this.toolCalls - before.toolCalls > limits.toolCalls.max ? limits.toolCalls : undefined;
        const stopReason = await this.runTool(call, over?.refusal);
        limit ??= over?.reason ?? stopReason;
      }
    }
  }

  private request(final: boolean): ModelRequest {
    const { providerId, modelId, instructions, gateway, budgetConfig } = this.options;
    return {
      providerId,
      modelId,
      instructions,
      messages: compactSnapshots(this.messages, this.evidenceByCall),
      ...(final ? {} : { tools: gateway.tools }),
      structuredOutput: { schema: EXPLORATION_SUMMARY_SCHEMA },
      options: { maxTokens: budgetConfig.maxOutputTokensPerRequest },
    };
  }

  /** The validated summary of a final answer, or why it is none. */
  private checkSummary(response: ModelResponse): { summary: CheckedSummary } | { why: string } {
    if (response.hasToolCalls) return { why: 'the model requested tools instead of answering' };
    if (response.structuredOutput === undefined) return { why: `no structured output, finish reason ${response.finishReason}` };
    const validation = EXPLORATION_SUMMARY_SCHEMA.validate(response.structuredOutput);
    if (!validation.success || !validation.data) {
      return { why: (validation.errors ?? []).map((e) => `${e.path.join('.') || '(root)'}: ${e.message}`).join('; ') };
    }
    return { summary: checkEvidence(validation.data, this.evidence) };
  }

  /** Run one call through the gateway, or answer it with `refusal`; log it and keep its evidence. Returns why the gateway stopped, if it did. */
  private async runTool(call: ToolCall, refusal: string | undefined): Promise<GatewayStopReason | undefined> {
    const started = Date.now();
    const outcome: GatewayCallOutcome = refusal === undefined
      ? await this.options.gateway.call(call, this.options.state.deadline)
      : { result: toolResultMessage(call.id, call.name, `Tool error: ${refusal}`, true) };
    this.messages.push(outcome.result);
    const error = outcome.result.isError === true;
    const { content } = outcome.result;
    const pageUrl = error || typeof content !== 'string' ? undefined : pageUrls(content).at(-1);
    this.toolLog.push({
      tool: call.name,
      arguments: parseArguments(call.arguments),
      durationMs: Date.now() - started,
      error,
      ...(outcome.evidence ? { evidenceId: outcome.evidence.id } : {}),
      ...(pageUrl ? { pageUrl } : {}),
    });
    if (outcome.evidence) {
      this.evidence.push(outcome.evidence);
      this.evidenceByCall.set(call.id, outcome.evidence.id);
    }
    return outcome.stopReason;
  }
}
