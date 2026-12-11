# Phase 7.5 Plan: Stabilisation, Part A (demo-ready)

**Status:** Closed after S7 (2026-12-11). S8 continues as Phase 8 task T2; S9 and S10 dropped (DEC-045).
**Rules:** `AGENTS.md` → *Scope discipline* and `docs/REVIEW_RULES.md` apply to every task. One task at a time, one correction round at most. Every task prompt starts by having the agent read the repository before changing anything. Design decisions are recorded as **DEC-044** (task S0).
**Baseline:** commit `905b18c` ("4 audit files"). Audits: `docs/audit/A-security.md`, `B-correctness.md`, `C-dead-code.md`, `D-generality.md`.

## 1. Goal and exit criteria

**Goal:** In about two weeks, give a live demo to a startup on their web app (similar to SauceDemo), using their workflow document and possibly private test credentials, without leaking those credentials or reporting a false result. Part A fixes only what that demo needs. Part B (§6) does the rest of the stabilisation after the demo, before Phase 8.

**Exit criteria (Part A):**
1. The startup has received the requirements template and the site checklist (S1) and has answered the checklist.
2. Credential values in escaped, quoted and URL-encoded forms never reach the model, evidence files, validation reasons or the project tree (S2), and CI uploads no file that can contain typed values (S4).
3. Generated tests can't navigate to a host outside `allowedDomains` (S3).
4. A message that shares its element with an icon or a close "×" can be checked, and a role requirement's negative cases can be planned without logging in (S5).
5. A failed `requirements import` changes no registry, `plan` fails when it keeps no scenario, and a target that goes down during `validate` gives `blocked`, not `needs-revision` (S6, S7).
6. Two rehearsals have run end to end with live AI, and their results are recorded (S8, S9): one on The Internet, one starting from a free-form document.

**Not in Part A:** release-workflow fixes (B2, B3 and the other release findings; the demo has one version, and the Release Demo shows the V1→V2 regression detection); moving workflows out of the CLI; dead-code deletion; the provider changes and the Anthropic adapter; the cross-domain and iframe policy (A5 with D recommendation 2); the automated V1→V2 safety net. All of these are in Part B (§6).

## 2. Decisions (agreed 2026-11-29, recorded as DEC-044 in S0)

1. **Second AI provider:** Part B makes provider choice config-driven (no hard-coded OpenAI adapter, no global adapter registry). An Anthropic adapter follows right after Phase 7.5.
2. **Frozen code:** the usage ledger (audit C, group D1) is deleted in Part B. The multi-provider helpers (group D3) stay until the Anthropic adapter exists; then whatever it doesn't use is deleted.
3. **Storage:** JSON files stay the storage. DEC-044 supersedes DEC-029's "SQLite in Phase 6". SQLite is added only for a named need.
4. **Example projects:** SauceDemo, Release Demo, The Internet and `demo-apps/` stay where they are, labelled as examples, not platform code.
5. **Stored-data formats:** until real users exist, a format change may require re-import or re-planning; no migrations yet.
6. **Website support:** D recommendations 1 and 3 are in Part A (S5). The cross-domain and iframe policy is a separate track after Phase 7.5, designed together with A5.
7. **Private credentials:** the demo runs locally, never in CI. Part A includes A1, A2, A4 and A9.
8. **Client data stays private:** the repository is public, so the startup's project folder is never committed (S10).

## 3. Tasks

| # | Task | What you get | Size budget |
|---|---|---|---|
| S0 | Record the decisions | DEC-044; Phase 7.5 status in `IMPLEMENTATION_PLAN.md` | docs only |
| S1 | Demo kit for the startup | A one-page requirements template, a site checklist and a demo runbook outline | docs only |
| S2 | Credential redaction for private accounts | Escaped and encoded credential forms are redacted; MCP output is never left in the project | ~120 source lines |
| S3 | Generated tests stay on allowed hosts | `goto` values are resolved before the domain check (A2) | ~15 |
| S4 | CI uploads no typed values | CI uploads only `results.json` and logs (A4) | ~10 (workflow) |
| S5 | Text checks and negative cases for real sites | Partial text matching (D1); negative cases without login (D3) | ~50 |
| S5b | Case-sensitive text checks | A text check of 4+ characters is an escaped, case-sensitive pattern, so "Saved" no longer matches "Not saved" | ~15 |
| S6 | Honest failures in import and plan | A failed import leaves the registries unchanged (B1); `plan` with no kept scenario exits 1 (B12) | ~40 |
| S7 | Target down during validation means blocked | Reachability is re-checked after each execution (B8) | ~30 |
| S8 | Rehearsal 1: The Internet, live | The full pipeline with live AI; notes | user run, no code |
| S9 | Rehearsal 2: free-form document | `requirements propose` on a prose document, then plan; notes | user run, no code |
| S10 | The demo | The startup's project, run locally and kept out of Git | user run, no code |

**Prompts:** S0–S7 each have a prompt for the coding agent. S8–S10 have none: you run them yourself with the CLI, following their steps.

**Order and timing (rough):**
- **Day 1:** S0, then S1. Send the template and the checklist to the startup the same day; their document isn't written yet, so this is when it has the most effect.
- **Days 2–4:** S2 → S3 → S4 → S5 → S6 → S7.
- **Days 5–6:** S8 and S9.
- **Week 2:** BLOCKING fixes found in rehearsal only (one task each), the runbook completed, and S10 when the inputs arrive.

The inputs may arrive late, so S8 and S9 are what make the demo safe, not S10.

---

## S0 — Record the decisions

**Acceptance criteria**
1. `docs/DECISIONS.md` gets **DEC-044** with the eight decisions in §2. It names what it supersedes in part: DEC-029 (SQLite), DEC-038 (ledger; code deletion now allowed) and DEC-039 §4 (frozen code). It states that DEC-034 (multi-provider) stays the target.
2. `docs/IMPLEMENTATION_PLAN.md` gets a Phase 7.5 section that points to `docs/PHASE_7_5_PLAN.md`, and §14 "Immediate next actions" is updated.
3. `README.md` and `AGENTS.md` keep a one-line status that points to the plan.

**Out of scope:** any code change, and the documentation reconciliation of `ARCHITECTURE.md` (Part B).

**Draft DEC-044 (edit before committing):**
> **DEC-044 — Pre-Phase 8 stabilisation decisions.** Status: Accepted, 2026-11-29. Context: four audits (`docs/audit/`) found security and correctness defects, about 4,000 lines of unreachable code and narrow website support; a startup demo is due in about two weeks. Decision: (1) a demo-ready Part A, then a Part B before Phase 8 (`docs/PHASE_7_5_PLAN.md`); (2) JSON files remain the storage, superseding DEC-029's SQLite step; SQLite only for a named need; (3) the frozen usage ledger may be deleted (DEC-038 persistence, locking and reservations; DEC-039 §4), and its design stays the reference; (4) multi-provider support (DEC-034) stays the product requirement: Part B makes provider choice config-driven, an Anthropic adapter follows, and the D3 helpers are kept until then; (5) example projects stay in `project-data/` and `demo-apps/`, labelled as examples; (6) until real users exist, a stored-format change may require re-import instead of a migration; (7) client project data is never committed to this public repository.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md (Scope discipline, and the rule about which
documents you may edit), docs/PHASE_7_5_PLAN.md (§2 and Task S0), docs/DECISIONS.md (DEC-029, DEC-034, DEC-038, DEC-039 and
the format of the latest entry, DEC-043), docs/IMPLEMENTATION_PLAN.md (the Phase 7 section and "Immediate next actions"),
README.md and AGENTS.md (their one-line status). This task explicitly allows editing these four documents.

Task S0. Implement exactly acceptance criteria 1–3. For DEC-044, use the draft in the plan and the same structure as DEC-043;
do not change the meaning of the draft. Add a short "Superseded in part by DEC-044" note to DEC-029, DEC-038 and DEC-039,
without rewriting them. No code changes. Report every changed file and section, and git status --short.
```

---

## S1 — Demo kit for the startup

**Acceptance criteria**
1. `docs/demo/REQUIREMENTS_TEMPLATE.md`: a one-page, non-technical version of `docs/REQUIREMENTS_AUTHORING_CONVENTION.md`. It explains `## <ID>: <Title>`, `Status`, `Priority`, `Role`, Description, Expected result and Negative cases, with one filled example. It asks for **the exact on-screen text** of every message, heading and button, because generated checks quote it.
2. `docs/demo/SITE_CHECKLIST.md`: questions for the startup, each saying why it matters:
   - The URL. It must be HTTPS on the default port; plain HTTP works only on `localhost` (D18).
   - Is it a test or staging environment? The platform refuses production by design (D19).
   - How does login work: a username/password form, or SSO, MFA, CAPTCHA or Basic auth? Only the form works (D1, D15).
   - Test accounts and roles, given as dedicated test accounts, never personal ones.
   - Other hosts the pages load scripts or call APIs from (D17).
   - iframes, pop-ups, file uploads, hover menus or drag and drop in the workflows to be demoed (D8, D10, D11, D22).
   - May test data be created, and is anything irreversible (payments, emails)?
3. `docs/demo/DEMO_RUNBOOK.md`: an outline of the demo commands from project config to `run`, with:
   - the Windows note: use `npm.cmd run qa -- …` or `node dist/cli/index.js …` in PowerShell (audit D, part 3);
   - the MCP browser install step;
   - where credentials go;
   - "run locally, never push the client folder".

   It is completed after S8 and S9.

**Out of scope:** code changes; a project-creation command (there is none; the config is written by hand, as for The Internet).

**User step after S1:** read the three files, then send the template and the checklist to the startup.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md (§2 and Task S1),
docs/REQUIREMENTS_AUTHORING_CONVENTION.md, project-data/release-demo/docs/requirements.md (a real example that the parser
accepts), docs/audit/D-generality.md (the assumptions cited in S1) and README.md (the commands).

Task S1. Write exactly the three documents in acceptance criteria 1–3, under docs/demo/. The template and the checklist are
read by a startup that has never seen this project: plain language, no internal terms such as DEC numbers, audit IDs or
file paths, and at most about one page each. The template's example must be accepted by the parser: verify this by
importing it in a temporary copy of a project (do not change any tracked project). The runbook is an outline for the user;
it may cite commands and paths. No code changes. Report the three files, the parser check you ran with its raw output,
and git status --short.
```

---

## S2 — Credential redaction for private accounts

**Acceptance criteria**
1. **One shared helper** returns every form of each credential value, longest first:
   - raw;
   - the JSON/YAML double-quoted body (`JSON.stringify(v).slice(1, -1)`);
   - with `'` escaped as `\'` (Playwright's code echo);
   - `encodeURIComponent(v)`;
   - the form-encoded form.

   `ToolGateway.scrub()` (`src/mcp/tool-gateway.ts:122-125`) and `validate`'s `redact` (`src/cli/validate-command.ts:107`) both use it. Today `validate` also matches only the raw value, which is the same defect as A1 for validation reasons.
2. **Unit test (gateway):** a fake MCP client returns a tool result containing a value with `'`, `\`, `"`, `: `, `#` and a space, in each form (code echo, quoted snapshot value, URL query). The scrubbed text contains none of the forms.
3. **Unit test (validate):** a failure reason containing an escaped form of a credential is stored and printed without it.
4. **A9:** the MCP server's output folder is created with `mkdtempSync(join(tmpdir(), …))`, not inside `observations/<id>/`, and removed in `finally`. A `SIGINT`/`SIGTERM` handler registered for the exploration also removes it, and the handler is removed afterwards. Test: the folder path is outside the project workspace.
5. Existing gateway, explore and validate tests pass without edits.

**Out of scope:** A5 (iframes), A8 (placeholders only on the login page), A3 (provider endpoint), A12, A13 (code rule). For the demo, the startup's variables use their own prefix by convention.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md (Scope discipline), docs/PHASE_7_5_PLAN.md (§2 and
Task S2), docs/audit/A-security.md findings 1 and 9, and the code this task changes: src/mcp/tool-gateway.ts (constructor, scrub,
call), src/cli/validate-command.ts (redact), src/cli/explore-command.ts (mcpOutputDir and finally), src/mcp/playwright-mcp.ts
(--output-dir, cwd). Briefly list what you will reuse before you start.

Task S2. Implement exactly acceptance criteria 1–5. Follow AGENTS.md "Scope discipline": one helper with production callers in
both places, no other refactoring. Size budget ~120 source lines. Verify: typecheck, build, npm run test:unit. Report the criterion
table (criterion → file:line → test name), raw Vitest summary lines and git status --short.
```

---

## S3 — Generated tests stay on allowed hosts (A2)

**Acceptance criteria**
1. In `renderScenario` (`src/planning/generator.ts:91-94`), every `goto` value is resolved with `new URL(value, baseUrl).href`, and the result goes through `urlError`, as the `url` assertion already does. `//evil.example/x` and `/\evil.example/x` are rejected with a reason.
2. The rendered code for an allowed value is unchanged (`await page.goto('<value as given>')`).
3. **Unit tests:** `//host`, `/\host`, an absolute allowed URL, a path, and a path with a query string and a hash.
4. **Re-render check:** every scenario with a candidate file in `project-data/saucedemo` and `project-data/release-demo` still renders byte-identical to its candidate file (a test or a recorded command).

**Out of scope:** URL matching rules for assertions (D5, D6, D20); A7 (paths read from plan files, Part B).

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md Task S3,
docs/audit/A-security.md finding 2, and src/planning/generator.ts (renderScenario, urlError, forbidden patterns).
Task S3. Implement exactly acceptance criteria 1–4. Size budget ~15 source lines plus tests. Verify: typecheck, build,
npm run test:unit. Report the criterion table, raw Vitest lines and git status --short.
```

---

## S4 — CI uploads no typed values (A4)

**Acceptance criteria**
1. Both upload steps in `.github/workflows/ci.yml` upload only `**/results.json` and `**/logs/**` from the project's `artifacts/`, not `html-report/` or `test-output/`.
2. The two "Trace gate" comments say that HTML reports of **every** run (not only failed ones) contain typed values, and that the HTML report and traces are therefore kept local.
3. DEC-042 §3.2's wording is corrected with a one-line note pointing to DEC-044 (allowed by this task).

**Out of scope:** A11 (token permissions, Part B); local report redaction.

**User check:** after pushing, the artifacts of the next CI run contain only `results.json` and logs.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md Task S4,
docs/audit/A-security.md finding 4, .github/workflows/ci.yml and docs/DECISIONS.md DEC-042 §3.2.

Task S4. Implement exactly acceptance criteria 1–3. Change only the two upload steps and the two trace-gate comments in
ci.yml, and add the one-line note to DEC-042. Do not change triggers, jobs, secrets or test steps. You cannot run CI
locally: show the final upload steps in your report and say that the result is checked on the next CI run. Report the
diff and git status --short.
Also (allowed edits, after the criteria are met): in docs/IMPLEMENTATION_PLAN.md §11a, record S3 done (commit cbfddca)
and S4 done, set "Next: S5", and add "Known limitations (S3): generated tests have no runtime domain guard; a click on an
observed link can still lead to another host, where later steps run; fix in Part B with the browser-boundary track."
Set docs/PHASE_7_5_PLAN.md line 3 to "**Status:** In progress (S0–S4 done, <date>)."
```

---

## S5 — Text checks and negative cases for real sites (D recommendations 1 and 3)

**Acceptance criteria**
1. **Partial text matching:** a `text` assertion renders as `await expect(page.getByText('<value>')).toBeVisible();`. That is Playwright's substring match, which ignores case and collapses whitespace. A value shorter than 4 characters keeps `{ exact: true }`, so `"1"` doesn't match `"10"`.
2. When several elements contain the text, the test fails with Playwright's strict-mode error. That is intended: no `.first()` or `nth()` is added.
3. **Negative cases without login:** the planner's role rule (`src/planning/planner.ts:168-171`) applies only to a scenario that quotes the requirement's **expected result**. A scenario that quotes only negative cases may skip the credential fill. The planner instruction at `planner.ts:108` says the same.
4. **Unit tests:**
   - the new rendering, and the short-value rule;
   - a role requirement's negative-case scenario without a credential fill is kept;
   - an expected-result scenario without one is still rejected.

   The existing generator test that expects `exact: true` for text is updated to the new specification. This is a changed requirement, not a weakened test.
5. Approved tests are not changed. No candidate is currently `validated` and unapproved, so nothing waits for regeneration (checked 2026-11-29).
6. **The right account:** for a requirement with a role, at least one credential fill uses that role's placeholder (`{{credential:<role>.<key>}}` where <role> equals the requirement's Role value); a scenario that signs in only with another role's placeholder is rejected with a reason. Unit test: a two-role project where an admin requirement's scenario fills only customer placeholders is rejected.

**Out of scope:** new actions, roles or locator types; URL matching; the domain policy (D17); iframes.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md Task S5,
docs/audit/D-generality.md (assumptions 1 and 4, recommendations 1 and 3), src/planning/generator.ts (text assertion) and
src/planning/planner.ts (INSTRUCTIONS, checkScenario). Task S5. Implement exactly acceptance criteria 1–6. Size budget ~50 source
lines plus tests. Verify: typecheck, build, npm run test:unit. Report the criterion table, raw Vitest lines and git status --short.
Also (allowed edits, after the criteria are met): in docs/IMPLEMENTATION_PLAN.md §11a, record this task as done and set
"Next" to the following task; add any LATER limitation you found as one line under "Known limitations (S<n>)". Update
docs/PHASE_7_5_PLAN.md line 3 to list the tasks done.
```

---

## S5b — Case-sensitive text checks (follow-up to S5)

S5 renders text checks as Playwright's substring match, which ignores case, so "Saved" also matches "Not saved" and "Error" matches "No error": a false pass.

**Acceptance criteria**
1. A text check whose value has 4 or more characters (S5's length rule) renders as `await expect(page.getByText(new RegExp('<pattern>'))).toBeVisible();`, where `<pattern>` is the trimmed value split on whitespace, each part regex-escaped, joined with `\s+` (case-sensitive, tolerant of extra spaces and line breaks). The pattern string goes through the existing `str()`. Values under 4 characters keep the exact match unchanged.
2. **Unit tests:** (a) the rendered line for a value containing `. $ ( ) [ ] + ? * ^ { } |` and `\`; (b) in Node, the rendered pattern matches the value, the value with extra spaces and line breaks, and the value followed by " ×"; it does not match the value in different case, "Not saved" for "Saved", or "No error" for "Error". The existing S5 tests are updated to this specification.
3. No rendered code contains a FORBIDDEN pattern for these values (test with a value containing "$(").
4. No file under `project-data/` changes (`git diff --quiet -- project-data`). Existing candidate files with text checks already differ from the renderer since S5; that is expected, because approved, rejected and retired scenarios are never re-rendered. They are not regenerated or edited.
5. Allowed doc edits: this task and its §3 row; in `IMPLEMENTATION_PLAN.md` §11a, S5b recorded as done, the first "Known limitations (S5)" line replaced, and the status line updated.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md (Tasks S5 and S5b),
docs/audit/D-generality.md (recommendation 1), src/planning/generator.ts (text assertion, str, normalise, FORBIDDEN) and
tests/unit/planning/generate-command.test.ts. Task S5b. Implement exactly acceptance criteria 1–5. Size budget ~15 source
lines plus tests. Verify: typecheck, build, npm run test:unit. Report the criterion table, raw Vitest lines and git status --short.
```

---

## S6 — Honest failures in import and plan (B1, B12)

**Acceptance criteria**
1. When `requirements import` fails after ingesting (for example, a duplicate requirement ID), `documents/documents.json` is byte-identical to before the command. The content-addressed snapshot file may stay. (`src/cli/requirements-command.ts:56-70`)
2. The failure message still says that the registry was not changed, and now that is true of both registries.
3. `plan` exits 1, with "no scenario was kept", when the saved set has no scenarios (`src/cli/plan-command.ts:105`).
4. **Unit tests:** a failed import with a duplicate ID leaves the document registry unchanged, and a successful import afterwards works; `plan` with all scenarios rejected (fake adapter) exits 1.

**Out of scope:** the same issue in `requirements propose` (audit B, finding 1, "same root cause"). It only matters at `release create`, so it is fixed with the release workflow in Part B.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md Task S6,
docs/audit/B-correctness.md findings 1 and 12, src/cli/requirements-command.ts (importDocument), src/documents/service.ts
(ingestDocument and the document registry), src/documents/atomic-fs.ts, src/cli/plan-command.ts and
tests/unit/planning/plan-command.test.ts (how a fake adapter is injected). Briefly list what you will reuse before you start.

Task S6. Implement exactly acceptance criteria 1–4. Restore the document registry with the existing atomic write helper;
create no second registry writer. Size budget ~40 source lines plus tests. Verify: typecheck, build, npm run test:unit.
Report the criterion table (criterion → file:line → test name), raw Vitest lines and git status --short.
Also (allowed edits, after the criteria are met): in docs/IMPLEMENTATION_PLAN.md §11a, record this task as done and set
"Next" to the following task; add any LATER limitation you found as one line under "Known limitations (S<n>)". Update
docs/PHASE_7_5_PLAN.md line 3 to list the tasks done.

Also record under "Known limitations (S5b)" in docs/IMPLEMENTATION_PLAN.md §11a: (1) a text value containing "$(",
".locator(" or "css=" is skipped by generate, because the expected-result comment repeats it (since Q4; fails safe);
(2) a text value containing an absolute URL on an allowed host is skipped, because the URL scan reads the escaped
pattern ("www\.host") as host "www" (since S5b; fails safe). Fix both in Part B by scanning the unescaped values.
Do not exclude comments from the forbidden scan: the comment line is what lets the credential-literal check see a
quoted value.
```

---

## S7 — Target down during validation means blocked (B8)

**Acceptance criteria**
1. After each of the three executions, `validate` calls the existing `checkTargetReachable(config.baseUrl)`. When it reports unreachable, that execution is recorded as `infrastructure_error` with the reachability message.
2. With such an execution, `decideVerdict` gives `blocked` with that reason (the existing rule for untrustworthy executions).
3. **Unit test:** a fake runner and reachability (pass, then unreachable) give `blocked`, not `needs-revision (unstable)`.
4. Existing validation tests pass without edits.

**Out of scope:** the same check for `run --release` (Part B, release workflow).

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_7_5_PLAN.md Task S7,
docs/audit/B-correctness.md finding 8, src/cli/validate-command.ts (the execution loop),
src/planning/validator.ts (decideVerdict), src/test-execution/reachability.ts and the existing validate tests. Briefly list what you will
reuse before you start.

Task S7. Implement exactly acceptance criteria 1–4. Reuse checkTargetReachable; do not change its timeout or the
pre-flight check. Size budget ~30 source lines plus tests. Verify: typecheck, build, npm run test:unit. Report the
criterion table, raw Vitest lines and git status --short.
Also (allowed edits, after the criteria are met): in docs/IMPLEMENTATION_PLAN.md §11a, record this task as done and set
"Next" to the following task; add any LATER limitation you found as one line under "Known limitations (S<n>)". Update
docs/PHASE_7_5_PLAN.md line 3 to list the tasks done.
```

---

## S8 — Rehearsal 1: The Internet, live (user run)

The full pipeline on `project-data/the-internet`, with live OpenAI, after S2–S7. The site shows its demo username and password on its `/login` page; put them in the root `.env` as `THE_INTERNET_USERNAME` and `THE_INTERNET_PASSWORD` (exploration reads only `.env`).

Steps:
1. `explore --requirement INT-001,INT-002,INT-003`
2. `plan`
3. `generate`
4. `validate`
5. Read each validated candidate.
6. `approve`
7. `run`

**Record in `docs/demo/REHEARSAL_NOTES.md`:**
- the result of each case and the reason for every failure;
- elapsed time per step;
- tokens used;
- every point where you had to guess what to do.

**Done when:** the notes exist. Expected, if S5 works: all 5 cases of INT-001–003 are plannable. Any failure is either explained or turned into one BLOCKING fix task.

## S9 — Rehearsal 2: free-form document (user run)

Write a page of plain prose describing a workflow on The Internet (for example its form authentication and a second feature), the way a startup might write it. Include exact messages for some steps and leave them out for others. Then run:
1. `requirements propose`
2. `requirements review` (accept or reject)
3. `plan`, `generate` and `validate` for the accepted requirements.

**Record:**
- how many proposals came back resolved and how many unresolved;
- what you had to correct;
- whether the result was usable.

This tells you whether to insist that the startup uses the template.

## S10 — The demo (user run, when the inputs arrive)

- Create `project-data/<startup-id>/` by hand, as for The Internet:
  - set `environment` to `staging` or `demo`, and only if it is truly not production;
  - list every host from the checklist in `allowedDomains`;
  - name credential variables with the project's own prefix.
- **Keep it out of Git:** add `project-data/<startup-id>/` to `.git/info/exclude` (local only) before the first command. The repository is public.
- Run the pipeline locally, following the runbook.
- **Never** add the project to CI.
- Delete `artifacts/` and `observations/` after the demo if the startup asks.

---

## 4. Known risks for the demo

- **Late inputs:** if the app or document arrives at the last minute, the demo relies on S8 and S9 having worked. Keep The Internet run as a fallback demo.
- **Unsupported site features:** the checklist answers show these early. Anything unsupported is shown honestly as a limitation, not worked around by hand-editing tests (candidates are never edited by hand).
- **A free-form document without exact messages** produces unresolved requirements that can't be planned. The template prevents this.
- **The app being slow or down** gives `blocked` after S7, which is the honest result.

## 5. Verification for every code task

`npm run typecheck`, `npm run build`, `npm run test:unit` on Windows, plus the task's own tests. After S7, run `npm test` once on Windows (it includes the real-MCP integration tests, which CI never runs).

## 6. Part B (after the demo, before Phase 8)

Planned in its own document once Part A is done. Grouped by workflow, not by audit:

**Gate (Phase 8 depends on these):**
1. **Safety net:** an automated Release Demo V1→V2 pipeline test with a fake AI adapter, plus a test for each remaining BLOCKING finding that fails before its fix.
2. **Release workflow, as one unit:**
   - B2, B3, B5, B6, B7, B9, B10, B11, B13, B14, B16;
   - the `requirements propose` part of B1;
   - B4, A7 and A15 (approve and plan files).
3. **Services:** workflows moved out of the CLI handlers, and one module owning plan files (C, maintainability items 1 and 2).
4. **Provider choice from config, with no global adapter registry** (C, maintainability item 10). A3 is redesigned for several providers: HTTPS only, never the inherited `OPENAI_BASE_URL`, and the endpoint shown in `ai-check`.
5. **Independence from where the project lives:**
   - C, maintainability item 5 (the folder-name rule);
   - A16 (`.env`, `config/` and `playwright.config.ts` resolved from the current directory);
   - an acceptance test with a project folder outside the repository.
6. **Dead code:** C groups D2, D4, D5 and D6, then D1 (allowed by DEC-044), and moving `createFakeAdapter` into the tests.
7. **Documentation reconciliation:** `ARCHITECTURE.md` and `PROJECT_SPEC.md` describe what is implemented, what is deferred and what is planned.
8. **Remaining security items:** A6, A10, A11, A12, A13 (code rule), A14, A17.

**Separate tracks (not Phase 8 prerequisites):**
- the Anthropic adapter, then trimming D3;
- the cross-domain and iframe policy (A5 with D recommendation 2);
- the other website-support items from audit D.
