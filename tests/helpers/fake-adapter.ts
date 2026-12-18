/**
 * Fake provider adapter for tests.
 *
 * Simulates provider responses without network calls. Moved from
 * src/model-providers/adapter-interface.ts in T14 (test code does not belong in src/).
 */

import type {
  AdapterContext,
  AdapterResult,
  ProviderAdapter,
} from '../../src/model-providers/adapter-interface.js';
import { ProviderErrors, type ProviderError } from '../../src/model-providers/errors.js';
import type { ModelRequest } from '../../src/model-providers/request.js';
import type { ModelResponse } from '../../src/model-providers/response.js';
import type { AdapterType } from '../../src/model-providers/types.js';
import { createUnknownObservedUsage, type ObservedUsage } from '../../src/model-providers/usage.js';

/**
 * Behaviour of a fake adapter.
 */
export interface FakeAdapterBehavior {
  /**
   * Response to return on success.
   */
  response?: ModelResponse;

  /**
   * Error to return on failure.
   */
  error?: ProviderError;

  /**
   * Delay before returning (ms).
   */
  delayMs?: number;

  /**
   * Whether to respect the abort signal.
   * If true and signal aborted during delay, returns cancelled error.
   */
  respectAbortSignal?: boolean;

  /**
   * Observed usage to report.
   */
  observedUsage?: ObservedUsage;

  /**
   * Custom handler for full control.
   */
  handler?: (request: ModelRequest, context: AdapterContext) => Promise<AdapterResult>;
}

/**
 * Create a fake adapter for testing.
 *
 * @param adapterType - Adapter type to simulate
 * @param behavior - Behavior configuration
 * @returns A fake adapter implementing ProviderAdapter
 */
export function createFakeAdapter(
  adapterType: AdapterType,
  behavior: FakeAdapterBehavior
): ProviderAdapter {
  return {
    adapterType,
    displayName: `Fake ${adapterType}`,

    async execute(request: ModelRequest, context: AdapterContext): Promise<AdapterResult> {
      // Custom handler takes precedence
      if (behavior.handler) {
        return behavior.handler(request, context);
      }

      // Apply delay if configured
      if (behavior.delayMs && behavior.delayMs > 0) {
        const aborted = await new Promise<boolean>((resolve) => {
          const timeoutId = setTimeout(() => resolve(false), behavior.delayMs);

          if (behavior.respectAbortSignal) {
            if (context.signal.aborted) {
              clearTimeout(timeoutId);
              resolve(true);
              return;
            }
            context.signal.addEventListener('abort', () => {
              clearTimeout(timeoutId);
              resolve(true);
            });
          }
        });

        if (aborted) {
          return {
            success: false,
            error: ProviderErrors.cancelled(),
            sdkRetriesDisabled: true,
          };
        }
      }

      // Check abort after delay
      if (behavior.respectAbortSignal && context.signal.aborted) {
        return {
          success: false,
          error: ProviderErrors.cancelled(),
          sdkRetriesDisabled: true,
        };
      }

      // Return error if configured
      if (behavior.error) {
        return {
          success: false,
          error: behavior.error,
          sdkRetriesDisabled: true,
        };
      }

      // Return success response
      if (behavior.response) {
        return {
          success: true,
          response: behavior.response,
          observedUsage: behavior.observedUsage ?? createUnknownObservedUsage(),
          sdkRetriesDisabled: true,
        };
      }

      // Default: return an error indicating no behavior configured
      return {
        success: false,
        error: ProviderErrors.unknownError('Fake adapter: no behavior configured'),
        sdkRetriesDisabled: true,
      };
    },
  };
}
