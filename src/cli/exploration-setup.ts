/**
 * Per-actor exploration setup (Phase 9 task P13, DEC-051 items 1 and 2).
 *
 * What one actor's exploration may type, what is scrubbed from everything its AI agent reads, and what the
 * agent is told. `explore` uses it; journey exploration (P14) calls it once per agent.
 */

import { secretVariables, type ActorProfile } from '../projects/index.js';
import { getEnvSecret } from '../provider-secrets/index.js';

/** Credential values by actor ID and key. */
type CredentialValues = Record<string, Record<string, string>>;

export interface ExplorationSetup {
  /** The exploring actor and its role; absent when the project has no actors. */
  readonly actorId?: string;
  readonly roleId?: string;
  /** This actor's secret values: typed and scrubbed. */
  readonly credentials: CredentialValues;
  /** This actor's public values: typed, not scrubbed. */
  readonly publicCredentials: CredentialValues;
  /** Every other actor's secret values: scrubbed, never typed. */
  readonly scrubOnly: CredentialValues;
  /** This actor's placeholders whose values are set. */
  readonly placeholders: readonly string[];
  /** This actor's public values by key, for the agent's first message; never one that holds a secret value. */
  readonly publicValues: Readonly<Record<string, string>>;
}

/** @param envValues - The parsed root .env (never process.env); a credential without a value there is left out */
export function explorationSetup(
  config: { readonly actors: readonly ActorProfile[] },
  actorId: string | undefined,
  envValues: Readonly<Record<string, string>>
): ExplorationSetup {
  const credentials: CredentialValues = {};
  const publicCredentials: CredentialValues = {};
  const scrubOnly: CredentialValues = {};
  const placeholders: string[] = [];
  const secret = secretVariables(config.actors);
  for (const actor of config.actors) {
    const own = actor.actorId === actorId;
    for (const [key, variable] of Object.entries(actor.credentials)) {
      const value = getEnvSecret(envValues, variable);
      if (value === undefined) continue;
      if (own) placeholders.push(`{{credential:${actor.actorId}.${key}}}`);
      else if (!secret.has(variable)) continue; // another actor's public value is neither typed nor shown
      const target = !own ? scrubOnly : secret.has(variable) ? credentials : publicCredentials;
      (target[actor.actorId] ??= {})[key] = value;
    }
  }
  const secretValues = [credentials, scrubOnly].flatMap((source) => Object.values(source).flatMap((values) => Object.values(values)));
  const publicValues = Object.fromEntries(Object.values(publicCredentials).flatMap((values) => Object.entries(values))
    .filter(([, value]) => !secretValues.some((hidden) => value.includes(hidden))));
  const actor = config.actors.find((a) => a.actorId === actorId);
  return { ...(actor && { actorId: actor.actorId, roleId: actor.roleId }), credentials, publicCredentials, scrubOnly, placeholders, publicValues };
}
