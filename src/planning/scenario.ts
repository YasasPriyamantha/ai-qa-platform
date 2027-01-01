/**
 * Test scenario schemas (Task Q3, DEC-037, DEC-041 §2–§5).
 *
 * The model returns SCENARIO_PLAN_SCHEMA: scenarios without IDs, versions or
 * status. The platform checks them and stores TestScenario records, adding the
 * allocated `SCN-0001`-style ID, each requirement's content version, the source
 * of each step's locator and the lifecycle status, in a ScenarioSet file at
 * `<workspace>/specs/candidates/<plan-id>.json`.
 */

import { createCanonicalSchema, z } from '../model-providers/index.js';

const level = z.enum(['high', 'medium', 'low']);

/** Fixed action set (§2); `target` is a role and accessible name as observed (§3). */
const step = z.object({
  /** The actor who does this step; set exactly when the scenario has `actors` (DEC-051). */
  actor: z.string().nullable(),
  action: z.enum(['goto', 'fill', 'click', 'select', 'press', 'expect', 'save', 'back']),
  target: z.object({ role: z.string(), name: z.string() }).strict().nullable(),
  /** goto: path or URL; fill: text; select: option; press: key; expect text/url/value: the expected text, URL or field value; expect count: `<N>` or `at most <N>`; save: the template. */
  value: z.string().nullable(),
  /** Only for `expect`; the ones after `url` only in a scenario with actors (DEC-051 item 8). */
  assertion: z.enum(['visible', 'text', 'url', 'hidden', 'disabled', 'value', 'count', 'order']).nullable(),
  /** With actors: the row or list item, by the saved value or run marker it contains, in which the step acts or checks. */
  within: z.object({ role: z.enum(['row', 'listitem']), containing: z.string() }).strict().nullable(),
  /** Only for `expect` order: the texts, in their expected order. */
  items: z.array(z.string()).nullable(),
  /** Only for `expect`: open the page again until the check passes (DEC-051 item 9). */
  wait: z.boolean().nullable(),
  /** Only on `save`, with actors: the name the save stores its value under, instead of the template's slot. */
  saveAs: z.string().nullable(),
  /** With actors: the page the step acts on, a second tab of the actor's browser or a second browser of the same account; null for the actor's own page. */
  page: z.enum(['tab', 'session']).nullable(),
}).strict();

const plannedScenario = z.object({
  title: z.string(),
  requirementIds: z.array(z.string()),
  categories: z.array(z.enum(['functional', 'end-to-end', 'black-box', 'regression'])),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  risk: level,
  /** Role ID from the project config, or null for no role. */
  role: z.string().nullable(),
  /** Actor IDs of a multi-actor scenario (DEC-051 item 6), or null; `role` is then null. */
  actors: z.array(z.string()).nullable(),
  /** The path of the planned journey, "main" or a path ID; null in a plan without a journey (P15). Never stored: see `journey` below. */
  journeyPath: z.string().nullable(),
  preconditions: z.array(z.string()),
  testData: z.array(z.string()),
  steps: z.array(step),
  /** Each quote is text copied from that requirement's expected result or a negative case (§1). */
  expectedResults: z.array(z.object({ requirementId: z.string(), quote: z.string() }).strict()),
  /** Unresolved questions about this scenario. */
  questions: z.array(z.string()),
}).strict();

export type PlannedScenario = z.infer<typeof plannedScenario>;

/** The planner's structured output. */
export const SCENARIO_PLAN_SCHEMA = createCanonicalSchema({
  id: 'scenario-plan',
  version: 1,
  name: 'scenario_plan',
  zodSchema: z.object({
    scenarios: z.array(plannedScenario),
    conflicts: z.array(z.string()),
    questions: z.array(z.string()),
  }).strict(),
});

/** Where a step's locator was observed; `needs-observation` when it was not (§3). */
const LOCATOR_SOURCES = ['summary', 'evidence', 'needs-observation'] as const;

/** Scenario lifecycle (DEC-042 §3.6, DEC-043 §4); "awaiting approval" is `validated`; `retired` is set by `release review`. */
export const SCENARIO_STATUSES = ['draft', 'validated', 'needs-revision', 'blocked', 'approved', 'rejected', 'retired'] as const;

/** The last `validate` result (DEC-042 §3.4): `failing` and `unstable` are the two kinds of needs-revision. */
const validation = z.object({
  validatedAt: z.string(),
  verdict: z.enum(['validated', 'failing', 'unstable', 'blocked']),
  reason: z.string().nullable(),
  /** SHA-256 of the candidate file that was checked, or null when it was missing. */
  candidateSha256: z.string().nullable(),
  runs: z.array(z.object({
    runId: z.string(),
    runStatus: z.enum(['passed', 'failed', 'timed_out', 'infrastructure_error']),
    testStatus: z.enum(['passed', 'failed', 'skipped', 'no-result']),
  }).strict()),
}).strict();

export type ScenarioValidation = z.infer<typeof validation>;

/** The canonical stored scenario. */
export const TEST_SCENARIO = plannedScenario.omit({ journeyPath: true }).extend({
  scenarioId: z.string().regex(/^SCN-\d{4,}$/),
  /** Content version of each requirement when the scenario was planned (§4). */
  requirementVersions: z.record(z.string(), z.number().int().positive()),
  /** Content version of the screen section of each cited criterion that has one, by section ID (DEC-051 item 4); absent when none has. */
  sectionVersions: z.record(z.string(), z.number().int().positive()).optional(),
  /** The journey path it was planned from, filled in by the platform; `pathId` is null for the main path (DEC-051 item 6). Absent without a journey. */
  journey: z.object({ key: z.string(), journeyId: z.string(), pathId: z.string().nullable(), contentVersion: z.number().int().positive() }).strict().optional(),
  /** Absent in a scenario without actors, as in plans made before Phase 9 task P5; so is each step's `actor`. A step's unused `within`, `items`, `wait`, `saveAs` and `page` are absent too. */
  actors: z.array(z.string()).nullish(),
  steps: z.array(step.extend({
    actor: z.string().nullish(),
    within: step.shape.within.optional(),
    items: step.shape.items.optional(),
    wait: step.shape.wait.optional(),
    saveAs: z.string().optional(),
    page: z.enum(['tab', 'session']).optional(),
    locatorSource: z.enum(LOCATOR_SOURCES).nullable(),
    /** With actors, on each expect step: the requirements it proves (docs/TRACE_RULES.md, DEC-053); absent in older plans. */
    requirementIds: z.array(z.string()).optional(),
  }).strict()),
  /** With actors: the quoted texts of the listed requirements and cited journey parts, and whether a check shows them (docs/TRACE_RULES.md C1 and C2); absent in older plans. */
  coverage: z.object({ items: z.array(z.object({ owner: z.string(), item: z.string(), clause: z.string(), address: z.string().nullable(), covered: z.boolean() }).strict()) }).strict().optional(),
  /** What `plan` changed in the model's journey scenario, one line per change, with the model's step numbers (P16 fix 3), then the trace lines, with stored step numbers (DEC-053); absent when nothing. */
  adjustments: z.array(z.string()).optional(),
  status: z.enum(SCENARIO_STATUSES),
  /** Workspace-relative candidate file, set by `generate` (Task Q4). */
  candidateFile: z.string().optional(),
  /** Set by `validate` (Task V2). */
  validation: validation.optional(),
  /** Set by `approve` (Task V3, DEC-042 §3.7); `approvedFile` is workspace-relative. */
  approval: z.object({ reviewer: z.string(), decidedAt: z.string(), approvedFile: z.string(), approvedSha256: z.string() }).strict().optional(),
  /** Set by `reject` (Task V3); the candidate file is kept. */
  rejection: z.object({ reviewer: z.string(), decidedAt: z.string(), reason: z.string() }).strict().optional(),
  /** Set by `release review --retire` (Task R2); the approved file moved to `tests/retired/`. */
  retirement: z.object({ reviewer: z.string(), decidedAt: z.string(), reason: z.string(), releaseId: z.string() }).strict().optional(),
}).strict();

export type TestScenario = z.infer<typeof TEST_SCENARIO>;

export const SCENARIO_SET_SCHEMA_VERSION = 1;

export const PLAN_STOP_REASONS = ['completed', 'scenario_limit', 'budget_limit', 'ai_error', 'invalid_output'] as const;

/** One plan file (§5). */
export const SCENARIO_SET = z.object({
  schemaVersion: z.literal(SCENARIO_SET_SCHEMA_VERSION),
  planId: z.string(),
  projectId: z.string(),
  status: z.enum(['draft', 'generated']),
  createdAt: z.string(),
  requirementIds: z.array(z.string()),
  /** Requested requirements that were not planned (unresolved), with the reason. */
  excluded: z.array(z.object({ requirementId: z.string(), reason: z.string() }).strict()),
  explorationIds: z.array(z.string()),
  provider: z.object({ providerId: z.string(), modelId: z.string() }).strict(),
  limits: z.object({ maxScenarios: z.number(), maxAiRequests: z.number() }).strict(),
  usage: z.object({ aiRequests: z.number(), inputTokens: z.number(), outputTokens: z.number() }).strict(),
  stopReason: z.enum(PLAN_STOP_REASONS),
  error: z.string().nullable(),
  scenarios: z.array(TEST_SCENARIO),
  /** Model scenarios that failed a deterministic check and were not repaired, with the reasons of their last check; not given an ID. */
  rejected: z.array(z.object({ title: z.string(), reasons: z.array(z.string()) }).strict()),
  /** Expected results and negative cases of planned requirements that no kept scenario quotes, and planned journey paths without a scenario (by journey ID). */
  notCovered: z.array(z.object({ requirementId: z.string(), case: z.string() }).strict()),
  conflicts: z.array(z.string()),
  questions: z.array(z.string()),
  /**
   * The repair rounds (P16 fix; up to three for a journey, P16 fix 3); absent when the first answer had no rejected scenario.
   * `detail` says why it was skipped or failed, or why a later round did not run. `sent` and `kept` add up over the `rounds` that
   * ran, which are stored only when there was more than one.
   */
  repair: z.object({ status: z.enum(['done', 'skipped', 'failed']), detail: z.string().nullable(), sent: z.number(), kept: z.number(), rounds: z.number().int().min(1).max(3).optional() }).strict().optional(),
  /** Every scenario rejected in any round (1: the first answer), as the model returned it, its `journeyPath` included; absent like `repair`. */
  tries: z.array(z.object({ round: z.number().int().min(1).max(4), title: z.string(), reasons: z.array(z.string()), scenario: z.unknown() }).strict()).optional(),
}).strict();

export type ScenarioSet = z.infer<typeof SCENARIO_SET>;
