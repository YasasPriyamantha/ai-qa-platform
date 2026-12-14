/**
 * Adapter for a configured provider (Task T10a).
 *
 * The one place that decides which adapter types are supported (DEC-039:
 * openai-responses only). The Anthropic adapter (DEC-045 item 4) adds a case here.
 *
 * It also decides where the API key is sent (DEC-047, Task T10c): the adapter's official
 * address, or an https:// address the user sets in .env as AI_PROVIDER_<ID>_BASE_URL.
 * A baseUrl in config/ai-providers.json (committed) is refused.
 */

import type { ProviderAdapter } from './adapter-interface.js';
import { createOpenAIAdapter, OPENAI_OFFICIAL_BASE_URL } from './openai-adapter.js';
import type { ProviderConfig } from './types.js';

/**
 * A new adapter for the provider's adapter type, with the address the API key is sent to and
 * where that address came from, or the reason the provider cannot be used.
 *
 * @param envValues - The values parsed from .env (never the process environment)
 */
export function createAdapterForProvider(
  provider: ProviderConfig,
  envValues: Readonly<Record<string, string>>
):
  | { readonly ok: true; readonly adapter: ProviderAdapter; readonly baseURL: string; readonly baseURLSource: string }
  | { readonly ok: false; readonly reason: string } {
  if (provider.adapterType !== 'openai-responses') {
    return { ok: false, reason: `only the openai-responses adapter is supported, not ${provider.adapterType}` };
  }
  const name = `AI_PROVIDER_${provider.providerId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_BASE_URL`;
  if (provider.baseUrl !== undefined) {
    return { ok: false, reason: `config/ai-providers.json may not set baseUrl; set ${name} in .env instead` };
  }
  // Read directly, not through getEnvSecret: a placeholder must be refused, not treated as unset.
  const value = envValues[name]?.trim() ?? '';
  if (value === '') {
    return { ok: true, adapter: createOpenAIAdapter(undefined, OPENAI_OFFICIAL_BASE_URL), baseURL: OPENAI_OFFICIAL_BASE_URL, baseURLSource: 'official' };
  }
  const url = URL.canParse(value) ? new URL(value) : undefined;
  // `?` or `#` anywhere in href is a query or fragment, also an empty one (userinfo is refused first).
  if (url?.protocol !== 'https:' || url.host === '' || url.username !== '' || url.password !== '' || /[?#]/.test(url.href)) {
    return { ok: false, reason: `${name} in .env must be an https:// address without a user name, password, query or fragment` };
  }
  return { ok: true, adapter: createOpenAIAdapter(undefined, url.href), baseURL: url.href, baseURLSource: `from .env ${name}` };
}
