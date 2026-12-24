/**
 * Safe tool gateway for Playwright MCP (Task P2, DEC-040 §3.4–3.6, §3.9).
 *
 * The only path from the model to the browser. It offers the read-only tool
 * allowlist, checks each call's arguments against the tool's input schema
 * and the project's domain rule before calling the server, re-checks the page
 * URL after every call, limits and times out calls, and turns every outcome
 * into text-only ToolResultMessage content. It never throws for a tool call.
 *
 * Interactive mode (Task Q2, DEC-041 §6–7) adds click, type, select and key
 * tools. Credential placeholders in `browser_type` text are replaced here, and
 * every result is scrubbed of secret credential values before it leaves the gateway.
 * Browser boundary (Task T13, DEC-049): results are filtered, element targets must come from
 * the latest snapshot, and credential placeholders are typed only on a sign-in page.
 */

import type { CallToolResult, Tool } from '@modelcontextprotocol/client';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/client/validators/ajv';
import { validateBaseUrl } from '../projects/loader.js';
import { isSignInPage } from '../projects/sign-in-pages.js';
import { credentialForms } from '../provider-secrets/credential-forms.js';
import { toolResultMessage, type ToolCall, type ToolResultMessage } from '../model-providers/messages.js';
import type { ToolDefinition } from '../model-providers/request.js';
import type { ExplorationMode } from '../projects/index.js';
import type { McpConnection } from './playwright-mcp.js';

/** Read-only tools offered to the model (exact Playwright MCP names, §3.4). */
const ALLOWED_TOOLS = ['browser_navigate', 'browser_snapshot', 'browser_navigate_back', 'browser_wait_for'] as const;

/** Added in interactive mode only (DEC-041 §6). Upload, evaluate, run-code, dialogs and tabs stay blocked. */
const INTERACTIVE_TOOLS = ['browser_click', 'browser_type', 'browser_select_option', 'browser_press_key'] as const;

/** `{{credential:<actorId>.<key>}}` in `browser_type` text (DEC-041 §7). */
const CREDENTIAL_PLACEHOLDER = /\{\{credential:([^.{}]+)\.([^{}]+)\}\}/g;

const REDACTED = '[REDACTED]';

/** Credential values by actor ID and key. */
type CredentialValues = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Arguments refused even though the schema allows them: no file access (Architecture §3.6). */
const FORBIDDEN_ARGUMENTS: Readonly<Record<string, readonly string[]>> = {
  browser_snapshot: ['filename'],
};

/** The tool that produces raw page evidence. */
const SNAPSHOT_TOOL = 'browser_snapshot';

/** Result sections passed on (DEC-049 §1); tabs and dialogs become one fixed line, every other section is removed. */
const KEPT_SECTIONS = new Set(['Result', 'Error', 'Ran Playwright code', 'Page', 'Snapshot']);
const REPLACED_SECTIONS = new Map([['Open tabs', '[other tabs withheld]'], ['Modal state', '[a dialog is open; its text is withheld]']]);

/** Tools whose `target` must be an element reference from the latest snapshot (DEC-049 §2). */
const TARGET_TOOLS = new Set(['browser_click', 'browser_type', 'browser_select_option', SNAPSHOT_TOOL]);

/** An element line's role and reference: after the role, the optional quoted name and other [attributes], never in its text. */
const ELEMENT_REF = /^\s*- ([\w-]+)(?: "(?:[^"\\]|\\.)*")?(?: \[(?!ref=)[^\]]*\])* \[ref=([^\]\s]+)\]/;

/** Why the gateway stopped accepting calls. */
export type GatewayStopReason = 'domain_violation' | 'tool_call_limit';

/** Snapshot text kept for the observation record (P4), filtered as the model sees it. May contain MCP element references (§3.9). */
export interface Evidence {
  readonly id: string;
  readonly toolName: string;
  readonly text: string;
}

export interface GatewayCallOutcome {
  /** The result to append to the conversation; text only. */
  readonly result: ToolResultMessage;
  /** Set for a successful snapshot. */
  readonly evidence?: Evidence;
  /** Set when this call stopped the session. */
  readonly stopReason?: GatewayStopReason;
}

export interface ToolGatewayOptions {
  readonly allowedDomains: readonly string[];
  readonly maxToolCalls: number;
  readonly callTimeoutMs: number;
  /** Default `read-only`. */
  readonly mode?: ExplorationMode;
  /** Secret credential values read from the root .env: substituted, and scrubbed from every result. */
  readonly credentials?: CredentialValues;
  /** Credential values that are not secret (DEC-051 item 2): substituted, never scrubbed. */
  readonly publicCredentials?: CredentialValues;
  /** Other actors' secret values (DEC-051 item 2): scrubbed from every result, never substituted. */
  readonly scrubOnly?: CredentialValues;
  /** Pages where credential placeholders may be typed (DEC-049), from signInPagesOf(). */
  readonly signInPages: readonly string[];
}

/** The part of the P1 connection the gateway uses. */
type McpToolClient = Pick<McpConnection, 'listTools' | 'callTool'>;

type ArgumentCheck = (input: unknown) => { valid: boolean; errorMessage?: string };

/** Page URLs reported in a Playwright MCP result ("- Page URL: …" lines). */
export function pageUrls(text: string): string[] {
  return [...text.matchAll(/^- Page URL: (\S+)/gm)].map((m) => m[1]);
}

/** The domain rule (§3.5a): the project's baseUrl validation, or null when allowed. */
function domainError(url: string, allowedDomains: readonly string[]): string | null {
  try {
    validateBaseUrl(url, [...allowedDomains]);
    return null;
  } catch (err) {
    return (err as Error).message.replace(/^baseUrl: /, ''); // the rule is shared; the field name is not
  }
}

/** Keep the allowed sections and replace each iframe's content with one line (DEC-049 §1). */
function filterResult(text: string): string {
  const out: string[] = [];
  let keep = true;
  let iframe = -1; // indentation of the open "- iframe …:" line
  let withheld = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('### ')) {
      const name = line.slice(4).trim();
      keep = KEPT_SECTIONS.has(name);
      iframe = -1;
      const replaced = keep ? line : REPLACED_SECTIONS.get(name);
      if (replaced) out.push(replaced);
      continue;
    }
    if (!keep) continue;
    const indent = line.length - line.trimStart().length;
    if (iframe >= 0 && (line.trim() === '' || indent > iframe)) {
      if (!withheld && line.trim() !== '') out.push(`${' '.repeat(indent)}[iframe content withheld]`);
      withheld ||= line.trim() !== '';
      continue;
    }
    iframe = /^\s*- iframe\b.*:$/.test(line.trimEnd()) ? indent : -1;
    withheld = false;
    out.push(line);
  }
  return out.join('\n');
}

/** Replace each credential placeholder with its value, or name the first unknown placeholder. */
function fillCredentials(text: string, sources: readonly CredentialValues[]): { text: string } | { unknown: string } {
  const sourceOf = (actorId: string, key: string) => sources.find((s) => Object.hasOwn(s, actorId) && Object.hasOwn(s[actorId], key));
  for (const [placeholder, actorId, key] of text.matchAll(CREDENTIAL_PLACEHOLDER)) {
    if (!sourceOf(actorId, key)) return { unknown: placeholder };
  }
  return { text: text.replace(CREDENTIAL_PLACEHOLDER, (_m, actorId: string, key: string) => sourceOf(actorId, key)![actorId][key]) };
}

export class ToolGateway {
  private callCount = 0;
  private evidenceCount = 0;
  private stopped?: GatewayStopReason;
  /** Element references of the latest snapshot with a page tree, iframes left out (DEC-049 §2). */
  private refs = new Set<string>();
  /** The last page address an MCP result showed; unknown after a failed or cancelled call. */
  private address?: string;
  /** Every form of each secret credential value (raw, escaped, quoted, URL-encoded), longest first. */
  private readonly secrets: readonly string[];

  private constructor(
    private readonly client: McpToolClient,
    private readonly options: ToolGatewayOptions,
    /** Tool definitions offered to the model (§3.6: external schema, unchanged). */
    readonly tools: readonly ToolDefinition[],
    private readonly checks: ReadonlyMap<string, ArgumentCheck>
  ) {
    this.secrets = credentialForms([options.credentials ?? {}, options.scrubOnly ?? {}]
      .flatMap((source) => Object.values(source).flatMap((values) => Object.values(values))));
  }

  /** Replace every form of every secret credential value in `text` with [REDACTED] (DEC-041 §7). */
  private scrub(text: string): string {
    return this.secrets.reduce((out, secret) => out.split(secret).join(REDACTED), text);
  }

  /** List the server's tools and keep the allowlist. Throws if an allowlisted tool is missing. */
  static async create(client: McpToolClient, options: ToolGatewayOptions): Promise<ToolGateway> {
    const listed = await client.listTools();
    const validator = new AjvJsonSchemaValidator();
    const tools: ToolDefinition[] = [];
    const checks = new Map<string, ArgumentCheck>();
    const allowed = options.mode === 'interactive' ? [...ALLOWED_TOOLS, ...INTERACTIVE_TOOLS] : ALLOWED_TOOLS;
    for (const name of allowed) {
      const tool: Tool | undefined = listed.find((t) => t.name === name);
      if (!tool) throw new Error(`Playwright MCP server does not offer the required tool '${name}'`);
      tools.push({
        name,
        description: tool.description ?? '',
        parameters: { kind: 'external_json_schema', source: 'mcp:playwright', jsonSchema: tool.inputSchema },
      });
      checks.set(name, validator.getValidator(tool.inputSchema as Parameters<typeof validator.getValidator>[0]));
    }
    return new ToolGateway(client, options, tools, checks);
  }

  /** Why the gateway stopped, if it has. */
  get stopReason(): GatewayStopReason | undefined {
    return this.stopped;
  }

  /** Run one model tool call. Never throws; failures come back as `Tool error: …` text. */
  async call(toolCall: ToolCall, signal?: AbortSignal): Promise<GatewayCallOutcome> {
    const fail = (message: string, stopReason?: GatewayStopReason): GatewayCallOutcome => ({
      result: toolResultMessage(toolCall.id, toolCall.name, `Tool error: ${this.scrub(message)}`, true),
      ...(stopReason ? { stopReason } : {}),
    });

    if (this.stopped) return fail(`the browser session has stopped (${this.stopped})`);
    const check = this.checks.get(toolCall.name);
    if (!check) return fail(`tool '${toolCall.name}' is not allowed; allowed tools: ${this.tools.map((t) => t.name).join(', ')}`);

    let args: unknown;
    try {
      args = JSON.parse(toolCall.arguments || '{}');
    } catch {
      return fail('arguments are not valid JSON');
    }
    if (typeof args !== 'object' || args === null || Array.isArray(args)) return fail('arguments must be a JSON object');
    const checked = check(args);
    if (!checked.valid) return fail(`invalid arguments: ${checked.errorMessage ?? 'schema validation failed'}`);
    const forbidden = (FORBIDDEN_ARGUMENTS[toolCall.name] ?? []).filter((key) => key in args);
    if (forbidden.length > 0) return fail(`argument '${forbidden[0]}' is not allowed`);
    let record = args as Record<string, unknown>;
    const typesCredential = toolCall.name === 'browser_type' && [...String(record.text).matchAll(CREDENTIAL_PLACEHOLDER)].length > 0;
    if (toolCall.name === 'browser_type') {
      const filled = fillCredentials(String(record.text), [this.options.credentials ?? {}, this.options.publicCredentials ?? {}]);
      if ('unknown' in filled) return fail(`unknown credential placeholder ${filled.unknown}: not this exploration's actor, or no such key, or its value is not set in .env`);
      record = { ...record, text: filled.text };
    }
    if (toolCall.name === 'browser_navigate') {
      const error = domainError(String(record.url), this.options.allowedDomains);
      if (error) return fail(`navigation refused: ${error}`);
    }
    if (TARGET_TOOLS.has(toolCall.name) && (toolCall.name !== SNAPSHOT_TOOL || 'target' in record) && !this.refs.has(String(record.target))) {
      return fail('the target must be an element reference from the latest snapshot (DEC-049); take a snapshot and use a [ref=…] from it');
    }
    if (typesCredential && !(this.address && isSignInPage(this.address, this.options.signInPages, this.options.allowedDomains))) {
      const where = this.address ? `${this.address} is not a sign-in page` : 'the current page address is unknown; take a snapshot first';
      return fail(`credential placeholders are typed only on a sign-in page (DEC-049): ${where}`);
    }

    if (this.callCount >= this.options.maxToolCalls) {
      this.stopped = 'tool_call_limit';
      return fail(`tool call limit (${this.options.maxToolCalls}) reached`, 'tool_call_limit');
    }
    if (signal?.aborted) return fail('cancelled');
    this.callCount++;

    let response: CallToolResult;
    const timeout = AbortSignal.timeout(this.options.callTimeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      response = await new Promise<CallToolResult>((resolve, reject) => {
        combined.addEventListener('abort', () => reject(combined.reason), { once: true });
        this.client.callTool(toolCall.name, record, { signal: combined, timeoutMs: this.options.callTimeoutMs })
          .then(resolve, reject);
      });
    } catch (err) {
      this.address = undefined; // the page may have moved
      if (timeout.aborted) return fail(`timed out after ${this.options.callTimeoutMs} ms`);
      if (signal?.aborted) return fail('cancelled');
      return fail((err as Error).message);
    }

    // Text only (§3.6): non-text items are dropped and replaced by a note.
    const text = this.scrub(response.content
      .map((item) => (item.type === 'text' ? item.text : `[${item.type} content omitted: text-only results]`))
      .join('\n'));

    // Re-check the page the browser is on (§3.5b); off-domain content is withheld.
    for (const url of pageUrls(text)) {
      if (url === 'about:blank') continue;
      const error = domainError(url, this.options.allowedDomains);
      if (error) {
        this.stopped = 'domain_violation';
        return fail(`domain_violation: the browser left the allowed domains (${error}); page content withheld`, 'domain_violation');
      }
    }

    this.address = pageUrls(text).at(-1) ?? this.address;

    // What the model and the evidence see (DEC-049 §1), and the references it may target next (§2).
    const shown = filterResult(text);
    const tree = shown.split('\n').map((line) => ELEMENT_REF.exec(line)).filter((m): m is RegExpExecArray => m !== null);
    if (toolCall.name === SNAPSHOT_TOOL && tree.length > 0) this.refs = new Set(tree.filter((m) => m[1] !== 'iframe').map((m) => m[2]));

    if (response.isError) return fail(shown);
    if (toolCall.name !== SNAPSHOT_TOOL) {
      return { result: toolResultMessage(toolCall.id, toolCall.name, shown) };
    }
    const evidence: Evidence = { id: `ev-${String(++this.evidenceCount).padStart(3, '0')}`, toolName: toolCall.name, text: shown };
    return {
      result: toolResultMessage(toolCall.id, toolCall.name, `Evidence ID: ${evidence.id}\n${shown}`),
      evidence,
    };
  }
}
