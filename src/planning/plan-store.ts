/**
 * Plan files (Task T8a; audit C maintainability item 1, A7, B4).
 *
 * The only code that reads or writes `<workspace>/specs/candidates/<plan-id>.json`.
 * A scenario's candidate and approved file paths are derived from its ID; a plan that
 * records another path is refused when it is loaded, so a damaged or hand-edited plan
 * cannot make a command touch a file outside the project. Saving several plans is all
 * or nothing.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { PROJECT_DIRECTORIES, type ResolvedPhase2Config } from '../projects/index.js';
import { SCENARIO_SET, type ScenarioSet, type TestScenario } from './scenario.js';

/** The loaded configuration's folders that the derived paths depend on. */
export type PlanFolders = Pick<ResolvedPhase2Config, 'projectWorkspace' | 'resolvedTestDirectory'>;

const plansDirectory = (workspace: string) => join(workspace, 'specs', 'candidates');

/** Absolute path of a plan file. */
export const planPath = (workspace: string, planId: string) => join(plansDirectory(workspace), `${planId}.json`);

/** A scenario's candidate file, workspace-relative. */
export const candidateFileOf = (scenarioId: string) => `${PROJECT_DIRECTORIES.TESTS_CANDIDATES}/${scenarioId}.spec.ts`;

/** A scenario's approved file, workspace-relative with `/`, exactly as `approve` records it. */
export const approvedFileOf = (folders: PlanFolders, scenarioId: string) =>
  relative(folders.projectWorkspace, join(folders.resolvedTestDirectory, `${scenarioId}.spec.ts`)).replace(/\\/g, '/');

/** Parse one plan file and check every recorded path against the derived one. */
function readPlan(path: string, folders: PlanFolders): ScenarioSet {
  let set: ScenarioSet;
  try {
    set = SCENARIO_SET.parse(JSON.parse(readFileSync(path, 'utf-8')));
  } catch (err) {
    throw new Error(`cannot read plan file ${path}: ${(err as Error).message}`);
  }
  for (const s of set.scenarios) {
    const recorded = [
      ['candidateFile', s.candidateFile, candidateFileOf(s.scenarioId)],
      ['approval.approvedFile', s.approval?.approvedFile, approvedFileOf(folders, s.scenarioId)],
    ] as const;
    for (const [field, actual, expected] of recorded) {
      if (actual === undefined || actual === expected) continue;
      throw new Error(`plan file ${path}: scenario ${s.scenarioId} records ${field} "${actual}", but the expected path is "${expected}". ` +
        'Restore the plan file from Git, or set testDirectory back in project.config.json.');
    }
  }
  return set;
}

/**
 * Every plan of the workspace, by absolute path, as loaded.
 *
 * @throws Error when a plan file cannot be read, is invalid, or records a path other than the derived one
 */
export function listPlans(folders: PlanFolders): Map<string, ScenarioSet> {
  const dir = plansDirectory(folders.projectWorkspace);
  const plans = new Map<string, ScenarioSet>();
  for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : []) plans.set(join(dir, file), readPlan(join(dir, file), folders));
  return plans;
}

/**
 * One plan by ID, also given without `plan-` or with `.json`.
 *
 * @throws Error for an invalid ID or a missing plan file, and for a plan that `listPlans` refuses
 */
export function loadPlan(folders: PlanFolders, planId: string): { path: string; set: ScenarioSet } {
  const bare = planId.replace(/\.json$/, '');
  const found = [planId, bare, `plan-${bare}`].find((id) => /^[\w-]+$/.test(id) && existsSync(planPath(folders.projectWorkspace, id)));
  if (found === undefined) throw new Error(`no plan file "${planId}" in ${plansDirectory(folders.projectWorkspace)}`);
  const path = planPath(folders.projectWorkspace, found);
  return { path, set: readPlan(path, folders) };
}

/**
 * Write one plan file atomically.
 *
 * @throws Error when it cannot be written
 */
export function savePlan(path: string, set: ScenarioSet): void {
  const written = atomicWriteRegistry(path, SCENARIO_SET.parse(set));
  if (!written.success) throw new Error(`cannot write ${path}: ${written.error?.message}`);
}

/** Write plans back exactly as they were loaded; returns the paths that could not be written. */
export function restorePlans(plans: ReadonlyMap<string, ScenarioSet>, paths: readonly string[]): string[] {
  return paths.filter((path) => !atomicWriteRegistry(path, plans.get(path)).success);
}

/**
 * Write every plan that holds an updated scenario, all or nothing (B4): when one write
 * fails, the plans already written in this call are written back as loaded. Returns the
 * paths written, or the first error with the plans that could not be written back.
 */
export function savePlans(plans: ReadonlyMap<string, ScenarioSet>, updates: ReadonlyMap<string, TestScenario>):
  { ok: true; written: string[] } | { ok: false; error: string; notRestored: string[] } {
  const written: string[] = [];
  for (const [path, set] of plans) {
    if (!set.scenarios.some((s) => updates.has(s.scenarioId))) continue;
    const result = atomicWriteRegistry(path, SCENARIO_SET.parse({ ...set, scenarios: set.scenarios.map((s) => updates.get(s.scenarioId) ?? s) }));
    if (!result.success) return { ok: false, error: `cannot write ${path}: ${result.error?.message}`, notRestored: restorePlans(plans, written) };
    written.push(path);
  }
  return { ok: true, written };
}
