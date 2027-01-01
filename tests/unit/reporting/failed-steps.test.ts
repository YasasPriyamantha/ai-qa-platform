/** Every failed step of a test, with its cleaned error, from a Playwright JSON report (Phase 10 task T4). */

import { describe, it, expect } from 'vitest';
import { credentialForms } from '../../../src/provider-secrets/credential-forms.js';
import { parseReportJson } from '../../../src/reporting/index.js';

const SECRET = `p"w 1's/é`;

/** The parsed result of one failed test with these steps. */
const parsed = (steps: object[] | undefined, secretForms?: readonly string[], status = 'unexpected') => parseReportJson({
  stats: { expected: 0, unexpected: 1, flaky: 0, skipped: 0, duration: 1 }, errors: [],
  suites: [{ title: 'J01.spec.ts', file: 'J01.spec.ts', specs: [{ title: 'J01', tests: [{ status, results: [{ duration: 1, error: { message: 'boom' }, steps }] }] }] }],
}, secretForms).tests[0];
const failing = (title: string, message: string, steps: object[] = []) => ({ title, duration: 1, error: { message }, steps });
const errorOf = (message: string, secretForms?: readonly string[]) => parsed([failing('step', message)], secretForms).failedSteps![0].error;

describe('failed steps of a report', () => {
  it('keeps every failed top-level step in report order, and failedStep as the first', () => {
    const result = parsed([
      { title: '[1] customer1: goto /login', duration: 1 },
      failing('[2] customer1: expect text "Ready" (SD-001)', '\x1b[2mexpect(\x1b[22mlocator).toBeVisible()\n\n  Timeout:   5000ms\n'),
      { title: '[3] customer1: click link "New"', duration: 1 },
      failing('[4] worker1: accept', 'outer error', [{ title: 'fine', duration: 1 }, failing('see the notification', 'inner error')]),
    ]);
    expect(result.failedSteps).toEqual([
      { title: '[2] customer1: expect text "Ready" (SD-001)', error: 'expect(locator).toBeVisible() Timeout: 5000ms' },
      { title: '[4] worker1: accept › see the notification', error: 'outer error' },
    ]);
    expect(result.failedStep).toBe('[2] customer1: expect text "Ready" (SD-001)');
  });

  it('removes a secret value in every form, also one split by colour codes, and keeps a public name', () => {
    const forms = credentialForms([SECRET]);
    for (const form of forms) {
      const error = errorOf(`customer1 typed ${form} here`, forms);
      expect(error).toBe('customer1 typed [REDACTED] here');
    }
    expect(errorOf(`got "\x1b[7m${SECRET.slice(0, 3)}\x1b[27m${SECRET.slice(3)}"`, forms)).toBe('got "[REDACTED]"');
  });

  it('cuts an error to 300 characters after the secret is removed, so no part of it is left at the cut', () => {
    const error = errorOf(`${'x'.repeat(295)}${SECRET}${'y'.repeat(50)}`, credentialForms([SECRET]));
    expect(error).toBe(`${'x'.repeat(295)}[REDA`);
  });

  it('adds neither field to a test that passed, has no steps or failed outside any step', () => {
    for (const result of [parsed([failing('a', 'b')], [], 'expected'), parsed(undefined), parsed([{ title: 'a', duration: 1 }])]) {
      expect(result).not.toHaveProperty('failedSteps');
      expect(result).not.toHaveProperty('failedStep');
    }
  });
});
