/**
 * Screen sections (Phase 9 task P10, DEC-051 item 4): requirements/sections.json holds the text of each screen, each
 * appendix and the rest of a screen-requirements document once, with its own content version. Criteria link to it by
 * sectionId. A project without such a document never gets the file; a missing file means "no screen text".
 */

import { existsSync, readFileSync } from 'node:fs';
import { atomicWriteRegistry } from '../documents/atomic-fs.js';
import { getProjectStoragePaths } from '../projects/storage.js';
import { foldTypography, sectionIdOf, type ScreenSection } from './screen-parser.js';
import type { SourceReference } from './types.js';

export interface SectionRecord {
  sectionId: string;
  documentId: string;
  kind: ScreenSection['kind'];
  heading: string;
  /** As written; compared in its folded form. */
  text: string;
  contentVersion: number;
  sourceReference: SourceReference;
  /** `retired` once the section is gone from its document. */
  status: 'active' | 'retired';
  /** Superseded versions, newest first. */
  history: Array<Pick<SectionRecord, 'contentVersion' | 'heading' | 'text' | 'sourceReference'> & { supersededAt: string }>;
}

export type SectionRecords = Readonly<Record<string, SectionRecord>>;

/** How many sections an import added (or brought back), gave a new content version, and retired. */
export interface SectionChanges { total: number; added: number; changed: number; retired: number }

/**
 * The project's sections by ID, for plan, generate, validate and approve; empty without a sections file.
 *
 * @throws Error when the file cannot be read or has another schema version
 */
export function loadSections(projectWorkspace: string): SectionRecords {
  const path = getProjectStoragePaths(projectWorkspace).requirementsSectionsPath;
  if (!existsSync(path)) return {};
  let stored: { schemaVersion?: unknown; sections?: Record<string, SectionRecord> };
  try {
    stored = JSON.parse(readFileSync(path, 'utf-8'));
  } catch (err) {
    throw new Error(`Cannot read the screen sections ${path}: ${(err as Error).message}`);
  }
  if (stored.schemaVersion !== '1.0' || !stored.sections) throw new Error(`Unsupported screen sections file ${path}`);
  return stored.sections;
}

/** The ID of the section with a document's text outside its screens and appendices. */
export const documentSectionId = (documentId: string): string => sectionIdOf(documentId, 'document');

/** `stored` with the sections of one parsed document: changed text raises a version, and a section that is gone is retired. */
export function updateSections(stored: SectionRecords, parsed: readonly ScreenSection[], documentId: string, contentHash: string): { sections: SectionRecords; changes: SectionChanges } {
  const sections: Record<string, SectionRecord> = { ...stored };
  const changes: SectionChanges = { total: parsed.length, added: 0, changed: 0, retired: 0 };
  const seen = new Set<string>();
  for (const { key, kind, heading, text, lineRange } of parsed) {
    const sectionId = sectionIdOf(documentId, key);
    seen.add(sectionId);
    const old = stored[sectionId];
    const sourceReference = { documentId, contentHash, lineRange };
    const sameText = old && foldTypography(old.text) === foldTypography(text);
    if (!old || old.status === 'retired') changes.added++;
    else if (!sameText) changes.changed++;
    sections[sectionId] = sameText ? { ...old, sourceReference, status: 'active' } : {
      sectionId, documentId, kind, heading, text, sourceReference, status: 'active',
      contentVersion: (old?.contentVersion ?? 0) + 1,
      history: old ? [{ contentVersion: old.contentVersion, heading: old.heading, text: old.text, sourceReference: old.sourceReference, supersededAt: new Date().toISOString() }, ...old.history] : [],
    };
  }
  for (const old of Object.values(stored)) {
    if (old.documentId !== documentId || old.status === 'retired' || seen.has(old.sectionId)) continue;
    sections[old.sectionId] = { ...old, status: 'retired' };
    changes.retired++;
  }
  return { sections, changes };
}

/** @throws Error when the atomic write fails; the file is then unchanged */
export function saveSections(projectWorkspace: string, sections: SectionRecords): void {
  const { success, error } = atomicWriteRegistry(getProjectStoragePaths(projectWorkspace).requirementsSectionsPath, { schemaVersion: '1.0', updatedAt: new Date().toISOString(), sections });
  if (!success) throw new Error(`Cannot save the screen sections: ${error?.message}`);
}
