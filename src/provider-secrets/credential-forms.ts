/**
 * Credential value forms (Phase 7.5 Task S2, audit A1).
 *
 * A typed credential value reaches tool results, snapshots, URLs and error
 * messages escaped, quoted or URL-encoded, not only raw. Redaction must match
 * every form, so the MCP tool gateway and `validate` both use this list.
 */

/**
 * Every form of each value, without duplicates or empty strings, longest first
 * so a form that contains another is replaced whole:
 * raw; the JSON/YAML double-quoted body; Playwright's single-quoted code echo
 * (its `escapeWithQuotes`: `"` unescaped, `'` escaped as `\'`);
 * `encodeURIComponent`; and the form-encoded form (space as `+`).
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
  }
  return [...forms].sort((a, b) => b.length - a.length);
}
