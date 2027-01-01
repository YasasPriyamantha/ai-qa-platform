/**
 * CLI argument parsing
 *
 * Parses command-line arguments for the QA platform CLI.
 * Keeps parsing logic separate from command execution.
 */

/**
 * Supported CLI commands.
 */
export type Command = 'run' | 'ai-check' | 'mcp-check' | 'explore' | 'requirements' | 'plan' | 'generate' | 'validate' | 'approve' | 'reject' | 'release' | 'help';

/**
 * Parsed CLI arguments.
 */
export interface ParsedArgs {
  /** The command to execute */
  command: Command;

  /** Options for the run command */
  runOptions?: {
    /** Path to the project configuration file */
    configPath: string;
    /** run --release: the release to record the run in (absent without --release) */
    releaseId?: string;
    /** run --ci-run-url: the CI run's address; the run command refuses it without --release (DEC-050) */
    ciRunUrl?: string;
  };

  /** Options for the ai-check command */
  aiCheckOptions?: {
    /** Send one live request */
    live: boolean;
  };

  /** Options for the mcp-check command */
  mcpCheckOptions?: {
    /** Path to the project configuration file */
    configPath: string;
  };

  /** Options for the explore command */
  exploreOptions?: {
    /** Path to the project configuration file */
    configPath: string;
    /** Start page instead of the project's baseUrl */
    startUrl?: string;
    /** The actor who explores */
    actorId?: string;
    /** Requirements whose pages the exploration should reach */
    requirementIds?: string[];
    /** The journey to explore, one agent per actor (P14); excludes the three options above */
    journeyId?: string;
    /** Limits of the whole journey; only with journeyId */
    maxToolCalls?: number;
    maxMinutes?: number;
    /** Limits of each turn; only with journeyId */
    maxTurnRequests?: number;
    maxTurnToolCalls?: number;
  };

  /** Options for the requirements command */
  requirementsOptions?:
    | {
      action: 'import' | 'list';
      configPath: string;
      /** documentId to import (import only) */
      documentId?: string;
    }
    | { action: 'propose'; configPath: string; documentId: string }
    | { action: 'review'; configPath: string; proposalId: string; accept: string[]; reject: string[]; reviewer: string };

  /** Options for the plan command */
  planOptions?: {
    configPath: string;
    /** Absent with a journey, whose cited requirements are planned. */
    requirementIds?: string[];
    journeyId?: string;
    pathIds?: string[];
    explorationIds: string[];
  };

  /** Options for the generate command */
  generateOptions?: {
    configPath: string;
    planId: string;
    replace: boolean;
  };

  /** Options for the validate command */
  validateOptions?: {
    configPath: string;
    planId: string;
    scenarioIds?: string[];
  };

  /** Options for the approve and reject commands (reason: reject only) */
  decisionOptions?: {
    configPath: string;
    scenarioIds: string[];
    reviewer: string;
    reason?: string;
  };

  /** Options for release create, review, report and import-run */
  releaseOptions?:
    | { action: 'create' | 'report'; configPath: string; releaseId: string }
    | { action: 'import-run'; configPath: string; releaseId: string; file: string }
    | { action: 'review'; configPath: string; releaseId: string; reviewer: string; reason: string; decision: 'confirm' | 'keep' | 'retire'; ids: string[] };

  /** Parse errors encountered */
  errors: string[];
}

/**
 * Parse CLI arguments.
 *
 * Expected usage:
 *   npm run qa -- run --config <project-config-path>
 *   npm run qa -- ai-check [--live]
 *   npm run qa -- mcp-check --config <project-config-path>
 *   npm run qa -- explore --config <project-config-path> [--actor <actorId>] [--start <url>] [--requirement <ID>[,…]]
 *   npm run qa -- explore --config <project-config-path> --journey <journeyId> [--max-tool-calls <n>] [--max-minutes <n>] [--max-turn-requests <n>] [--max-turn-tool-calls <n>]
 *   npm run qa -- requirements import --config <project-config-path> --document <documentId>
 *   npm run qa -- requirements list --config <project-config-path>
 *   npm run qa -- requirements propose --config <project-config-path> --document <documentId>
 *   npm run qa -- requirements review --config <project-config-path> --proposal <id> --reviewer <name> [--accept <IDs>] [--reject <IDs>]
 *   npm run qa -- help
 *
 * @param args - Command line arguments (typically process.argv.slice(2))
 * @returns Parsed arguments with any validation errors
 */
export function parseArgs(args: string[]): ParsedArgs {
  // No arguments provided
  if (args.length === 0) {
    return {
      command: 'help',
      errors: ['No command specified'],
    };
  }

  const command = args[0];

  // Help command
  if (command === 'help' || command === '--help' || command === '-h') {
    return {
      command: 'help',
      errors: [],
    };
  }

  // Run command: --config, plus optional --release <id> that records the run in that release (DEC-043 §3.5)
  // and --ci-run-url <url> (DEC-050; the run command refuses it without --release or when it is not a valid address)
  if (command === 'run') {
    const rest = args.slice(1);
    const values: Record<string, string | undefined> = {};
    for (const flag of ['--release', '--ci-run-url']) {
      const at = rest.indexOf(flag);
      if (at === -1) continue;
      values[flag] = rest[at + 1];
      rest.splice(at, 2);
      if (!values[flag] || values[flag]!.startsWith('-')) return { command, errors: [flag === '--release' ? '--release requires a release ID' : '--ci-run-url requires a URL'] };
    }
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return parsed;
    const releaseId = values['--release'];
    const ciRunUrl = values['--ci-run-url'];
    return { command, runOptions: { ...parsed.runOptions, ...(releaseId ? { releaseId } : {}), ...(ciRunUrl ? { ciRunUrl } : {}) }, errors: [] };
  }

  // ai-check command
  if (command === 'ai-check') {
    return parseAiCheckArgs(args.slice(1));
  }

  // mcp-check command: same --config option as run
  if (command === 'mcp-check') {
    const parsed = parseRunArgs(args.slice(1));
    return { command: 'mcp-check', mcpCheckOptions: parsed.runOptions, errors: parsed.errors };
  }

  // explore command: --config as for run, plus optional --start <url>, --actor <actorId> and --requirement <ID>[,…];
  // or --journey <journeyId> with optional --max-tool-calls <n> and --max-minutes <n>
  if (command === 'explore') {
    const rest = args.slice(1);
    const reqAt = rest.indexOf('--requirement');
    let requirementIds: string[] | undefined;
    if (reqAt !== -1) {
      const value = rest[reqAt + 1];
      rest.splice(reqAt, 2);
      requirementIds = parseIdList(value);
      if (!value || value.startsWith('-') || requirementIds.length === 0) {
        return { command: 'explore', errors: ['--requirement requires one or more requirement IDs (REQ-001[,REQ-002])'] };
      }
    }
    const startAt = rest.indexOf('--start');
    let startUrl: string | undefined;
    if (startAt !== -1) {
      startUrl = rest[startAt + 1];
      rest.splice(startAt, 2);
      if (!startUrl || startUrl.startsWith('-')) {
        return { command: 'explore', errors: ['--start requires a URL argument'] };
      }
    }
    const actorAt = rest.indexOf('--actor');
    let actorId: string | undefined;
    if (actorAt !== -1) {
      actorId = rest[actorAt + 1];
      rest.splice(actorAt, 2);
      if (!actorId || actorId.startsWith('-')) {
        return { command: 'explore', errors: ['--actor requires an actor ID'] };
      }
    }
    const journeyAt = rest.indexOf('--journey');
    let journeyId: string | undefined;
    if (journeyAt !== -1) {
      journeyId = rest[journeyAt + 1];
      rest.splice(journeyAt, 2);
      if (!journeyId || journeyId.startsWith('-')) return { command: 'explore', errors: ['--journey requires a journey ID (J01 or <documentId>#J01)'] };
      const others = [requirementIds && '--requirement', startUrl && '--start', actorId && '--actor'].filter(Boolean);
      if (others.length > 0) return { command: 'explore', errors: [`--journey cannot be combined with ${others.join(', ')}`] };
    }
    const limits: { maxToolCalls?: number; maxMinutes?: number; maxTurnRequests?: number; maxTurnToolCalls?: number } = {};
    for (const [flag, key, max] of [
      ['--max-tool-calls', 'maxToolCalls', 500], ['--max-minutes', 'maxMinutes', 120],
      ['--max-turn-requests', 'maxTurnRequests', 60], ['--max-turn-tool-calls', 'maxTurnToolCalls', 200],
    ] as const) {
      const at = rest.indexOf(flag);
      if (at === -1) continue;
      const [, value] = rest.splice(at, 2);
      if (!journeyId) return { command: 'explore', errors: [`${flag} is only valid with --journey`] };
      const n = /^\d+$/.test(value ?? '') ? Number(value) : 0;
      if (n < 1 || n > max) return { command: 'explore', errors: [`${flag} requires a whole number from 1 to ${max}`] };
      limits[key] = n;
    }
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command: 'explore', errors: parsed.errors };
    return {
      command: 'explore',
      exploreOptions: { ...parsed.runOptions, ...(startUrl ? { startUrl } : {}), ...(actorId ? { actorId } : {}), ...(requirementIds ? { requirementIds } : {}), ...(journeyId ? { journeyId } : {}), ...limits },
      errors: [],
    };
  }

  // requirements import|list|propose|review: --config as for run; import and propose also need --document <documentId>
  if (command === 'requirements') {
    const action = args[1];
    if (action !== 'import' && action !== 'list' && action !== 'propose' && action !== 'review') {
      return { command: 'requirements', errors: ['requirements needs an action: import, list, propose or review'] };
    }
    const rest = args.slice(2);
    if (action === 'review') {
      const values: Record<string, string | undefined> = {};
      for (const flag of ['--proposal', '--accept', '--reject', '--reviewer']) {
        const at = rest.indexOf(flag);
        if (at === -1) continue;
        const value = rest[at + 1];
        rest.splice(at, 2);
        if (!value || value.startsWith('-')) return { command: 'requirements', errors: [`${flag} requires a value`] };
        values[flag] = value;
      }
      const accept = parseIdList(values['--accept']);
      const reject = parseIdList(values['--reject']);
      const proposalId = values['--proposal'];
      const reviewer = values['--reviewer'];
      if (!proposalId) return { command: 'requirements', errors: ['Missing required option: --proposal <id>'] };
      if (!reviewer) return { command: 'requirements', errors: ['--reviewer requires a value'] };
      if (accept.length + reject.length === 0) return { command: 'requirements', errors: ['requirements review needs --accept or --reject IDs'] };
      const both = accept.filter((id) => reject.includes(id));
      if (both.length > 0) return { command: 'requirements', errors: [`Cannot both accept and reject: ${both.join(', ')}`] };
      const parsed = parseRunArgs(rest);
      if (!parsed.runOptions) return { command: 'requirements', errors: parsed.errors };
      return {
        command: 'requirements',
        requirementsOptions: { action, configPath: parsed.runOptions.configPath, proposalId, accept, reject, reviewer },
        errors: [],
      };
    }
    let documentId: string | undefined;
    const docAt = rest.indexOf('--document');
    if (docAt !== -1) {
      documentId = rest[docAt + 1];
      rest.splice(docAt, 2);
      if (!documentId || documentId.startsWith('-')) {
        return { command: 'requirements', errors: ['--document requires a documentId argument'] };
      }
    }
    if (action !== 'list' && !documentId) {
      return { command: 'requirements', errors: ['Missing required option: --document <documentId>'] };
    }
    if (action === 'list' && documentId) {
      return { command: 'requirements', errors: ['--document is only valid for requirements import and propose'] };
    }
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command: 'requirements', errors: parsed.errors };
    if (action === 'propose') {
      return { command: 'requirements', requirementsOptions: { action, configPath: parsed.runOptions.configPath, documentId: documentId! }, errors: [] };
    }
    return {
      command: 'requirements',
      requirementsOptions: { action, configPath: parsed.runOptions.configPath, ...(documentId ? { documentId } : {}) },
      errors: [],
    };
  }

  // plan: --config as for run, plus required --observations <exploration-id>[,…] and either --requirements <ID>[,…]
  // or --journey <journeyId> with optional --paths <path-ID>[,…]
  if (command === 'plan') {
    const rest = args.slice(1);
    const journeyAt = rest.indexOf('--journey');
    const [, journeyId] = journeyAt === -1 ? [] : rest.splice(journeyAt, 2);
    if (journeyAt !== -1) {
      if (!journeyId || journeyId.startsWith('-')) return { command: 'plan', errors: ['--journey requires a journey ID (J01 or <documentId>#J01)'] };
      if (rest.includes('--requirements')) return { command: 'plan', errors: ['--journey cannot be combined with --requirements'] };
    } else if (rest.includes('--paths')) return { command: 'plan', errors: ['--paths is only valid with --journey'] };
    const lists: Record<string, string[]> = {};
    for (const flag of [journeyId ? '--paths' : '--requirements', '--observations']) {
      if (flag === '--paths' && !rest.includes(flag)) continue;
      const at = rest.indexOf(flag);
      const value = at === -1 ? undefined : rest[at + 1];
      if (at !== -1) rest.splice(at, 2);
      const ids = parseIdList(value);
      if (!value || value.startsWith('-') || ids.length === 0) {
        return { command: 'plan', errors: [`${flag} requires one or more comma-separated IDs`] };
      }
      lists[flag] = ids;
    }
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command: 'plan', errors: parsed.errors };
    return {
      command: 'plan',
      planOptions: { configPath: parsed.runOptions.configPath, ...(journeyId ? { journeyId } : { requirementIds: lists['--requirements'] }), ...(lists['--paths'] ? { pathIds: lists['--paths'] } : {}), explorationIds: lists['--observations'] },
      errors: [],
    };
  }

  // generate: --config as for run, plus required --plan <plan-id> and optional --replace
  if (command === 'generate') {
    const rest = args.slice(1);
    const replaceAt = rest.indexOf('--replace');
    if (replaceAt !== -1) rest.splice(replaceAt, 1);
    const planAt = rest.indexOf('--plan');
    const planId = planAt === -1 ? undefined : rest[planAt + 1];
    if (planAt !== -1) rest.splice(planAt, 2);
    if (!planId || planId.startsWith('-')) return { command: 'generate', errors: ['--plan requires a plan ID'] };
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command: 'generate', errors: parsed.errors };
    return { command: 'generate', generateOptions: { configPath: parsed.runOptions.configPath, planId, replace: replaceAt !== -1 }, errors: [] };
  }

  // validate: --config as for run, plus required --plan <plan-id> and optional --scenario <SCN-…>[,…]
  if (command === 'validate') {
    const rest = args.slice(1);
    const values: Record<string, string | undefined> = {};
    for (const flag of ['--plan', '--scenario']) {
      const at = rest.indexOf(flag);
      if (at === -1) continue;
      values[flag] = rest[at + 1];
      rest.splice(at, 2);
      if (!values[flag] || values[flag]!.startsWith('-')) return { command: 'validate', errors: [`${flag} requires a value`] };
    }
    if (!values['--plan']) return { command: 'validate', errors: ['--plan requires a plan ID'] };
    const scenarioIds = values['--scenario'] === undefined ? undefined : parseIdList(values['--scenario']);
    if (scenarioIds && scenarioIds.length === 0) return { command: 'validate', errors: ['--scenario requires one or more scenario IDs'] };
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command: 'validate', errors: parsed.errors };
    return { command: 'validate', validateOptions: { configPath: parsed.runOptions.configPath, planId: values['--plan'], ...(scenarioIds ? { scenarioIds } : {}) }, errors: [] };
  }

  // approve | reject: --config as for run, plus required --scenario <SCN-…>[,…] and --reviewer <name>; reject also --reason <text>
  if (command === 'approve' || command === 'reject') {
    const rest = args.slice(1);
    const values: Record<string, string | undefined> = {};
    for (const flag of ['--scenario', '--reviewer', ...(command === 'reject' ? ['--reason'] : [])]) {
      const at = rest.indexOf(flag);
      if (at !== -1) {
        values[flag] = rest[at + 1];
        rest.splice(at, 2);
      }
      if (!values[flag] || values[flag]!.startsWith('-')) return { command, errors: [`${flag} requires a value`] };
    }
    const scenarioIds = parseIdList(values['--scenario']);
    if (scenarioIds.length === 0) return { command, errors: ['--scenario requires one or more scenario IDs'] };
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command, errors: parsed.errors };
    return {
      command,
      decisionOptions: { configPath: parsed.runOptions.configPath, scenarioIds, reviewer: values['--reviewer']!, ...(values['--reason'] ? { reason: values['--reason'] } : {}) },
      errors: [],
    };
  }

  // release create | review | report | import-run: --config as for run, plus required --release <id> (validated by the command).
  // review also takes --reviewer, --reason and exactly one of --requirement <IDs> --confirm, --scenario <IDs> --keep|--retire.
  // import-run also takes --file <path>.
  if (command === 'release') {
    const action = args[1];
    if (action !== 'create' && action !== 'review' && action !== 'report' && action !== 'import-run') {
      return { command, errors: ['release needs an action: create, review, report or import-run'] };
    }
    const rest = args.slice(2);
    const values: Record<string, string | undefined> = {};
    const flags = action === 'review' ? ['--release', '--reviewer', '--reason', '--requirement', '--scenario'] : action === 'import-run' ? ['--release', '--file'] : ['--release'];
    for (const flag of flags) {
      const at = rest.indexOf(flag);
      if (at === -1) continue;
      values[flag] = rest[at + 1];
      rest.splice(at, 2);
      if (!values[flag] || values[flag]!.startsWith('-')) return { command, errors: [flag === '--release' ? '--release requires a release ID' : `${flag} requires a value`] };
    }
    if (!values['--release']) return { command, errors: ['--release requires a release ID'] };
    if (action === 'import-run' && !values['--file']) return { command, errors: ['--file requires a value'] };
    let review;
    if (action === 'review') {
      const decisions = (['--confirm', '--keep', '--retire'] as const).filter((d) => rest.includes(d));
      for (const d of decisions) rest.splice(rest.indexOf(d), 1);
      const missing = ['--reviewer', '--reason'].filter((f) => !values[f]);
      if (missing.length > 0) return { command, errors: missing.map((f) => `${f} requires a value`) };
      if (decisions.length !== 1) return { command, errors: ['release review needs exactly one of --confirm, --keep or --retire'] };
      const decision = decisions[0]!.slice(2) as 'confirm' | 'keep' | 'retire';
      const [idFlag, otherFlag] = decision === 'confirm' ? ['--requirement', '--scenario'] : ['--scenario', '--requirement'];
      if (values[otherFlag]) return { command, errors: [`--${decision} takes ${idFlag}, not ${otherFlag}`] };
      const ids = parseIdList(values[idFlag]);
      if (ids.length === 0) return { command, errors: [`--${decision} requires ${idFlag} with one or more IDs`] };
      review = { reviewer: values['--reviewer']!, reason: values['--reason']!, decision, ids };
    }
    const parsed = parseRunArgs(rest);
    if (!parsed.runOptions) return { command, errors: parsed.errors };
    const base = { configPath: parsed.runOptions.configPath, releaseId: values['--release'] };
    if (action === 'import-run') return { command, releaseOptions: { action, ...base, file: values['--file']! }, errors: [] };
    return { command, releaseOptions: action === 'review' ? { action, ...base, ...review! } : { action, ...base }, errors: [] };
  }

  // Unknown command
  return {
    command: 'help',
    errors: [`Unknown command: ${command}`],
  };
}

/**
 * Split a comma-separated ID list: trimmed, without empty items or repeats, in
 * first-seen order (audit B11).
 */
function parseIdList(value: string | undefined): string[] {
  return [...new Set((value ?? '').split(',').map((id) => id.trim()).filter((id) => id !== ''))];
}

/**
 * Parse arguments for the run command.
 */
function parseRunArgs(args: string[]): ParsedArgs {
  const errors: string[] = [];
  let configPath: string | undefined;

  // Parse --config option
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--config' || arg === '-c') {
      const value = args[i + 1];
      if (!value || value.startsWith('-')) {
        errors.push('--config requires a path argument');
      } else {
        configPath = value;
        i++; // Skip the value
      }
    } else if (arg.startsWith('--config=')) {
      configPath = arg.slice('--config='.length);
      if (!configPath) {
        errors.push('--config requires a path argument');
      }
    } else if (arg.startsWith('-c=')) {
      configPath = arg.slice('-c='.length);
      if (!configPath) {
        errors.push('--config requires a path argument');
      }
    } else if (arg.startsWith('-')) {
      errors.push(`Unknown option: ${arg}`);
    } else {
      errors.push(`Unexpected argument: ${arg}`);
    }
  }

  // Validate required options
  if (!configPath && errors.length === 0) {
    errors.push('Missing required option: --config <project-config-path>');
  }

  if (errors.length > 0) {
    return {
      command: 'run',
      errors,
    };
  }

  return {
    command: 'run',
    runOptions: {
      configPath: configPath!,
    },
    errors: [],
  };
}

/**
 * Parse arguments for the ai-check command.
 */
function parseAiCheckArgs(args: string[]): ParsedArgs {
  const errors: string[] = [];
  let live = false;

  for (const arg of args) {
    if (arg === '--live') {
      live = true;
    } else if (arg.startsWith('-')) {
      errors.push(`Unknown option: ${arg}`);
    } else {
      errors.push(`Unexpected argument: ${arg}`);
    }
  }

  if (errors.length > 0) {
    return { command: 'ai-check', errors };
  }

  return { command: 'ai-check', aiCheckOptions: { live }, errors: [] };
}

/**
 * Get CLI help text.
 */
export function getHelpText(): string {
  return `
AI QA Automation Platform - CLI

Usage:
  npm run qa -- run --config <project-config-path> [--release <id> [--ci-run-url <url>]]
  npm run qa -- ai-check [--live]
  npm run qa -- mcp-check --config <project-config-path>
  npm run qa -- explore --config <project-config-path> [--actor <actorId>] [--start <url>] [--requirement <ID>[,…]]
  npm run qa -- explore --config <project-config-path> --journey <journeyId> [--max-tool-calls <n>] [--max-minutes <n>] [--max-turn-requests <n>] [--max-turn-tool-calls <n>]
  npm run qa -- requirements import --config <project-config-path> --document <documentId>
  npm run qa -- requirements list --config <project-config-path>
  npm run qa -- requirements propose --config <project-config-path> --document <documentId>
  npm run qa -- requirements review --config <project-config-path> --proposal <id> --reviewer <name> [--accept <IDs>] [--reject <IDs>]
  npm run qa -- plan --config <project-config-path> --requirements <IDs> --observations <exploration-IDs>
  npm run qa -- plan --config <project-config-path> --journey <journeyId> [--paths <IDs>] --observations <exploration-IDs>
  npm run qa -- generate --config <project-config-path> --plan <plan-id> [--replace]
  npm run qa -- validate --config <project-config-path> --plan <plan-id> [--scenario <IDs>]
  npm run qa -- approve --config <project-config-path> --scenario <IDs> --reviewer <name>
  npm run qa -- reject --config <project-config-path> --scenario <IDs> --reviewer <name> --reason <text>
  npm run qa -- release create --config <project-config-path> --release <id>
  npm run qa -- release review --config <project-config-path> --release <id> --reviewer <name> --reason <text>
                 (--requirement <IDs> --confirm | --scenario <IDs> --keep | --scenario <IDs> --retire)
  npm run qa -- release report --config <project-config-path> --release <id>
  npm run qa -- release import-run --config <project-config-path> --release <id> --file <path>
  npm run qa -- help

Commands:
  run        Execute tests for a configured project
  ai-check   Show AI provider, key and budget status (no network call)
  mcp-check  Start the platform's Playwright MCP server, list its tools, close it
  explore    Let the AI model explore the site (read-only unless the project
             sets exploration.mode "interactive") and save observations
  requirements import  Ingest a declared document and import its requirements
  requirements list    List the project's active, retired and unresolved requirements
  requirements propose Ask the AI model to propose requirements from an
                       unstructured document; saved as a pending proposal
  requirements review  Accept or reject proposed requirements; only accepted
                       ones reach the registry
  plan       Plan requirement-traced test scenarios from requirements, or from
             one journey, and observation records; saves
             specs/candidates/<plan-id>.json
  generate   Write type-checked candidate tests to tests/candidates/ from a
             plan with fixed templates (no AI)
  validate   Run a plan's candidate tests in three separate executions and
             record validated, needs-revision or blocked per scenario (no AI)
  approve    Show validated scenarios' requirement quotes and checks, then copy
             them into the approved test folder (named reviewer, no AI)
  reject     Record a reviewer's rejection with a reason; keeps the candidate
  release create  Snapshot the requirements as releases/<id>.json, compare them
                  with the previous release and list affected tests (no AI)
  release review  Confirm pending requirement changes, or keep or retire pending
                  affected tests (retired files move to tests/retired/)
  release report  Compare the release's latest run with the previous release's
                  latest run and write releases/<id>-report.md (no AI)
  release import-run  Add to releases/<id>.json the new runs of a release record
                      downloaded from a CI Release run; changes nothing else
  help       Show this help message

Run Command Options:
  --config, -c <path>   Path to the project configuration file (required)
                        Example: project-data/saucedemo/project.config.json
  --release <id>        Existing release ID; the run's per-test summary is
                        appended to releases/<id>.json
  --ci-run-url <url>    With --release only: the https: address of the CI run,
                        saved with the run and shown by release report

mcp-check Options:
  --config, -c <path>   Path to the project configuration file (required)

explore Options:
  --config, -c <path>   Path to the project configuration file (required)
  --start <url>         Start page (default: the project's baseUrl); must be
                        in allowedDomains. Requires AI_ENABLED=true, the API
                        key in .env and config/ai-budget.json.
  --actor <actorId>     The actor who explores; only its credential
                        placeholders can be typed. Required when the project
                        has several actors.
  --requirement <IDs>   Comma-separated active requirement IDs; the model is
                        asked to reach the pages they describe.
  --journey <id>        Explore one imported journey (J01, or the full key
                        <documentId>#J01) with one AI agent and browser per
                        actor, in journey order. Needs exploration.mode
                        "interactive"; not with --actor, --start or
                        --requirement.
  --max-tool-calls <n>  With --journey: tool calls of the whole journey, 1 to
                        500 (default 200)
  --max-minutes <n>     With --journey: time of the whole journey, 1 to 120
                        minutes (default 30)
  --max-turn-requests <n>  With --journey: AI requests of each turn, 1 to 60
                        (default: 15, or 5 per step of the turn)
  --max-turn-tool-calls <n> With --journey: tool calls of each turn, 1 to 200
                        (default: 30, or 6 per step of the turn)

requirements Options:
  --config, -c <path>   Path to the project configuration file (required)
  --document <id>       documentId from the config's documents list (import and
                        propose). propose requires AI_ENABLED=true, the API key
                        in .env and config/ai-budget.json.
  --proposal <id>       Proposal ID from requirements/proposals/ (review only)
  --reviewer <name>     Name of the person deciding (review only, required)
  --accept <IDs>        Comma-separated proposed IDs to accept (review only)
  --reject <IDs>        Comma-separated proposed IDs to reject (review only)

plan Options:
  --config, -c <path>   Path to the project configuration file (required)
  --requirements <IDs>  Comma-separated active requirement IDs (required
                        without --journey)
  --journey <id>        Plan one imported journey (J01, or the full key
                        <documentId>#J01) instead: one scenario for its main
                        path, or, with --paths, one for each listed path
                        instead. The observations must be all records of one
                        complete explore --journey run.
  --paths <IDs>         With --journey: comma-separated alternative paths to
                        plan instead of the main path (J01-B,J01-C)
  --observations <IDs>  Comma-separated exploration IDs from observations/
                        (required). Requires AI_ENABLED=true, the API key
                        in .env and config/ai-budget.json.

generate Options:
  --config, -c <path>   Path to the project configuration file (required)
  --plan <plan-id>      Plan from specs/candidates/ (required)
  --replace             Overwrite existing candidate files

validate Options:
  --config, -c <path>   Path to the project configuration file (required)
  --plan <plan-id>      Plan from specs/candidates/ (required)
  --scenario <IDs>      Comma-separated scenario IDs (default: all generated,
                        not approved or rejected)

approve / reject Options:
  --config, -c <path>   Path to the project configuration file (required)
  --scenario <IDs>      Comma-separated scenario IDs (required)
  --reviewer <name>     Name of the person deciding (required)
  --reason <text>       Why the scenarios are rejected (reject only, required)

release create Options:
  --config, -c <path>   Path to the project configuration file (required)
  --release <id>        New release ID: 1–32 lowercase letters, digits, "."
                        and "-", starting with a letter or digit (required)

release review Options:
  --config, -c <path>   Path to the project configuration file (required)
  --release <id>        Existing release ID (required)
  --reviewer <name>     Name of the person deciding (required)
  --reason <text>       Why (required)
  --requirement <IDs> --confirm   Confirm pending requirement changes
  --scenario <IDs> --keep         Keep pending affected tests active
  --scenario <IDs> --retire       Move pending affected tests to tests/retired/

release report Options:
  --config, -c <path>   Path to the project configuration file (required)
  --release <id>        Existing release ID (required). Exits 0 only with no
                        regression, no pending review and a passing latest run.

release import-run Options:
  --config, -c <path>   Path to the project configuration file (required)
  --release <id>        Existing release ID (required)
  --file <path>         releases/<id>.json from the downloaded CI artifact,
                        extracted outside the repository (required, at most 5 MB)

ai-check Options:
  --live                Send one bounded request to the configured provider.
                        Requires AI_ENABLED=true, the API key in .env and
                        config/ai-budget.json.

Examples:
  npm run qa -- run --config project-data/saucedemo/project.config.json
  npm run qa -- run -c ./tests/fixtures/runner-projects/passing/project.config.json

Exit Codes:
  0   All tests passed
  1   Tests failed, configuration error, or execution error
`.trim();
}
