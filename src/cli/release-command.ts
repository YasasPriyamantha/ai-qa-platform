/**
 * release create command (Task R1, DEC-043 §1–§3)
 *
 * Snapshots the project's requirements into `<workspace>/releases/<release-id>.json`,
 * compares them with the previous release and lists affected tests and "needs tests".
 * No AI calls.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { getCurrentVersion, getSnapshotAbsolutePath, loadDocumentRegistry, type DocumentRegistry, type DocumentVersion } from '../documents/index.js';
import { loadPhase2ProjectConfig, ConfigValidationError, getProjectStoragePaths } from '../projects/index.js';
import { loadJourneys, loadRequirementRegistry, loadSections, type RequirementWithHistory } from '../requirements/index.js';
import { RELEASE_ID_PATTERN, RELEASE_RECORD, buildReleaseRecord, isSourceTextPresent, loadReleases, releasePath, sectionReasons, type ReleaseRecord } from '../releases/release.js';
import { buildReleaseReport, renderReleaseReport, runState } from '../releases/report.js';
import type { TestScenario } from '../planning/scenario.js';
import { approvedFileOf, listPlans, restorePlans, savePlans } from '../planning/plan-store.js';
import { isReviewerName } from './approve-command.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

export interface ReleaseCreateOptions {
  readonly configPath: string;
  readonly releaseId: string;
}

export interface ReleaseReviewOptions extends ReleaseCreateOptions {
  readonly reviewer: string;
  readonly reason: string;
  /** `confirm` takes requirement IDs; `keep` and `retire` take scenario IDs. */
  readonly decision: 'confirm' | 'keep' | 'retire';
  readonly ids: readonly string[];
}

export interface ReleaseImportRunOptions extends ReleaseCreateOptions {
  /** A release record downloaded from a CI Release run (DEC-050). */
  readonly file: string;
}

const refuse = (title: string, details?: string) => {
  displayError(title, details);
  return EXIT_FAILURE;
};

/**
 * Checks whether a requirement's source text is still in its document's current version (audit B1). Reads each
 * snapshot at most once. A version or snapshot that cannot be found or read means no, so the requirement stays missing.
 */
function sourcePresenceCheck(registry: DocumentRegistry, workspace: string): (requirement: RequirementWithHistory) => boolean {
  const texts = new Map<string, string | null>();
  const read = (version: DocumentVersion): string | null => {
    const path = getSnapshotAbsolutePath(version, { workspace });
    if (!texts.has(path)) {
      texts.set(path, null); // Stays null when the read throws, so a bad file is not read again.
      texts.set(path, readFileSync(path, 'utf-8'));
    }
    return texts.get(path) ?? null;
  };
  return ({ sourceReference: { documentId, contentHash, lineRange } }) => {
    try {
      const record = registry.documents[documentId];
      const source = record?.versions.find((v) => v.contentHash === contentHash);
      const current = record && getCurrentVersion(record);
      if (!source || !current || !lineRange) return false;
      const [sourceText, currentText] = [read(source), read(current)];
      return sourceText !== null && currentText !== null && isSourceTextPresent(sourceText, lineRange, currentText);
    } catch {
      return false;
    }
  };
}

/** The journeys that are new, or have another version or status, since the previous release: information, not a gate (DEC-051 item 14). */
function printJourneyChanges(release: ReleaseRecord, previous: ReleaseRecord | null): void {
  if (!release.journeys) return;
  if (!previous?.journeys) return console.log(`  first journey snapshot: ${release.journeys.length} journeys`);
  const before = new Map(previous.journeys.map((j) => [j.journeyKey, j]));
  const lines = release.journeys.flatMap(({ journeyKey, contentVersion, status }) => {
    const prev = before.get(journeyKey);
    if (!prev) return [`${journeyKey}: new${status === 'retired' ? ', already retired' : ''}`];
    if (prev.contentVersion === contentVersion && prev.status === status) return [];
    const what = prev.status === status ? 'changed' : status === 'retired' ? 'retired' : 'active again';
    return [`${journeyKey}: ${what}${prev.contentVersion === contentVersion ? '' : ` (version ${prev.contentVersion} → ${contentVersion})`}`];
  });
  console.log(`  Changed journeys: ${lines.length === 0 ? 'none' : ''}`);
  for (const line of lines) console.log(`    ${line}`);
}

export function executeReleaseCreateCommand(options: ReleaseCreateOptions): number {
  if (!RELEASE_ID_PATTERN.test(options.releaseId)) {
    return refuse(`Release refused: invalid release ID "${options.releaseId}"`, 'Use 1–32 characters: lowercase letters, digits, "." and "-", starting with a letter or digit.');
  }
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(`Release refused: ${err instanceof ConfigValidationError ? 'invalid' : 'cannot load'} project configuration`, (err as Error).message);
  }
  const workspace = config.projectWorkspace;
  const target = releasePath(workspace, options.releaseId);
  if (existsSync(target)) return refuse(`Release refused: release ${options.releaseId} already exists`, `${target} is never overwritten.`);

  let record;
  let previous: ReleaseRecord | null;
  try {
    const paths = getProjectStoragePaths(workspace);
    const releases = loadReleases(workspace).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    previous = releases.at(-1) ?? null;
    const plans = listPlans(config);
    // A deleted record would silently be skipped as the previous release (audit B14), so every release the records name must exist.
    const releasesFolder = join(workspace, 'releases');
    const named = [
      ...releases.map((r) => r.previousReleaseId),
      ...[...plans.values()].flatMap((p) => p.scenarios).map((s) => s.retirement?.releaseId),
      ...(existsSync(releasesFolder) ? readdirSync(releasesFolder) : []).filter((f) => f.endsWith('-report.md')).map((f) => f.slice(0, -'-report.md'.length)),
    ];
    const lost = [...new Set(named.filter((id): id is string => !!id && !releases.some((r) => r.releaseId === id)))];
    if (lost.length > 0) {
      return refuse(`Release refused: the record of release ${lost.join(', ')} is missing`,
        `It is named in the project records (a previous release, a retirement or a report); restore ${lost.map((id) => releasePath(workspace, id)).join(', ')} and try again.`);
    }
    const requirements = loadRequirementRegistry(paths.requirementsRegistryPath).requirements;
    if (previous) {
      // The next release must not skip the previous release's decisions (DEC-043 §4; audit B3).
      const pendingRequirements = previous.comparison.filter((c) => c.review === 'pending').map((c) => c.requirementId);
      const pendingTests = previous.affectedTests.filter((t) => t.review === 'pending').map((t) => t.scenarioId);
      if (pendingRequirements.length + pendingTests.length > 0) {
        return refuse(`Release refused: finish release review for ${previous.releaseId} first`,
          `pending requirements: ${pendingRequirements.join(', ') || 'none'}; pending tests: ${pendingTests.join(', ') || 'none'}`);
      }
      // Import never removes a requirement, so one absent from the registry would go unclassified (audit B9).
      const inRegistry = new Set(Object.values(requirements).map((r) => r.requirementId));
      const absent = previous.requirements.map((r) => r.requirementId).filter((id) => !inRegistry.has(id));
      if (absent.length > 0) {
        return refuse(`Release refused: requirements of release ${previous.releaseId} are missing from the requirement registry: ${absent.join(', ')}`,
          `Restore ${paths.requirementsRegistryPath} and try again.`);
      }
    }
    const documentRegistry = loadDocumentRegistry(paths.documentsRegistryPath);
    record = buildReleaseRecord({
      releaseId: options.releaseId,
      projectId: config.projectId,
      target: { baseUrl: config.baseUrl, environment: config.environment },
      documentRegistry,
      requirements,
      sections: loadSections(workspace),
      journeys: loadJourneys(workspace),
      plans: plans.values(),
      previous,
      isSourcePresent: sourcePresenceCheck(documentRegistry, workspace),
    });
  } catch (err) {
    return refuse('Release refused: cannot read the project records', (err as Error).message);
  }
  const written = atomicWriteRegistry(target, RELEASE_RECORD.parse(record));
  if (!written.success) return refuse(`Release failed: cannot write ${target}`, written.error?.message);

  console.log('');
  console.log(`  Release ${record.releaseId} created: ${target}`);
  console.log(`  Previous release: ${record.previousReleaseId ?? 'none (first release)'}`);
  console.log('');
  for (const c of record.comparison.filter((x) => x.classification !== 'unchanged')) {
    const versions = c.classification === 'changed' ? ` (version ${c.previousContentVersion} → ${c.currentContentVersion})` : '';
    console.log(`  ${c.requirementId}: ${c.classification}${versions}${c.review ? ', pending confirmation' : ''}`);
  }
  console.log(`  Unchanged requirements: ${record.comparison.filter((x) => x.classification === 'unchanged').length}`);
  console.log('');
  console.log(`  Affected tests (pending review): ${record.affectedTests.length === 0 ? 'none' : ''}`);
  for (const t of record.affectedTests) {
    console.log(`    ${t.scenarioId} ${t.approvedFile}: ${[t.requirements.map((r) => `${r.requirementId} (${r.classification})`).join(', '), ...sectionReasons(t)].join('; ')}`);
  }
  console.log(`  Needs tests: ${record.needsTests.length === 0 ? 'none' : record.needsTests.join(', ')}`);
  printJourneyChanges(record, previous);
  console.log('');
  return EXIT_SUCCESS;
}

/**
 * release review (Task R2, DEC-043 §4): confirm pending requirement changes, or keep or
 * retire pending affected tests, with a named reviewer and a reason. Retiring moves the
 * approved file to `<workspace>/tests/retired/` (never deleting it) and marks the scenario
 * `retired` in its plan; if a record cannot be written, the moves and plan writes are undone.
 * A file whose plan cannot be written back stays in tests/retired/, and the message says so.
 */
export function executeReleaseReviewCommand(options: ReleaseReviewOptions): number {
  if (!isReviewerName(options.reviewer)) return refuse('Review refused: --reviewer must be a name on one line');
  if (!/\S/.test(options.reason)) return refuse('Review refused: --reason is required');
  if (!RELEASE_ID_PATTERN.test(options.releaseId)) return refuse(`Review refused: invalid release ID "${options.releaseId}"`);
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(`Review refused: ${err instanceof ConfigValidationError ? 'invalid' : 'cannot load'} project configuration`, (err as Error).message);
  }
  const workspace = config.projectWorkspace;
  const retiredDir = join(workspace, 'tests', 'retired');
  if (options.decision === 'retire') {
    // Before the plans are loaded: with such a test folder their approved paths would be refused as well.
    const inside = relative(config.resolvedTestDirectory, retiredDir);
    if (inside === '' || !inside.startsWith('..')) return refuse(`Review refused: ${retiredDir} is inside the test folder ${config.resolvedTestDirectory}, so retired tests would still run`);
  }
  let release, plans;
  try {
    release = loadReleases(workspace).find((r) => r.releaseId === options.releaseId);
    plans = listPlans(config);
  } catch (err) {
    return refuse('Review refused: cannot read the project records', (err as Error).message);
  }
  if (!release) return refuse(`Review refused: release ${options.releaseId} does not exist`);

  // Only items pending in this release can be decided (criterion 1).
  const items = options.decision === 'confirm'
    ? release.comparison.map((c) => ({ id: c.requirementId, review: c.review }))
    : release.affectedTests.map((t) => ({ id: t.scenarioId, review: t.review }));
  const unknown = options.ids.filter((id) => !items.some((i) => i.id === id));
  if (unknown.length > 0) return refuse(`Review refused: not in release ${release.releaseId}${options.decision === 'confirm' ? '' : "'s affected tests"}: ${unknown.join(', ')}`);
  const notPending = options.ids.filter((id) => items.find((i) => i.id === id)!.review !== 'pending');
  if (notPending.length > 0) return refuse(`Review refused: not pending in release ${release.releaseId}: ${notPending.join(', ')}`);

  const reviewer = options.reviewer.trim();
  const reason = options.reason.trim();
  const decidedAt = new Date().toISOString();
  const originals = new Map<string, TestScenario>();
  const planOf = new Map<string, string>();
  const updates = new Map<string, TestScenario>();
  const moves: { id: string; from: string; to: string }[] = [];
  if (options.decision !== 'confirm') {
    for (const [path, set] of plans) {
      for (const s of set.scenarios.filter((x) => options.ids.includes(x.scenarioId))) {
        originals.set(s.scenarioId, s);
        planOf.set(s.scenarioId, path);
      }
    }
    const notApproved = options.ids.filter((id) => originals.get(id)?.status !== 'approved' || !originals.get(id)?.approval);
    if (notApproved.length > 0) return refuse(`Review refused: not an approved scenario in the plans (retired scenarios are final): ${notApproved.map((id) => `${id} (${originals.get(id)?.status ?? 'not found'})`).join(', ')}`);
    // A kept test must still exist, or it silently stops running (audit B2).
    const missing = options.ids.map((id) => join(workspace, approvedFileOf(config, id))).find((f) => !existsSync(f));
    if (missing) return refuse(`Review refused: approved file ${missing} is missing`);
  }
  if (options.decision === 'retire') {
    for (const id of options.ids) {
      const from = join(workspace, approvedFileOf(config, id));
      const to = join(retiredDir, `${id}.spec.ts`);
      if (existsSync(to)) return refuse(`Review refused: ${to} already exists and is never overwritten`);
      moves.push({ id, from, to });
      updates.set(id, { ...originals.get(id)!, status: 'retired', retirement: { reviewer, decidedAt, reason, releaseId: release.releaseId } });
    }
    mkdirSync(retiredDir, { recursive: true });
  }

  const decided = new Set(options.ids);
  const updated = RELEASE_RECORD.parse({
    ...release,
    comparison: release.comparison.map((c) => (options.decision === 'confirm' && decided.has(c.requirementId) ? { ...c, review: 'reviewed' } : c)),
    affectedTests: release.affectedTests.map((t) => (options.decision !== 'confirm' && decided.has(t.scenarioId) ? { ...t, review: 'reviewed' } : t)),
    reviews: [...release.reviews, ...options.ids.map((itemId) => ({ itemId, action: options.decision, reviewer, decidedAt, reason }))],
  });

  // Moves files back, except those of scenarios whose plan still records them retired; returns the files kept.
  const undoMoves = (notRestored: readonly string[]) => {
    const kept = moves.filter((m) => notRestored.includes(planOf.get(m.id)!));
    for (const m of moves.filter((x) => !kept.includes(x) && existsSync(x.to))) renameSync(m.to, m.from);
    return kept.map((m) => m.to);
  };
  try {
    for (const m of moves) renameSync(m.from, m.to);
  } catch (err) {
    undoMoves([]);
    return refuse('Review failed: cannot move an approved file; nothing was changed', (err as Error).message);
  }
  const saved = savePlans(plans, updates);
  let failure = saved.ok ? null : saved;
  if (saved.ok) {
    const written = atomicWriteRegistry(releasePath(workspace, release.releaseId), updated);
    // The plans were saved, so they are written back as loaded.
    if (!written.success) failure = { ok: false, error: `cannot write the release record: ${written.error?.message}`, notRestored: restorePlans(plans, saved.written) };
  }
  if (failure) {
    // No file move may exist without its record (criterion 4).
    const kept = undoMoves(failure.notRestored);
    return refuse(`Review failed: ${failure.error}`, failure.notRestored.length === 0 ? 'Moved files were moved back to the approved folder.'
      : `Plan files left changed (they still record the retirement): ${failure.notRestored.join(', ')}. Files kept in tests/retired/ to match them: ${kept.join(', ')}. Other moved files were moved back to the approved folder.`);
  }

  console.log('');
  const verb = { confirm: 'confirmed', keep: 'kept (stays active)', retire: 'retired' }[options.decision];
  for (const id of options.ids) console.log(`  ${id}: ${verb}${options.decision === 'retire' ? ` → tests/retired/${id}.spec.ts` : ''}`);
  const pending = updated.comparison.filter((c) => c.review === 'pending').length + updated.affectedTests.filter((t) => t.review === 'pending').length;
  console.log(`  Still pending in release ${updated.releaseId}: ${pending}`);
  for (const t of updated.affectedTests.filter((x) => x.review === 'pending' && x.sections)) console.log(`    ${t.scenarioId}: ${sectionReasons(t).join('; ')}`);
  console.log('');
  return EXIT_SUCCESS;
}

/**
 * release report (Task R3, DEC-043 §3.6): compares the release's latest run with its previous
 * release's latest run, writes `releases/<id>-report.md` and exits 0 only with no regression,
 * no pending review and a passing latest run.
 */
export function executeReleaseReportCommand(options: ReleaseCreateOptions): number {
  if (!RELEASE_ID_PATTERN.test(options.releaseId)) return refuse(`Report refused: invalid release ID "${options.releaseId}"`);
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(`Report refused: ${err instanceof ConfigValidationError ? 'invalid' : 'cannot load'} project configuration`, (err as Error).message);
  }
  const workspace = config.projectWorkspace;
  let releases, plans;
  try {
    releases = loadReleases(workspace);
    plans = listPlans(config);
  } catch (err) {
    return refuse('Report refused: cannot read the project records', (err as Error).message);
  }
  const release = releases.find((r) => r.releaseId === options.releaseId);
  if (!release) return refuse(`Report refused: release ${options.releaseId} does not exist`);
  const previous = releases.find((r) => r.releaseId === release.previousReleaseId) ?? null;
  if (release.previousReleaseId && !previous) {
    // Without the baseline every test would count as new (audit B14).
    return refuse(`Report refused: previous release ${release.previousReleaseId} of release ${release.releaseId} is missing`,
      `${releasePath(workspace, release.previousReleaseId)} does not exist; restore it and try again.`);
  }

  const report = buildReleaseReport({
    release,
    previous,
    plans: plans.values(),
    isRetired: (file) => existsSync(join(workspace, 'tests', 'retired', basename(file))),
  });
  const target = join(workspace, 'releases', `${release.releaseId}-report.md`);
  try {
    writeFileSync(target, renderReleaseReport(report, previous, new Date().toISOString()), 'utf-8');
  } catch (err) {
    return refuse(`Report failed: cannot write ${target}`, (err as Error).message);
  }

  console.log('');
  console.log(`  Release ${release.releaseId} report: ${target}`);
  console.log(`  Latest run: ${report.latest ? `${report.latest.runId} (${runState(report.latest)})` : 'none'}`);
  if (report.latest?.ciRunUrl) console.log(`  Latest run CI address: ${report.latest.ciRunUrl}`);
  console.log(`  Baseline: ${report.baseline ? `${previous!.releaseId} run ${report.baseline.runId}` : 'no baseline'}`);
  if (report.baseline?.ciRunUrl) console.log(`  Baseline CI address: ${report.baseline.ciRunUrl}`);
  if (report.notCompared) console.log(`  ${report.notCompared}`);
  if (report.tests) {
    const counts = new Map<string, number>();
    for (const t of report.tests) counts.set(t.classification, (counts.get(t.classification) ?? 0) + 1);
    console.log(`  Tests: ${[...counts].map(([c, n]) => `${n} ${c}`).join(', ') || 'none'}`);
    for (const t of report.tests.filter((x) => x.classification === 'newly failing' && x.regression)) console.log(`  REGRESSION: ${t.title}${t.failedStep ? ` (failed at step: ${t.failedStep})` : ''}`);
    for (const t of report.tests) for (const step of t.newFailedSteps ?? []) console.log(`  NEW FAILURE: ${t.title} (failed at step: ${step})`);
    for (const t of report.tests) for (const step of t.failedSteps ?? []) console.log(`  FAILED STEP: ${t.title} › ${step}`);
    for (const t of report.tests.filter((x) => x.classification === 'not run')) console.log(`  NOT RUN: ${t.title}`);
  }
  console.log(`  Pending reviews: ${report.pending.length}; needs tests: ${report.needsTests.length === 0 ? 'none' : report.needsTests.join(', ')}`);
  console.log(`  Result: ${report.passed ? 'PASS' : 'FAIL'} (${report.regressions} regression(s))`);
  console.log('');
  return report.passed ? EXIT_SUCCESS : EXIT_FAILURE;
}

/**
 * release import-run (Task T16, DEC-050): appends to the local release record the runs of a downloaded record
 * (from a CI Release run) that it does not have yet, in the file's order, and changes nothing else. Refuses,
 * writing nothing, a file of another project, release or creation time, a release with a newer release, a run
 * that differs from the local run with its ID, and a run that finished before the local latest run.
 */
export function executeReleaseImportRunCommand(options: ReleaseImportRunOptions): number {
  if (!RELEASE_ID_PATTERN.test(options.releaseId)) return refuse(`Import refused: invalid release ID "${options.releaseId}"`);
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    return refuse(`Import refused: ${err instanceof ConfigValidationError ? 'invalid' : 'cannot load'} project configuration`, (err as Error).message);
  }
  const file = resolve(process.cwd(), options.file);
  let text;
  try {
    if (statSync(file).size > 5 * 1024 * 1024) return refuse(`Import refused: ${file} is larger than 5 MB`);
    text = readFileSync(file, 'utf-8');
  } catch (err) {
    return refuse(`Import refused: cannot read ${file}`, (err as Error).message);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return refuse(`Import refused: ${file} is not valid JSON`, (err as Error).message);
  }
  const parsed = RELEASE_RECORD.safeParse(json);
  if (!parsed.success) return refuse(`Import refused: ${file} is not a valid release record`, parsed.error.message);
  const incoming = parsed.data;
  if (incoming.projectId !== config.projectId) return refuse(`Import refused: the file is a record of project ${incoming.projectId}, not ${config.projectId}`);
  if (incoming.releaseId !== options.releaseId) return refuse(`Import refused: the file is a record of release ${incoming.releaseId}, not ${options.releaseId}`);
  let releases;
  try {
    releases = loadReleases(config.projectWorkspace);
  } catch (err) {
    return refuse('Import refused: cannot read the release records', (err as Error).message);
  }
  const local = releases.find((r) => r.releaseId === options.releaseId);
  if (!local) return refuse(`Import refused: release ${options.releaseId} does not exist locally`);
  if (incoming.createdAt !== local.createdAt) {
    return refuse(`Import refused: release ${local.releaseId} in the file was created at ${incoming.createdAt}, the local one at ${local.createdAt}`, 'It is another release with the same ID.');
  }
  // As for run --release (audit B6): a run added to an older release would replace the baseline of the release after it.
  const newer = releases.filter((r) => r.createdAt > local.createdAt).map((r) => r.releaseId);
  if (newer.length > 0) return refuse(`Import refused: release ${local.releaseId} already has a newer release: ${newer.join(', ')}`);
  // Both records come from RELEASE_RECORD, so equal runs serialize alike.
  const localRuns = new Map(local.runs.map((r) => [r.runId, JSON.stringify(r)]));
  const differing = incoming.runs.find((r) => localRuns.has(r.runId) && localRuns.get(r.runId) !== JSON.stringify(r));
  if (differing) return refuse(`Import refused: run ${differing.runId} in the file differs from the local run with the same ID`);
  const added = incoming.runs.filter((r) => !localRuns.has(r.runId));
  if (added.length === 0) {
    console.log('');
    console.log(`  Nothing imported: release ${local.releaseId} already has every run in ${file}.`);
    console.log('');
    return EXIT_SUCCESS;
  }
  const latest = local.runs.at(-1);
  const older = latest && added.find((r) => r.finishedAt < latest.finishedAt);
  if (older) return refuse(`Import refused: run ${older.runId} finished before the local latest run ${latest.runId} (${latest.finishedAt}); start a new Release run.`);
  const target = releasePath(config.projectWorkspace, local.releaseId);
  const written = atomicWriteRegistry(target, RELEASE_RECORD.parse({ ...local, runs: [...local.runs, ...added] }));
  if (!written.success) return refuse(`Import failed: cannot write ${target}`, written.error?.message);

  console.log('');
  for (const r of added) console.log(`  Imported run ${r.runId} (${r.runStatus}, ${r.tests.length} tests, CI: ${r.ciRunUrl ?? 'no CI address'})`);
  const rest = (r: ReleaseRecord) => JSON.stringify({ ...r, runs: [] });
  if (rest(incoming) !== rest(local)) console.log('  The rest of the file (reviews and other fields) differs from the local record; only its runs were imported, and the rest of the local record was kept.');
  console.log(`  Release ${local.releaseId} updated: ${target}`);
  console.log(`  Next: run release report --config ${options.configPath} --release ${local.releaseId}, then commit releases/${local.releaseId}.json and its report.`);
  console.log('');
  return EXIT_SUCCESS;
}
