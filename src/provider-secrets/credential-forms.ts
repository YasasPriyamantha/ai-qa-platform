/**
 * Credential value forms (Phase 7.5 Task S2, audit A1).
 *
 * A typed credential value reaches tool results, snapshots, URLs and error
 * messages escaped, quoted or URL-encoded, not only raw. Redaction must match
 * every form, so the MCP tool gateway and `validate` both use this list.
 */

/** Playwright's escapes in a YAML double-quoted value; other control characters become `\xNN`. */
const YAML_ESCAPES: Readonly<Record<string, string>> = { '\\': '\\\\', '"': '\\"', '\b': '\\b', '\f': '\\f', '\n': '\\n', '\r': '\\r', '\t': '\\t' };

/**
 * Every form of each value, without duplicates or empty strings, longest first
 * so a form that contains another is replaced whole:
 * raw; the JSON/YAML double-quoted body; Playwright's single-quoted code echo
 * (its `escapeWithQuotes`: `"` unescaped, `'` escaped as `\'`);
 * `encodeURIComponent`; the form-encoded form (space as `+`); and Playwright's YAML
 * single-quoted key form (`'` doubled) and double-quoted value form (`\xNN`) (Task T13, DEC-049).
 */
export function credentialForms(values: Iterable<string>): string[] {
  const forms = new Set<string>();
  for (const value of values) {
    if (value === '') continue;
    const quoted = JSON.stringify(value).slice(1, -1);
    forms.add(value);
    forms.add(quoted);
    forms.add(quoted.replace(/\\"/g, '"').replace(/'/g, "\\'"));
    forms.add(encodeURIComponent(value));
    forms.add(new URLSearchParams({ v: value }).toString().slice(2));
    forms.add(quoted.replace(/'/g, "''"));
    forms.add(value.replace(/[\\"\x00-\x1f\x7f-\x9f]/g, (c) => YAML_ESCAPES[c] ?? `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`));
  }
  return [...forms].sort((a, b) => b.length - a.length);
}

export const REDACTED = '[REDACTED]';

/** Replace every one of the `forms` (from credentialForms) in `text` with [REDACTED] (DEC-041 §7). */
export function scrubForms(text: string, forms: readonly string[]): string {
  return forms.reduce((out, form) => out.split(form).join(REDACTED), text);
}
