/**
 * Release records and deterministic requirement comparison (Task R1, DEC-043 §1–§3).
 *
 * A release is `<workspace>/releases/<release-id>.json`, created once and never
 * overwritten. It snapshots the requirement registry, compares it by author-assigned
 * ID with the previous release (the most recently created one) and flags approved
 * tests linked to changed, retired, missing or unresolved requirements, and those planned
 * from screen text that changed or was removed (DEC-051 item 4). No AI.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { z } from '../model-providers/index.js';
import type { RunResult } from '../reporting/index.js';
import type { DocumentRegistry } from '../documents/index.js';
import { getCurrentVersion } from '../documents/index.js';
import type { JourneyRecords, RequirementWithHistory, SectionRecords, SourceReference } from '../requirements/index.js';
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

const versionAndStatus = { contentVersion: z.number().int().positive(), status: z.enum(['active', 'retired']) };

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
  /** Every screen section and every journey; absent without them and in records made before Phase 9 task P11. */
  sections: z.array(z.object({ sectionId: z.string(), ...versionAndStatus }).strict()).optional(),
  journeys: z.array(z.object({ journeyKey: z.string(), journeyId: z.string(), ...versionAndStatus }).strict()).optional(),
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
    /** The changed or removed screen sections the test was planned from; absent when there are none. */
    sections: z.array(z.object({
      sectionId: z.string(),
      recordedVersion: z.number().int().positive(),
      currentVersion: z.number().int().positive(),
      status: z.enum(['changed', 'removed']),
    }).strict()).optional(),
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
      /** The first step a failed test failed at, as in the run summary; absent when unknown and in older records. */
      failedStep: z.string().optional(),
      /** Every step a failed test failed at, with its cleaned error; absent when unknown and in records made before Phase 10 T4. */
      failedSteps: z.array(z.object({ title: z.string(), error: z.string() }).strict()).optional(),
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
        ...(t.failedSteps !== undefined && { failedSteps: t.failedSteps }),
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

/**
 * The sections of a release that changed, or were removed, since its previous release. A section the previous record
 * does not have is neither, so the first release with a snapshot has none.
 */
export function sectionChanges(release: Pick<ReleaseRecord, 'sections'>, previous: Pick<ReleaseRecord, 'sections'> | null) {
  const before = new Map(previous?.sections?.map((s) => [s.sectionId, s]) ?? []);
  const changes = new Map<string, { status: 'changed' | 'removed'; currentVersion: number }>();
  for (const { sectionId, contentVersion, status } of release.sections ?? []) {
    const prev = before.get(sectionId);
    if (!prev) continue;
    if (status === 'retired' && prev.status === 'active') changes.set(sectionId, { status: 'removed', currentVersion: contentVersion });
    if (status === 'active' && contentVersion !== prev.contentVersion) changes.set(sectionId, { status: 'changed', currentVersion: contentVersion });
  }
  return changes;
}

/** Why a test is affected by screen text, one line per section; empty when it is not. */
export const sectionReasons = (test: ReleaseRecord['affectedTests'][number]): string[] => (test.sections ?? []).map((s) => (s.status === 'removed'
  ? `screen section removed: ${s.sectionId}`
  : `screen text changed: ${s.sectionId} (version ${s.recordedVersion} → ${s.currentVersion})`));

/** Build a new release record from the registries, the plan files and the previous release. */
export function buildReleaseRecord(input: {
  releaseId: string;
  projectId: string;
  target: ReleaseRecord['target'];
  documentRegistry: DocumentRegistry;
  requirements: Record<string, RequirementWithHistory>;
  /** Screen sections and journeys by ID; empty in a project without them. */
  sections?: SectionRecords;
  journeys?: JourneyRecords;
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

  const sections = Object.values(input.sections ?? {}).map(({ sectionId, contentVersion, status }) => ({ sectionId, contentVersion, status }));
  const journeys = Object.values(input.journeys ?? {}).map(({ journeyKey, journeyId, contentVersion, status }) => ({ journeyKey, journeyId, contentVersion, status }));
  const changedSections = sectionChanges({ sections }, input.previous);
  // As for requirements below, a test planned at a changed section's current version already tests the new text.
  const affectedSections = (s: ScenarioSet['scenarios'][number]) => Object.entries(s.sectionVersions ?? {}).flatMap(([sectionId, recordedVersion]) => {
    const change = changedSections.get(sectionId);
    return change && !(change.status === 'changed' && change.currentVersion === recordedVersion) ? [{ sectionId, recordedVersion, ...change }] : [];
  });

  const plans = [...input.plans];
  const approved = plans.flatMap((p) => p.scenarios).filter((s) => s.status === 'approved' && s.approval);
  // A test planned at a changed requirement's new content version already tests the change (audit B13);
  // the content version of a retired, missing or unresolved requirement says nothing about its tests.
  const affectedTests = approved
    .map((s) => ({ s, sections: affectedSections(s) }))
    .filter(({ s, sections: changed }) => changed.length > 0 || s.requirementIds.some((id) => FLAGGED.includes(classOf.get(id)!)
      && !(classOf.get(id) === 'changed' && s.requirementVersions[id] === versionOf.get(id))))
    .map(({ s, sections: changed }) => ({
      scenarioId: s.scenarioId,
      approvedFile: s.approval!.approvedFile,
      requirements: s.requirementIds.filter((id) => classOf.has(id)).map((id) => ({ requirementId: id, classification: classOf.get(id)! })),
      ...(changed.length > 0 && { sections: changed }),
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
    ...(sections.length > 0 && { sections }),
    ...(journeys.length > 0 && { journeys }),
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
