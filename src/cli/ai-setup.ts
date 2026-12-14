/**
 * AI preconditions shared by the AI commands (ai-check, explore, plan, requirements propose).
 *
 * Two steps. inspectAiSetup loads `.env` and `config/ai-providers.json`, picks the first
 * enabled provider, loads `config/ai-budget.json` and asks createAdapterForProvider for the
 * provider's adapter and the address the key is sent to (DEC-047); it refuses only if there is
 * no provider to check. checkAiFacts refuses unless AI is enabled, the API key is present, the
 * budget is valid and the adapter and its address can be used, in that order. loadAiSetup is
 * both steps; the setup carries the adapter.
 */

import { join } from 'node:path';
import { createSecretResolutionContext, getEnabledProviders, getEnvSecret, type SecretResolutionContext } from '../provider-secrets/index.js';
import { convertProviderConfigEntry, createAdapterForProvider, loadBudgetConfig, type BudgetConfig, type BudgetConfigResult, type ProviderAdapter, type ProviderConfig } from '../model-providers/index.js';

export interface AiSetup {
  readonly secretContext: SecretResolutionContext;
  readonly provider: ProviderConfig;
  readonly budget: BudgetConfig;
  readonly adapter: ProviderAdapter;
}

/** What inspectAiSetup found. AI enabled, its reason and the warnings are in `secretContext`. */
export interface AiFacts {
  readonly secretContext: SecretResolutionContext;
  readonly provider: ProviderConfig;
  readonly keyPresent: boolean;
  readonly budget: BudgetConfigResult;
  readonly adapter: ReturnType<typeof createAdapterForProvider>;
}

type AiRefusal = { readonly ok: false; readonly title: string; readonly details?: string };

export type AiSetupResult = { readonly ok: true; readonly setup: AiSetup } | AiRefusal;

const refuse = (title: string, details?: string): AiRefusal => ({ ok: false, title, ...(details ? { details } : {}) });

/** Step 1: the facts the preconditions are checked on, or a refusal if the provider config cannot be used. */
export function inspectAiSetup(rootDir: string): { readonly ok: true; readonly facts: AiFacts } | AiRefusal {
  let secretContext: SecretResolutionContext;
  try {
    secretContext = createSecretResolutionContext({
      envFilePath: join(rootDir, '.env'),
      providerConfigPath: join(rootDir, 'config', 'ai-providers.json'),
    });
  } catch (err) {
    return refuse('cannot load AI provider configuration', (err as Error).message);
  }
  const entry = getEnabledProviders(secretContext.providerConfig)[0];
  const converted = entry ? convertProviderConfigEntry(entry) : undefined;
  if (!converted?.success || !converted.config) return refuse('no valid enabled provider in config/ai-providers.json');
  const provider = converted.config;
  const { envFile } = secretContext;
  const keyPresent = envFile.success && getEnvSecret(envFile.values, provider.apiKeyEnvVar) !== undefined;
  return { ok: true, facts: { secretContext, provider, keyPresent, budget: loadBudgetConfig(rootDir), adapter: createAdapterForProvider(provider, envFile.values) } };
}

/** Step 2: the first refusal, in the order AI enabled, API key, budget, adapter; or the ready setup. */
export function checkAiFacts(facts: AiFacts): AiSetupResult {
  const { secretContext, provider, budget, adapter } = facts;
  if (!secretContext.enablement.enabled) return refuse('AI is disabled', 'Set AI_ENABLED=true in .env.');
  if (!facts.keyPresent) return refuse('API key missing', `Set ${provider.apiKeyEnvVar} in .env.`);
  if (!budget.success) return refuse('no valid budget', [budget.error.message, ...(budget.error.details ?? [])].join(' '));
  if (!adapter.ok) return refuse(adapter.reason);
  return { ok: true, setup: { secretContext, provider, budget: budget.config, adapter: adapter.adapter } };
}

export function loadAiSetup(rootDir: string): AiSetupResult {
  const inspected = inspectAiSetup(rootDir);
  return inspected.ok ? checkAiFacts(inspected.facts) : inspected;
}
