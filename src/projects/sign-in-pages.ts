/**
 * Sign-in pages (Task T13, DEC-049): the only pages where role credentials are typed,
 * during exploration (the MCP tool gateway) and in generated tests (the generator writes
 * the same rule into each file that types a credential; keep the two in step).
 */

import { validateBaseUrl } from './loader.js';
import type { ResolvedPhase2Config } from './phase2-config.js';

/** The project's sign-in pages: `signInPages`, or its baseUrl when the setting is absent. */
export function signInPagesOf(config: Pick<ResolvedPhase2Config, 'baseUrl' | 'signInPages'>): readonly string[] {
  return config.signInPages ?? [config.baseUrl];
}

/**
 * True when `address` passes the domain rule and matches an entry. A path entry is resolved on the
 * address's own host; a full-address entry must name the same host. Scheme, port and query are
 * ignored, trailing `/` characters do not matter, and the fragment counts only when the entry has one.
 */
export function isSignInPage(address: string, signInPages: readonly string[], allowedDomains: readonly string[]): boolean {
  try { validateBaseUrl(address, [...allowedDomains]); } catch { return false; }
  const url = new URL(address);
  const path = (u: URL) => u.pathname.replace(/\/+$/, '');
  return signInPages.some((entry) => {
    const page = new URL(entry, url);
    return page.hostname === url.hostname && path(page) === path(url) && (page.hash === '' || page.hash === url.hash);
  });
}
