/**
 * Requirement registry service for Task 2.7
 *
 * Implements requirement identity and lifecycle rules per PROJECT_SPEC.md section 7.2:
 *
 * - Author-assigned stable IDs are the source of identity
 * - IDs must be unique within a project
 * - Retired IDs are never reused for unrelated requirements
 * - Requirements keep their ID when description/expected result changes
 * - Retired requirements remain in history
 * - Previous versions are preserved when content changes
 *
 * Storage: requirements/registry.json (atomic writes via atomic-fs.ts)
 *
 * Key behaviors:
 * - Import is all-or-nothing: validation failures leave registry unchanged
 * - Missing IDs from imported documents are reported, not auto-retired
 * - Previous version content is preserved for history
 */

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { loadDocumentRegistry } from '../documents/service.js';
import { loadProject, type ProjectServiceOptions } from '../projects/service.js';
import { resolveDocumentSnapshotPath, type ProjectStoragePaths } from '../projects/storage.js';
import {
  parseRequirementContent,
  hasErrors,
  getErrors,
  formatDiagnostics,
  type ParseResult,
  type ParseDiagnostic,
  type ParseContext,
} from './parser.js';
import { foldTypography, parseScreenRequirements, type ScreenCounts, type ScreenDocument } from './screen-parser.js';
import { loadSections, saveSections, updateSections, type SectionChanges } from './sections.js';
import type { ActorProfile, DocumentKind } from '../projects/index.js';
import {
  validateRequirement,
  checkForDuplicateIds,
} from './validation.js';
import type {
  Requirement,
  RequirementStatus,
  SourceReference,
} from './types.js';
import type { DocumentRegistry, DocumentVersion } from '../documents/types.js';

// ============================================================================
// Extended Types for History Tracking
// ============================================================================

/**
 * A historical version of a requirement's content.
 *
 * Stored when a requirement's content changes on import.
 * Preserves the previous version for traceability per PROJECT_SPEC.md section 7.9.
 */
export interface RequirementVersion {
  /** The content that was superseded */
  title: string;
  description: string;
  expectedResult?: string;
  negativeCases: Requirement['negativeCases'];
  priority: Requirement['priority'];
  role?: string;
  unresolved?: Requirement['unresolved'];

  /**
   * Lifecycle status when this version was current.
   * Preserves whether the requirement was active or retired at the time
   * of supersession, enabling history to show lifecycle transitions.
   */
  status: RequirementStatus;

  /** Source reference when this version was current */
  sourceReference: SourceReference;

  /** ISO 8601 timestamp when this version was superseded */
  supersededAt: string;

  /** Reason for supersession (content change, etc.) */
  reason?: string;
}

/**
 * Extended requirement record with history tracking.
 *
 * The base Requirement type contains the current state.
 * This interface adds a history array for previous versions.
 */
export interface RequirementWithHistory extends Requirement {
  /**
   * Previous versions of this requirement's content.
   * Newest superseded version first (reverse chronological).
   * Keep minimal to avoid bloat; this is not a release comparison system.
   */
  history?: RequirementVersion[];
}

/**
 * Extended registry with history support.
 */
export interface RequirementRegistryWithHistory {
  schemaVersion: '1.0';
  updatedAt: string;
  requirements: Record<string, RequirementWithHistory>;
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Error codes for registry operations.
 */
export type RegistryErrorCode =
  | 'REGISTRY_NOT_FOUND'
  | 'REGISTRY_LOAD_FAILED'
  | 'REGISTRY_WRITE_FAILED'
  | 'PROJECT_LOAD_FAILED'
  | 'DOCUMENT_REGISTRY_REQUIRED'
  | 'DOCUMENT_REGISTRY_LOAD_FAILED'
  | 'DOCUMENT_NOT_DECLARED'
  | 'DOCUMENT_VERSION_NOT_FOUND'
  | 'SNAPSHOT_NOT_FOUND'
  | 'SNAPSHOT_CORRUPTED'
  | 'WRONG_DOCUMENT_KIND'
  | 'PARSE_ERRORS'
  | 'VALIDATION_FAILED'
  | 'DUPLICATE_ID'
  | 'RETIRED_ID_REUSE'
  | 'CROSS_DOCUMENT_ID_CONFLICT'
  | 'PROJECT_ID_MISMATCH'
  | 'SOURCE_DOCUMENT_UNKNOWN'
  | 'SOURCE_HASH_UNKNOWN';

/**
 * Error thrown by registry operations.
 */
export class RegistryError extends Error {
  constructor(
    message: string,
    public readonly code: RegistryErrorCode,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'RegistryError';
  }
}

// ============================================================================
// Registry Loading and Saving
// ============================================================================

/**
 * Load a requirement registry from disk.
 *
 * @param registryPath - Absolute path to registry.json
 * @returns The registry, or a new empty registry if file doesn't exist
 * @throws RegistryError for parse/read failures
 */
export function loadRequirementRegistry(
  registryPath: string
): RequirementRegistryWithHistory {
  if (!existsSync(registryPath)) {
    return {
      schemaVersion: '1.0',
      updatedAt: new Date().toISOString(),
      requirements: {},
    };
  }

  try {
    const content = readFileSync(registryPath, 'utf-8');
    const parsed = JSON.parse(content) as RequirementRegistryWithHistory;

    if (parsed.schemaVersion !== '1.0') {
      throw new RegistryError(
        `Unsupported registry schema version: ${parsed.schemaVersion}`,
        'REGISTRY_LOAD_FAILED'
      );
    }

    return parsed;
  } catch (err) {
    if (err instanceof RegistryError) {
      throw err;
    }

    if (err instanceof SyntaxError) {
      throw new RegistryError(
        `Invalid JSON in requirement registry: ${err.message}`,
        'REGISTRY_LOAD_FAILED',
        err
      );
    }

    throw new RegistryError(
      `Failed to read requirement registry: ${(err as Error).message}`,
      'REGISTRY_LOAD_FAILED',
      err
    );
  }
}

/**
 * Save a requirement registry atomically.
 *
 * INTERNAL: Uses atomic-fs.ts to write temp file + rename for safety.
 * External callers should use importRequirements() or applyRequirementChange()
 * for validated, atomic registry mutations.
 *
 * @param registryPath - Absolute path to registry.json
 * @param registry - The registry to save
 * @throws RegistryError if write fails
 * @internal Exported for testing only - external callers should use importRequirements() or applyRequirementChange()
 */
export function saveRequirementRegistry(
  registryPath: string,
  registry: RequirementRegistryWithHistory
): void {
  // Ensure directory exists
  const dir = dirname(registryPath);
  mkdirSync(dir, { recursive: true });

  // Update timestamp
  registry.updatedAt = new Date().toISOString();

  const result = atomicWriteRegistry(registryPath, registry);

  if (!result.success) {
    throw new RegistryError(
      `Failed to save requirement registry: ${result.error?.message}`,
      'REGISTRY_WRITE_FAILED',
      result.error
    );
  }
}

/**
 * The write step shared by import and register: copy the registry, stamp and add the new
 * records, let the caller update existing ones, and save atomically. Never changes `registry`.
 */
function saveRegistryChange(
  registryPath: string,
  registry: RequirementRegistryWithHistory,
  newRequirements: readonly Requirement[],
  defaultRetirementReason: string,
  updateExisting?: (requirements: Record<string, RequirementWithHistory>, now: string) => void
): { requirements: Record<string, RequirementWithHistory>; error?: RegistryError } {
  const now = new Date().toISOString();
  const requirements = { ...registry.requirements };

  for (const req of newRequirements) {
    const added: RequirementWithHistory = { ...req, createdAt: now, updatedAt: now };
    if (req.status === 'retired') {
      added.retiredAt = now;
      added.retirementReason = req.retirementReason ?? defaultRetirementReason;
    }
    requirements[req.requirementId] = added;
  }
  updateExisting?.(requirements, now);

  try {
    saveRequirementRegistry(registryPath, { schemaVersion: '1.0', updatedAt: now, requirements });
  } catch (err) {
    return {
      requirements,
      error: err instanceof RegistryError
        ? err
        : new RegistryError(
            `Failed to save registry: ${(err as Error).message}`,
            'REGISTRY_WRITE_FAILED',
            err
          ),
    };
  }
  return { requirements };
}

// ============================================================================
// Identity and Lifecycle Rules
// ============================================================================

/**
 * Check if a requirement ID exists in the registry.
 */
export function requirementIdExists(
  registry: RequirementRegistryWithHistory,
  requirementId: string
): boolean {
  return requirementId in registry.requirements;
}

/**
 * Check if a requirement ID is retired.
 */
export function isRetiredId(
  registry: RequirementRegistryWithHistory,
  requirementId: string
): boolean {
  const existing = registry.requirements[requirementId];
  return existing !== undefined && existing.status === 'retired';
}

/**
 * Check if a requirement ID is active.
 */
export function isActiveId(
  registry: RequirementRegistryWithHistory,
  requirementId: string
): boolean {
  const existing = registry.requirements[requirementId];
  return existing !== undefined && existing.status === 'active';
}

/**
 * Get a requirement from the registry by ID.
 */
export function getRequirement(
  registry: RequirementRegistryWithHistory,
  requirementId: string
): RequirementWithHistory | undefined {
  return registry.requirements[requirementId];
}

/**
 * Get all active requirements from the registry.
 */
export function getActiveRequirements(
  registry: RequirementRegistryWithHistory
): RequirementWithHistory[] {
  return Object.values(registry.requirements).filter(
    (req) => req.status === 'active'
  );
}

/**
 * Get all retired requirements from the registry.
 */
export function getRetiredRequirements(
  registry: RequirementRegistryWithHistory
): RequirementWithHistory[] {
  return Object.values(registry.requirements).filter(
    (req) => req.status === 'retired'
  );
}

// ============================================================================
// Content Comparison
// ============================================================================

/**
 * Check if requirement content has changed.
 *
 * Compares fields that constitute "content" - excludes metadata like timestamps.
 *
 * Fields compared:
 * - title
 * - description
 * - expectedResult
 * - priority
 * - role
 * - status (lifecycle status)
 * - unresolved.reason
 * - negativeCases (condition and expectedOutcome)
 *
 * NOT compared (operational metadata):
 * - createdAt, updatedAt, retiredAt
 * - sourceReference (source changes don't constitute content changes)
 * - sectionId (a criterion moved to another screen is the same criterion)
 *
 * A criterion of a screen-requirements document is compared with its typographic characters folded (DEC-051 item 4).
 */
export function hasContentChanged(
  existing: RequirementWithHistory,
  incoming: Requirement
): boolean {
  // Compare content fields
  const compared = (text: string | undefined) => (incoming.sectionId && text !== undefined ? foldTypography(text) : text);
  if (compared(existing.title) !== compared(incoming.title)) return true;
  if (compared(existing.description) !== compared(incoming.description)) return true;
  if (compared(existing.expectedResult) !== compared(incoming.expectedResult)) return true;
  if (existing.priority !== incoming.priority) return true;
  if (existing.role !== incoming.role) return true;

  // Compare lifecycle status
  if (existing.status !== incoming.status) return true;

  // Compare unresolved marker
  const existingUnresolved = existing.unresolved?.reason;
  const incomingUnresolved = incoming.unresolved?.reason;
  if (existingUnresolved !== incomingUnresolved) return true;

  // Compare negative cases
  if (existing.negativeCases.length !== incoming.negativeCases.length) return true;
  for (let i = 0; i < existing.negativeCases.length; i++) {
    const e = existing.negativeCases[i];
    const n = incoming.negativeCases[i];
    if (e.condition !== n.condition || e.expectedOutcome !== n.expectedOutcome) {
      return true;
    }
  }

  return false;
}

/**
 * Create a history version from the current state of a requirement.
 */
function createHistoryVersion(
  existing: RequirementWithHistory,
  reason?: string
): RequirementVersion {
  return {
    title: existing.title,
    description: existing.description,
    expectedResult: existing.expectedResult,
    negativeCases: [...existing.negativeCases],
    priority: existing.priority,
    role: existing.role,
    unresolved: existing.unresolved ? { ...existing.unresolved } : undefined,
    status: existing.status,
    sourceReference: { ...existing.sourceReference },
    supersededAt: new Date().toISOString(),
    reason,
  };
}

// ============================================================================
// Import Operation
// ============================================================================

/**
 * Finding about a missing requirement ID in an imported document.
 */
export interface MissingIdFinding {
  requirementId: string;
  status: RequirementStatus;
  lastSeenDocumentId: string;
  lastSeenContentHash: string;
}

/**
 * Source reference update record.
 *
 * Records when a requirement's source reference changed without content changes.
 * This occurs when re-importing unchanged content from a newer document snapshot.
 */
export interface SourceReferenceUpdate {
  requirementId: string;
  previousSourceReference: SourceReference;
  newSourceReference: SourceReference;
  /** A criterion's section and its text as written now, which may differ in typographic characters only. */
  criterion?: Pick<Requirement, 'sectionId' | 'title' | 'description' | 'expectedResult'>;
}

/**
 * Result of an import planning operation.
 *
 * Contains all the changes that would be made, allowing for
 * review before committing.
 */
export interface ImportPlan {
  /** New requirements to add */
  newRequirements: Requirement[];

  /** Existing requirements with content changes */
  updatedRequirements: Array<{
    existing: RequirementWithHistory;
    incoming: Requirement;
  }>;

  /** Existing requirements with no content changes and unchanged source reference */
  unchangedRequirements: RequirementWithHistory[];

  /**
   * Requirements with unchanged content but updated source reference.
   *
   * This occurs when the same requirement content is imported from a newer
   * document snapshot. The source reference (documentId, contentHash, lineRange)
   * is updated but no content history entry is created.
   */
  sourceUpdated: SourceReferenceUpdate[];

  /** IDs in registry that are not in imported document */
  missingIds: MissingIdFinding[];

  /** Warnings from parsing (non-blocking) */
  warnings: ParseDiagnostic[];
}

/**
 * Result of an import operation.
 */
export interface ImportResult {
  /** Whether the import succeeded */
  success: boolean;

  /** Error if import failed */
  error?: RegistryError;

  /** Parse diagnostics (errors that blocked import) */
  parseErrors?: ParseDiagnostic[];

  /** Validation errors that blocked import */
  validationErrors?: Array<{
    requirementId: string;
    errors: string[];
  }>;

  /** Retired IDs that would be reused (active incoming trying to reactivate retired) */
  retiredIdReuse?: string[];

  /** Duplicate IDs in incoming document */
  duplicateIds?: Array<{
    requirementId: string;
    indices: number[];
  }>;

  /** Cross-document ID conflicts (ID belongs to a different source document) */
  crossDocumentConflicts?: Array<{
    requirementId: string;
    incomingDocumentId: string;
    existingDocumentId: string;
  }>;

  /** The import plan (if validation passed) */
  plan?: ImportPlan;

  /** Count of requirements processed */
  stats?: {
    total: number;
    new: number;
    updated: number;
    unchanged: number;
    sourceUpdated: number;
    missing: number;
    warnings: number;
  };

  /** What a screen-requirements document held, and what its import did to the stored sections. */
  screens?: { counts: ScreenCounts; sections: SectionChanges };
}

/**
 * Options for import operation.
 *
 * The import operation reads the snapshot directly from disk.
 * Callers cannot supply arbitrary content.
 */
export interface ImportOptions {
  /** Document ID of the source document (must be declared in project config.documents) */
  documentId: string;

  /** Content hash of the document snapshot to import (must exist in document registry) */
  contentHash: string;

  /** Project service options for loading project */
  projectServiceOptions?: ProjectServiceOptions;
}

/**
 * Compute SHA-256 hash of content.
 */
function computeSHA256(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

/** A step of the import that stopped it; `failure` is the result to return. */
export interface ImportFailure {
  failure: ImportResult;
}

export function importFailure(
  message: string,
  code: RegistryErrorCode,
  cause?: unknown,
  details: Omit<ImportResult, 'success' | 'error'> = {}
): ImportFailure {
  return { failure: { success: false, error: new RegistryError(message, code, cause), ...details } };
}

interface ImportInputs {
  storagePaths: ProjectStoragePaths;
  documentRegistry: DocumentRegistry;
  versionRecord: DocumentVersion;
  kind: DocumentKind | undefined;
  actors: readonly ActorProfile[];
}

/** Load the project and its document registry, and find the declared document's requested version. */
export function loadImportInputs(projectId: string, options: ImportOptions): ImportInputs | ImportFailure {
  const { documentId, contentHash } = options;

  let project;
  try {
    project = loadProject(projectId, options.projectServiceOptions);
  } catch (err) {
    return importFailure(`Failed to load project '${projectId}': ${(err as Error).message}`, 'PROJECT_LOAD_FAILED', err);
  }
  const { config, storagePaths } = project;

  const declared = config.documents?.find(d => d.documentId === documentId);
  if (!declared) {
    return importFailure(
      `Document '${documentId}' is not declared in project '${projectId}' config.documents. ` +
        `Cannot import requirements from an undeclared document.`,
      'DOCUMENT_NOT_DECLARED'
    );
  }

  let documentRegistry: DocumentRegistry;
  try {
    if (!existsSync(storagePaths.documentsRegistryPath)) {
      return importFailure(
        `Document registry not found for project '${projectId}' at ${storagePaths.documentsRegistryPath}. ` +
          `Cannot import requirements without a document registry.`,
        'DOCUMENT_REGISTRY_REQUIRED'
      );
    }
    documentRegistry = loadDocumentRegistry(storagePaths.documentsRegistryPath);
  } catch (err) {
    return importFailure(`Failed to load document registry: ${(err as Error).message}`, 'DOCUMENT_REGISTRY_LOAD_FAILED', err);
  }

  const docRecord = documentRegistry.documents[documentId];
  if (!docRecord) {
    return importFailure(
      `Document '${documentId}' not found in document registry. ` +
        `The document must be ingested before importing requirements.`,
      'DOCUMENT_REGISTRY_REQUIRED'
    );
  }

  const versionRecord = docRecord.versions.find(v => v.contentHash === contentHash);
  if (!versionRecord) {
    return importFailure(
      `Content hash '${contentHash}' not found in document '${documentId}' versions. ` +
        `The document may need to be re-ingested or the hash is incorrect.`,
      'DOCUMENT_VERSION_NOT_FOUND'
    );
  }

  return { storagePaths, documentRegistry, versionRecord, kind: declared.kind, actors: config.actors };
}

/** Read a snapshot inside the documents folder and verify that its SHA-256 matches its recorded hash. */
export function readVerifiedSnapshot({ snapshotPath, contentHash }: DocumentVersion, documentsDir: string): { content: string } | ImportFailure {
  const resolution = resolveDocumentSnapshotPath(snapshotPath, documentsDir);
  if (!resolution.isContained) {
    return importFailure(resolution.error ?? `Snapshot path escapes containment`, 'SNAPSHOT_NOT_FOUND');
  }

  let snapshotBytes: Buffer;
  try {
    if (!existsSync(resolution.absolutePath)) {
      return importFailure(
        `Snapshot file not found at '${resolution.absolutePath}'. ` +
          `The document snapshot may have been deleted or corrupted.`,
        'SNAPSHOT_NOT_FOUND'
      );
    }
    snapshotBytes = readFileSync(resolution.absolutePath);
  } catch (err) {
    return importFailure(`Failed to read snapshot file: ${(err as Error).message}`, 'SNAPSHOT_NOT_FOUND', err);
  }

  const calculatedHash = computeSHA256(snapshotBytes);
  if (calculatedHash !== contentHash) {
    return importFailure(
      `Snapshot corrupted: calculated hash '${calculatedHash}' does not match ` +
        `requested hash '${contentHash}'. The snapshot file may have been modified.`,
      'SNAPSHOT_CORRUPTED'
    );
  }
  return { content: snapshotBytes.toString('utf-8') };
}

/** The parse step of the import: snapshot text in, parsed requirements and diagnostics out. */
function parseSnapshot(content: string, context: ParseContext, kind: DocumentKind | undefined): ParseResult & { screens?: ScreenDocument } {
  return kind === 'screen-requirements' ? parseScreenRequirements(content, context) : parseRequirementContent(content, context);
}

/** Refuse parse errors, duplicate IDs and invalid requirements; return the parsed requirements. */
function checkParsedRequirements(parseResult: ParseResult, documentRegistry: DocumentRegistry): { incoming: Requirement[] } | ImportFailure {
  if (hasErrors(parseResult)) {
    const parseErrors = getErrors(parseResult.diagnostics);
    return importFailure(`Document contains parsing errors:\n${formatDiagnostics(parseErrors)}`, 'PARSE_ERRORS', undefined, { parseErrors });
  }

  const incoming = parseResult.requirements.map((pr) => pr.requirement);

  const { valid, duplicates } = checkForDuplicateIds(incoming);
  if (!valid) {
    return importFailure(
      `Document contains duplicate requirement IDs: ${duplicates.map((d) => d.requirementId).join(', ')}`,
      'DUPLICATE_ID',
      undefined,
      { duplicateIds: duplicates }
    );
  }

  const validationErrors: Array<{ requirementId: string; errors: string[] }> = [];
  for (const req of incoming) {
    const result = validateRequirement(req, { documentRegistry, skipSourceReferenceValidation: false });
    if (!result.valid) {
      validationErrors.push({ requirementId: req.requirementId, errors: result.errors });
    }
  }
  if (validationErrors.length > 0) {
    return importFailure(`${validationErrors.length} requirement(s) failed validation`, 'VALIDATION_FAILED', undefined, { validationErrors });
  }
  return { incoming };
}

/**
 * Check cross-document ID conflicts and retired-ID reuse (per PROJECT_SPEC.md section 7.2).
 *
 * | Incoming status | Existing status | Same document? | Action |
 * |-----------------|-----------------|----------------|--------|
 * | Active          | Retired         | Any            | REJECT - cannot reactivate retired ID |
 * | Retired         | Retired         | Yes            | ALLOW - re-import of same retired req |
 * | Retired         | Retired         | No             | REJECT - cross-document conflict |
 * | Retired         | Active          | Yes            | ALLOW - explicit retirement |
 * | Retired         | Active          | No             | REJECT - cross-document conflict |
 * | Active          | Active          | Yes            | ALLOW - normal update |
 * | Active          | Active          | No             | REJECT - cross-document conflict |
 * | Any             | Does not exist  | N/A            | ALLOW - new registration |
 */
function checkIdentityRules(
  registry: RequirementRegistryWithHistory,
  incoming: Requirement[],
  documentId: string
): ImportFailure | undefined {
  const retiredIdReuse: string[] = [];
  const crossDocumentConflicts: NonNullable<ImportResult['crossDocumentConflicts']> = [];

  for (const req of incoming) {
    const existing = registry.requirements[req.requirementId];
    if (!existing) continue;

    if (existing.sourceReference.documentId !== documentId) {
      crossDocumentConflicts.push({
        requirementId: req.requirementId,
        incomingDocumentId: documentId,
        existingDocumentId: existing.sourceReference.documentId,
      });
    } else if (existing.status === 'retired' && req.status === 'active') {
      retiredIdReuse.push(req.requirementId);
    }
  }

  if (crossDocumentConflicts.length > 0) {
    const conflictDetails = crossDocumentConflicts
      .map((c) => `${c.requirementId} (incoming: ${c.incomingDocumentId}, existing: ${c.existingDocumentId})`)
      .join('; ');
    return importFailure(
      `Cross-document ID conflict: requirement IDs already belong to different source documents: ${conflictDetails}`,
      'CROSS_DOCUMENT_ID_CONFLICT',
      undefined,
      { crossDocumentConflicts }
    );
  }

  if (retiredIdReuse.length > 0) {
    return importFailure(
      `Cannot reactivate retired requirement IDs: ${retiredIdReuse.join(', ')}. ` +
        `An active incoming requirement cannot reactivate a retired registry record.`,
      'RETIRED_ID_REUSE',
      undefined,
      { retiredIdReuse }
    );
  }
  return undefined;
}

/**
 * Import requirements from an immutable document snapshot into the registry.
 *
 * This is the main import operation that:
 * 1. Loads the project and validates the document is declared in config.documents
 * 2. Loads the project's document registry and verifies the document exists
 * 3. Verifies the requested contentHash exists in the document's versions
 * 4. Resolves the snapshot path using the canonical resolver
 * 5. Reads the snapshot from disk and verifies SHA-256 matches the requested hash
 * 6. Parses the verified snapshot content
 * 7. Rejects on any error-severity parser diagnostics
 * 8. Validates all candidate records
 * 9. Checks requirement identity, duplicate IDs, lifecycle rules
 * 10. Builds complete proposed registry update in memory
 * 11. Persists using atomic filesystem utility
 *
 * All-or-nothing: if any step fails, the registry remains unchanged. Only a screen-requirements document
 * (DEC-051 item 4) is imported in part: a criterion with a problem is a warning, and the others are imported.
 *
 * The import reads the actual immutable snapshot rather than accepting caller-supplied
 * content. This ensures requirements are always parsed from verified, content-addressed
 * snapshots.
 *
 * @param projectId - Project to import into
 * @param options - Import options with documentId and contentHash
 * @returns Import result with success/failure and details
 */
export function importRequirements(
  projectId: string,
  options: ImportOptions
): ImportResult {
  const { documentId, contentHash } = options;

  const inputs = loadImportInputs(projectId, options);
  if ('failure' in inputs) return inputs.failure;
  const { storagePaths, documentRegistry, versionRecord, kind } = inputs;
  if (kind === 'journeys') return importFailure(`Document '${documentId}' is a journeys document; it holds no requirements`, 'WRONG_DOCUMENT_KIND').failure;

  const snapshot = readVerifiedSnapshot(versionRecord, storagePaths.documentsDir);
  if ('failure' in snapshot) return snapshot.failure;

  const parseResult = parseSnapshot(snapshot.content, { projectId, documentId, contentHash }, kind);
  const checked = checkParsedRequirements(parseResult, documentRegistry);
  if ('failure' in checked) return checked.failure;

  const registry = loadRequirementRegistry(storagePaths.requirementsRegistryPath);
  const refused = checkIdentityRules(registry, checked.incoming, documentId);
  if (refused) return refused.failure;

  const plan = buildImportPlan(registry, checked.incoming, documentId, parseResult);
  let screens: ImportResult['screens'];
  if (parseResult.screens) {
    // The sections are written before the registry. If the registry write then fails, the next import computes the
    // same sections again and raises no version.
    try {
      const { sections, changes } = updateSections(loadSections(storagePaths.workspace), parseResult.screens.sections, documentId, contentHash);
      saveSections(storagePaths.workspace, sections);
      screens = { counts: parseResult.screens.counts, sections: changes };
    } catch (err) {
      return importFailure((err as Error).message, 'REGISTRY_WRITE_FAILED', err).failure;
    }
  }
  const saveError = applyImportPlan(storagePaths.requirementsRegistryPath, registry, plan);
  if (saveError) return { success: false, error: saveError };

  return {
    success: true,
    plan,
    stats: {
      total: checked.incoming.length,
      new: plan.newRequirements.length,
      updated: plan.updatedRequirements.length,
      unchanged: plan.unchangedRequirements.length,
      sourceUpdated: plan.sourceUpdated.length,
      missing: plan.missingIds.length,
      warnings: plan.warnings.length,
    },
    ...(screens && { screens }),
  };
}

/**
 * Check if source reference has changed.
 *
 * Compares documentId, contentHash, section, and lineRange.
 * This is separate from hasContentChanged because a source reference change
 * does not constitute a business-meaning content change.
 */
export function hasSourceReferenceChanged(
  existing: RequirementWithHistory,
  incoming: Requirement
): boolean {
  const existingRef = existing.sourceReference;
  const incomingRef = incoming.sourceReference;

  // Compare documentId
  if (existingRef.documentId !== incomingRef.documentId) return true;

  // Compare contentHash
  if (existingRef.contentHash !== incomingRef.contentHash) return true;

  // Compare section (both may be undefined)
  if (existingRef.section !== incomingRef.section) return true;

  // Compare lineRange
  const existingRange = existingRef.lineRange;
  const incomingRange = incomingRef.lineRange;

  if (existingRange === undefined && incomingRange === undefined) {
    return false;
  }

  if (existingRange === undefined || incomingRange === undefined) {
    return true;
  }

  if (existingRange.start !== incomingRange.start) return true;
  if (existingRange.end !== incomingRange.end) return true;

  return false;
}

/**
 * Build an import plan without modifying the registry.
 *
 * This allows for preview and validation before committing changes.
 *
 * Categorizes incoming requirements as:
 * - new: ID not in registry
 * - updated: content changed (triggers history entry)
 * - sourceUpdated: content unchanged but source reference changed (no history entry)
 * - unchanged: both content and source reference identical
 */
function buildImportPlan(
  registry: RequirementRegistryWithHistory,
  incomingRequirements: Requirement[],
  documentId: string,
  parseResult: ParseResult
): ImportPlan {
  const incomingIds = new Set(incomingRequirements.map((r) => r.requirementId));

  const newRequirements: Requirement[] = [];
  const updatedRequirements: Array<{
    existing: RequirementWithHistory;
    incoming: Requirement;
  }> = [];
  const unchangedRequirements: RequirementWithHistory[] = [];
  const sourceUpdated: SourceReferenceUpdate[] = [];

  // Categorize incoming requirements
  for (const incoming of incomingRequirements) {
    const existing = registry.requirements[incoming.requirementId];

    if (!existing) {
      newRequirements.push(incoming);
    } else if (hasContentChanged(existing, incoming)) {
      // Content changed - this is a full update with history entry
      updatedRequirements.push({ existing, incoming });
    } else if (hasSourceReferenceChanged(existing, incoming) || existing.sectionId !== incoming.sectionId) {
      // Content unchanged but source reference changed
      // Update source reference without creating history entry
      sourceUpdated.push({
        requirementId: incoming.requirementId,
        previousSourceReference: { ...existing.sourceReference },
        newSourceReference: { ...incoming.sourceReference },
        ...(incoming.sectionId && {
          criterion: { sectionId: incoming.sectionId, title: incoming.title, description: incoming.description, expectedResult: incoming.expectedResult },
        }),
      });
    } else {
      // Both content and source reference unchanged
      unchangedRequirements.push(existing);
    }
  }

  // Find missing IDs (in registry but not in imported document)
  // Per task requirement: report, don't auto-retire
  const missingIds: MissingIdFinding[] = [];
  for (const [reqId, existing] of Object.entries(registry.requirements)) {
    // Only consider active requirements from the same document
    if (
      existing.status === 'active' &&
      existing.sourceReference.documentId === documentId &&
      !incomingIds.has(reqId)
    ) {
      missingIds.push({
        requirementId: reqId,
        status: existing.status,
        lastSeenDocumentId: existing.sourceReference.documentId,
        lastSeenContentHash: existing.sourceReference.contentHash,
      });
    }
  }

  // Collect warnings from parse result
  const warnings = parseResult.diagnostics.filter((d) => d.severity === 'warning');

  return {
    newRequirements,
    updatedRequirements,
    unchangedRequirements,
    sourceUpdated,
    missingIds,
    warnings,
  };
}

/**
 * Apply an import plan and save the updated registry, without modifying the original.
 *
 * Handles:
 * - New requirements: creates new records
 * - Updated requirements: preserves history with previous state
 * - Source updated: updates source reference without history entry
 * - Explicit retirement: active → retired transition through import
 * - Re-import of retired: preserved as retired
 *
 * Unchanged requirements are already in the registry; missing IDs are reported but not modified.
 */
function applyImportPlan(
  registryPath: string,
  registry: RequirementRegistryWithHistory,
  plan: ImportPlan
): RegistryError | undefined {
  return saveRegistryChange(registryPath, registry, plan.newRequirements, 'Imported as retired', (requirements, now) => {
    // Update existing requirements with content changes
    for (const { existing, incoming } of plan.updatedRequirements) {
      // Determine the appropriate history reason
      let historyReason: string;
      if (existing.status === 'active' && incoming.status === 'retired') {
        historyReason = 'Retired through document import';
      } else if (existing.status === 'retired' && incoming.status === 'retired') {
        historyReason = 'Retired requirement updated on import';
      } else {
        historyReason = 'Content changed on import';
      }

      // Create history entry for the previous version
      const historyVersion = createHistoryVersion(existing, historyReason);

      const updatedReq: RequirementWithHistory = {
        ...incoming,
        createdAt: existing.createdAt,
        updatedAt: now,
        history: [historyVersion, ...(existing.history ?? [])],
      };

      // Handle retirement timestamps
      if (incoming.status === 'retired') {
        if (existing.status === 'active') {
          // Explicit retirement through import
          updatedReq.retiredAt = now;
          updatedReq.retirementReason = incoming.retirementReason ?? 'Retired through document import';
        } else {
          // Preserve existing retirement info if present
          updatedReq.retiredAt = existing.retiredAt ?? now;
          updatedReq.retirementReason = incoming.retirementReason ?? existing.retirementReason;
        }
      }

      requirements[incoming.requirementId] = updatedReq;
    }

    // Apply source reference updates (no history entry created)
    for (const srcUpdate of plan.sourceUpdated) {
      const existing = requirements[srcUpdate.requirementId];
      if (existing) {
        // Update only the source reference (and a criterion's section and typography) - preserves history, no new history entry
        requirements[srcUpdate.requirementId] = {
          ...existing,
          ...srcUpdate.criterion,
          sourceReference: { ...srcUpdate.newSourceReference },
          updatedAt: now,
        };
      }
    }
  }).error;
}

// ============================================================================
// Safe Public Mutation API
// ============================================================================

/**
 * Registration operation: add a new requirement.
 */
export interface RegisterChange {
  type: 'register';
  requirement: Requirement;
}

/**
 * A single change operation for applyRequirementChange.
 */
export type ChangeOperation = RegisterChange;

/**
 * Result of a single change operation.
 */
export interface ChangeResult {
  success: boolean;
  error?: RegistryError;
  /** The registered requirement (after successful change) */
  requirement?: RequirementWithHistory;
}

/**
 * Register one validated requirement in the requirement registry.
 *
 * This is the ONLY safe public mutation path for single-record changes.
 * Task 2.8 proposal acceptance MUST use this function.
 *
 * Full validation performed:
 * 1. Load the selected project
 * 2. Load and require the document registry
 * 3. Verify the incoming record's project ID
 * 4. Run Task 2.6 requirement validation
 * 5. Verify source document and content hash against document registry
 * 6. Enforce project-level ID uniqueness
 * 7. Build complete result before changing persisted state
 * 8. Persist using atomic filesystem utility
 *
 * All-or-nothing: if any step fails, the registry remains unchanged.
 *
 * @param projectId - Project to apply change to
 * @param change - The change operation to apply
 * @param options - Project service options
 * @returns Change result with success/failure and details
 */
export function applyRequirementChange(
  projectId: string,
  change: ChangeOperation,
  options?: { projectServiceOptions?: ProjectServiceOptions }
): ChangeResult {
  // Step 1: Load the project
  let project;
  try {
    project = loadProject(projectId, options?.projectServiceOptions);
  } catch (err) {
    return {
      success: false,
      error: new RegistryError(
        `Failed to load project '${projectId}': ${(err as Error).message}`,
        'PROJECT_LOAD_FAILED',
        err
      ),
    };
  }

  const { storagePaths } = project;

  // Step 2: Load document registry (required)
  let documentRegistry: DocumentRegistry;
  try {
    if (!existsSync(storagePaths.documentsRegistryPath)) {
      return {
        success: false,
        error: new RegistryError(
          `Document registry not found for project '${projectId}'. ` +
            `Cannot apply changes without a document registry.`,
          'DOCUMENT_REGISTRY_REQUIRED'
        ),
      };
    }

    documentRegistry = loadDocumentRegistry(storagePaths.documentsRegistryPath);
  } catch (err) {
    return {
      success: false,
      error: new RegistryError(
        `Failed to load document registry: ${(err as Error).message}`,
        'DOCUMENT_REGISTRY_LOAD_FAILED',
        err
      ),
    };
  }

  // Step 3: Load existing registry
  const registry = loadRequirementRegistry(storagePaths.requirementsRegistryPath);

  const requirement = change.requirement;

  // Step 4: Verify project ID matches
  if (requirement.projectId !== projectId) {
    return {
      success: false,
      error: new RegistryError(
        `Requirement project ID '${requirement.projectId}' does not match target project '${projectId}'`,
        'PROJECT_ID_MISMATCH'
      ),
    };
  }

  // Step 5: Run full requirement validation including source reference
  const validationResult = validateRequirement(requirement, {
    documentRegistry,
    skipSourceReferenceValidation: false,
  });

  if (!validationResult.valid) {
    return {
      success: false,
      error: new RegistryError(
        `Requirement validation failed: ${validationResult.errors.join('; ')}`,
        'VALIDATION_FAILED'
      ),
    };
  }

  // Step 6: Verify source document exists in document registry
  const sourceDocId = requirement.sourceReference.documentId;
  const docRecord = documentRegistry.documents[sourceDocId];
  if (!docRecord) {
    return {
      success: false,
      error: new RegistryError(
        `Source document '${sourceDocId}' not found in document registry`,
        'SOURCE_DOCUMENT_UNKNOWN'
      ),
    };
  }

  // Step 7: Verify content hash exists in document versions
  const contentHash = requirement.sourceReference.contentHash;
  const versionExists = docRecord.versions.some(v => v.contentHash === contentHash);
  if (!versionExists) {
    return {
      success: false,
      error: new RegistryError(
        `Content hash '${contentHash}' not found in document '${sourceDocId}' versions`,
        'SOURCE_HASH_UNKNOWN'
      ),
    };
  }

  // Step 8: The ID must not exist yet, active or retired
  if (registry.requirements[requirement.requirementId]) {
    return {
      success: false,
      error: new RegistryError(
        `Requirement ID '${requirement.requirementId}' already exists in registry`,
        'DUPLICATE_ID'
      ),
    };
  }

  // Step 9: Add the requirement and save the registry atomically
  const { requirements, error } = saveRegistryChange(storagePaths.requirementsRegistryPath, registry, [requirement], 'Registered as retired');
  if (error) {
    return { success: false, error };
  }

  return {
    success: true,
    requirement: requirements[requirement.requirementId],
  };
}

// ============================================================================
// Query Operations
// ============================================================================

/**
 * Get the history of a requirement.
 *
 * @param registry - The registry to query
 * @param requirementId - The requirement ID
 * @returns Array of historical versions, newest first
 */
export function getRequirementHistory(
  registry: RequirementRegistryWithHistory,
  requirementId: string
): RequirementVersion[] {
  const existing = registry.requirements[requirementId];
  return existing?.history ?? [];
}

/**
 * Get all requirement IDs in the registry.
 */
export function getAllRequirementIds(
  registry: RequirementRegistryWithHistory
): string[] {
  return Object.keys(registry.requirements);
}

/**
 * Get count statistics for the registry.
 */
export function getRegistryStats(
  registry: RequirementRegistryWithHistory
): {
  total: number;
  active: number;
  retired: number;
  unresolved: number;
} {
  const requirements = Object.values(registry.requirements);
  return {
    total: requirements.length,
    active: requirements.filter((r) => r.status === 'active').length,
    retired: requirements.filter((r) => r.status === 'retired').length,
    unresolved: requirements.filter((r) => r.unresolved !== undefined).length,
  };
}
