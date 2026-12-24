/**
 * Checks of the Service Desk steps of the Release run workflow (Phase 9 tasks P7 and P8). The file is read as text, as
 * in release-workflow.test.ts, because the repository has no YAML parser: steps are found by their exact `- name:` line.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SECRETS = ['CUSTOMER', 'CUSTOMER2', 'ADMIN', 'WORKER1', 'WORKER2', 'AUDITOR']
  .flatMap((account) => [`SERVICE_DESK_${account}_USERNAME`, `SERVICE_DESK_${account}_PASSWORD`]);

let lines: string[];
beforeEach(() => {
  lines = readFileSync(join(process.cwd(), '.github', 'workflows', 'release.yml'), 'utf-8').split(/\r?\n/);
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

describe('Service Desk in the Release run workflow (.github/workflows/release.yml)', () => {
  it('is an option of the project input', () => {
    expect(below(lines.findIndex((l) => l.trim() === 'options:'))).toEqual(['- release-demo', '- saucedemo', '- service-desk']);
  });

  it('starts the app only for service-desk, before the run, with no secrets', () => {
    const start = step('Start Service Desk');
    expect(start[0]).toBe("if: inputs.project == 'service-desk'");
    expect(start.join('\n')).toContain('curl -sf http://localhost:4320/login');
    expect(start.filter((l) => l.includes('${{'))).toEqual([]);
    const at = (name: string) => lines.findIndex((l) => l.trim() === `- name: ${name}`);
    expect(at('Start Service Desk')).toBeLessThan(at('Run release (service-desk)'));
  });

  it('gives the run step only its own twelve secrets, and the inputs only through env:', () => {
    expect(step('Run release (service-desk)')).toEqual([
      "if: inputs.project == 'service-desk'",
      'run: npm run qa -- run --config project-data/service-desk/project.config.json --release "$RELEASE_ID" --ci-run-url "$CI_RUN_URL"',
      'env:',
      ...SECRETS.map((name) => `${name}: \${{ secrets.${name} }}`),
      'RELEASE_ID: ${{ inputs.release }}',
      'CI_RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}',
    ]);
  });

  it('gives the Service Desk secrets to no other step', () => {
    expect(lines.filter((l) => l.includes('SERVICE_DESK_'))).toHaveLength(SECRETS.length);
    expect(lines.filter((l) => /secrets\s*(\[|\.\*|\))|secrets:\s*inherit/.test(l))).toEqual([]);
  });
});
