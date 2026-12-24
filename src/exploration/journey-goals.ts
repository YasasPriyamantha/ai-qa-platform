/**
 * Turns and goals of a journey exploration (Phase 9 task P14, DEC-051 items 1, 2 and 10): pure functions.
 *
 * A turn is a run of consecutive steps by one actor. Goals hold the journey's text, the requirements it cites and the
 * agent's own actor; nothing read from a page is ever passed on, because the app is the only channel between actors.
 */

import type { JourneyRecord, Requirement } from '../requirements/index.js';
import { CREDENTIAL_PLACEHOLDER } from '../mcp/tool-gateway.js';
import { REDACTED, scrubForms } from '../provider-secrets/credential-forms.js';
import { actorLine, placeholderLines, PLACEHOLDER_RULE, requirementLines, SHARED_RULES, type ExplorationOptions } from './loop.js';

export interface JourneyTurn {
  /** From 1, over the whole journey. */
  readonly turn: number;
  readonly actorId: string;
  readonly steps: JourneyRecord['steps'];
}

/** @throws Error for a step without a matched actor; the command refuses such a journey before */
export function journeyTurns(steps: JourneyRecord['steps']): JourneyTurn[] {
  const turns: JourneyTurn[] = [];
  for (const step of steps) {
    if (step.actorId === null) throw new Error(`Step ${step.number} has no matched actor`);
    const last = turns.at(-1);
    if (last?.actorId === step.actorId) last.steps.push(step);
    else turns.push({ turn: turns.length + 1, actorId: step.actorId, steps: [step] });
  }
  return turns;
}

/** The sorted, distinct IDs these steps cite. */
export const citedIdsOf = (steps: JourneyRecord['steps']): string[] => [...new Set(steps.flatMap((s) => s.citedIds))].sort();

export const JOURNEY_INSTRUCTIONS = [
  'You are one person in a journey for a QA team. Other people act in their own browsers between your turns.',
  'Do the actions your steps for this turn describe, including submitting the forms they name, and observe what the app shows. Take no other action that changes data, and never act for another person.',
  'If several records match what your steps describe, use the newest one you can identify, and say which in blockers.',
  'When your steps are done, or you cannot go on, answer with the summary of everything you have observed so far.',
  PLACEHOLDER_RULE,
  ...SHARED_RULES,
].join('\n');

/** What only an agent's first goal tells: who it is, where it starts and what its steps cite. */
export interface AgentIntroduction {
  readonly startUrl: string;
  readonly actor: NonNullable<ExplorationOptions['actor']>;
  readonly placeholders: readonly string[];
  readonly signInPages: readonly string[];
  /** Cited by any of the agent's steps, in all its turns. */
  readonly requirements: readonly Requirement[];
}

type JourneyText = Pick<JourneyRecord, 'title' | 'goal' | 'preconditions' | 'steps' | 'paths'>;

/** An agent's goal for one turn, before scrubGoal. */
export function goalMessage(journey: JourneyText, turn: JourneyTurn, introduction?: AgentIntroduction): string {
  const lines: string[] = [];
  if (introduction) {
    const { startUrl, actor, placeholders, signInPages, requirements } = introduction;
    lines.push(`Start page: ${startUrl}`, '', `Journey: ${journey.title}`);
    if (journey.goal) lines.push(`Goal: ${journey.goal}`);
    if (journey.preconditions) lines.push(`Preconditions: ${journey.preconditions}`);
    lines.push('', actorLine(actor), '', ...placeholderLines(placeholders, signInPages));
    if (requirements.length > 0) lines.push('', 'Requirements your steps cite:', ...requirementLines(requirements));
    lines.push('');
  }
  lines.push('All steps of the journey, each with its actor (for context):', ...journey.steps.map((s) => `${s.number}. [${s.actorId}] ${s.text}`));
  lines.push('', `Your steps now: ${turn.steps.map((s) => s.number).join(', ')}`, ...turn.steps.map((s) => `${s.number}. ${s.text}`));
  if (journey.paths.length > 0) {
    lines.push('', "Alternative paths (context only: observe, don't perform):", ...journey.paths.map((p) => `- ${p.pathId} ${p.title}: ${p.text}`));
  }
  return lines.join('\n');
}

/**
 * The goal without any actor's secret value (`secretForms`, from credentialForms) or another actor's placeholder.
 * The agent's own placeholders stay whole: they hold no value, but an actor ID may equal a secret username.
 */
export function scrubGoal(goal: string, secretForms: readonly string[], ownPlaceholders: readonly string[]): string {
  let out = '';
  let end = 0;
  for (const match of goal.matchAll(CREDENTIAL_PLACEHOLDER)) {
    out += scrubForms(goal.slice(end, match.index), secretForms) + (ownPlaceholders.includes(match[0]) ? match[0] : REDACTED);
    end = match.index + match[0].length;
  }
  return out + scrubForms(goal.slice(end), secretForms);
}
