/**
 * Adapter for a configured provider (Task T10a).
 *
 * The one place that decides which adapter types are supported (DEC-039:
 * openai-responses only). The Anthropic adapter (DEC-045 item 4) adds a case here.
 */

import type { ProviderAdapter } from './adapter-interface.js';
import { createOpenAIAdapter } from './openai-adapter.js';
import type { ProviderConfig } from './types.js';

/** A new adapter for the provider's adapter type, or the reason it is not supported. */
export function createAdapterForProvider(
  provider: ProviderConfig
): { readonly ok: true; readonly adapter: ProviderAdapter } | { readonly ok: false; readonly reason: string } {
  switch (provider.adapterType) {
    case 'openai-responses':
      return { ok: true, adapter: createOpenAIAdapter() };
    default:
      return { ok: false, reason: `only the openai-responses adapter is supported, not ${provider.adapterType}` };
  }
}
