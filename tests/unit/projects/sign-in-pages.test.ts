/**
 * Unit tests for the sign-in page rule (Task T13, DEC-049). No files or processes.
 */

import { describe, it, expect } from 'vitest';
import { isSignInPage, signInPagesOf } from '../../../src/projects/sign-in-pages.js';
import { validatePhase2Fields, ConfigValidationError } from '../../../src/projects/index.js';

const ALLOWED = ['www.example.com', 'login.example.com', 'localhost'];

describe('isSignInPage', () => {
  it.each([
    ['/login on an allowed host', 'https://www.example.com/login', ['/login'], true],
    ['/login on another allowed host', 'https://login.example.com/login', ['/login'], true],
    ['/login on localhost over HTTP, any port', 'http://localhost:4310/login', ['/login'], true],
    ['a full address on another allowed host', 'https://login.example.com/sso', ['https://login.example.com/sso'], true],
    ['a full address, with another scheme and port', 'http://localhost:9999/sso', ['https://localhost:8443/sso'], true],
    ['a full address on a different allowed host than the page', 'https://www.example.com/sso', ['https://login.example.com/sso'], false],
    ['a query ignored', 'https://www.example.com/login?next=/cart', ['/login'], true],
    ['a trailing slash on the page', 'https://www.example.com/login/', ['/login'], true],
    ['a trailing slash on the entry', 'https://www.example.com/login', ['/login/'], true],
    ['baseUrl without a path matches /', 'https://www.example.com/', ['https://www.example.com'], true],
    ['another path', 'https://www.example.com/login/help', ['/login'], false],
    ['/#/login against /#/home', 'https://www.example.com/#/home', ['/#/login'], false],
    ['/#/login against /#/login', 'https://www.example.com/#/login', ['/#/login'], true],
    ['an entry without a fragment ignores the page fragment', 'https://www.example.com/login#top', ['/login'], true],
    ['a host that is not allowed', 'https://evil.example/login', ['/login'], false],
    ['HTTP on a non-localhost host', 'http://www.example.com/login', ['/login'], false],
    ['about:blank', 'about:blank', ['/login'], false],
  ])('%s', (_label, address, entries, expected) => {
    expect(isSignInPage(address, entries, ALLOWED)).toBe(expected);
  });

  it('defaults to baseUrl when signInPages is absent', () => {
    expect(signInPagesOf({ baseUrl: 'https://www.example.com/' })).toEqual(['https://www.example.com/']);
    expect(signInPagesOf({ baseUrl: 'https://www.example.com/', signInPages: ['/login'] })).toEqual(['/login']);
  });

  it('//evil.example is refused by the config, so it never reaches the rule', () => {
    const raw = { allowedDomains: ALLOWED, signInPages: ['//evil.example/login'] };
    expect(() => validatePhase2Fields(raw)).toThrow(ConfigValidationError);
    expect(() => validatePhase2Fields(raw)).toThrow(/^signInPages\[0\]: A path must start with a single "\/"/);
  });
});
