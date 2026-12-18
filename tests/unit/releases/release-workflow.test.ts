/**
 * Checks of the Release run workflow (Task T16, DEC-050). The file is read as text, because the
 * repository has no YAML parser: steps are found by their exact `- name:` line, blocks by indentation.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RELEASE_ID_PATTERN } from '../../../src/releases/release.js';

let lines: string[];
beforeEach(() => {
  lines = readFileSync(join(process.cwd(), '.github', 'workflows', 'release.yml'), 'utf-8').split(/\r?\n/);
});

const indent = (line: string) => line.length - line.trimStart().length;
const uncommented = (line: string) => line.replace(/#.*/, '');

/** The line at `start` and every following line that is blank or indented deeper than `keyIndent`. */
function block(start: number, keyIndent = indent(lines[start])): string[] {
  expect(start).toBeGreaterThan(-1);
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === '' || indent(lines[end]) > keyIndent)) end++;
  return lines.slice(start, end);
}

/** The lines of the step whose `- name:` is exactly `name`, trimmed. */
const step = (name: string) => block(lines.findIndex((l) => l.trim() === `- name: ${name}`)).map((l) => l.trim());

describe('Release run workflow (.github/workflows/release.yml)', () => {
  it('is started only by hand: workflow_dispatch is the only trigger', () => {
    const triggers = block(lines.indexOf('on:')).filter((l) => indent(l) === 2 && uncommented(l).trim() !== '');
    expect(triggers.map((l) => l.trim())).toEqual(['workflow_dispatch:']);
  });

  it('can only read the repository', () => {
    expect(block(lines.indexOf('permissions:')).map((l) => uncommented(l).trim()).filter((l) => l !== '')).toEqual(['permissions:', 'contents: read']);
    expect(lines.filter((l) => /:\s*write(-all)?\s*$/.test(uncommented(l)))).toEqual([]);
  });

  it('puts no ${{ expression inside any run: block', () => {
    const runStarts = lines.flatMap((l, i) => (/^\s*(- )?run:/.test(l) ? [i] : []));
    expect(runStarts.length).toBeGreaterThan(0);
    for (const i of runStarts) {
      const keyIndent = indent(lines[i]) + (lines[i].trimStart().startsWith('- ') ? 2 : 0);
      expect(block(i, keyIndent).filter((l) => l.includes('${{'))).toEqual([]);
    }
  });

  it('lets no step continue after an error', () => {
    expect(lines.filter((l) => l.includes('continue-on-error'))).toEqual([]);
  });

  it('checks the release ID against RELEASE_ID_PATTERN in the first step after checkout', () => {
    const checkout = lines.findIndex((l) => /^\s*- uses: actions\/checkout@/.test(l));
    const next = lines.slice(checkout + 1).find((l) => indent(l) === indent(lines[checkout]) && l.trimStart().startsWith('- '));
    expect(next?.trim()).toBe('- name: Check release ID');
    const check = step('Check release ID');
    expect(check).toContain('id: release-id');
    expect(check.map((l) => /^pattern='(.*)'$/.exec(l)?.[1]).find((p) => p !== undefined)).toBe(RELEASE_ID_PATTERN.source);
  });

  it('runs the report and the upload after a failed run too (if: always() …)', () => {
    for (const name of ['Release report', 'Upload release record and report']) {
      const condition = step(name).find((l) => l.startsWith('if:'))?.slice('if:'.length).trim();
      expect(condition?.startsWith('always()'), name).toBe(true);
    }
  });

  it('uploads no HTML report and no test output', () => {
    const upload = step('Upload release record and report');
    expect(upload.filter((l) => l.startsWith('!') && l.endsWith('/html-report/**'))).toHaveLength(1);
    expect(upload.filter((l) => l.startsWith('!') && l.endsWith('/test-output/**'))).toHaveLength(1);
  });

  it('checks out with persist-credentials: false', () => {
    const checkout = block(lines.findIndex((l) => /^\s*- uses: actions\/checkout@/.test(l)));
    expect(checkout.map((l) => l.trim())).toContain('persist-credentials: false');
  });
});
