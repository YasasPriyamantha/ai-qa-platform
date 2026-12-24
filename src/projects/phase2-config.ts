/**
 * Phase 2 project configuration types
 *
 * Extends Phase 1 ExecutionConfig with fields for:
 * - Role profiles (identity + credential environment-variable names)
 * - Document references (for tracking source documents)
 *
 * All new fields are optional to maintain Phase 1 backward compatibility.
 * Phase 1 configurations remain valid without modification.
 *
 * SECURITY:
 * - Never store passwords, tokens, cookies, or storage-state contents
 * - Only environment-variable NAMES are stored, not secret values
 * - Authentication state files are handled separately (Git-ignored)
 */

import type { ExecutionConfig, ResolvedConfig, Environment } from './config.js';

/**
 * Role profile defines a role's identity and credential references.
 *
 * Credentials are supplied through environment variables. This type stores
 * only the environment-variable NAMES, never the actual secret values.
 *
 * Per DEC-024: Define role profiles and environment-variable credential
 * references during Phase 2. Never store passwords, tokens, cookies, or
 * session state contents.
 *
 * NOTE: Role validation is implemented in Task 2.9, not here.
 */
export interface RoleProfile {
  /** Unique role identifier within the project (e.g., "admin", "customer") */
  roleId: string;

  /** Human-readable role name */
  name: string;

  /** Optional description of the role */
  description?: string;

  /**
   * Environment variable names for credentials.
   * Keys are credential identifiers (e.g., "username", "password").
   * Values are environment variable names (e.g., "SAUCEDEMO_ADMIN_USER").
   *
   * Example:
   * {
   *   "username": "SAUCEDEMO_ADMIN_USER",
   *   "password": "SAUCEDEMO_ADMIN_PASSWORD"
   * }
   *
   * Empty once loaded when the config has `actors`: a role is then only a label (DEC-051 item 1).
   */
  credentials: Record<string, string>;

  /**
   * Path to Playwright storageState file relative to project workspace.
   * This file may contain cookies/tokens and must be Git-ignored.
   * Optional - authentication may use other mechanisms.
   */
  storageStatePath?: string;
}

/**
 * One account (DEC-051 items 1 and 2), as the loader returns it. Every reader of accounts uses these: a config
 * without `actors` gets one actor per role, with the same ID, all of its credentials secret.
 */
export interface ActorProfile {
  /** Unique within the project; follows the role ID rules (DEC-033). */
  actorId: string;
  name: string;
  /** The configured role this account has; several actors may share one. */
  roleId: string;
  /** Other names for this actor; empty when none. */
  aliases: string[];
  /** Credential key to environment variable NAME, never a value. */
  credentials: Record<string, string>;
  /** The credential keys whose values are not secret; every other key is. */
  publicKeys: string[];
  /** As RoleProfile.storageStatePath. */
  storageStatePath?: string;
}

/**
 * Declaration of a source document associated with the project.
 *
 * Per DEC-030: This is a declaration in project configuration specifying
 * which documents belong to this project. It represents intent, not state.
 *
 * The actual ingested document metadata (content hash, snapshot path,
 * version history) is stored in the DocumentRegistry (documents.json).
 *
 * During document ingestion (Task 2.4):
 * 1. Platform reads this reference to locate the source file
 * 2. Computes content hash and creates immutable snapshot
 * 3. Updates DocumentRegistry with ingested version metadata
 *
 * The documentId must match between this reference and the DocumentRegistry
 * to link project configuration to ingested document state.
 */
export interface DocumentReference {
  /**
   * Unique document identifier within the project.
   * Must match the documentId in DocumentRegistry after ingestion.
   */
  documentId: string;

  /**
   * Source path relative to project workspace.
   * Where the document file is located for ingestion.
   */
  sourcePath: string;

  /** Document format identifier */
  format: 'markdown' | 'text';

  /** How the content is read; absent means `requirements`, the authoring convention. The other kinds need markdown. */
  kind?: DocumentKind;
}

/** Today's requirement sections, or the client's screens with acceptance criteria or user journeys (docs/client-format/FORMAT.md, DEC-051 items 3 and 4). */
export type DocumentKind = 'requirements' | 'screen-requirements' | 'journeys';

/** Exploration permissions (DEC-041 §6): interactive adds click, type, select and key tools. */
export type ExplorationMode = 'read-only' | 'interactive';

export interface ExplorationSettings {
  /** Default `read-only`. */
  mode: ExplorationMode;
  /** Extra hosts the exploration browser may load scripts, styles and API calls from (DEC-049); not for navigation. */
  requestHosts?: string[];
}

/**
 * Phase 2 project configuration.
 *
 * Extends Phase 1 ExecutionConfig with optional fields for:
 * - Role profiles for authenticated workflows
 * - Document references for requirements sources
 *
 * All Phase 1 fields retain their names and meaning (per DEC-015).
 * New fields are optional to maintain backward compatibility.
 */
export interface Phase2ProjectConfig extends ExecutionConfig {
  /**
   * Role profiles for authenticated workflows.
   * Each role defines credentials through environment-variable names.
   * Optional - projects may have no authentication requirements.
   */
  roles?: RoleProfile[];

  /**
   * Document references for requirements sources.
   * These reference workflow/requirements documents to be ingested.
   * Optional - documents may be added after project creation.
   */
  documents?: DocumentReference[];

  /**
   * Optional project description.
   */
  description?: string;

  /** Exploration settings (Task Q2); absent means read-only. */
  exploration?: ExplorationSettings;

  /** Where role credentials may be typed: paths or full addresses (DEC-049); absent means baseUrl. */
  signInPages?: string[];

  /** Label of the run marker in multi-actor tests (DEC-051 item 6); absent means `qa-run`. */
  runMarkerLabel?: string;
}

/**
 * Resolved Phase 2 configuration with absolute paths.
 * Extends ResolvedConfig with Phase 2 additions.
 */
export interface ResolvedPhase2Config extends ResolvedConfig {
  /** Role profiles if defined */
  roles?: RoleProfile[];

  /** Every account of the project, from `actors` or from old-shape roles; empty when it has none */
  actors: ActorProfile[];

  /** Document references if defined */
  documents?: DocumentReference[];

  /** Project description if defined */
  description?: string;

  /** Exploration settings if defined */
  exploration?: ExplorationSettings;

  /** Sign-in pages if defined (DEC-049) */
  signInPages?: string[];

  /** Run marker label if defined (DEC-051) */
  runMarkerLabel?: string;
}

// Re-export Phase 1 types for convenience
export type { ExecutionConfig, ResolvedConfig, Environment };
