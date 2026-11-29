# Audit D: generality (which websites the platform can handle)

**Date:** 2026-11-29 · **Commit:** `c0d51ca` (working tree clean apart from the untracked `docs/audit/`) · **Scope:** `src/exploration`, `src/mcp`, `src/planning` (planner, generator, scenario, validator), `src/projects` (config and loaders), `src/test-execution`, `playwright.config.ts`, DEC-040 to DEC-043, and the installed `@playwright/test` 1.64.1 and `@playwright/mcp` 0.0.86 packages.
**Parts 1 and 2 are review only.** For part 3 I created the three requested files under `project-data/the-internet/` and ran `requirements import` and `run` for that project. I ran no AI or MCP command, did not open or change `.env`, and modified no existing file.

## Summary

- **Today the platform handles one kind of site end to end:**
  - one HTTPS host (or `localhost`);
  - a username-and-password form;
  - controls with stable accessible names;
  - messages that sit alone in their own element.

  SauceDemo and the Release Demo are both that kind, and both run approved AI-planned tests in CI.
- **The Internet fits most of that profile, but probably not the last part.** Its flash messages hold a close link (`×`) inside the same element. The generator asserts text with `getByText(text, { exact: true })`. In Playwright 1.64.1 that matches only an element whose *whole* text equals the string, so I expect every message assertion in INT-002 and INT-003 to fail validation. This is a prediction from the code and the site's usual markup. I did not run it.
- **Hard blockers (does not work):**
  - iframes;
  - new tabs, pop-up windows and JavaScript dialogs;
  - file upload;
  - SSO, MFA and CAPTCHA;
  - HTTP Basic auth;
  - sites that need a saved session;
  - plain-HTTP hosts other than `localhost`;
  - non-default HTTPS ports during exploration;
  - production environments (by design).
- **Two assumptions not on the requested list matter a lot:**
  1. **Exploration blocks every request to a host not in `allowedDomains`, not only navigation.** `--allowed-origins` makes Playwright MCP abort all other requests: scripts, styles, fonts and API calls. A site that loads its JavaScript from a CDN, or calls `api.<domain>`, looks broken to the model. The generated tests run without that block, so they see the working page. Workaround today: list every host in `allowedDomains`, which also allows navigating there.
  2. **A requirement's `Role` applies to every case, including negative ones.** The planner rejects a scenario for a role requirement unless it fills a credential placeholder. INT-002's "Unknown username" case uses no account credentials at all, so it can't be planned as written.
- **Smallest change with the widest effect:** render text assertions as a substring match instead of a whole-element match (`src/planning/generator.ts:107`, one line plus a test). That covers messages with close buttons, icons, labels or counters, which are very common. The next two changes are under [Recommendations](#recommendations).
- **Live trial results:**
  - `requirements import` imported INT-001, INT-002 and INT-003 as new (exit 0).
  - `run` passed the smoke test (1 passed, exit 0). It warned that `THE_INTERNET_USERNAME` and `THE_INTERNET_PASSWORD` are not set, which is expected.
  - In Windows PowerShell the documented `npm run qa -- …` form lost the `--` and failed with a usage error. `npm.cmd run qa -- …` worked.

## How this was checked

1. I read AGENTS.md, README.md, PROJECT_SPEC.md (§1–§5 and the authentication lines in §8), DEC-040 to DEC-043, and every file in the scope above.
2. I checked library behaviour in the installed package source, not from memory:
   - exact text matching: `node_modules/playwright-core/lib/coreBundle.js` (`createTextMatcher`, `elementMatchesText`), Playwright 1.64.1, which the runner uses;
   - request blocking, iframe references and modal states: `node_modules/@playwright/mcp/node_modules/playwright-core/lib/coreBundle.js` (`_setupRequestInterception`, `originOrHostGlob`, `refPrefix`, and the "does not handle the modal state" check). This is the copy that `@playwright/mcp` 0.0.86 uses.

   These files are minified bundles, so I cite function names instead of line numbers.
3. I compared against what already works: the approved tests of SauceDemo and the Release Demo, and `.github/workflows/ci.yml`.
4. I ran the part 3 trial (commands and raw output below). I also ran `npm run typecheck`, because CI type-checks `project-data/**/*.ts`.

**Status words:**
- **Works:** handled end to end today.
- **Partly:** works for a common subset, or with a manual workaround.
- **Does not work:** no path today.

Statements about The Internet's markup come from its public pages as I know them. I did not inspect the markup in this audit, so those statements are marked *predicted*.

## Part 1: assumptions about the website under test

### Overview

| # | Assumption | Status | In one line |
|---|---|---|---|
| 1 | Login through a form | Partly | One username/password form on an allowed host works. No Basic auth and no login on another host. A role requirement forces a credential fill into every case. |
| 2 | Credential model | Partly | One static account per role, with values from `.env` or the environment. Exploration reads only `.env`. A placeholder must be the whole value of a field. |
| 3 | Roles allowed as locator targets | Partly | 15 roles. No tables, list items, dialogs, alerts or status regions. Names must match exactly, with no scoping. |
| 4 | Exact text matching | Partly | The text must equal the element's whole text. It fails when that element also holds a close button, icon text or a label. Matching is sensitive to case and to the Unicode form of characters. |
| 5 | URLs with query strings | Partly | `goto` works. URL assertions compare the full URL exactly, so extra or reordered parameters fail. |
| 6 | Hash routes | Partly | Works only when written as a path from the host root (`/#/x`). `#/x` is rejected. |
| 7 | Single-page apps | Works | SauceDemo (React) runs end to end. Content that takes more than 5 s to appear fails (see 14). |
| 8 | iframes | Does not work | Exploration sees iframe content, but generated locators never look inside frames. |
| 9 | Shadow DOM | Works (open), does not work (closed) | Playwright looks inside open shadow roots. Not exercised on any project. |
| 10 | New tabs, pop-up windows and JS dialogs | Does not work | The tab and dialog tools are blocked, and a dialog freezes exploration. Generated tests use a single page. |
| 11 | File upload | Does not work | The upload tool is blocked, and there is no upload step. |
| 12 | Cookie banners | Partly | Can be clicked if observed. Fails if the banner is in an iframe, appears only sometimes, or loads its script from another host. |
| 13 | Non-English text | Partly | Page and requirement content in any language works. The document structure must be English. No locale is pinned. |
| 14 | Slow pages | Partly | Playwright defaults apply: 5 s per assertion, 30 s per test, no override. |
| 15 | SSO / MFA | Does not work | Declared unsupported (DEC-042). The domain guard stops at the identity provider. |
| 16 | Saved sessions | Does not work | `storageStatePath` is validated but never used. |

Found while checking, not on the requested list:

| # | Assumption | Status | In one line |
|---|---|---|---|
| 17 | Every request goes to an allowed host (exploration only) | Partly | Requests to other hosts are aborted, so pages that load scripts or APIs from elsewhere look broken. |
| 18 | HTTPS, exact host names, default port | Partly | HTTP only for `localhost`, no wildcard hosts. Config accepts a non-default HTTPS port, but exploration blocks it. |
| 19 | Non-production environment | Not allowed (by design) | `production` is rejected. |
| 20 | Site at the root of its host | Partly | `/path` steps resolve from the host root, so an app under `/app/` needs full paths in its requirements. |
| 21 | Chromium, desktop, default locale | Partly | One browser, no device or locale settings. |
| 22 | Interactions are goto, fill, click, select and press | Partly | No hover, drag, double-click, scroll or key-by-key typing. `select` works only on native `<select>`. |
| 23 | Outcomes are "visible", "text" or "URL" | Partly | No assertions for "not shown", disabled or enabled, a field's value, or a count. |

### Details and evidence

**1. Login through a form: Partly**
- The planner is told: "If a requirement has a role, the scenario first signs in through the observed login form with the credential placeholders" (`src/planning/planner.ts:108`).
- A scenario for a role requirement is rejected unless some `fill` step's value starts with `{{credential:` (`planner.ts:168-171`).
- Every test logs in again through the UI. There is no setup project and no saved session (`playwright.config.ts:45-73`).
- **Works:**
  - a username/password form on an allowed host;
  - multi-step forms (username, then Next, then password), as long as each control is observable;
  - submitting with a button or Enter (`generator.ts:96-100`).
- **Does not work:**
  - HTTP Basic auth: there is no `httpCredentials` in `playwright.config.ts:49-55` and no authentication flag in the MCP launch (`src/mcp/playwright-mcp.ts:53-61`);
  - a login page on another host (see 15 and 17);
  - CAPTCHA.
- **The role covers every case of a requirement.**
  - INT-002's "Unknown username" case types `unknown-user` and `wrong-password`. It has no credential fill, so it fails the `planner.ts:168-171` check ("requirement INT-002 has role standard, but the scenario never signs in").
  - SauceDemo got past the same rule only because its "Empty username" case still fills the password from credentials (`project-data/saucedemo/tests/approved/SCN-0002.spec.ts:18`).
  - A model could also satisfy the rule by typing the real password with `unknown-user`. That passes every platform check, but it is not the test data the requirement names. The only link between step data and the negative case is that literal values must appear in the requirement text (`generator.ts:76`).

**2. Credential model: Partly**
- **One account per role.** `credentials` maps any key to an uppercase environment-variable name (`src/projects/phase2-config.ts:52`; `src/projects/phase2-loader.ts:303-326`, `:918-955`). Values never appear in the config.
- **`run` and `validate`** take each value from the root `.env`, otherwise from the inherited environment, which is how CI passes secrets (`src/cli/run-command.ts:61-69`).
- **`explore` reads only the root `.env`, never `process.env`** (`src/cli/explore-command.ts:86-96`). A credential set only in the shell is invisible to exploration. Its placeholder isn't offered, so the model can't log in.
- **A placeholder must be the whole value of a fill or select** (`src/planning/generator.ts:31`, `:67-75`). Mixed text such as `qa+{{credential:x.tag}}@example.com` is rejected (`generator.ts:75`).
- **Static secrets only.** There is no one-time code (TOTP) generation, no per-run test user and no token login.
- **The requirement parser doesn't check `Role:` against the configured roles** (`src/requirements/validation.ts` has no role check). A typo shows up only at generation, as "unknown credential" (`generator.ts:71`).
- **Good:** values are filled in only inside the gateway and scrubbed from every tool result (`src/mcp/tool-gateway.ts:116-125`, `:175-179`, `:208-210`).

**3. Roles allowed as locator targets: Partly**
- **Allowed roles:** `button, link, textbox, searchbox, combobox, checkbox, radio, switch, heading, tab, menuitem, option, spinbutton, slider, img` (`planner.ts:97`). Other roles are rejected (`planner.ts:172-174`). Other text must be checked with a text assertion (`planner.ts:109`).
- **Not allowed:**
  - table roles: `cell`, `row`, `columnheader`;
  - `listitem`;
  - `dialog`;
  - `alert` and `status`, where many sites put their messages;
  - `treeitem` and `menuitemcheckbox`;
  - landmark roles, which could scope a search.
- **Every target is `getByRole(role, { name, exact: true })`** (`generator.ts:90`). So:
  - an element without an accessible name can't be targeted;
  - a name with a changing part ("Cart (3)", a date, the user's name) can't be matched;
  - repeated controls (an "Add to cart" button on every product card) cause a strict-mode error, because a step can't say "the one in this row".
- **Locator types:** DEC-041 §3 lists `getByLabel` and `getByPlaceholder` as allowed (`docs/DECISIONS.md:1131`), but the generator renders only `getByRole` and `getByText`. This rarely matters. Playwright's accessible name already uses labels and placeholders, which is why SauceDemo's placeholder-only fields work (`project-data/saucedemo/tests/approved/SCN-0001.spec.ts:18-19`).

**4. Exact text matching: Partly**
- **How it renders:** a text assertion becomes `expect(page.getByText(value, { exact: true })).toBeVisible()` (`generator.ts:107`).
- **How Playwright matches it:** in 1.64.1, an exact `getByText` keeps an element only when its whole text, with whitespace collapsed, equals the string (`createTextMatcher`: `elementText2.normalized === selector`). It doesn't match part of a larger element's text.
  - **Fails** when the smallest element holding the message also holds other text: a close link (`×`), icon text, an "Error:" label, or a counter.
  - **Passes** when the message has its own element, as on SauceDemo and the Release Demo (`project-data/release-demo/tests/approved/SCN-0003.spec.ts:21`).
- **Requirements must spell the on-screen text exactly.**
  - The asserted text must be inside an expected-result quote (`generator.ts:80-84`), and the quote must be inside the requirement (`planner.ts:162-167`).
  - The comparison only collapses whitespace and removes backticks (`planner.ts:88`, `src/exploration/summary.ts:63`).
  - It is case-sensitive and does no Unicode normalisation.
- **Text that appears twice on a page causes a strict-mode failure.** `getByText('1', { exact: true })` in `project-data/saucedemo/tests/approved/SCN-0008.spec.ts:23` passes only because "1" appears once on that page.
- ***Predicted for The Internet:*** the four messages in INT-002 and INT-003 sit in `<div id="flash">` together with a `×` close link. That element's text is therefore "You logged into a secure area! ×". No element matches exactly, so those scenarios would end as `needs-revision` (failing).

**5. URLs with query strings: Partly**
- `goto` accepts a path starting with `/`, or an absolute URL on an allowed host (`generator.ts:91-94`). `/inventory-item.html?id=4` works (SauceDemo REQ-003, approved test `SCN-0008`).
- A URL assertion becomes `toHaveURL(new URL(value, baseUrl).href)`, a string compared with the full URL (`generator.ts:109-114`). These fail:
  - extra parameters (tracking, session, timestamp);
  - parameters in a different order;
  - a trailing-slash difference.

  There is no "path only" or pattern mode.

**6. Hash routes: Partly**
- `/#/dashboard` works for both `goto` and URL assertions, because it starts with `/` and `new URL` keeps the fragment.
- `#/dashboard` (no leading slash) is rejected as "Invalid URL syntax" (`generator.ts:92-93`, `:110-111`, through `src/projects/loader.ts:364-373`). Requirements must write hash routes as `/#/…`.

**7. Single-page apps: Works**
- Exploration reads the page URL again after every call (`tool-gateway.ts:80-82`, `:212-220`), so client-side route changes are followed and domain-checked. `browser_wait_for` is offered (`tool-gateway.ts:24`).
- Generated assertions wait up to Playwright's 5 s default. SauceDemo runs end to end in CI (`.github/workflows/ci.yml`, step "Run approved SauceDemo tests").
- A `goto` straight to an inner page needs the server to return the app for that path. That is up to the site, not the platform.

**8. iframes: Does not work**
- Playwright MCP includes iframe content in snapshots, with references like `f1e3` (`refPrefix: "f" + this._frameSeq`). So the model can see and click inside frames.
- The planner collects `role "name"` pairs from every snapshot line, whatever the frame (`planner.ts:70-72`), and marks those locators as observed (`planner.ts:176-180`).
- The generator renders `page.getByRole(…)` (`generator.ts:90`), and Playwright locators don't search inside frames. There is no frame step, and `.locator(` is forbidden (`generator.ts:151`). The candidate therefore fails validation.
- Minor: the summary's reference check `\bref\s*=\s*e\d+` (`summary.ts:15`) misses `ref=f1e3`. The generator's `/ref=/` check (`generator.ts:150`) still stops it from reaching code.
- Affected: embedded payment forms, rich-text editors, third-party login widgets, many consent banners, maps and videos.

**9. Shadow DOM: Works for open shadow roots, does not work for closed ones**
- Playwright's role and text engines look inside open shadow roots by default (`elementMatchesText` checks `element.shadowRoot`), and the MCP snapshot includes them. Nothing in the platform blocks this.
- No current project uses shadow DOM, so this hasn't been exercised. Playwright can't reach closed shadow roots at all.

**10. New tabs, pop-up windows and JavaScript dialogs: Does not work**
- `browser_tabs` and `browser_handle_dialog` aren't on the allowlist (`tool-gateway.ts:24-27`; the comment at `:26` says "dialogs and tabs stay blocked").
- When a page opens `alert`, `confirm` or `prompt`, Playwright MCP puts the tab into a modal state. Until the dialog is handled, every tool except the dialog tool fails with "does not handle the modal state". The dialog tool is blocked, so the model can't continue until a limit ends the session.
- Generated tests have one `page` fixture (`generator.ts:140`). There is no step that waits for a pop-up or switches pages.
- Playwright Test dismisses dialogs automatically, so `confirm()` returns false and "Are you sure?" flows can't go ahead.

**11. File upload: Does not work**
- `browser_file_upload` is blocked (`tool-gateway.ts:26-27`). A file chooser puts MCP into the same modal state as a dialog.
- The step schema has no upload action (`src/planning/scenario.ts:17`), and the platform has no concept of test files.

**12. Cookie banners: Partly**
- Exploration starts each session with a fresh in-memory browser profile (`--isolated`, `playwright-mcp.ts:56`), and each test starts with a fresh browser context (`playwright.config.ts:49-55`). So the banner appears every time.
- Interactive exploration can click it (`tool-gateway.ts:27`). But guided exploration is told not to "take an action that is not needed to reach those pages" (`src/exploration/loop.ts:101`), and read-only exploration can't dismiss it at all (`tool-gateway.ts:24`).
- A planned `click` on the banner's button needs no quote (`generator.ts:99`), so it is allowed if observed. But:
  - the planner isn't told about banners, so a scenario includes the click only if the model happens to add it;
  - a banner that appears only sometimes (by region or A/B test) breaks the test when it is absent, because there is no "click if present" step, so validation gives `unstable`;
  - a banner inside an iframe fails (see 8);
  - a banner whose script loads from another host never appears in exploration (see 17) but does appear in tests, so the step is never observed.

**13. Non-English text: Partly**
- **Content in any language works in principle.** Quotes and literal values are rendered with `JSON.stringify`, so non-ASCII text is kept (`generator.ts:34`).
- **The requirement document's structure must be English:**
  - headings `## ID: Title`, with ASCII uppercase IDs (`src/requirements/parser.ts:137`);
  - the field names `Status`, `Priority` and `Role` (`parser.ts:687`, `:706`, `:725`);
  - the section names `Description`, `Expected result` and `Negative cases` (`parser.ts:821`, `:840`, `:852`).
- **No Unicode normalisation** (`planner.ts:88`). An accented letter can be stored as one character or as a letter plus a combining mark. If the document and the page store it differently, the quote, evidence and `getByText` checks fail.
- **No locale or time zone is set**, either for tests (`playwright.config.ts:45-73`) or for exploration (`playwright-mcp.ts:53-61`). A site that picks its language from the browser, or formats dates and numbers by locale, can look different in exploration, on a local Windows machine and on Linux CI.
- Not exercised: both current projects are in English.

**14. Slow pages: Partly**
- **Tests use Playwright's defaults:** 30 s per test, 5 s per assertion, no retries (`playwright.config.ts:45-73`, `:62`). There is no per-project setting.
- **Each test logs in from scratch, and validation needs three passes out of three** (`src/planning/validator.ts:18`, `:46-65`). A slow or variable page ends as `failing` or `unstable`, not `blocked`.
- **Live evidence:** The Internet's one-step smoke test took 10.6 s, a third of the test budget, on the first request to the hosted app.
- **Exploration limits:** 30 s per tool call, 30 calls, 10 minutes (`explore-command.ts:29-32`). `browser_wait_for` is available.
- **The 10 s reachability check** runs only for `run --release` and `validate` (`src/test-execution/reachability.ts:6`, `run-command.ts:128-146`).

**15. SSO / MFA: Does not work**
- Declared unsupported (`docs/DECISIONS.md:1157`, `:1174`).
- An identity provider on another host is blocked in three ways:
  - navigating there directly is refused before the call (`tool-gateway.ts:180-183`);
  - being redirected there stops exploration with `domain_violation` (`tool-gateway.ts:212-220`);
  - its requests are aborted anyway (see 17).
- Generated steps can't go to other hosts (`generator.ts:92-93`, `:110-111`, `:161-164`).
- Adding the identity provider's host to `allowedDomains` gets past the guard. Even then, there is no way to produce a one-time code or pass a CAPTCHA.

**16. Saved sessions: Does not work**
- `storageStatePath` is validated (`phase2-loader.ts:591-605`, `:663-766`). A search of `src/` finds no other use of it.
- Nothing uses a saved session:
  - `playwright.config.ts` sets no `storageState`;
  - MCP runs with `--isolated` (`playwright-mcp.ts:56`);
  - the planner always logs in through the form (`planner.ts:108`).
- Deferred by DEC-042 §3.

**17. Every request goes to an allowed host (exploration only): Partly**
- `--allowed-origins` is built from `allowedDomains` (`playwright-mcp.ts:31-37`, `:59`).
- In MCP 0.0.86 this adds a route that aborts every request, then lets through only URLs that match `https://<host>/**` (`_setupRequestInterception`, `originOrHostGlob`). That covers scripts, styles, fonts, images and API calls, not only navigation.
- A site whose JavaScript comes from a CDN, or which calls `api.<domain>`, renders broken or empty during exploration. Generated tests run without this block, so what the model observed and what the tests see can differ.
- Workaround: add every host to `allowedDomains`. This also lets the model and the tests navigate to those hosts, because the same list drives the navigation rule.

**18. HTTPS, exact host names, default port: Partly**
- HTTP is allowed only for the host `localhost`. `127.0.0.1`, LAN addresses and `http://staging.internal` are rejected (`loader.ts:378-386`).
- Host names must match exactly, with no wildcards (`loader.ts:396-410`). A redirect from `www` to the bare domain, or to an `auth.` subdomain, needs its own entry. Otherwise exploration stops with `domain_violation`.
- `allowedDomains` can't contain a port (`loader.ts:321-329`), but `baseUrl` can (`https://host:8443`), because only the host name is checked. The MCP origin `https://host` matches only port 443, so every request to `:8443` is aborted during exploration.

**19. Non-production environment: by design**
- `environment` must be `local`, `development`, `demo` or `staging`. `production` is rejected (`src/projects/config.ts:12`, `loader.ts:222-229`).

**20. Site at the root of its host: Partly**
- Paths must start with `/` (`generator.ts:92`) and resolve from the host root (`new URL(value, baseUrl)` in `generator.ts:110`; Playwright's `goto` does the same). With `baseUrl` `https://example.com/app/`, the step `/login` goes to `https://example.com/login`.
- The planner prompt describes paths as "relative to the base URL" (`planner.ts:104`), which isn't what happens when the base URL has a path.

**21. Chromium, desktop, default locale: Partly**
- There are no Playwright `projects`, so tests run only in Chromium (`playwright.config.ts:45-73`). Exploration uses `--browser chromium` (`playwright-mcp.ts:57`).
- There are no viewport, device or locale settings.

**22. Interactions: Partly**
- The action set is `goto, fill, click, select, press` (`scenario.ts:17`, `generator.ts:91-100`).
- Missing:
  - hover, for menus that open on hover;
  - drag and drop;
  - double-click and right-click;
  - scrolling to load more content;
  - key-by-key typing. `fill` sets the whole value at once, which some masked or autocomplete fields don't accept.
- `select` uses `selectOption`, so it works only on a native `<select>`. Custom drop-downs need click steps on `combobox` or `option`.

**23. Outcomes: Partly**
- Only three assertions exist: "visible" (with a target), "text" and "URL" (`scenario.ts:22`, `generator.ts:101-115`).
- Requirements such as these can't be planned and end up in `notCovered` or `questions`:
  - "the button is disabled";
  - "the error disappears";
  - "the field contains X";
  - "three results are shown".

## Part 2: which websites the platform can handle

Each row describes a kind of site. "End to end" means the whole flow works: import, explore, plan, generate, validate, approve, and run in CI.

| Kind of website | Today | What stops it | Smallest change to widen support |
|---|---|---|---|
| One HTTPS host (or `localhost`), username/password form, messages in their own element, stable names. Server-rendered or single-page. *SauceDemo, Release Demo* | **End to end** | Nothing (proven in CI) | — |
| Public pages with no login: navigation and content checks | **End to end** (expected; no project yet) | Content checks are limited to visible, text and URL (23) | — |
| Like SauceDemo, but messages share an element with a close button, icon text or a label. *The Internet, dismissible Bootstrap alerts, many toast libraries* | **Partly**: everything except those message assertions (predicted) | Whole-element exact text match (4) | Substring text match in `generator.ts:107` |
| Scripts, styles or API on other hosts (a CDN, an `api.` subdomain) | **Partly**: works if every host is listed in `allowedDomains` | Exploration aborts requests to other hosts (17) | Stop blocking sub-resource requests in exploration, or keep a separate request list. Keep the navigation guard. |
| Role requirements whose negative cases use other test data (unknown user, empty form) | **Partly**: works if those cases move to a requirement without `Role` | The role rule covers every case (1) | Require a credential fill only for scenarios that quote the expected result, not a negative case |
| Hash routing, query strings, an app under a sub-path | **Partly**: requirements must spell full paths from the host root and exact URLs | Exact URL match; `/` resolves from the host root (5, 6, 20) | Compare only the path (and hash), ignoring the query string. Resolve paths against the base path. |
| Lists, tables, search results, dashboards with repeated or changing names | **Partly**: unique, unchanging names only | Exact names, no scoping, no table roles (3) | Allow `row`, `cell` and `listitem`, with a step that scopes the next locator to that element |
| Cookie consent banners | **Partly**: only if always shown, not in an iframe, and the script is on an allowed host | 12, 8, 17 | Covered by the iframe and request changes, plus a "click if visible" step for optional banners |
| Non-English sites | **Partly**: content works; document structure must be English; locale not pinned | 13 | Set a `locale` for tests and exploration (a project setting, or a fixed `en-US`) |
| Slow sites (content after 5 s, or a test over 30 s) | **Partly** | Playwright defaults, no per-project override (14) | One project-level timeout passed to `playwright.config.ts` |
| Hover menus, drag and drop, custom widgets, key-by-key inputs | **Does not work** | Action set (22) | New template actions (`hover`, `pressSequentially`) |
| Confirm dialogs, links that open a new tab, file upload | **Does not work** | Tools blocked; one `page` per test (10, 11) | Allow `browser_handle_dialog` in interactive mode and add an "accept dialog" step. Tabs and upload are bigger changes. |
| Embedded iframes (payments, editors, widgets) | **Does not work** | Locators don't look inside frames (8) | Record the frame in observed locators and render `frameLocator`. Needs a decision record; touches schema, planner and generator. |
| SSO, MFA, CAPTCHA, sites that need a saved session | **Does not work** | Domain guard, static credentials, no `storageState` (15, 16) | Implement the deferred `storageState` (DEC-042 §3): a manually exported session per role, used by tests and exploration |
| HTTP Basic auth | **Does not work** | No `httpCredentials` (1) | Pass role credentials as `httpCredentials` |
| HTTP staging hosts, IP addresses, non-default HTTPS ports | **Does not work** (a port is accepted in config but blocked in exploration) | 18 | Build the MCP origins from `baseUrl`'s origin, which keeps the port. HTTP beyond `localhost` is a security decision. |
| Production sites | **Not allowed** (by design) | 19 | — (intended) |
| Other browsers, mobile layouts | **Does not work** | Chromium only (21) | Playwright `projects` in the platform config |

## Recommendations

Ranked by how many sites each one opens up per line changed. Each is a separate, scoped task under DEC-039, not part of this audit.

1. **Match text assertions as a substring of the element** (`generator.ts:107`).
   - **Change:** use `getByText(value)` without `exact`, which Playwright treats as a case-insensitive "contains" match. If case should still count, render an escaped, case-sensitive regular expression instead.
   - **Gain:** every site whose messages carry a close button, an icon, a label or a counter, including all of The Internet's messages.
   - **Cost:** one line and a unit test.
   - **Risk:** a short value could match a longer text ("1" inside "10"). The quote and requirement checks still tie the value to the requirement, and a small minimum length for non-exact matching would limit this.
   - **Side effect:** existing un-approved candidates would render differently, so `validate` would ask for them to be regenerated (`validator.ts:83`). Approved files are not affected. Approving a candidate that is already validated still works, because `approve-command.ts:95` compares the stored hash, not a fresh render.
2. **Stop aborting requests to other hosts during exploration.**
   - **Change:** drop `--allowed-origins`, or build it from a separate request list. Keep the navigation and page-URL guard (`tool-gateway.ts:180-183`, `:212-220`), which is the real control. DEC-040 §3 calls `--allowed-origins` "extra protection only" (`docs/DECISIONS.md:1104`).
   - **Gain:** any site that uses a CDN or an API host can be explored as it really renders.
   - **Cost:** a few lines in `playwright-mcp.ts`, plus an amendment to DEC-040.
3. **Apply the role sign-in rule only to scenarios that quote the requirement's expected result** (`planner.ts:168-171`), not to scenarios for its negative cases.
   - **Gain:** negative cases with their own test data (unknown user, empty form) can be planned without splitting requirements.
   - **Cost:** a few lines and a test.

After these three, the next step is the deferred `storageState`. It is the change that opens up SSO, MFA and saved-session sites, but it is larger. DEC-042 §3 already says when to add it.

## Part 3: live trial on The Internet

### Files created

| File | Content |
|---|---|
| `project-data/the-internet/project.config.json` | As requested. The project's `name` ("The Internet") and the role's required `name` ("Standard User") were not specified, so I chose them. I left out `storageStatePath` (SauceDemo has one), because nothing reads it and `storageState` is deferred (DEC-042 §3). |
| `project-data/the-internet/docs/requirements.md` | Exactly the text between the markers, ending with a newline. |
| `project-data/the-internet/tests/approved/smoke.spec.ts` | Opens `/login` and checks that the heading "Login Page" is visible (`getByRole('heading', { name: 'Login Page', exact: true })`). Uses no credentials. |

The commands then created these, as they always do:
- `documents/documents.json` and `documents/sources/32d5a4ea….md` (the ingested snapshot);
- `requirements/registry.json`;
- the git-ignored run folder `artifacts/2026-11-28T20-06-21-568Z/`.

### Commands and output

**First attempt: failed, nothing written.** I ran `npm run qa -- requirements import …` in Windows PowerShell 5.1:
- npm's PowerShell wrapper dropped the `--`;
- npm took `--config` and `--document` as its own options;
- the CLI received the values without their flags.

```
npm warn Unknown cli config "--config". This will stop working in the next major version of npm.
npm warn Unknown cli config "--document". This will stop working in the next major version of npm.
> node dist/cli/index.js requirements import project-data/the-internet/project.config.json the-internet-requirements
Error: Missing required option: --document <documentId>
EXIT CODE: 1
```

This affects every `npm run qa -- …` command in README.md and AGENTS.md when it is run from Windows PowerShell. Both `npm.cmd run qa -- …` (used below) and `node dist/cli/index.js …` work.

**`requirements import`** (exit 0):

```
> node dist/cli/index.js requirements import --config project-data/the-internet/project.config.json --document the-internet-requirements

  Imported 'the-internet-requirements' (32d5a4ea9b9b) into the-internet:
    INT-001      new
    INT-002      new
    INT-003      new
```

I then read the registry:
- all three requirements are `active` and none is unresolved;
- INT-002 and INT-003 have the role `standard`;
- INT-002 has two negative cases, parsed as `Wrong password` and `Unknown username`.

**`run`** (exit 0; banner lines shortened):

```
> node dist/cli/index.js run --config project-data/the-internet/project.config.json

  Project:     The Internet (the-internet)
  Environment: demo
  Base URL:    https://the-internet.herokuapp.com
  Test Dir:    D:\ai-qa-platform\project-data\the-internet\tests\approved

  Warning: role credential variables not set in .env or the environment: THE_INTERNET_USERNAME, THE_INTERNET_PASSWORD

Running 1 test using 1 worker

  ✓  1 project-data\the-internet\tests\approved\smoke.spec.ts:10:3 › The Internet Login Page › shows the Login Page heading (10.6s)

  1 passed (12.9s)

  Run ID:      2026-11-28T20-06-21-568Z
  Duration:    13s
  Test Results:
    Total:   1
    Passed:  1
    Failed:  0
    Skipped: 0
  Run Status:    PASSED
  Report Status: COMPLETE
```

The credential warning is expected: `.env` was not touched, and the smoke test needs no credentials.

**`npm run typecheck`** (exit 0, no errors). This was not one of the two requested commands. I ran it because CI type-checks `project-data/**/*.ts`, and it doesn't contact the site.

### What to expect from the AI steps (predicted, not run)

Before running `explore`, add `THE_INTERNET_USERNAME` and `THE_INTERNET_PASSWORD` to the root `.env` (the site shows its demo account on `/login`). Exploration reads only `.env` (`explore-command.ts:86-96`). Without these values no credential placeholder is offered, the model can't reach `/secure`, and `Secure Area` and `Logout` stay `needs-observation`.

| Case | Likely outcome | Why |
|---|---|---|
| INT-001 | Validates | Heading `Login Page`, textboxes `Username` and `Password` (labelled fields) and button `Login` all use allowed roles. Their names are exact, unique and quoted in the expected result. |
| INT-002, expected result | URL and heading steps pass; **`You logged into a secure area!` fails** | `/secure` and the heading `Secure Area` are fine. The message shares `#flash` with `×` (see 4). |
| INT-002, wrong password | **Fails** on `Your password is invalid!` | Same reason. Filling the account's username plus the literal `wrong-password` (which is in the requirement text) is accepted, and the `/login` URL check passes. |
| INT-002, unknown username | **Rejected at planning**, or planned with the real password instead of `wrong-password` | The role rule (see 1) |
| INT-003 | **Fails** on `You logged out of the secure area!` | Same reason as above. The link `Logout` and the URL `/login` are fine. |

If this holds, recommendations 1 and 3 together would take The Internet's login suite from an expected 1 of 5 cases to 5 of 5.

### Working tree after this audit

```
?? docs/audit/
?? project-data/the-internet/
```

No tracked file changed. `docs/audit/` already held audits A to C; this audit added `D-generality.md`.
