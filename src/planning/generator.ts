/**
 * Candidate test generator (Task Q4, DEC-041 §2–§5).
 *
 * Renders each scenario of a saved plan into `tests/candidates/<scenario-id>.spec.ts`
 * with fixed templates: no AI calls and no model-written code, so the same scenario
 * always gives the same file. An approved, rejected or retired scenario is skipped
 * before anything else (P2). A scenario is skipped, with the reasons, when a step
 * locator was not observed, an assertion is not taken from an expected-result quote (with actors: from the documents, trace.ts),
 * a literal value is not in its requirements' text, a credential placeholder is
 * unknown, the code contains a forbidden pattern, or the TypeScript check fails.
 * Only files that pass are written; `tests/approved/` is never written.
 * Every file gets the browser-boundary guard, and credentials are typed only on sign-in pages (T13, DEC-049).
 * A scenario with actors gets one guarded browser context per actor, kept until the test ends, and named
 * steps, saved values and a run marker (Phase 9 task P5, DEC-051), and may act on rows, open addresses that hold
 * a saved value, wait for another actor and use more checks (P6); its rules are in scenario-rules.ts.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { cleanupTempFile, generateTempPath } from '../documents/atomic-fs.js';
import { PLATFORM_ROOT } from '../platform-root.js';
import { validateBaseUrl } from '../projects/loader.js';
import { PROJECT_DIRECTORIES, type ResolvedPhase2Config } from '../projects/index.js';
import { signInPagesOf } from '../projects/sign-in-pages.js';
import type { JourneyRecords, RequirementWithHistory, SectionRecords } from '../requirements/index.js';
import { journeyParts, type JourneyPart } from './journey-text.js';
import { candidateFileOf, loadPlan, savePlan } from './plan-store.js';
import type { ScenarioSet, TestScenario } from './scenario.js';
import { actorPageOf, actorReasons, effectiveNameOf, normalise, PLACEHOLDER, requirementTextCheck, roleReasons, templatePattern, textPattern, valueParts, type RequirementLookup, type ValuePart } from './scenario-rules.js';
import { isWord, traceScenario, WORD_END, WORD_START } from './trace.js';

/** Maximum candidate files written per run. */
const MAX_FILES = 20;

/** Scenario statuses whose candidate file is never rendered or written again. */
const DECIDED: readonly TestScenario['status'][] = ['approved', 'rejected', 'retired'];

/** A TypeScript single-quoted string literal. */
const str = (s: string) => `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;

/** The domain rule shared with baseUrl and exploration (DEC-040), or null when allowed. */
function urlError(url: string, allowedDomains: readonly string[]): string | null {
  try {
    validateBaseUrl(url, [...allowedDomains]);
    return null;
  } catch (err) {
    return (err as Error).message.replace(/^baseUrl: /, '');
  }
}

/**
 * The import line, the browser-boundary guard and, for a file that types credentials, the credential()
 * helper with the sign-in rule of src/projects/sign-in-pages.ts (DEC-049). Keep the two rules in step.
 * With `perActor`, the guard is a function for each actor's browser context, and no page is opened before the test.
 */
export function boundaryLines(config: Pick<ResolvedPhase2Config, 'allowedDomains' | 'baseUrl' | 'signInPages'>, usesCredential: boolean, perActor = false): string[] {
  const list = (items: readonly string[]) => `[${items.map(str).join(', ')}]`;
  const context = perActor ? 'context' : 'page.context()';
  return [
    `import { test, expect, ${perActor ? 'type BrowserContext, ' : ''}${perActor || usesCredential ? 'type Page, ' : ''}type Request } from '@playwright/test';`,
    '',
    "// Browser boundary (DEC-049): every page stays on the project's allowed hosts.",
    `const ALLOWED_HOSTS = ${list(config.allowedDomains.map((host) => host.toLowerCase()))};`,
    'let leftAllowedHosts: string | undefined;',
    'function onAllowedHost(address: string): boolean {',
    '  const url = new URL(address);',
    "  if (url.protocol === 'about:') return true;",
    "  return ALLOWED_HOSTS.includes(url.hostname) && (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost'));",
    '}',
    'function isPageNavigation(request: Request): boolean {',
    '  if (!request.isNavigationRequest()) return false;',
    "  // A pop-up's first request has no frame yet.",
    '  try { return request.frame().parentFrame() === null; } catch { return true; }',
    '}',
    ...(perActor ? ['async function guard(context: BrowserContext): Promise<void> {'] : ['test.beforeEach(async ({ page }) => {', '  leftAllowedHosts = undefined;']),
    `  ${context}.on('request', (request) => {`,
    '    if (isPageNavigation(request) && !onAllowedHost(request.url())) leftAllowedHosts ??= request.url();',
    '  });',
    `  await ${context}.route('**/*', async (route) => {`,
    '    const request = route.request();',
    '    if (!isPageNavigation(request)) return route.fallback();',
    "    if (!onAllowedHost(request.url())) return route.abort('blockedbyclient');",
    "    if (request.method() === 'GET') return route.fallback();",
    '    // Routing does not see redirects, and a 307 or 308 after a form post sends its body again: check the answer first.',
    '    const response = await route.fetch({ maxRedirects: 0 });',
    "    const location = response.headers()['location'];",
    "    const next = location ? new URL(location, request.url()).href : '';",
    '    if (next && !onAllowedHost(next)) {',
    '      leftAllowedHosts ??= next;',
    "      return route.abort('blockedbyclient');",
    '    }',
    '    return route.fulfill({ response });',
    '  });',
    ...(perActor ? ['}', 'test.beforeEach(() => {', '  leftAllowedHosts = undefined;', '});'] : ['});']),
    'test.afterEach(() => {',
    '  if (leftAllowedHosts) throw new Error(`A page left the allowed hosts: ${leftAllowedHosts}`);',
    '});',
    '',
    ...(usesCredential ? [
      `const SIGN_IN_PAGES = ${list(signInPagesOf(config))};`,
      '/** The sign-in rule of the platform (DEC-049): a path entry resolves on the host of the page; scheme, port and query are ignored. */',
      'function isSignInPage(address: string): boolean {',
      '  const url = new URL(address);',
      "  if (url.protocol === 'about:' || !onAllowedHost(address)) return false;",
      "  const path = (u: URL) => u.pathname.replace(/\\/+$/, '');",
      '  return SIGN_IN_PAGES.some((entry) => {',
      '    const page = new URL(entry, url);',
      "    return page.hostname === url.hostname && path(page) === path(url) && (page.hash === '' || page.hash === url.hash);",
      '  });',
      '}',
      '',
      '/** A role credential from the environment, typed only on a sign-in page while every page stayed on the allowed hosts. */',
      'function credential(page: Page, name: string, value: string | undefined): string {',
      '  if (!value) throw new Error(`Environment variable ${name} is not set`);',
      '  if (leftAllowedHosts) throw new Error(`Credential ${name} refused on ${page.url()}: a page left the allowed hosts (${leftAllowedHosts})`);',
      '  if (!isSignInPage(page.url())) throw new Error(`Credential ${name} refused: ${page.url()} is not a sign-in page`);',
      '  return value;',
      '}',
      '',
    ] : []),
  ];
}

/** Module-level helpers of a test with actors, each written only when the test uses it (noUnusedLocals). */
const READ_VALUE_LINES = [
  '/** Reads the value to save from the one element whose text matches the pattern; spaces and line breaks around the text are allowed. */',
  'async function readValue(page: Page, name: string, pattern: RegExp): Promise<string> {',
  "  const loose = new RegExp(pattern.source.replace(/^\\^/, '^\\\\s*').replace(/\\$$/, '\\\\s*$'));",
  '  const element = page.getByText(loose);',
  '  await expect(element, `the text that holds the value to save as "${name}"`).toBeVisible();',
  '  const value = loose.exec(await element.innerText())?.[1];',
  '  if (!value) throw new Error(`No value to save as "${name}": the text on the page does not match ${pattern}`);',
  '  return value;',
  '}',
  '',
];
const ESCAPE_TEXT_LINES = [
  '/** A saved value or the run marker as part of an expected text: escaped (">" too: Playwright splits a selector at ">>"), any whitespace between words. */',
  'function escapeText(text: string): string {',
  "  return text.split(/\\s+/).map((word) => word.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&').replace(/>/g, '\\\\x3E')).join('\\\\s+');",
  '}',
  '',
];

/** The forms of one typographic mark (DEC-051 item 4): each curly quote or dash of an expected text matches all of them. */
const TYPOGRAPHIC: ReadonlyArray<[RegExp, string]> = [[/[‘’]/g, "[‘’']"], [/[“”]/g, '[“”"]'], [/[–—]/g, '[–—-]']];
const typographicPattern = (text: string) => TYPOGRAPHIC.reduce((pattern, [mark, forms]) => pattern.replace(mark, forms), textPattern(text));

/** Code with its single-quoted strings emptied (str() writes no line break), to look for code and not for text. */
const withoutStrings = (code: string) => code.replace(/'(?:[^'\\]|\\.)*'/g, "''");

/** pageOf() of a test whose steps all act on their actor's own page. */
const PAGE_OF_LINES = [
  '  // One browser context per actor, opened when the actor first acts and kept until the test ends.',
  '  const contexts = new Map<string, BrowserContext>();',
  '  const pages = new Map<string, Page>();',
  '  const pageOf = async (actor: string): Promise<Page> => {',
  '    const open = pages.get(actor);',
  '    if (open) return open;',
  '    const context = await browser.newContext();',
  '    contexts.set(actor, context);',
  '    await guard(context);',
  '    const page = await context.newPage();',
  '    pages.set(actor, page);',
  '    return page;',
  '  };',
];
/** pageOf() of a test in which an actor also acts in a second tab or a second session (Phase 10 T3). */
const SECOND_PAGE_OF_LINES = [
  '  // One browser context per actor and one per second session, opened when first used and kept until the test ends. A tab shares its actor\'s context.',
  '  const contexts = new Map<string, BrowserContext>();',
  '  const pages = new Map<string, Page>();',
  '  const contextOf = async (key: string): Promise<BrowserContext> => {',
  '    const open = contexts.get(key);',
  '    if (open) return open;',
  '    const context = await browser.newContext();',
  '    contexts.set(key, context);',
  '    await guard(context);',
  '    return context;',
  '  };',
  "  const pageOf = async (actor: string, which: '' | 'tab' | 'session'): Promise<Page> => {",
  '    const key = `${actor} ${which}`;',
  '    const open = pages.get(key);',
  '    if (open) return open;',
  "    const context = await contextOf(which === 'session' ? key : actor);",
  '    const page = await context.newPage();',
  '    pages.set(key, page);',
  '    return page;',
  '  };',
];

/** The test() block of a scenario with actors, after the helpers it uses: `lines` holds one statement and `stepIds` the requirement IDs of each step, which acts on `page`. */
function actorTestLines(s: TestScenario, lines: readonly string[], stepIds: ReadonlyArray<readonly string[]>, runMarkerLabel: string): string[] {
  const used = withoutStrings(lines.join('\n'));
  const hasPages = s.steps.some((step) => step.page);
  const sessions = new Set(s.steps.filter((step) => step.page === 'session').map(actorPageOf)).size;
  const seconds = Math.max(60, 30 * (new Set(s.actors).size + sessions) + 10 * s.steps.filter((step) => step.wait).length);
  return [
    ...(used.includes('readValue(') ? READ_VALUE_LINES : []),
    ...(used.includes('escapeText(') ? ESCAPE_TEXT_LINES : []),
    `test(${str(`${s.scenarioId}: ${s.title}`)}, async ({ browser }) => {`,
    `  test.setTimeout(${seconds}_000);`,
    ...s.expectedResults.map((e) => `  ${normalise(`// Expected (${e.requirementId}): ${e.quote}`)}`),
    ...(used.includes('RUN') ? [
      '  // Marks the data of this test run; the same for every actor.',
      `  const RUN = ${str(`${runMarkerLabel}-`)} + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');`,
    ] : []),
    ...(used.includes('saved.set(') ? ['  const saved = new Map<string, string>();'] : []),
    ...(used.includes('savedValue(') ? [
      '  const savedValue = (name: string): string => {',
      '    const value = saved.get(name);',
      '    if (value === undefined) throw new Error(`No value was saved as "${name}"`);',
      '    return value;',
      '  };',
    ] : []),
    ...(hasPages ? SECOND_PAGE_OF_LINES : PAGE_OF_LINES),
    '  try {',
    // The number tells repeated titles apart; the IDs trace a failed check to its requirements (Phase 10 T4).
    ...s.steps.flatMap((step, i) => [
      `    await test.step(${str(`[${i + 1}] ${step.actor}${step.page ? ` (${step.page})` : ''}: ${stepTitle(step)}${step.action === 'expect' ? ` (${stepIds[i].join(', ') || 'no requirement'})` : ''}`)}, async () => {`,
      `      const page = await pageOf(${str(step.actor ?? '')}${hasPages ? `, ${str(step.page ?? '')}` : ''});`,
      `      ${lines[i]}`,
      '    });',
    ]),
    '  } finally {',
    '    await Promise.allSettled([...contexts.values()].map((context) => context.close()));',
    '  }',
    '});',
  ];
}

/** What a step does, for the reviewer and, after its number and actor, its test.step title: never a typed value. */
export function stepTitle({ action, target, value, assertion, within, items, wait, saveAs }: TestScenario['steps'][number]): string {
  const scope = within ? `${within.role}${within.containing ? ` containing "${within.containing}"` : ''}` : '';
  const inScope = scope && ` in ${scope}`;
  const element = target ? `${target.role} "${target.name}"${inScope}` : '';
  if (action === 'back') return 'go back';
  if (action === 'save') return `save ${effectiveNameOf({ value, saveAs })} from "${value}"`;
  if (action === 'goto') return `goto ${value}`;
  if (action === 'expect') {
    const expected = assertion === 'order' ? (items ?? []).map((item) => ` "${item}"`).join(',') : assertion === 'value' || assertion === 'count' ? ` "${value}"` : '';
    const check = assertion === 'text' || assertion === 'url' ? `${assertion} "${value}"${inScope}` : `${element || scope} ${assertion}${expected}`;
    return `expect ${check}${wait ? ', opening the page again while waiting' : ''}`;
  }
  return `${action} ${element || value}`;
}

export interface GenerateContext {
  readonly config: ResolvedPhase2Config;
  /** Registry requirements by ID; literal values must appear in their text. */
  readonly requirements: Readonly<Record<string, RequirementWithHistory>>;
  /** Screen sections by ID (loadSections), whose text also counts for the criteria linked to them. */
  readonly sections?: SectionRecords;
  /** Journeys by key (loadJourneys), whose text also counts for the scenarios planned from them (P15). */
  readonly journeys?: JourneyRecords;
  /** Secret credential values from the root .env, without public ones (DEC-051); never allowed in a candidate file. */
  readonly credentialValues: ReadonlyMap<string, string>;
}

/** Render one scenario, or the reasons it cannot be generated (§2, §3, carry-over b–d). `validate` reuses it (DEC-042 §3.5). */
export function renderScenario(s: TestScenario, set: ScenarioSet, ctx: GenerateContext): { code: string } | { reasons: string[] } {
  const { baseUrl, allowedDomains, actors } = ctx.config;
  let parts: JourneyPart[] | undefined;
  if (s.journey) {
    const { key, pathId, contentVersion } = s.journey;
    const journey = ctx.journeys?.[key];
    if (journey?.status !== 'active' || journey.contentVersion !== contentVersion) return { reasons: [`${key}: the journey changed since planning; re-plan`] };
    parts = journeyParts(journey, pathId);
  }
  const journeyTexts = parts?.map((p) => p.text);
  const reasons: string[] = [];
  const quotes = s.expectedResults.map((e) => normalise(e.quote));
  const covered = new Set<number>();
  const lookup: RequirementLookup = (id) => ctx.requirements[id];
  const inRequirementText = requirementTextCheck(s.requirementIds, lookup, ctx.sections, journeyTexts);
  let usesCredential = false;
  // The rules of a scenario with actors are in actorReasons(); which requirements its checks prove comes from the documents only (DEC-053).
  const multiActor = s.actors != null;
  const derived = multiActor ? traceScenario(s, { lookup, sections: ctx.sections, parts, actors }, { remove: false }) : undefined;
  const changedIds = (derived?.steps ?? []).flatMap(({ requirementIds }, i) => {
    const stored = s.steps[i].requirementIds;
    return stored && stored.join() !== requirementIds.join() ? [`step ${i + 1}: stored requirement IDs differ from the trace rules`] : [];
  });
  const ruleReasons = [...(multiActor ? roleReasons(s, lookup, actors) : []), ...actorReasons(s, lookup, actors, ctx.sections, journeyTexts, derived?.steps.map((step) => step.refusals) ?? []), ...changedIds];
  if (ruleReasons.length > 0) return { reasons: ruleReasons };

  /** A typed value of a scenario with actors: its literal parts, saved values and run marker, joined when the test runs. */
  const joined = (value: string): string => valueParts(value).map((p) => (p.kind === 'text' ? str(p.text) : p.kind === 'run' ? 'RUN' : `savedValue(${str(p.text)})`)).join(' + ') || str('');
  /**
   * The RegExp of an expected text, with or without markers. At an edge, a saved value must be whole: REQ-0001 never
   * matches REQ-00010. So must a literal word at the edge of a text of 4 or more characters ("Total: 10" never matches
   * "Total: 100"), unless the text is a fragment with "…"; an edge next to punctuation is left open (Phase 10 T4).
   */
  const textRegExp = (value: string, literalPattern = typographicPattern): string => {
    const parts = valueParts(value);
    const isExact = normalise(value).length >= 4 && !/…|\.\.\./.test(value);
    const isWordEdge = (part: ValuePart | undefined, at: 0 | -1) => isExact && part?.kind === 'text' && isWord([...part.text].at(at));
    const [start, end] = [isWordEdge(parts[0], 0), isWordEdge(parts.at(-1), -1)];
    const source = parts.map((p, i) => {
      const [isFirst, isLast] = [i === 0, i === parts.length - 1];
      if (p.kind === 'text') {
        const pattern = literalPattern(p.text);
        // Playwright splits a selector at a ">>" in a pattern with the u flag.
        return str(`${isFirst && start ? WORD_START : ''}${start || end ? pattern.replaceAll('>', '\\x3E') : pattern}${isLast && end ? WORD_END : ''}`);
      }
      const code = `escapeText(${joined(p.kind === 'run' ? '{{run}}' : `{{saved:${p.text}}}`)})`;
      return `${isFirst ? "'(?<!\\\\w)' + " : ''}${code}${isLast ? " + '(?!\\\\w)'" : ''}`;
    }).join(' + ');
    return `new RegExp(${source}${start || end ? ", 'u'" : ''})`;
  };

  /** An address of a scenario with actors: each saved value is URL-encoded when the test runs. */
  const addressExpr = (value: string): string => valueParts(value).map((p) => (p.kind === 'text' ? str(p.text) : `encodeURIComponent(${joined(`{{saved:${p.text}}}`)})`)).join(' + ') || str('');
  /** The path of an address as the browser encodes it, without a trailing slash; the URL parser encodes the braces of a marker. */
  const pathExpr = (address: string): string => addressExpr(new URL(address, baseUrl).pathname.replace(/\/+$/, '').replaceAll('%7B%7Bsaved:', '{{saved:').replaceAll('%7D%7D', '}}'));

  /** Fill and select values: one credential placeholder, or a literal found in the requirements' text. */
  const valueExpr = (n: number, value: string): string => {
    const match = PLACEHOLDER.exec(value);
    if (match) {
      const variable = actors.find((a) => a.actorId === match[1])?.credentials[match[2]];
      if (!variable || !/^[A-Za-z_]\w*$/.test(variable)) reasons.push(`step ${n}: unknown credential ${value}`);
      usesCredential = true;
      return `credential(page, ${str(variable ?? '')}, process.env.${variable})`;
    }
    if (multiActor) return joined(value);
    if (value.includes('{{credential:')) reasons.push(`step ${n}: credential placeholder mixed with other text`);
    else if (!inRequirementText(value)) reasons.push(`step ${n}: value "${value}" is not in the text of ${s.requirementIds.join(', ')}`);
    return str(value);
  };
  /** An assertion must come from an expected-result quote (§1, carry-over c). */
  const trace = (n: number, texts: string[]) => {
    if (multiActor) return;
    const found = quotes.flatMap((q, i) => (texts.some((t) => t !== '' && q.includes(normalise(t))) ? [i] : []));
    if (found.length === 0) reasons.push(`step ${n}: expected "${texts[0]}" is not in an expected-result quote`);
    for (const i of found) covered.add(i);
  };

  const lines = s.steps.map((step, i) => {
    const n = i + 1;
    const { action, target, value, assertion, within, items } = step;
    if (step.locatorSource === 'needs-observation') reasons.push(`step ${n}: locator ${target?.role} "${target?.name}" needs observation`);
    // The row is found by an element inside it (or itself), not by hasText: a row's own text joins its cells without a space.
    const scope = `page${within ? `.getByRole(${str(within.role)})${within.containing ? `.filter({ has: page.getByText(${textRegExp(within.containing.trim(), textPattern)}) })` : ''}` : ''}`;
    const loc = target ? `${scope}.getByRole(${str(target.role)}, { name: ${str(target.name)}, exact: true })` : '';
    // A check that waits tries once per second, each time on the page opened again (DEC-051 item 9).
    const timeout = step.wait ? '{ timeout: 1_000 }' : '';
    const andTimeout = timeout && `, ${timeout}`;
    // With actors, only the outermost assertion is soft, so the test runs on after a broken check (Phase 10 T4). One
    // inside toPass stays hard: a soft one would fail the test even when a later try passes.
    const outer = multiActor ? 'expect.soft' : 'expect';
    const check = (assertion: (expect: string) => string) => (step.wait
      ? `await ${outer}(async () => { await page.goto(page.url()); await ${assertion('expect')}; }).toPass({ intervals: [1_000], timeout: 10_000 });`
      : `await ${assertion(outer)};`);
    const textVisible = (pattern: string) => check((expect) => `${expect}(${scope}.getByText(${pattern})).toBeVisible(${timeout})`);
    if (action === 'goto' && value !== null && !target) {
      // Resolved as Playwright resolves it, so `//host` and `/\host` are checked as the hosts they name (A2).
      const error = urlError(URL.canParse(value, baseUrl) ? new URL(value, baseUrl).href : value, allowedDomains);
      if (error) reasons.push(`step ${n}: goto ${value}: ${error}`);
      return `await page.goto(${multiActor ? addressExpr(value) : str(value)});`;
    }
    if ((action === 'fill' || action === 'select') && target && value !== null) {
      return `await ${loc}.${action === 'fill' ? 'fill' : 'selectOption'}(${valueExpr(n, value)});`;
    }
    if (action === 'click' && target) return `await ${loc}.click();`;
    if (action === 'press' && value) return `await ${target ? loc : 'page.keyboard'}.press(${str(value)});`;
    if (action === 'expect' && assertion === 'visible' && target) {
      trace(n, [target.name]);
      return check((expect) => `${expect}(${loc}).toBeVisible(${timeout})`);
    }
    if (action === 'expect' && assertion === 'text' && !target && value) {
      trace(n, [value]);
      const parts = multiActor ? valueParts(value.trim()) : [];
      if (parts.length === 1 && parts[0].kind === 'saved') return textVisible(`${joined(value.trim())}, { exact: true }`);
      if (parts.some((p) => p.kind !== 'text')) return textVisible(textRegExp(value.trim()));
      const literalPattern = multiActor ? typographicPattern : textPattern;
      const pattern = literalPattern(value.trim());
      // Under 4 characters the match is exact, so "1" does not match "10" (S5). Otherwise an escaped, case-sensitive
      // pattern that allows any whitespace between words: a message that shares its element with a close "×" or an icon
      // still matches, but "Saved" does not match "Not saved" (S5b, D1), nor "worker1" "worker12" (textRegExp). Several matching elements fail in strict mode.
      if (normalise(value).length < 4) return textVisible(pattern === textPattern(value.trim()) ? `${str(value)}, { exact: true }` : `new RegExp(${str(`^\\s*${pattern}\\s*$`)})`);
      return textVisible(textRegExp(value.trim(), literalPattern));
    }
    if (action === 'expect' && assertion === 'url' && !target && value) {
      const error = urlError(value.startsWith('/') ? new URL(value, baseUrl).href : value, allowedDomains);
      if (error) reasons.push(`step ${n}: url ${value}: ${error}`);
      // With actors, the path only: a query, a fragment and a trailing slash do not count (DEC-051 item 6).
      if (multiActor && !error) return check((expect) => `${expect}(page).toHaveURL((url: URL) => url.pathname.replace(/\\/+$/, '') === ${pathExpr(value)}${andTimeout})`);
      const url = error ? value : new URL(value, baseUrl).href;
      trace(n, [value, url]);
      return `await expect(page).toHaveURL(${str(url)});`;
    }
    if (action === 'expect' && assertion === 'hidden') return check((expect) => (target ? `${expect}(${loc}).toBeHidden(${timeout})` : `${expect}(${scope}).toHaveCount(0${andTimeout})`));
    if (action === 'expect' && assertion === 'disabled') return check((expect) => `${expect}(${loc}).toBeDisabled(${timeout})`);
    if (action === 'expect' && assertion === 'value' && value !== null) return check((expect) => `${expect}(${loc}).toHaveValue(${joined(value)}${andTimeout})`);
    if (action === 'expect' && assertion === 'count' && value) {
      const limit = /^at most (\d+)$/.exec(value)?.[1];
      return check((expect) => (limit ? `${expect}.poll(() => ${loc || scope}.count()${andTimeout}).toBeLessThanOrEqual(${limit})` : `${expect}(${scope}).toHaveCount(${value}${andTimeout})`));
    }
    if (action === 'expect' && assertion === 'order' && items) {
      // useInnerText keeps the cells of a row apart.
      return check((expect) => `${expect}(${scope}).toContainText([${items.map((item) => textRegExp(item.trim())).join(', ')}], { useInnerText: true${step.wait ? ', timeout: 1_000' : ''} })`);
    }
    if (action === 'back') return 'await page.goBack();';
    if (action === 'save' && value) {
      const { pattern } = templatePattern(value);
      const name = effectiveNameOf(step) ?? '';
      return `saved.set(${str(name)}, await readValue(page, ${str(name)}, new RegExp(${str(pattern)})));`;
    }
    reasons.push(`step ${n}: unsupported ${action} step (target ${target ? 'set' : 'null'}, value ${value === null ? 'null' : 'set'}, assertion ${assertion})`);
    return '';
  });
  if (quotes.length === 0) reasons.push('no expected result');
  if (!multiActor) quotes.forEach((q, i) => { if (!covered.has(i)) reasons.push(`expected result "${q}" has no expect step`); });
  if (reasons.length > 0) return { reasons };

  // With actors, the requirements that the steps' checks prove (Phase 10 T4).
  const stepIds = derived?.steps.map((step) => step.requirementIds) ?? [];
  const headerIds = multiActor ? s.requirementIds.filter((id) => stepIds.some((ids) => ids.includes(id))) : s.requirementIds;
  const code = [
    '// Candidate test generated by the AI QA platform (DEC-041). Not approved; regenerate instead of editing.',
    `// Scenario: ${s.scenarioId}`,
    normalise(`// Requirements: ${headerIds.map((id) => `${id} (version ${s.requirementVersions[id]})`).join(', ')}`),
    `// Plan: ${set.planId}`,
    normalise(`// Explorations: ${set.explorationIds.join(', ')}`),
    ...(s.journey ? [normalise(`// Journey: ${s.journey.journeyId} (${s.journey.pathId ?? 'main'}), version ${s.journey.contentVersion}`)] : []),
    '',
    ...(multiActor ? [
      ...boundaryLines(ctx.config, usesCredential, true),
      ...actorTestLines(s, lines, stepIds, ctx.config.runMarkerLabel ?? 'qa-run'),
    ] : [
      ...boundaryLines(ctx.config, usesCredential),
      `test(${str(`${s.scenarioId}: ${s.title}`)}, async ({ page }) => {`,
      ...s.expectedResults.map((e) => `  ${normalise(`// Expected (${e.requirementId}): ${e.quote}`)}`),
      ...lines.map((l) => `  ${l}`),
      '});',
    ]),
    '',
  ].join('\n');
  return { code };
}

const FORBIDDEN_CODE: ReadonlyArray<[RegExp, string]> = [
  [/\.locator\(|\$\$?\(|\b(?:css|xpath)=/, 'CSS or XPath selector'],
  [/nth\(/, 'nth('],
  [/waitForTimeout/, 'waitForTimeout'],
  [/test\.only/, 'test.only'],
];

/** Forbidden code, checked line by line outside whole-line comments and single-quoted strings (str() writes no line break) (DEC-049). */
export function forbiddenCode(code: string): string[] {
  const lines = code.split('\n').filter((l) => !l.trimStart().startsWith('//')).map(withoutStrings);
  return FORBIDDEN_CODE.filter(([re]) => lines.some((l) => re.test(l))).map(([, name]) => `forbidden pattern: ${name}`);
}

/** Forbidden code; MCP references and off-domain addresses in the unescaped plan strings; literal credentials in both (DEC-049). */
function forbiddenPatterns(code: string, s: TestScenario, set: ScenarioSet, ctx: GenerateContext): string[] {
  const data = [s.scenarioId, s.title, set.planId, ...set.explorationIds, ...s.requirementIds,
    ...s.steps.flatMap((step) => [step.value ?? '', step.target?.role ?? '', step.target?.name ?? '', step.within?.containing ?? '', ...(step.items ?? [])]),
    ...s.expectedResults.flatMap((e) => [e.requirementId, e.quote])];
  const reasons = forbiddenCode(code);
  if (data.some((d) => d.includes('ref='))) reasons.push('forbidden pattern: MCP reference (ref=)');
  for (const [variable, value] of ctx.credentialValues) {
    if (value !== '' && [code, ...data].some((t) => t.includes(value))) reasons.push(`forbidden pattern: literal value of credential ${variable}`);
  }
  for (const url of new Set(data.flatMap((d) => d.match(/https?:\/\/[^\s'"`)<>]+/g) ?? []))) {
    const error = urlError(url, ctx.config.allowedDomains);
    if (error) reasons.push(`forbidden pattern: absolute URL ${url} (${error})`);
  }
  return reasons;
}

/**
 * Type-check candidate files with the installed TypeScript 7 `tsc` binary (it has no
 * compiler API) and the platform tsconfig.json, in a temporary folder outside the repository.
 *
 * @returns TypeScript errors by file name
 * @throws Error when tsc cannot run or reports an error outside the candidates
 */
function typeCheck(files: ReadonlyMap<string, string>): Map<string, string[]> {
  const errors = new Map<string, string[]>();
  if (files.size === 0) return errors;
  const dir = mkdtempSync(join(tmpdir(), 'qa-candidate-check-'));
  try {
    for (const [name, code] of files) writeFileSync(join(dir, name), code);
    const modules = join(PLATFORM_ROOT, 'node_modules');
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
      extends: join(PLATFORM_ROOT, 'tsconfig.json'),
      compilerOptions: { noEmit: true, rootDir: '.', typeRoots: [join(modules, '@types')], paths: { '@playwright/test': [join(modules, '@playwright', 'test')] } },
      files: [...files.keys()],
    }));
    const result = spawnSync(process.execPath, [join(modules, 'typescript', 'bin', 'tsc'), '-p', join(dir, 'tsconfig.json'), '--pretty', 'false'], { encoding: 'utf-8' });
    if (result.error || result.status === null) throw new Error(`TypeScript check could not run: ${result.error?.message ?? result.signal}`);
    const unattributed: string[] = [];
    for (const line of `${result.stdout}${result.stderr}`.split(/\r?\n/).filter((l) => l.trim() !== '')) {
      const match = /([\w-]+\.spec\.ts)\((\d+),(\d+)\): error (.*)$/.exec(line);
      if (match && files.has(match[1])) errors.set(match[1], [...(errors.get(match[1]) ?? []), `line ${match[2]}: ${match[4]}`]);
      else if (/error/.test(line)) unattributed.push(line);
    }
    if (unattributed.length > 0 || (result.status !== 0 && errors.size === 0)) {
      throw new Error(`TypeScript check failed outside the candidates: ${unattributed.join('\n') || `exit ${result.status}`}`);
    }
    return errors;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Write a text file through a temporary file and a rename (atomic on one filesystem). */
function writeAtomic(path: string, content: string): void {
  const temp = generateTempPath(dirname(path), 'candidate');
  try {
    writeFileSync(temp, content, 'utf-8');
    renameSync(temp, path);
  } catch (err) {
    cleanupTempFile(temp);
    throw err;
  }
}

const inside = (child: string, parent: string) => {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

export interface GenerateResult {
  readonly planPath: string;
  readonly set: ScenarioSet;
  readonly generated: ReadonlyArray<{ scenarioId: string; file: string }>;
  readonly skipped: ReadonlyArray<{ scenarioId: string; reasons: string[] }>;
}

/**
 * Generate candidate files for one plan and record them in the plan file.
 *
 * @throws Error for a missing or invalid plan, a candidate folder inside the approved test folder, or a failed check run
 */
export function generateCandidates(planId: string, ctx: GenerateContext, replace: boolean): GenerateResult {
  const workspace = ctx.config.projectWorkspace;
  const { path: planPath, set } = loadPlan(ctx.config, planId);
  const candidatesDir = join(workspace, PROJECT_DIRECTORIES.TESTS_CANDIDATES);
  for (const approved of [join(workspace, PROJECT_DIRECTORIES.TESTS_APPROVED), ctx.config.resolvedTestDirectory]) {
    if (inside(candidatesDir, approved) || inside(approved, candidatesDir)) throw new Error(`The candidate folder ${candidatesDir} overlaps the approved test folder ${approved}; nothing written.`);
  }

  const skipped: Array<{ scenarioId: string; reasons: string[] }> = [];
  const staged = new Map<string, string>();
  for (const s of set.scenarios) {
    const name = `${s.scenarioId}.spec.ts`;
    // A decided scenario keeps its candidate file, with or without --replace (P2).
    const rendered = DECIDED.includes(s.status)
      ? { reasons: [`${s.status}: candidate files of decided scenarios are not regenerated`] }
      : existsSync(join(candidatesDir, name)) && !replace
        ? { reasons: [`${PROJECT_DIRECTORIES.TESTS_CANDIDATES}/${name} exists; use --replace to overwrite it`] }
        : renderScenario(s, set, ctx);
    const reasons = 'code' in rendered ? forbiddenPatterns(rendered.code, s, set, ctx) : rendered.reasons;
    if (reasons.length === 0 && staged.size >= MAX_FILES) reasons.push(`file limit of ${MAX_FILES} per run reached`);
    if (reasons.length > 0 || !('code' in rendered)) skipped.push({ scenarioId: s.scenarioId, reasons });
    else staged.set(name, rendered.code);
  }
  for (const [name, errors] of typeCheck(staged)) {
    staged.delete(name);
    skipped.push({ scenarioId: name.replace('.spec.ts', ''), reasons: errors.map((e) => `TypeScript ${e}`) });
  }

  mkdirSync(candidatesDir, { recursive: true });
  const generated: Array<{ scenarioId: string; file: string }> = [];
  for (const [name, code] of staged) {
    writeAtomic(join(candidatesDir, name), code);
    generated.push({ scenarioId: name.replace('.spec.ts', ''), file: candidateFileOf(name.replace('.spec.ts', '')) });
  }
  const files = new Map(generated.map((g) => [g.scenarioId, g.file]));
  const updated: ScenarioSet = {
    ...set,
    status: generated.length > 0 ? 'generated' : set.status,
    scenarios: set.scenarios.map((s) => (files.has(s.scenarioId) ? { ...s, candidateFile: files.get(s.scenarioId) } : s)),
  };
  if (generated.length > 0) savePlan(planPath, updated);
  return { planPath, set: updated, generated, skipped };
}
