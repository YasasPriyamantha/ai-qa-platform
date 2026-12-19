/**
 * Pre-flight reachability check (Task R4 carry-over, DEC-043), used by `run --release` and `validate`
 * before Playwright starts, so an application that is not running is not recorded as failing tests.
 */

import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

const TIMEOUT_MS = 10_000;

/**
 * Send one HTTP request to the target. Any HTTP response (any status) counts as reachable.
 *
 * @returns null when reachable, otherwise the refusal reason (connection refused, DNS failure, timeout)
 */
export async function checkTargetReachable(baseUrl: string): Promise<string | null> {
  const refusal = `Target ${baseUrl} is not reachable; start the application and try again`;
  return new Promise((resolve) => {
    try {
      // agent: false opens a new connection for every check, so an idle one kept from an earlier check
      // cannot hide a server that refuses new connections (audit B8, T18). Redirects are not followed.
      const send = new URL(baseUrl).protocol === 'https:' ? httpsRequest : httpRequest;
      const request = send(baseUrl, { agent: false, signal: AbortSignal.timeout(TIMEOUT_MS) }, (response) => {
        response.destroy();
        resolve(null);
      });
      request.on('error', () => resolve(refusal));
      request.end();
    } catch {
      // A bad address or an unsupported protocol throws before any request is sent.
      resolve(refusal);
    }
  });
}
