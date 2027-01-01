/**
 * Scenarios without actors render exactly as before multi-actor scenarios (Phase 9 task P5), except for anchored texts.
 *
 * tests/fixtures/generator-golden/ holds what the generator rendered, before P5 changed any code, for the 19
 * approved scenarios of the three projects that have plans. Phase 10 T4 regenerated the 13 with a text check of 4 or
 * more characters, which now matches only at word boundaries. The files are .txt because typecheck includes tests/.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderScenario } from '../../../src/planning/generator.js';
import { listPlans } from '../../../src/planning/plan-store.js';
import { getProjectStoragePaths, loadPhase2ProjectConfig } from '../../../src/projects/index.js';
import { loadRequirementRegistry } from '../../../src/requirements/index.js';

const GOLDEN = join(process.cwd(), 'tests', 'fixtures', 'generator-golden');
const cases = ['release-demo', 'saucedemo', 'the-internet'].flatMap((project) =>
  readdirSync(join(GOLDEN, project)).map((file) => [project, file.replace('.txt', '')] as const));

describe('generator goldens', () => {
  it('covers 19 scenarios', () => expect(cases).toHaveLength(19));

  it.each(cases)('%s %s renders byte-identically', (project, scenarioId) => {
    const config = loadPhase2ProjectConfig(join(process.cwd(), 'project-data', project, 'project.config.json'));
    const { requirements } = loadRequirementRegistry(getProjectStoragePaths(config.projectWorkspace).requirementsRegistryPath);
    const set = [...listPlans(config).values()].find((p) => p.scenarios.some((s) => s.scenarioId === scenarioId && s.status === 'approved'))!;
    const rendered = renderScenario(set.scenarios.find((s) => s.scenarioId === scenarioId)!, set, { config, requirements, credentialValues: new Map() });
    if (!('code' in rendered)) throw new Error(rendered.reasons.join('; '));
    // A Windows checkout may turn the golden into CRLF; the generator itself never writes \r.
    expect(rendered.code).toBe(readFileSync(join(GOLDEN, project, `${scenarioId}.txt`), 'utf-8').replace(/\r\n/g, '\n'));
    expect(rendered.code).not.toContain('\r');
  });
});
