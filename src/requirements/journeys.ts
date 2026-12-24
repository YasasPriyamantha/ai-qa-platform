/**
 * Journeys (Phase 9 task P11, DEC-051 items 3 and 14): requirements/journeys.json holds each journey of a journeys
 * document with its own content version, its steps' actors matched to the project's actors, and its problems. The
 * requirement registry is only read. A project without such a document never gets the file; a missing file means no journeys.
 */

import { existsSync, readFileSync } from 'node:fs';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { getProjectStoragePaths } from '../projects/storage.js';
import type { ActorProfile } from '../projects/index.js';
import {
  foldName, journeyDocument, parseJourneyDocument,
  type JourneyActor, type JourneyContent, type JourneyDocument, type JourneyProblem, type JourneyStep, type ParsedJourney,
} from './journey-parser.js';
import { importFailure, isActiveId, loadImportInputs, loadRequirementRegistry, readVerifiedSnapshot, type ImportFailure, type ImportOptions, type RequirementRegistryWithHistory } from './registry.js';
import { foldTypography, sectionIdOf } from './screen-parser.js';
import type { SourceReference } from './types.js';

/** The matched actor's ID; null when none or several match (j6), or a step has no actor. */
type Matched<T> = T & { actorId: string | null };
type StoredContent = JourneyContent<Matched<JourneyActor>, Matched<JourneyStep>>;

export interface JourneyRecord extends StoredContent {
  /** `<documentId>#<journeyId>` */
  journeyKey: string;
  journeyId: string;
  documentId: string;
  contentVersion: number;
  /** Of the last import; a journey with problems is stored, but not planned. */
  problems: JourneyProblem[];
  sourceReference: SourceReference;
  /** `retired` once the journey is gone from its document. */
  status: 'active' | 'retired';
  /** Superseded versions, newest first. */
  history: Array<StoredContent & { contentVersion: number; sourceReference: SourceReference; supersededAt: string }>;
}

export type JourneyRecords = Readonly<Record<string, JourneyRecord>>;

/** The IDs of the journeys an import added (or brought back), gave a new content version, and retired. */
export interface JourneyChanges { added: string[]; changed: string[]; retired: string[] }

/**
 * The project's journeys by key; empty without a journeys file.
 *
 * @throws Error when the file cannot be read or has another schema version
 */
export function loadJourneys(projectWorkspace: string): JourneyRecords {
  const path = getProjectStoragePaths(projectWorkspace).requirementsJourneysPath;
  if (!existsSync(path)) return {};
  let stored: { schemaVersion?: unknown; journeys?: Record<string, JourneyRecord> };
  try {
    stored = JSON.parse(readFileSync(path, 'utf-8'));
  } catch (err) {
    throw new Error(`Cannot read the journeys ${path}: ${(err as Error).message}`);
  }
  if (stored.schemaVersion !== '1.0' || !stored.journeys) throw new Error(`Unsupported journeys file ${path}`);
  return stored.journeys;
}

/** The IDs of the actors a name stands for: by ID, name or alias. A step's "the" is not part of its name, so an alias may have it. */
function matchActor(name: string, actors: readonly ActorProfile[]): string[] {
  const wanted = foldName(name);
  return actors.filter((a) => [a.actorId, a.name, ...a.aliases].map(foldName).some((n) => n === wanted || n === `the ${wanted}`)).map((a) => a.actorId);
}

const idOf = (name: string | null, actors: readonly ActorProfile[]): string | null => {
  const matches = name === null ? [] : matchActor(name, actors);
  return matches.length === 1 ? matches[0] : null;
};

/** The parsed document with the problems of the checks against the project's actors (j2, j6, j7) and requirements (j8) added. */
export function checkJourneys(parsed: JourneyDocument, actors: readonly ActorProfile[], registry: RequirementRegistryWithHistory): JourneyDocument {
  const journeys = parsed.journeys.map((journey): ParsedJourney => {
    const problems = [...journey.problems];
    const report = (kind: JourneyProblem['kind'], line: number, text: string, message: string) => void problems.push({ kind, line, message, text });
    /** The actor's ID, or null after reporting j6. */
    const match = (name: string, line: number, text: string): string | null => {
      const matches = matchActor(name, actors);
      if (matches.length !== 1) report('j6', line, text, matches.length === 0 ? `"${name}" is no actor of the project; add it to an actor's aliases` : `"${name}" matches more than one actor: ${matches.join(', ')}`);
      return matches.length === 1 ? matches[0] : null;
    };
    const cited = (ids: readonly string[], line: number, text: string) => {
      for (const id of ids) if (!isActiveId(registry, id)) report('j8', line, text, `${id} is not an active requirement of the project`);
    };

    const journeyActors = new Set(journey.actors.map(({ name }) => match(name, journey.actorLineNumber, journey.actorLine)));
    for (const step of journey.steps) {
      const names = new Map(step.namedActors.map((name) => [foldName(name), name]));
      const ids = new Set([...names.values()].map((name) => match(name, step.line, step.text)).filter((id) => id !== null));
      if (ids.size > 1) report('j2', step.line, step.text, `the step names more than one actor: ${[...ids].join(', ')}`);
      // Without an actor line (j9) there is nothing to compare with.
      if (journey.actors.length > 0) for (const id of ids) if (!journeyActors.has(id)) report('j7', step.line, step.text, `${id} is not an actor of this journey`);
      cited(step.citedIds, step.line, step.text);
    }
    if (journey.outcome) cited(journey.outcome.citedIds, journey.outcomeLine, journey.outcome.text);
    journey.paths.forEach((path, i) => cited(path.citedIds, journey.pathLines[i], `${path.pathId ?? ''} ${path.title}`.trim()));
    return { ...journey, problems: problems.sort((a, b) => a.line - b.line) };
  });
  return journeyDocument(journeys, parsed.problems.filter((p) => p.kind === 'document'));
}

/** What a content version stands for, with typography folded. */
const comparable = (j: JourneyContent): string => foldTypography([
  j.title, j.actorLine, `goal ${j.goal}`, `preconditions ${j.preconditions}`,
  ...j.otherText.map((o) => `${o.label}: ${o.text}`),
  ...j.steps.map((s) => `${s.number}. ${s.text}`),
  `outcome ${j.outcome?.text}`,
  ...j.paths.map((p) => `${p.pathId} ${p.title}: ${p.text}`),
].join('\n'));

/** Exactly the content fields, so nothing else of a parsed journey or a record is stored with them. */
const contentOf = <A, S>({ title, actorLine, actors, goal, preconditions, otherText, steps, outcome, paths }: JourneyContent<A, S>): JourneyContent<A, S> => ({
  title, actorLine, actors, ...(goal !== undefined && { goal }), ...(preconditions !== undefined && { preconditions }), otherText, steps, ...(outcome && { outcome }), paths,
});

/**
 * `stored` with the journeys of one checked document. Changed text raises a version, and a journey that is gone is
 * retired. A journey whose ID is used twice is not stored, and its earlier record stays as it is.
 */
function updateJourneys(stored: JourneyRecords, parsed: readonly ParsedJourney[], actors: readonly ActorProfile[], documentId: string, contentHash: string): { journeys: JourneyRecords; changes: JourneyChanges } {
  const journeys: Record<string, JourneyRecord> = { ...stored };
  const changes: JourneyChanges = { added: [], changed: [], retired: [] };
  const seen = new Set<string>();
  for (const { journeyId, duplicate, lineRange, problems, ...journey } of parsed) {
    const journeyKey = sectionIdOf(documentId, journeyId);
    seen.add(journeyKey);
    if (duplicate) continue;
    const old = stored[journeyKey];
    const sameText = old !== undefined && comparable(old) === comparable(journey);
    if (!old || old.status === 'retired') changes.added.push(journeyId);
    else if (!sameText) changes.changed.push(journeyId);
    // The same text keeps its stored form; only what depends on the project or the document version is renewed.
    const text = contentOf<JourneyActor, JourneyStep>(sameText ? old : { ...journey, steps: journey.steps.map(({ line: _line, namedActors: _names, ...step }) => step) });
    journeys[journeyKey] = {
      journeyKey, journeyId, documentId,
      ...text,
      actors: text.actors.map((a) => ({ ...a, actorId: idOf(a.name, actors) })),
      steps: text.steps.map((s) => ({ ...s, actorId: idOf(s.actor, actors) })),
      problems,
      contentVersion: sameText ? old.contentVersion : (old?.contentVersion ?? 0) + 1,
      sourceReference: { documentId, contentHash, lineRange },
      status: 'active',
      history: !old ? [] : sameText ? old.history
        : [{ contentVersion: old.contentVersion, ...contentOf(old), sourceReference: old.sourceReference, supersededAt: new Date().toISOString() }, ...old.history],
    };
  }
  for (const old of Object.values(stored)) {
    if (old.documentId !== documentId || old.status === 'retired' || seen.has(old.journeyKey)) continue;
    journeys[old.journeyKey] = { ...old, status: 'retired' };
    changes.retired.push(old.journeyId);
  }
  return { journeys, changes };
}

/**
 * Import a journeys document from its verified snapshot into requirements/journeys.json. Problems do not stop it; a
 * document without a journey does, and then nothing is written.
 */
export function importJourneys(projectId: string, options: ImportOptions): { document: JourneyDocument; records: JourneyRecord[]; changes: JourneyChanges } | ImportFailure {
  const { documentId, contentHash } = options;
  const inputs = loadImportInputs(projectId, options);
  if ('failure' in inputs) return inputs;
  const { storagePaths, versionRecord, actors } = inputs;
  const snapshot = readVerifiedSnapshot(versionRecord, storagePaths.documentsDir);
  if ('failure' in snapshot) return snapshot;

  const parsed = parseJourneyDocument(snapshot.content);
  if (parsed.journeys.length === 0) {
    const message = "No journey found: a journeys document needs at least one heading such as '## J01 — Title'";
    return importFailure(message, 'PARSE_ERRORS', undefined, { parseErrors: [
      { line: 1, severity: 'error', message },
      ...parsed.problems.map((p) => ({ line: p.line, severity: 'warning' as const, message: `${p.message}: ${p.text}` })),
    ] });
  }
  try {
    const document = checkJourneys(parsed, actors, loadRequirementRegistry(storagePaths.requirementsRegistryPath));
    const { journeys, changes } = updateJourneys(loadJourneys(storagePaths.workspace), document.journeys, actors, documentId, contentHash);
    const { success, error } = atomicWriteRegistry(storagePaths.requirementsJourneysPath, { schemaVersion: '1.0', updatedAt: new Date().toISOString(), journeys });
    if (!success) throw new Error(`Cannot save the journeys: ${error?.message}`);
    return { document, records: document.journeys.filter((j) => !j.duplicate).map((j) => journeys[sectionIdOf(documentId, j.journeyId)]), changes };
  } catch (err) {
    return importFailure((err as Error).message, 'REGISTRY_WRITE_FAILED', err);
  }
}
