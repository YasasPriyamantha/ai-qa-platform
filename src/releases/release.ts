/**
 * Release records and deterministic requirement comparison (Task R1, DEC-043 §1–§3).
 *
 * A release is `<workspace>/releases/<release-id>.json`, created once and never
 * overwritten. It snapshots the requirement registry, compares it by author-assigned
 * ID with the previous release (the most recently created one) and flags approved
 * tests linked to changed, retired, missing or unresolved requirements. No AI.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { z } from '../model-providers/index.js';
import type { RunResult } from '../reporting/index.js';
import type { DocumentRegistry } from '../documents/index.js';
import { getCurrentVersion } from '../documents/index.js';
import type { RequirementWithHistory, SourceReference } from '../requirements/index.js';
import type { ScenarioSet } from '../planning/scenario.js';

/** 1–32 characters: lowercase letters, digits, `.` and `-`, starting with a letter or digit (§3.1). */
export const RELEASE_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{0,31}$/;

const CLASSIFICATIONS = ['new', 'changed', 'unchanged', 'retired', 'unresolved', 'missing'] as const;
type Classification = (typeof CLASSIFICATIONS)[number];

/** Classifications whose requirement and linked approved tests need review (§3.3). */
const FLAGGED: readonly Classification[] = ['changed', 'retired', 'missing', 'unresolved'];

const snapshotEntry = z.object({
  requirementId: z.string(),
  status: z.enum(['active', 'retired']),
  unresolved: z.boolean(),
  contentVersion: z.number().int().positive(),
  sourceContentHash: z.string(),
}).strict();

type SnapshotEntry = z.infer<typeof snapshotEntry>;

/**
 * A run's CI address (`ciRunUrl`, DEC-050): an https: URL without a user name or password. Whitespace and
 * control characters are refused too, because the URL parser would drop them silently and they would reach the report.
 */
export function isCiRunUrl(value: string): boolean {
  if (/[\s\x00-\x1f\x7f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

export const RELEASE_RECORD = z.object({
  schemaVersion: z.literal(1),
  releaseId: z.string().regex(RELEASE_ID_PATTERN),
  projectId: z.string(),
  createdAt: z.string(),
  previousReleaseId: z.string().nullable(),
  target: z.object({ baseUrl: z.string(), environment: z.string() }).strict(),
  documents: z.array(z.object({ documentId: z.string(), contentHash: z.string() }).strict()),
  requirements: z.array(snapshotEntry),
  comparison: z.array(z.object({
    requirementId: z.string(),
    classification: z.enum(CLASSIFICATIONS),
    previousContentVersion: z.number().int().positive().nullable(),
    currentContentVersion: z.number().int().positive(),
    /** `pending` for flagged changes awaiting confirmation, `reviewed` once confirmed; null otherwise. */
    review: z.enum(['pending', 'reviewed']).nullable(),
  }).strict()),
  affectedTests: z.array(z.object({
    scenarioId: z.string(),
    approvedFile: z.string(),
    requirements: z.array(z.object({ requirementId: z.string(), classification: z.enum(CLASSIFICATIONS) }).strict()),
    review: z.enum(['pending', 'reviewed']),
  }).strict()),
  /** Active, resolved requirements, whatever their classification, without an approved test for their current content version. */
  needsTests: z.array(z.string()),
  /** One entry per decision of `release review` (Task R2): `confirm` for a requirement, `keep` or `retire` for a scenario. */
  reviews: z.array(z.object({
    itemId: z.string(),
    action: z.enum(['confirm', 'keep', 'retire']),
    reviewer: z.string(),
    decidedAt: z.string(),
    reason: z.string(),
  }).strict()),
  /** One summary per `run --release` (Task R3, §3.5); the Playwright artifacts stay git-ignored. */
  runs: z.array(z.object({
    runId: z.string(),
    finishedAt: z.string(),
    runStatus: z.enum(['passed', 'failed', 'timed_out', 'infrastructure_error']),
    reportStatus: z.enum(['complete', 'partial', 'failed']),
    /** The address of the CI run that produced this run (DEC-050); absent for local runs and older records. */
    ciRunUrl: z.string().refine(isCiRunUrl, 'must be an https: URL without a user name or password').optional(),
    tests: z.array(z.object({
      /** Relative to the project's test folder, as in the Playwright report. */
      file: z.string(),
      title: z.string(),
      scenarioId: z.string().nullable(),
      status: z.enum(['passed', 'failed', 'skipped', 'interrupted']),
      /** The step a failed test failed at, as in the run summary; absent when unknown and in older records. */
      failedStep: z.string().optional(),
    }).strict()),
  }).strict()),
}).strict();

export type ReleaseRecord = z.infer<typeof RELEASE_RECORD>;
export type ReleaseRun = ReleaseRecord['runs'][number];

/**
 * The release summary of a reconciled run (§3.5): statuses and per-test results from the parsed report.
 * A complete report whose output was not fully collected is recorded as `partial`, so it counts as blocked (audit B10).
 */
export function summarizeRun(runId: string, finishedAt: string, result: RunResult): ReleaseRun {
  const scenarioOf = (file: string) => /^(SCN-\d{4,})\.spec\.ts$/.exec(basename(file))?.[1] ?? null;
  const report = result.parsedReport;
  const outputIncomplete = result.additionalFindings.some((f) => f.code === 'output_incomplete');
  return {
    runId,
    finishedAt,
    runStatus: result.runStatus,
    reportStatus: outputIncomplete && result.reportStatus === 'complete' ? 'partial' : result.reportStatus,
    tests: [
      ...(report?.tests ?? []).map((t) => ({
        file: t.file, title: t.title, scenarioId: scenarioOf(t.file), status: t.status,
        ...(t.failedStep !== undefined && { failedStep: t.failedStep }),
      })),
      ...(report?.interruptedTests ?? []).map((t) => ({ file: t.file, title: t.title, scenarioId: scenarioOf(t.file), status: 'interrupted' as const })),
    ],
  };
}

const releasesDir = (workspace: string) => join(workspace, 'releases');
export const releasePath = (workspace: string, releaseId: string) => join(releasesDir(workspace), `${releaseId}.json`);

/** All release records of a workspace; throws when one cannot be read or parsed. */
export function loadReleases(workspace: string): ReleaseRecord[] {
  const dir = releasesDir(workspace);
  return (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : []).map((file) => {
    try {
      return RELEASE_RECORD.parse(JSON.parse(readFileSync(join(dir, file), 'utf-8')));
    } catch (err) {
      throw new Error(`cannot read release record ${join(dir, file)}: ${(err as Error).message}`);
    }
  });
}

/** Snapshot lines, numbered as `requirements propose` numbers them, with runs of spaces and tabs reduced and trimmed. */
const normalisedLines = (text: string) => text.replace(/\r?\n$/, '').split(/\r?\n/)
  .map((line) => line.replace(/[ \t]+/g, ' ').replace(/^ | $/g, ''));

/**
 * Whether the lines `lineRange` of `sourceText`, without blank lines around them, are still in `currentText` as
 * consecutive whole lines. Only spacing inside a line may differ, so a re-wrapped paragraph is not present.
 */
export function isSourceTextPresent(sourceText: string, lineRange: SourceReference['lineRange'], currentText: string): boolean {
  const source = normalisedLines(sourceText);
  if (!lineRange || lineRange.start < 1 || lineRange.end > source.length) return false;
  const block = source.slice(lineRange.start - 1, lineRange.end);
  while (block[0] === '') block.shift();
  while (block.at(-1) === '') block.pop();
  if (block.length === 0) return false;
  const current = normalisedLines(currentText);
  return current.some((_, at) => block.every((line, i) => current[at + i] === line));
}

/** Build a new release record from the registries, the plan files and the previous release. */
export function buildReleaseRecord(input: {
  releaseId: string;
  projectId: string;
  target: ReleaseRecord['target'];
  documentRegistry: DocumentRegistry;
  requirements: Record<string, RequirementWithHistory>;
  plans: Iterable<ScenarioSet>;
  previous: ReleaseRecord | null;
  /** Whether a requirement recorded at an older document version is still in the current one; without it, none is. */
  isSourcePresent?: (requirement: RequirementWithHistory) => boolean;
}): ReleaseRecord {
  const currentHashes = new Map<string, string>();
  for (const [documentId, record] of Object.entries(input.documentRegistry.documents)) {
    const version = getCurrentVersion(record);
    if (version) currentHashes.set(documentId, version.contentHash);
  }

  const snapshot: SnapshotEntry[] = Object.values(input.requirements)
    .map((r) => ({
      requirementId: r.requirementId,
      status: r.status,
      unresolved: r.unresolved !== undefined,
      contentVersion: (r.history?.length ?? 0) + 1,
      sourceContentHash: r.sourceReference.contentHash,
    }))
    .sort((a, b) => a.requirementId.localeCompare(b.requirementId));

  // Import rewrites the source hash of every requirement still in the document, but nothing rewrites it for a
  // requirement accepted from an AI proposal (audit B1). So an active requirement with another hash than its
  // document's current version is absent from it only if its source text is not in that version either.
  const missing = new Set(Object.values(input.requirements)
    .filter((r) => r.status === 'active' && r.sourceReference.contentHash !== currentHashes.get(r.sourceReference.documentId)
      && !input.isSourcePresent?.(r))
    .map((r) => r.requirementId));
  const before = new Map(input.previous?.requirements.map((r) => [r.requirementId, r]) ?? []);
  const comparison = snapshot.map((cur) => {
    const prev = before.get(cur.requirementId);
    const classification = classify(cur, prev, input.previous !== null, missing.has(cur.requirementId));
    return {
      requirementId: cur.requirementId,
      classification,
      previousContentVersion: prev?.contentVersion ?? null,
      currentContentVersion: cur.contentVersion,
      review: FLAGGED.includes(classification) ? ('pending' as const) : null,
    };
  });
  const classOf = new Map(comparison.map((c) => [c.requirementId, c.classification]));
  const versionOf = new Map(snapshot.map((r) => [r.requirementId, r.contentVersion]));

  const plans = [...input.plans];
  const approved = plans.flatMap((p) => p.scenarios).filter((s) => s.status === 'approved' && s.approval);
  // A test planned at a changed requirement's new content version already tests the change (audit B13);
  // the content version of a retired, missing or unresolved requirement says nothing about its tests.
  const affectedTests = approved
    .filter((s) => s.requirementIds.some((id) => FLAGGED.includes(classOf.get(id)!)
      && !(classOf.get(id) === 'changed' && s.requirementVersions[id] === versionOf.get(id))))
    .map((s) => ({
      scenarioId: s.scenarioId,
      approvedFile: s.approval!.approvedFile,
      requirements: s.requirementIds.filter((id) => classOf.has(id)).map((id) => ({ requirementId: id, classification: classOf.get(id)! })),
      review: 'pending' as const,
    }));

  return {
    schemaVersion: 1,
    releaseId: input.releaseId,
    projectId: input.projectId,
    createdAt: new Date().toISOString(),
    previousReleaseId: input.previous?.releaseId ?? null,
    target: input.target,
    documents: [...currentHashes].map(([documentId, contentHash]) => ({ documentId, contentHash })),
    requirements: snapshot,
    comparison,
    affectedTests,
    needsTests: findNeedsTests({ requirements: snapshot }, plans),
    reviews: [],
    runs: [],
  };
}

/**
 * "Needs tests" (§3.3): the release's active, resolved requirements, whatever their classification, with no
 * approved scenario at their content version in the release, so a requirement left without a test in one
 * release is listed in the next too (audit B3). Used by `release create` and `release report`; never a gate.
 */
export function findNeedsTests(release: Pick<ReleaseRecord, 'requirements'>, plans: Iterable<ScenarioSet>): string[] {
  const approved = [...plans].flatMap((p) => p.scenarios).filter((s) => s.status === 'approved' && s.approval);
  return release.requirements
    .filter((r) => r.status === 'active' && !r.unresolved)
    .filter((r) => !approved.some((s) => s.requirementVersions[r.requirementId] === r.contentVersion))
    .map((r) => r.requirementId);
}

/** §3.2; the first release of a project has no previous release, so everything is `new`. */
function classify(cur: SnapshotEntry, prev: SnapshotEntry | undefined, hasPrevious: boolean, missing: boolean): Classification {
  if (!hasPrevious || !prev) return 'new';
  if (prev.status === 'active' && cur.status === 'retired') return 'retired';
  if (cur.unresolved && !prev.unresolved) return 'unresolved';
  if (missing) return 'missing';
  if (cur.contentVersion > prev.contentVersion) return 'changed';
  return 'unchanged';
}
