/**
 * approve and reject commands (Task V3, DEC-042 §3.6–§3.7)
 *
 * A named reviewer promotes validated candidates into the project's approved test
 * folder, or rejects scenarios with a reason. `approve` is the only platform code that
 * writes to the approved folder. Decisions are recorded on the scenario in its plan
 * file; approved and rejected scenarios are final. No AI calls.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPhase2ProjectConfig, ConfigValidationError, getProjectStoragePaths } from '../projects/index.js';
import { loadJourneys, loadRequirementRegistry, loadSections } from '../requirements/index.js';
import type { ScenarioSet, TestScenario } from '../planning/scenario.js';
import { renderScenario, stepTitle, type GenerateContext } from '../planning/generator.js';
import { approvedFileOf, candidateFileOf, listPlans, savePlans } from '../planning/plan-store.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

export interface DecisionCommandOptions {
  readonly configPath: string;
  readonly scenarioIds: readonly string[];
  readonly reviewer: string;
  /** reject only. */
  readonly reason?: string;
}

const refuse = (title: string, details?: string) => {
  displayError(title, details);
  return EXIT_FAILURE;
};

/**
 * A reviewer name is not blank and is one line: no C0 or C1 control character, no DEL and no U+2028 or U+2029,
 * which end a line in JS/TS and would turn the rest of the approved file's header comment into code (A14).
 * Format characters such as U+200D stay allowed: Sinhala and other scripts use them.
 */
export function isReviewerName(name: string): boolean {
  return /\S/.test(name) && !/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name);
}

/** Load the project and the plans holding the requested scenarios, or the refusal message. */
function loadPlans(options: DecisionCommandOptions, verb: string) {
  if (!isReviewerName(options.reviewer)) return `${verb} refused: --reviewer must be a name on one line`;
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return `${verb} refused: ${err instanceof ConfigValidationError ? 'invalid' : 'cannot load'} project configuration: ${(err as Error).message}`;
  }
  let plans;
  try {
    plans = listPlans(config);
  } catch (err) {
    return `${verb} refused: ${(err as Error).message}`;
  }
  const found = new Map<string, { planPath: string; scenario: TestScenario }>();
  for (const [planPath, set] of plans) for (const s of set.scenarios) if (options.scenarioIds.includes(s.scenarioId)) found.set(s.scenarioId, { planPath, scenario: s });
  const unknown = options.scenarioIds.filter((id) => !found.has(id));
  if (unknown.length > 0) return `${verb} refused: not in any plan of ${config.projectId}: ${unknown.join(', ')}`;
  const decided = [...found.values()].filter(({ scenario: s }) => s.status === 'approved' || s.status === 'rejected' || s.status === 'retired');
  if (decided.length > 0) return `${verb} refused: already decided (approved, rejected and retired scenarios are final): ${decided.map(({ scenario: s }) => `${s.scenarioId} (${s.status})`).join(', ')}`;
  return { config, plans, found };
}

/** One line per expect step, as the reviewer should read it. */
function describeCheck(step: TestScenario['steps'][number]): string {
  if (step.page) return `(${step.page}) ${describeCheck({ ...step, page: undefined })}`;
  if (step.within || step.wait || !['visible', 'text', 'url'].includes(step.assertion ?? '')) return stepTitle(step).replace(/^expect /, '');
  if (step.assertion === 'visible') return `${step.target?.role} "${step.target?.name}" is visible`;
  if (step.assertion === 'text') return `text "${step.value}" is shown`;
  return `page URL is ${step.value}`;
}

/**
 * Reasons a scenario cannot be approved (criterion 2); empty when it can. `file` is the candidate file as read
 * once (A15), or null when it is missing. Like `validate`, it must be exactly what the generator renders from
 * the scenario's plan (A7).
 */
function approvalBlockers(s: TestScenario, set: ScenarioSet, file: Buffer | null, ctx: GenerateContext, target: string): string[] {
  const reasons: string[] = [];
  if (s.status !== 'validated') reasons.push(`status is ${s.status}, not validated`);
  if (!file) reasons.push(`candidate file ${s.candidateFile ?? '(none)'} is missing`);
  else if (createHash('sha256').update(file).digest('hex') !== s.validation?.candidateSha256) reasons.push('candidate file changed since validation; regenerate and validate it');
  const rendered = renderScenario(s, set, ctx);
  if (!('code' in rendered)) reasons.push(`the plan no longer renders (${rendered.reasons.join('; ')}); re-plan`);
  else if (file && !file.equals(Buffer.from(rendered.code, 'utf-8'))) reasons.push('candidate file differs from what the generator renders from its plan; regenerate and validate it');
  for (const id of s.requirementIds) {
    const r = ctx.requirements[id];
    if (!r || r.status !== 'active' || (r.history?.length ?? 0) + 1 !== s.requirementVersions[id]) reasons.push(`${id}: requirement changed since planning; re-plan`);
  }
  // Otherwise a test for old screen text could be approved after the release that would have flagged it (DEC-051 item 4).
  for (const [id, version] of Object.entries(s.sectionVersions ?? {})) {
    const section = ctx.sections?.[id];
    if (section?.status !== 'active' || section.contentVersion !== version) reasons.push(`${id}: screen text changed since planning; re-plan`);
  }
  if (existsSync(target)) reasons.push(`${target} already exists`);
  return reasons;
}

export function executeApproveCommand(options: DecisionCommandOptions): number {
  const loaded = loadPlans(options, 'Approval');
  if (typeof loaded === 'string') return refuse(loaded);
  const { config, plans, found } = loaded;
  let requirements;
  let sections;
  let journeys;
  try {
    requirements = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath).requirements;
    sections = loadSections(config.projectWorkspace);
    journeys = loadJourneys(config.projectWorkspace);
  } catch (err) {
    return refuse('Approval refused: cannot read the requirement registry', (err as Error).message);
  }

  // Show the documented behaviour next to the checks before deciding (criterion 1).
  console.log('');
  for (const { scenario: s } of found.values()) {
    console.log(`  ${s.scenarioId}: ${s.title}`);
    console.log(`    Requirements: ${s.requirementIds.map((id) => `${id} (version ${s.requirementVersions[id]})`).join(', ')}`);
    for (const e of s.expectedResults) console.log(`    Expected (${e.requirementId}): "${e.quote}"`);
    for (const step of s.steps.filter((x) => x.action === 'expect')) console.log(`    Check:        ${describeCheck(step)}${step.requirementIds ? ` (${step.requirementIds.join(', ') || 'no requirement'})` : ''}`);
    // What the platform found when it planned (DEC-053); none of it refuses approval.
    for (const line of s.adjustments ?? []) {
      const removed = /^requirement (\S+) removed: no check credits it$/.exec(line)?.[1];
      if (removed) console.log(`    Not credited: ${removed}`);
    }
    for (const { owner, item, address, clause } of s.coverage?.items.filter((x) => !x.covered) ?? []) {
      console.log(`    Uncovered: ${owner} "${item}"${address === null ? '' : ` at ${address}`} — ${clause.replace(/\s+/g, ' ')}`);
    }
    console.log('');
  }

  // The context `validate` renders with; credential values do not change the rendered code.
  const ctx: GenerateContext = { config, requirements, sections, journeys, credentialValues: new Map<string, string>() };
  const now = new Date().toISOString();
  const updates = new Map<string, TestScenario>();
  const written = new Map<string, string>();
  for (const { planPath, scenario: s } of found.values()) {
    const target = join(config.resolvedTestDirectory, `${s.scenarioId}.spec.ts`);
    // Read once (A15): the checks and the approved file use these same bytes.
    const candidatePath = join(config.projectWorkspace, candidateFileOf(s.scenarioId));
    const file = s.candidateFile && existsSync(candidatePath) ? readFileSync(candidatePath) : null;
    const reasons = approvalBlockers(s, plans.get(planPath)!, file, ctx, target);
    if (reasons.length > 0) {
      for (const reason of reasons) console.log(`  ${s.scenarioId}: not approved: ${reason}`);
      continue;
    }
    const candidate = file!.toString('utf-8');
    const runIds = s.validation!.runs.map((r) => r.runId).join(', ');
    const header = `// Approved test (DEC-042): approved by ${options.reviewer.trim()} on ${now.slice(0, 10)} after validation runs ${runIds}. Do not edit; re-plan instead.`;
    const content = header + candidate.slice(candidate.indexOf('\n'));
    try {
      writeFileSync(target, content, { encoding: 'utf-8', flag: 'wx' });
    } catch (err) {
      console.log(`  ${s.scenarioId}: not approved: cannot write ${target}: ${(err as Error).message}`);
      continue;
    }
    written.set(s.scenarioId, target);
    const approvedFile = approvedFileOf(config, s.scenarioId);
    const approvedSha256 = createHash('sha256').update(content, 'utf-8').digest('hex');
    updates.set(s.scenarioId, { ...s, status: 'approved', approval: { reviewer: options.reviewer.trim(), decidedAt: now, approvedFile, approvedSha256 } });
    console.log(`  ${s.scenarioId}: approved → ${approvedFile}`);
  }

  const saved = savePlans(plans, updates);
  if (!saved.ok) {
    // Without the plan record the approval did not happen: remove the files written in this call,
    // except those of scenarios whose plan could not be written back and so still records them approved.
    const kept = [...written].filter(([id]) => saved.notRestored.includes(found.get(id)!.planPath)).map(([, file]) => file);
    for (const file of written.values()) if (!kept.includes(file)) rmSync(file, { force: true });
    return refuse(`Approval failed: ${saved.error}`, saved.notRestored.length === 0 ? 'No approved file was kept.'
      : `Plan files left changed (they still record the approval): ${saved.notRestored.join(', ')}. Approved files kept to match them: ${kept.join(', ')}. Every other approved file written was removed.`);
  }
  console.log('');
  return updates.size === found.size ? EXIT_SUCCESS : EXIT_FAILURE;
}

export function executeRejectCommand(options: DecisionCommandOptions): number {
  if (!options.reason || !/\S/.test(options.reason)) return refuse('Rejection refused: --reason is required');
  const loaded = loadPlans(options, 'Rejection');
  if (typeof loaded === 'string') return refuse(loaded);
  const decidedAt = new Date().toISOString();
  const rejection = { reviewer: options.reviewer.trim(), decidedAt, reason: options.reason.trim() };
  const updates = new Map([...loaded.found.values()].map(({ scenario: s }) => [s.scenarioId, { ...s, status: 'rejected' as const, rejection }]));
  const saved = savePlans(loaded.plans, updates);
  if (!saved.ok) return refuse(`Rejection failed: ${saved.error}`, saved.notRestored.length === 0 ? undefined : `Plan files left changed (they still record the rejection): ${saved.notRestored.join(', ')}`);
  console.log('');
  for (const id of updates.keys()) console.log(`  ${id}: rejected (candidate file kept)`);
  console.log('');
  return EXIT_SUCCESS;
}
