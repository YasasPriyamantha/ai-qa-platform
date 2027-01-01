/**
 * Release report (Task R3, DEC-043 §3.6): the latest run of a release compared with the
 * latest run of its previous release (the baseline). Deterministic; no AI.
 */

import { basename } from 'node:path';
import type { ScenarioSet } from '../planning/scenario.js';
import { findNeedsTests, sectionChanges, sectionReasons } from './release.js';
import type { ReleaseRecord, ReleaseRun } from './release.js';

type TestClass = 'still passing' | 'newly failing' | 'still failing' | 'fixed' | 'new' | 'retired' | 'not run' | 'skipped';

export interface ReportTest {
  file: string;
  title: string;
  scenarioId: string | null;
  baseline: string | null;
  latest: string | null;
  classification: TestClass;
  /** For `newly failing`, and `still failing` with new failed steps: a regression when every linked requirement and screen section is unchanged (none linked counts as unchanged). */
  regression: boolean | null;
  /** Linked requirements that are not unchanged, as `REQ-… (changed)`, and screen sections that changed or were removed in this release. */
  requirementChanges: string[];
  /** The step the test failed at in the latest run, when known. */
  failedStep?: string;
  /** The titles of every step the test failed at in the latest run, when known. */
  failedSteps?: string[];
  /** For `still failing` only: those of `failedSteps` that the baseline did not fail at; absent when it recorded no step. */
  newFailedSteps?: string[];
}

/** The titles of the steps a recorded test failed at; a record from before Phase 10 T4 has only the first. */
const failedStepsOf = (t: ReleaseRun['tests'][number] | undefined): string[] =>
  t?.failedSteps?.map((step) => step.title) ?? (t?.failedStep !== undefined ? [t.failedStep] : []);

/** `blocked` for a run that is not clean (timed out, infrastructure error or an incomplete report); never passing. */
export function runState(run: ReleaseRun): 'passed' | 'failed' | 'blocked' {
  if (run.reportStatus !== 'complete' || (run.runStatus !== 'passed' && run.runStatus !== 'failed')) return 'blocked';
  return run.runStatus;
}

export interface ReleaseReport {
  release: ReleaseRecord;
  latest: ReleaseRun | null;
  baseline: ReleaseRun | null;
  /** Null when the tests were not compared; the reason is in `notCompared`. */
  tests: ReportTest[] | null;
  notCompared: string | null;
  regressions: number;
  pending: string[];
  /** Recomputed from the current plan files; the list stored in the release record is left unchanged. */
  needsTests: string[];
  passed: boolean;
}

export function buildReleaseReport(input: {
  release: ReleaseRecord;
  previous: ReleaseRecord | null;
  plans: Iterable<ScenarioSet>;
  /** Whether a test file (as in the run summary) was retired into tests/retired/. */
  isRetired: (file: string) => boolean;
}): ReleaseReport {
  const { release, previous } = input;
  const plans = [...input.plans];
  const latest = release.runs.at(-1) ?? null;
  const baselineRun = previous?.runs.at(-1) ?? null;
  const baseline = baselineRun && runState(baselineRun) !== 'blocked' ? baselineRun : null;
  const pending = [
    ...release.comparison.filter((c) => c.review === 'pending').map((c) => `${c.requirementId} (${c.classification}): confirm the requirement change`),
    ...release.affectedTests.filter((t) => t.review === 'pending').map((t) => `${t.scenarioId} (${[...t.requirements.map((r) => `${r.requirementId} ${r.classification}`), ...sectionReasons(t)].join(', ')}): keep or retire the test`),
  ];

  let notCompared: string | null = null;
  if (!latest) notCompared = `Release ${release.releaseId} has no run yet. Run: run --config <…> --release ${release.releaseId}`;
  else if (runState(latest) === 'blocked') notCompared = `The latest run is blocked (${latest.runStatus}, report ${latest.reportStatus}); its tests are not compared.`;

  let tests: ReportTest[] | null = null;
  if (latest && !notCompared) {
    const scenarios = plans.flatMap((p) => p.scenarios);
    const scenarioOf = new Map(scenarios.map((s) => [s.scenarioId, s]));
    const changedSections = sectionChanges(release, previous);
    const classOf = new Map(release.comparison.map((c) => [c.requirementId, c.classification]));
    const changesOf = (scenarioId: string | null) => {
      const s = scenarioOf.get(scenarioId ?? '');
      return [
        ...(s?.requirementIds ?? []).filter((id) => classOf.get(id) !== 'unchanged').map((id) => `${id} (${classOf.get(id) ?? 'not in release'})`),
        ...Object.keys(s?.sectionVersions ?? {}).filter((id) => changedSections.has(id)).map((id) => `${id} (screen ${changedSections.get(id)!.status === 'removed' ? 'section removed' : 'text changed'})`),
      ];
    };
    // Tests match by file; the title only tells apart several tests in one file.
    const key = (t: { file: string; title: string }) => `${t.file}\n${t.title}`;
    const before = new Map((baseline?.tests ?? []).map((t) => [key(t), t]));
    const now = new Map(latest.tests.map((t) => [key(t), t]));
    tests = [...new Set([...before.keys(), ...now.keys()])].map((k) => {
      const b = before.get(k);
      const c = now.get(k);
      const t = (c ?? b)!;
      const changes = changesOf(t.scenarioId);
      let classification: TestClass;
      if (!b) classification = 'new';
      else if (!c) classification = input.isRetired(t.file) ? 'retired' : 'not run';
      else if (b.status === 'passed') classification = c.status === 'passed' ? 'still passing' : 'newly failing';
      // A skipped test was not checked, so it is neither fixed nor still failing (audit B16); passed → skipped stays newly failing.
      else if (b.status === 'skipped' || c.status === 'skipped') classification = 'skipped';
      else classification = c.status === 'passed' ? 'fixed' : 'still failing';
      const failedSteps = failedStepsOf(c);
      const known = failedStepsOf(b);
      const newFailedSteps = classification === 'still failing' && known.length > 0 ? failedSteps.filter((title) => !known.includes(title)) : [];
      return {
        file: t.file,
        title: t.title,
        scenarioId: t.scenarioId,
        baseline: b?.status ?? null,
        latest: c?.status ?? null,
        classification,
        regression: classification === 'newly failing' || newFailedSteps.length > 0 ? changes.length === 0 : null,
        requirementChanges: changes,
        ...(c?.failedStep !== undefined && { failedStep: c.failedStep }),
        ...(failedSteps.length > 0 && { failedSteps }),
        ...(newFailedSteps.length > 0 && { newFailedSteps }),
      };
    });
    // An approved test missing from the latest run is not run, also when the baseline never ran it (audit B2, T18).
    // The plans are today's, so only tests approved before the latest run finished count (runs have no start time).
    const ran = new Set(latest.tests.map((t) => basename(t.file)));
    const listed = new Set(tests.map((t) => basename(t.file)));
    for (const s of scenarios) {
      if (s.status !== 'approved' || !s.approval || !(Date.parse(s.approval.decidedAt) < Date.parse(latest.finishedAt))) continue;
      const file = basename(s.approval.approvedFile);
      if (ran.has(file) || listed.has(file)) continue;
      listed.add(file);
      tests.push({
        file, title: `${file} > ${s.scenarioId}: ${s.title}`, scenarioId: s.scenarioId, baseline: null, latest: null,
        classification: 'not run', regression: null, requirementChanges: changesOf(s.scenarioId),
      });
    }
  }
  const regressions = tests?.filter((t) => t.regression).length ?? 0;
  // A baseline or approved test that is neither run nor retired has silently stopped running (audit B2).
  const notRun = tests?.filter((t) => t.classification === 'not run').length ?? 0;
  return {
    release, latest, baseline, tests, notCompared, regressions, pending, needsTests: findNeedsTests(release, plans),
    passed: regressions === 0 && notRun === 0 && pending.length === 0 && latest !== null && runState(latest) === 'passed',
  };
}

const cell = (s: string) => s.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');

/** Markdown for `releases/<id>-report.md`: headings and tables, no ANSI codes. */
export function renderReleaseReport(report: ReleaseReport, previous: ReleaseRecord | null, generatedAt: string): string {
  const { release, latest, baseline } = report;
  const baselineRun = previous?.runs.at(-1) ?? null;
  const notRun = report.tests?.filter((t) => t.classification === 'not run') ?? [];
  const lines: string[] = [
    `# Release report: ${release.releaseId}`,
    '',
    `Project: ${release.projectId} · Previous release: ${release.previousReleaseId ?? 'none (first release)'} · Generated: ${generatedAt}`,
    '',
    '## Result',
    '',
    `**${report.passed ? 'PASS' : 'FAIL'}**: ${report.regressions} regression(s), ${report.pending.length} pending review(s), latest run ${latest ? runState(latest) : 'missing'}${notRun.length ? `; not run: ${notRun.map((t) => t.scenarioId ?? t.title).join(', ')}` : ''}.`,
    '',
    '## Runs',
    '',
    '| Run | Release | Run ID | Finished | Run status | Report | Clean |',
    '|---|---|---|---|---|---|---|',
  ];
  const runRow = (label: string, releaseId: string, run: ReleaseRun | null) =>
    run
      ? `| ${label} | ${releaseId} | ${run.runId} | ${run.finishedAt} | ${run.runStatus} | ${run.reportStatus} | ${runState(run) === 'blocked' ? 'no (blocked)' : 'yes'} |`
      : `| ${label} | ${releaseId} | none | | | | |`;
  lines.push(runRow('Latest', release.releaseId, latest));
  if (previous) lines.push(runRow('Baseline', previous.releaseId, baselineRun));
  lines.push('');
  // The CI runs that produced the runs in the table, when they came from CI (DEC-050).
  const ciLines = [
    ...(latest?.ciRunUrl ? [`- Latest run CI address: ${latest.ciRunUrl}`] : []),
    ...(baselineRun?.ciRunUrl ? [`- Baseline run CI address: ${baselineRun.ciRunUrl}`] : []),
  ];
  if (ciLines.length > 0) lines.push(...ciLines, '');
  if (!previous) lines.push('No baseline: this release has no previous release.', '');
  else if (!baselineRun) lines.push(`No baseline: release ${previous.releaseId} has no run.`, '');
  else if (!baseline) lines.push(`No baseline: the latest run of release ${previous.releaseId} is blocked.`, '');

  lines.push('## Tests', '');
  if (report.notCompared || !report.tests) {
    lines.push(report.notCompared ?? '', '');
  } else {
    lines.push('| Test | Scenario | Baseline | Latest | Classification |', '|---|---|---|---|---|');
    for (const t of report.tests) {
      const skip = t.latest === 'skipped' ? 'skipped' : t.baseline === 'skipped' ? 'skipped in baseline' : null;
      let detail: string = t.classification !== 'newly failing' ? t.classification
        : t.regression ? '**newly failing: regression**' : `newly failing: affected by requirement change (${t.requirementChanges.join(', ')})`;
      if (t.classification === 'skipped') detail = skip!;
      else if (skip) detail += ` (${skip})`;
      lines.push(`| ${cell(t.title)} | ${t.scenarioId ?? 'none'} | ${t.baseline ?? '-'} | ${t.latest ?? '-'} | ${detail} |`);
    }
    lines.push('');
    const failedAt = [
      ...report.tests.filter((t) => t.classification === 'newly failing' && t.regression && t.failedStep).map((t) => `- REGRESSION: ${cell(t.title)} (failed at step: ${cell(t.failedStep!)})`),
      ...report.tests.flatMap((t) => (t.newFailedSteps ?? []).map((step) => `- NEW FAILURE: ${cell(t.title)} (failed at step: ${cell(step)})`)),
    ];
    if (failedAt.length > 0) lines.push(...failedAt, '');
    const failedSteps = report.tests.flatMap((t) => (t.failedSteps ?? []).map((step) => `- ${cell(t.title)} › ${cell(step)}`));
    if (failedSteps.length > 0) lines.push('## Failed steps', '', ...failedSteps, '');
  }

  lines.push('## Requirement changes', '', '| Requirement | Classification | Content version | Review |', '|---|---|---|---|');
  for (const c of release.comparison.filter((x) => x.classification !== 'unchanged')) {
    lines.push(`| ${c.requirementId} | ${c.classification} | ${c.previousContentVersion ?? '-'} → ${c.currentContentVersion} | ${c.review ?? '-'} |`);
  }
  lines.push('', `Unchanged requirements: ${release.comparison.filter((x) => x.classification === 'unchanged').length}`, '');
  lines.push('## Pending reviews', '', ...(report.pending.length ? report.pending.map((p) => `- ${p}`) : ['None.']), '');
  lines.push('## Needs tests', '', ...(report.needsTests.length ? report.needsTests.map((id) => `- ${id}`) : ['None.']), '');
  return lines.join('\n');
}
