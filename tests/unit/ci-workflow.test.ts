/**
 * Checks of the CI workflow (Task P2), in the style of release-workflow.test.ts. The file is read as text,
 * because the repository has no YAML parser: steps start at their `- ` line (`- name:` or `- uses:`), blocks
 * end by indentation, and comments are removed before matching (a comment in ci.yml says "write").
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let lines: string[];
beforeEach(() => {
  lines = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf-8').split(/\r?\n/);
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

/** Every step of every job: its lines from the `- ` line that starts it, comments removed and trimmed. */
function steps(): string[][] {
  return lines.flatMap((line, i) => {
    if (line.trim() !== 'steps:') return [];
    const body = block(i).map((_, k) => i + k).slice(1).filter((j) => uncommented(lines[j]).trim() !== '');
    const stepIndent = indent(lines[body[0]]);
    return body.filter((j) => indent(lines[j]) === stepIndent && lines[j].trimStart().startsWith('- '))
      .map((j) => block(j).map((l) => uncommented(l).trim()).filter((l) => l !== ''));
  });
}

/** The steps that use `action` (for example `actions/checkout`); every such line must be inside a found step. */
function stepsUsing(action: string): string[][] {
  const uses = new RegExp(`^(- )?uses: ${action}@`);
  const found = steps().filter((s) => s.some((l) => uses.test(l)));
  expect(found.length).toBeGreaterThan(0);
  expect(found).toHaveLength(lines.filter((l) => uses.test(uncommented(l).trim())).length);
  return found;
}

/** The entries of a step's `path:` value. */
function paths(step: string[]): string[] {
  const at = step.findIndex((l) => l.startsWith('path:'));
  expect(at).toBeGreaterThan(-1);
  const rest = step.slice(at + 1);
  const end = rest.findIndex((l) => /^[\w-]+:/.test(l));
  return [step[at].slice('path:'.length).trim(), ...rest.slice(0, end === -1 ? undefined : end)].filter((l) => l !== '' && l !== '|');
}

describe('CI workflow (.github/workflows/ci.yml)', () => {
  it('can only read the repository', () => {
    expect(block(lines.indexOf('permissions:')).map((l) => uncommented(l).trim()).filter((l) => l !== '')).toEqual(['permissions:', 'contents: read']);
    expect(lines.filter((l) => /:\s*write(-all)?\s*$/.test(uncommented(l)))).toEqual([]);
  });

  it('checks out with persist-credentials: false in every job', () => {
    for (const step of stepsUsing('actions/checkout')) expect(step).toContain('persist-credentials: false');
  });

  it('uploads no HTML report, test output or trace', () => {
    for (const step of stepsUsing('actions/upload-artifact')) {
      const entries = paths(step);
      expect(entries.filter((p) => p.startsWith('!') && p.endsWith('/html-report/**'))).toHaveLength(1);
      expect(entries.filter((p) => p.startsWith('!') && p.endsWith('/test-output/**'))).toHaveLength(1);
      expect(entries.filter((p) => !p.startsWith('!') && /html-report|test-output|trace/.test(p))).toEqual([]);
    }
  });

  it('puts no ${{ expression inside any run: block (secrets reach commands only through env:)', () => {
    const runStarts = lines.flatMap((l, i) => (/^\s*(- )?run:/.test(l) ? [i] : []));
    expect(runStarts.length).toBeGreaterThan(0);
    for (const i of runStarts) {
      const keyIndent = indent(lines[i]) + (lines[i].trimStart().startsWith('- ') ? 2 : 0);
      expect(block(i, keyIndent).filter((l) => l.includes('${{'))).toEqual([]);
    }
  });

  it('gives the integration job no secrets', () => {
    const job = block(lines.indexOf('  integration:')).map(uncommented);
    expect(job.length).toBeGreaterThan(1);
    expect(job.filter((l) => /secrets/.test(l))).toEqual([]);
  });
});
