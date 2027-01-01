/**
 * The canonical text of docs/TRACE_RULES.md D1 (DEC-053), used by `plan` and by every render-time check: whitespace collapsed,
 * backticks and `{{run}}` removed, typography folded, and `{{saved:x}}` and `{x}` written as the document's `<x>`.
 * With `slots`, the slot that each saved name's template reads, `{{saved:x}}` is written as that slot (Phase 10 T3).
 */

import { foldTypography } from '../requirements/screen-parser.js';
import { NAME } from './scenario-rules.js';

const TOKEN = new RegExp(`\\{\\{saved:(${NAME})\\}\\}|(\\{\\{run\\}\\}|\`)|\\{(${NAME})\\}|(\\s+)|[^]`, 'g');

/** The canonical text, with the position in `raw` of each of its characters. */
export function canonicalWithPositions(raw: string, slots?: ReadonlyMap<string, string>): { text: string; at: number[] } {
  let text = '';
  const at: number[] = [];
  // Folding replaces single characters by single characters, so the positions stay those of `raw`.
  for (const match of foldTypography(raw).matchAll(TOKEN)) {
    const [token, saved, dropped, braced, space] = match;
    if (dropped !== undefined || (space !== undefined && (text === '' || text.endsWith(' ')))) continue;
    const name = saved !== undefined ? slots?.get(saved) ?? saved : braced;
    const written = name !== undefined ? `<${name}>` : space !== undefined ? ' ' : token;
    text += written;
    for (let i = 0; i < written.length; i++) at.push(match.index);
  }
  return text.endsWith(' ') ? { text: text.slice(0, -1), at: at.slice(0, -1) } : { text, at };
}

export const canonical = (raw: string, slots?: ReadonlyMap<string, string>): string => canonicalWithPositions(raw, slots).text;
