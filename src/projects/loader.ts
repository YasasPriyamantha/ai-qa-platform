/**
 * Project configuration loader and validator
 *
 * Implements runtime validation for Phase 1 execution configuration.
 * TypeScript interfaces do not provide runtime validation of external JSON.
 *
 * Key behaviors:
 * - validateConfigInMemory() is the single source of Phase 1 non-filesystem validation
 * - loadProjectConfig() calls validateConfigInMemory() before filesystem checks
 * - Path containment uses shared helpers from path-safety.ts
 */

import { readFileSync, statSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import {
  ExecutionConfig,
  ResolvedConfig,
  ALLOWED_ENVIRONMENTS,
  ConfigValidationError,
  type Environment,
} from './config.js';
import {
  isAbsolutePath,
  isPathContained,
  isRelativePathContained as isRelativePathContainedShared,
} from './path-safety.js';
import { validateProjectIdFormat } from './validation.js';

// Folders commands write to, besides testDirectory and artifactDirectory: add one here when a command starts writing to a new folder.
const WRITTEN_FOLDERS = ['documents', 'documents/sources', 'requirements', 'requirements/proposals',
  'specs/candidates', 'tests/candidates', 'tests/retired', 'observations', 'releases'];

/**
 * Validate configuration structure and non-filesystem rules.
 * This performs in-memory validation only, with no filesystem access.
 *
 * Use this to validate configuration before persisting to disk.
 *
 * @param raw - Raw configuration object to validate
 * @returns Validated execution configuration
 * @throws ConfigValidationError for validation failures
 */
export function validateConfigInMemory(raw: unknown): ExecutionConfig {
  return validateConfigStructure(raw);
}

/**
 * Check if a relative path would escape its parent directory.
 * Uses path.relative-based containment checking.
 * Handles Windows drive-letter case differences.
 *
 * This is a re-export of the shared implementation from path-safety.ts
 * for backward compatibility.
 *
 * @param relativePath - The relative path to check
 * @param workspace - The workspace directory
 * @returns true if the path is contained within workspace
 */
export function isRelativePathContained(relativePath: string, workspace: string): boolean {
  return isRelativePathContainedShared(relativePath, workspace);
}

/**
 * Load and validate a project configuration from a JSON file.
 *
 * @param configPath - Absolute path to the project.config.json file
 * @returns Validated and resolved configuration
 * @throws ConfigValidationError for validation failures
 */
export function loadProjectConfig(configPath: string): ResolvedConfig {
  // Validate config path is absolute
  if (!isAbsolutePath(configPath)) {
    throw new ConfigValidationError(
      'Config path must be absolute',
      'configPath',
      configPath
    );
  }

  // Check file exists
  if (!existsSync(configPath)) {
    throw new ConfigValidationError(
      'Config file does not exist',
      'configPath',
      configPath
    );
  }

  // Read and parse JSON
  let rawContent: string;
  try {
    rawContent = readFileSync(configPath, 'utf-8');
  } catch (err) {
    throw new ConfigValidationError(
      `Cannot read config file: ${(err as Error).message}`,
      'configPath',
      configPath
    );
  }

  let rawConfig: unknown;
  try {
    rawConfig = JSON.parse(rawContent);
  } catch {
    throw new ConfigValidationError(
      'Invalid JSON in config file',
      'configPath',
      configPath
    );
  }

  // Validate structure using the single source of truth for Phase 1 validation
  const config = validateConfigInMemory(rawConfig);

  // Determine project workspace (directory containing the config file)
  const projectWorkspace = dirname(configPath);

  // Resolve and validate paths
  const resolvedTestDirectory = resolveAndContain(
    config.testDirectory,
    projectWorkspace,
    'testDirectory'
  );

  const resolvedArtifactDirectory = resolveAndContain(
    config.artifactDirectory,
    projectWorkspace,
    'artifactDirectory'
  );

  // Validate test directory exists
  validateDirectoryExists(resolvedTestDirectory, 'testDirectory');

  // A10: no folder the platform writes to may lead outside the project folder through a link
  checkFolderStaysInside(resolvedTestDirectory, projectWorkspace, 'testDirectory');
  checkFolderStaysInside(resolvedArtifactDirectory, projectWorkspace, 'artifactDirectory');
  for (const folder of WRITTEN_FOLDERS) {
    checkFolderStaysInside(resolve(projectWorkspace, folder), projectWorkspace, folder);
  }

  return {
    ...config,
    projectWorkspace,
    resolvedTestDirectory,
    resolvedArtifactDirectory,
    configPath,
  };
}

/**
 * Validate the raw configuration structure and types.
 */
function validateConfigStructure(raw: unknown): ExecutionConfig {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ConfigValidationError('Config must be a JSON object');
  }

  const obj = raw as Record<string, unknown>;

  // Required string fields
  const projectId = validateRequiredString(obj, 'projectId');
  const name = validateRequiredString(obj, 'name');
  const baseUrl = validateRequiredString(obj, 'baseUrl');
  const testDirectory = validateRequiredString(obj, 'testDirectory');
  const artifactDirectory = validateRequiredString(obj, 'artifactDirectory');

  // Validate projectId format (shared validation with service.ts)
  const projectIdResult = validateProjectIdFormat(projectId);
  if (!projectIdResult.valid) {
    throw new ConfigValidationError(projectIdResult.error!, 'projectId', projectId);
  }

  // Environment validation
  const environment = validateEnvironment(obj);

  // Allowed domains validation
  const allowedDomains = validateAllowedDomains(obj);

  // URL validation
  validateBaseUrl(baseUrl, allowedDomains);

  return {
    projectId,
    name,
    baseUrl,
    environment,
    allowedDomains,
    testDirectory,
    artifactDirectory,
  };
}

/**
 * Validate a required string field.
 */
function validateRequiredString(
  obj: Record<string, unknown>,
  field: string
): string {
  const value = obj[field];
  if (value === undefined) {
    throw new ConfigValidationError(`Required field is missing`, field);
  }
  if (typeof value !== 'string') {
    throw new ConfigValidationError(
      `Must be a string, got ${typeof value}`,
      field,
      value
    );
  }
  if (value.trim() === '') {
    throw new ConfigValidationError(`Cannot be empty`, field, value);
  }
  return value;
}

/**
 * Validate the environment field.
 */
function validateEnvironment(obj: Record<string, unknown>): Environment {
  const value = obj.environment;
  if (value === undefined) {
    throw new ConfigValidationError('Required field is missing', 'environment');
  }
  if (typeof value !== 'string') {
    throw new ConfigValidationError(
      `Must be a string, got ${typeof value}`,
      'environment',
      value
    );
  }

  // Check for production explicitly
  if (value === 'production') {
    throw new ConfigValidationError(
      'Production environment is not allowed in Phase 1',
      'environment',
      value
    );
  }

  if (!ALLOWED_ENVIRONMENTS.includes(value as Environment)) {
    throw new ConfigValidationError(
      `Must be one of: ${ALLOWED_ENVIRONMENTS.join(', ')}`,
      'environment',
      value
    );
  }

  return value as Environment;
}

/**
 * Validate the allowedDomains field.
 *
 * Each entry must be a bare hostname:
 * - No scheme (http://, https://)
 * - No path (/)
 * - No port (:8080)
 * - Valid hostname characters only
 */
function validateAllowedDomains(obj: Record<string, unknown>): string[] {
  const value = obj.allowedDomains;
  if (value === undefined) {
    throw new ConfigValidationError(
      'Required field is missing',
      'allowedDomains'
    );
  }
  if (!Array.isArray(value)) {
    throw new ConfigValidationError(
      `Must be an array, got ${typeof value}`,
      'allowedDomains',
      value
    );
  }
  if (value.length === 0) {
    throw new ConfigValidationError(
      'Must contain at least one domain',
      'allowedDomains',
      value
    );
  }

  for (let i = 0; i < value.length; i++) {
    const domain = value[i];
    if (typeof domain !== 'string' || domain.trim() === '') {
      throw new ConfigValidationError(
        `Domain at index ${i} must be a non-empty string`,
        'allowedDomains',
        value
      );
    }

    // Validate bare hostname format
    validateBareHostname(domain, i, 'allowedDomains');
  }

  return value as string[];
}

/**
 * Validate that a domain entry is a bare hostname.
 *
 * Rejects:
 * - Schemes (contains "://")
 * - Paths (contains "/" after the hostname)
 * - Ports (contains ":" followed by digits)
 * - Empty or whitespace-only strings
 * Also used for exploration.requestHosts (DEC-049); errors name `field`.
 */
export function validateBareHostname(domain: string, index: number, field: string): void {
  const trimmed = domain.trim();

  // Reject schemes (e.g., http://, https://, ftp://)
  if (trimmed.includes('://')) {
    throw new ConfigValidationError(
      `Domain at index ${index} must be a bare hostname, not a URL (contains scheme "://")`,
      field,
      domain
    );
  }

  // Reject paths (e.g., example.com/path)
  if (trimmed.includes('/')) {
    throw new ConfigValidationError(
      `Domain at index ${index} must be a bare hostname, not contain a path (contains "/")`,
      field,
      domain
    );
  }

  // Reject ports (e.g., example.com:8080)
  // Port syntax: hostname followed by : and digits
  if (/:(\d+)$/.test(trimmed) || /:(\d+)/.test(trimmed)) {
    throw new ConfigValidationError(
      `Domain at index ${index} must be a bare hostname, not contain a port (contains ":")`,
      field,
      domain
    );
  }

  // Validate it looks like a valid hostname
  // Allow: letters, digits, dots, hyphens
  // Must not start or end with hyphen or dot
  // Must not have consecutive dots
  if (!/^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(trimmed) && trimmed !== 'localhost') {
    // Single character hostnames like "a" or numeric like "1" are allowed
    if (!/^[a-zA-Z0-9]$/.test(trimmed)) {
      throw new ConfigValidationError(
        `Domain at index ${index} contains invalid hostname characters`,
        field,
        domain
      );
    }
  }

  // Reject consecutive dots
  if (trimmed.includes('..')) {
    throw new ConfigValidationError(
      `Domain at index ${index} contains invalid hostname (consecutive dots)`,
      field,
      domain
    );
  }
}

/**
 * Validate the baseUrl field.
 *
 * Hostname matching uses exact equality, case-insensitive.
 * Subdomains and parent domains are not interchangeable.
 * Also the MCP tool gateway's domain rule (Task P2, §3.5).
 */
export function validateBaseUrl(baseUrl: string, allowedDomains: string[]): void {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ConfigValidationError(
      'Invalid URL syntax',
      'baseUrl',
      baseUrl
    );
  }

  // Check protocol
  // HTTP is only allowed for the hostname 'localhost' exactly.
  // 127.0.0.1 and other non-localhost hosts require HTTPS.
  const isLocalhost = url.hostname === 'localhost';

  if (url.protocol === 'http:' && !isLocalhost) {
    throw new ConfigValidationError(
      'HTTP is only allowed for localhost. Use HTTPS for non-localhost URLs (including 127.0.0.1)',
      'baseUrl',
      baseUrl
    );
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigValidationError(
      'URL must use http or https protocol',
      'baseUrl',
      baseUrl
    );
  }

  // Check hostname is in allowed domains using case-insensitive exact match.
  // URL.hostname is already normalized to lowercase by the URL constructor.
  // We compare with lowercased allowedDomains entries for case-insensitivity.
  const urlHostnameLower = url.hostname.toLowerCase();
  const isAllowed = allowedDomains.some(
    (domain) => domain.toLowerCase() === urlHostnameLower
  );

  if (!isAllowed) {
    throw new ConfigValidationError(
      `URL hostname '${url.hostname}' is not in allowedDomains (exact match required)`,
      'baseUrl',
      baseUrl
    );
  }
}


/**
 * Resolve a relative path and ensure it stays within the workspace.
 * Uses the shared path containment check from path-safety.ts.
 */
function resolveAndContain(
  relativePath: string,
  workspace: string,
  field: string
): string {
  // Resolve to absolute path
  const resolved = resolve(workspace, relativePath);

  // Check containment using the shared helper
  if (!isPathContained(resolved, workspace)) {
    throw new ConfigValidationError(
      `Path escapes project workspace`,
      field,
      relativePath
    );
  }

  return resolved;
}

/**
 * Refuse a folder whose real path, or that of its nearest existing parent up to
 * the project folder, is outside the real project folder. A broken link is refused.
 */
function checkFolderStaysInside(folder: string, workspace: string, field: string): void {
  let path = folder;
  while (!entryExists(path) && isPathContained(dirname(path), workspace)) path = dirname(path);
  let realPath: string;
  try {
    realPath = realpathSync(path);
  } catch {
    throw new ConfigValidationError(`Folder is a link that cannot be resolved: ${path}`, field, folder);
  }
  const realWorkspace = realpathSync(workspace);
  if (!isPathContained(realPath, realWorkspace)) {
    const leadsTo = join(realPath, relative(path, folder));
    throw new ConfigValidationError(
      `Folder leads outside the project folder: ${leadsTo} (project folder: ${realWorkspace})`, field, folder);
  }
}

/** lstat, so a broken link exists. ENOENT and ENOTDIR (a file where a folder would be) mean nothing; other errors count as something, which realpathSync then refuses. */
function entryExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code !== 'ENOENT' && code !== 'ENOTDIR';
  }
}


/**
 * Validate that a directory exists.
 */
function validateDirectoryExists(dirPath: string, field: string): void {
  if (!existsSync(dirPath)) {
    throw new ConfigValidationError(
      `Directory does not exist: ${dirPath}`,
      field,
      dirPath
    );
  }

  try {
    const stat = statSync(dirPath);
    if (!stat.isDirectory()) {
      throw new ConfigValidationError(
        `Path exists but is not a directory: ${dirPath}`,
        field,
        dirPath
      );
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new ConfigValidationError(
        `Cannot access directory: ${(err as Error).message}`,
        field,
        dirPath
      );
    }
    throw new ConfigValidationError(
      `Directory does not exist: ${dirPath}`,
      field,
      dirPath
    );
  }
}
