/**
 * Checks of the Service Desk steps of the CI workflow (Phase 9 tasks P7 and P8). The file is read as text, as in
 * ci-workflow.test.ts, because the repository has no YAML parser: steps are found by their exact `- name:` line.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SECRETS = ['CUSTOMER', 'CUSTOMER2', 'ADMIN', 'WORKER1', 'WORKER2', 'AUDITOR']
  .flatMap((account) => [`SERVICE_DESK_${account}_USERNAME`, `SERVICE_DESK_${account}_PASSWORD`]);

let lines: string[];
beforeEach(() => {
  lines = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf-8').split(/\r?\n/);
});

const indent = (line: string) => line.length - line.trimStart().length;

/** The trimmed lines below the line at `start` that are indented deeper, without blank lines. */
function below(start: number): string[] {
  expect(start).toBeGreaterThan(-1);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.trim() !== '' && indent(l) <= indent(lines[start]));
  return rest.slice(0, end === -1 ? undefined : end).map((l) => l.trim()).filter((l) => l !== '');
}
const step = (name: string) => below(lines.findIndex((l) => l.trim() === `- name: ${name}`));

describe('Service Desk in the CI workflow (.github/workflows/ci.yml)', () => {
  it('runs in the approved-tests job, after the app has started', () => {
    const job = below(lines.indexOf('  approved-tests:'));
    expect(job).toContain('name: Approved tests (SauceDemo, Release Demo, Service Desk)');
    const names = job.filter((l) => l.startsWith('- name: '));
    expect(names.slice(-3)).toEqual(['- name: Start Service Desk', '- name: Run approved Service Desk tests', '- name: Upload Service Desk run reports']);
    expect(step('Start Service Desk').join('\n')).toContain('curl -sf http://localhost:4320/login');
  });

  it('gives the run step exactly the twelve Service Desk secrets, through env:', () => {
    const run = step('Run approved Service Desk tests');
    expect(run).toEqual([
      'run: npm run qa -- run --config project-data/service-desk/project.config.json',
      'env:',
      ...SECRETS.map((name) => `${name}: \${{ secrets.${name} }}`),
    ]);
  });

  it('gives them to no other step or job', () => {
    expect(lines.filter((l) => l.includes('SERVICE_DESK_'))).toHaveLength(SECRETS.length);
    expect(lines.filter((l) => /secrets\s*(\[|\.\*|\))|secrets:\s*inherit/.test(l))).toEqual([]);
  });

  it('uploads only results.json and logs (trace gate)', () => {
    const upload = step('Upload Service Desk run reports');
    expect(upload).toContain('if: always()');
    expect(upload.filter((l) => l.includes('project-data/'))).toEqual([
      'project-data/service-desk/artifacts/**/results.json',
      'project-data/service-desk/artifacts/**/logs/**',
      '!project-data/service-desk/artifacts/**/html-report/**',
      '!project-data/service-desk/artifacts/**/test-output/**',
    ]);
  });
});
