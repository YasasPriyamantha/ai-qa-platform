/**
 * requirements command (Task Q1, DEC-041)
 *
 * A thin CLI over the Phase 2 document and requirement services:
 *   import: ingestDocument -> importRequirements (which parses the snapshot and is all-or-nothing);
 *           if the import fails, documents.json is restored (S6). Of a screen-requirements document, the
 *           criteria without a problem are imported, and the problems are listed (P10). A journeys document
 *           goes to importJourneys instead, which never writes the requirement registry (P11)
 *   list:   reads the requirement registry
 * No parsing, classification or storage logic lives here.
 */

import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPhase2ProjectConfig, getProjectStoragePaths, type DocumentReference } from '../projects/index.js';
import { ingestDocument, loadDocumentRegistry, atomicWriteRegistry, type DocumentRegistry } from '../documents/index.js';
import {
  importJourneys,
  importRequirements,
  loadRequirementRegistry,
  formatDiagnostic,
  type ImportResult,
} from '../requirements/index.js';
import { displayError } from './output.js';
import { EXIT_SUCCESS, EXIT_FAILURE } from './run-command.js';

export interface RequirementsOptions {
  readonly action: 'import' | 'list';
  readonly configPath: string;
  /** Required for import: a documentId declared in the project config. */
  readonly documentId?: string;
}

export function executeRequirementsCommand(options: RequirementsOptions): number {
  let config;
  try {
    config = loadPhase2ProjectConfig(resolve(process.cwd(), options.configPath));
  } catch (err) {
    displayError('Cannot load project configuration', (err as Error).message);
    return EXIT_FAILURE;
  }
  return options.action === 'import'
    ? importDocument(config.projectId, config.projectWorkspace, config.documents ?? [], options.documentId ?? '', (config.roles ?? []).map((r) => r.roleId))
    : listRequirements(config.projectWorkspace);
}

function importDocument(
  projectId: string,
  workspace: string,
  documents: readonly DocumentReference[],
  documentId: string,
  roleIds: readonly string[]
): number {
  const declared = documents.find((d) => d.documentId === documentId);
  if (!declared) {
    displayError(`Document '${documentId}' is not declared in the project's documents list`);
    return EXIT_FAILURE;
  }

  // The document registry as it was before ingest, restored if the import fails (B1).
  const documentsRegistryPath = getProjectStoragePaths(workspace).documentsRegistryPath;
  let before: DocumentRegistry | undefined;
  let contentHash: string;
  try {
    before = existsSync(documentsRegistryPath) ? loadDocumentRegistry(documentsRegistryPath) : undefined;
    contentHash = ingestDocument({ documentId, sourcePath: declared.sourcePath }, { workspace }).version.contentHash;
  } catch (err) {
    displayError(`Cannot ingest document '${documentId}'`, (err as Error).message);
    return EXIT_FAILURE;
  }

  const importOptions = { documentId, contentHash, projectServiceOptions: { workspace } };
  if (declared.kind === 'journeys') {
    const imported = importJourneys(projectId, importOptions);
    if ('failure' in imported) {
      printImportFailure(imported.failure, restoreDocumentRegistry(documentsRegistryPath, before));
      return EXIT_FAILURE;
    }
    printJourneys(projectId, documentId, contentHash, imported);
    return EXIT_SUCCESS;
  }

  const result = importRequirements(projectId, importOptions);
  if (!result.success) {
    printImportFailure(result, restoreDocumentRegistry(documentsRegistryPath, before));
    return EXIT_FAILURE;
  }

  // The import has been saved; read the stored records for status and unresolved flags.
  const stored = loadRequirementRegistry(getProjectStoragePaths(workspace).requirementsRegistryPath).requirements;
  const plan = result.plan!;
  console.log('');
  console.log(`  Imported '${documentId}' (${contentHash.slice(0, 12)}) into ${projectId}:`);
  for (const w of plan.warnings) console.log(`    ${formatDiagnostic(w)}`);
  const line = (label: string, id: string) => {
    const req = stored[id];
    const shown = req?.status === 'retired' && label !== 'missing from document' ? 'retired' : label;
    const flag = req?.unresolved ? `  [unresolved: ${req.unresolved.reason}]` : '';
    console.log(`    ${id.padEnd(12)} ${shown}${flag}`);
  };
  for (const r of plan.newRequirements) line('new', r.requirementId);
  for (const u of plan.updatedRequirements) line('changed', u.incoming.requirementId);
  for (const s of plan.sourceUpdated) line('source updated', s.requirementId);
  for (const r of plan.unchangedRequirements) line('unchanged', r.requirementId);
  // An ID in a problem line is still in the document, so its registry record is kept, not missing.
  const problemIds = new Set(plan.warnings.map((w) => w.requirementId));
  for (const { requirementId: id } of plan.missingIds) {
    line(result.screens && problemIds.has(id) ? `not imported (see its problem); the registry keeps version ${(stored[id].history?.length ?? 0) + 1}` : 'missing from document', id);
  }
  // A Role: that no actor can have is reported, not refused (D2d, DEC-051 item 1).
  const imported = [...plan.newRequirements, ...plan.updatedRequirements.map((u) => u.incoming), ...plan.sourceUpdated, ...plan.unchangedRequirements];
  for (const { requirementId } of imported) {
    const { role, status } = stored[requirementId];
    if (role && status !== 'retired' && !roleIds.includes(role)) {
      console.log(`    Warning: ${requirementId} has Role: ${role}, which is not a configured role (configured: ${roleIds.join(', ') || 'none'})`);
    }
  }
  if (result.screens) {
    const { counts, sections } = result.screens;
    console.log(`    Criteria: ${counts.itemsFound} items found = ${counts.imported} imported + ${counts.criterionProblems} criterion problems; ${counts.idsFound} IDs found`);
    console.log(`    Sections: ${sections.total} in the document; ${sections.added} added, ${sections.changed} changed, ${sections.retired} retired`);
    console.log(`    Problems: ${plan.warnings.length}${plan.warnings.length > 0 ? ' (listed above)' : ''}`);
  }
  console.log('');
  return EXIT_SUCCESS;
}

/** What a journeys document held: each stored journey with its matched actors, every problem, the counts and the changes. */
function printJourneys(projectId: string, documentId: string, contentHash: string, { document, records, changes }: Extract<ReturnType<typeof importJourneys>, { records: unknown }>): void {
  const list = (items: readonly string[]) => items.join(', ') || 'none';
  console.log('');
  console.log(`  Imported '${documentId}' (${contentHash.slice(0, 12)}) into ${projectId}:`);
  for (const r of records) {
    const actors = r.actors.map(({ name, actorId }) => (actorId === null ? `${name} (no match)` : actorId === name ? name : `${name} (${actorId})`));
    console.log(`    ${r.journeyId} (version ${r.contentVersion}) ${r.title}: ${r.steps.length} steps, ${r.paths.length} paths; actors: ${list(actors)}`);
  }
  for (const p of document.problems) {
    const journey = document.journeys.find((j) => j.lineRange.start <= p.line && p.line <= j.lineRange.end);
    console.log(`    WARNING at line ${p.line}: ${journey ? `${journey.journeyId}, ` : ''}${p.kind}: ${p.message}: ${p.text}`);
  }
  const { counts } = document;
  console.log(`    Journeys: ${counts.found} found = ${counts.stored} stored + ${counts.notStored} not stored (duplicate IDs); ${counts.withProblems} with problems`);
  console.log(`    Contents: ${counts.steps} steps, ${counts.paths} alternative paths, ${counts.distinctCitedIds} distinct cited IDs`);
  console.log(`    Changes: added ${list(changes.added)}; changed ${list(changes.changed)}; retired ${list(changes.retired)}`);
  const kinds = Object.entries(counts.problemsByKind).map(([kind, n]) => `${kind}: ${n}`);
  console.log(`    Problems: ${document.problems.length}${kinds.length > 0 ? ` (${kinds.join(', ')}; listed above)` : ''}`);
  if (counts.problemsByKind.j8) console.log('    j8 compares with the requirement registry as it is now: import the screen-requirements document first, then this one again.');
  console.log('');
}

/**
 * Puts documents.json back as it was before ingest (absent stays absent). The
 * content-addressed snapshot file stays. Returns the error message if that fails.
 */
function restoreDocumentRegistry(path: string, before: DocumentRegistry | undefined): string | undefined {
  if (before) return atomicWriteRegistry(path, before).error?.message;
  try {
    rmSync(path, { force: true });
    return undefined;
  } catch (err) {
    return (err as Error).message;
  }
}

function printImportFailure(result: ImportResult, restoreError: string | undefined): void {
  const outcome = restoreError === undefined
    ? 'the registry was not changed'
    : `the requirement registry was not changed, but the document registry could not be restored (${restoreError})`;
  if (result.parseErrors?.length) {
    displayError(`Import failed: the document has parse errors; ${outcome}`);
    for (const d of result.parseErrors) console.error(`  ${formatDiagnostic(d)}`);
    return;
  }
  displayError(`Import failed; ${outcome}`, result.error?.message);
  for (const v of result.validationErrors ?? []) console.error(`  ${v.requirementId}: ${v.errors.join('; ')}`);
}

function listRequirements(workspace: string): number {
  let registry;
  try {
    registry = loadRequirementRegistry(getProjectStoragePaths(workspace).requirementsRegistryPath);
  } catch (err) {
    displayError('Cannot read the requirement registry', (err as Error).message);
    return EXIT_FAILURE;
  }
  const requirements = Object.values(registry.requirements).sort((a, b) =>
    a.requirementId.localeCompare(b.requirementId, 'en', { numeric: true })
  );
  console.log('');
  if (requirements.length === 0) console.log('  No requirements in the registry.');
  for (const req of requirements) {
    const status = req.status === 'active' && req.unresolved ? `unresolved (${req.unresolved.reason})` : req.status;
    console.log(`  ${req.requirementId.padEnd(12)} ${status.padEnd(10)} ${req.title}`);
  }
  console.log('');
  return EXIT_SUCCESS;
}
