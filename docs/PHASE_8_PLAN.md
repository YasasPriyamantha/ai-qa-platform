# Phase 8 Plan: Stabilise and complete the platform (with Phase 7.5's remaining work)

**Status:** Done (T0 done, commit `17f1c37`, 2026-12-11; T1 done, 2026-12-11; T2 done, 2026-12-11; T3 done, 2026-12-11; T4 done, 2026-12-11; T5 done, 2026-12-11; T6 done, 2026-12-11; T7a done, 2026-12-13; T7b done, 2026-12-13; T8a done, 2026-12-13; T8b done, 2026-12-13; T9a done, 2026-12-13; T9b done, 2026-12-13; T9c done, 2026-12-13; T9d done, 2026-12-13; T10a done, 2026-12-14; T10b done, 2026-12-14; T10c done, 2026-12-14; T11a done, 2026-12-14; T11b done, 2026-12-14; T11c done, 2026-12-14; T11d done, 2026-12-14; T12 done, 2026-12-15; T13 done, 2026-12-15; T14 done, 2026-12-18; T15 done, 2026-12-18; T16 done, 2026-12-18; T17 done, 2026-12-18; T18 done, 2026-12-19).
**Replaces:** Phase 7.5 Part B (never written) and the old Phase 8 task list in `docs/IMPLEMENTATION_PLAN.md`.
**Rules:** `AGENTS.md` → *Scope discipline* and `docs/REVIEW_RULES.md` apply to every task: one task at a time, at most one correction round, and every prompt starts by reading the repository.
**Baseline:** commit `b2ab521` (Phase 7.5 task S7).

## 1. What this phase is and why

Phase 7.5 Part A fixed the most urgent problems (tasks S0–S7). The client demo it was preparing for was cancelled. The client now gives about a month and wants the platform to work well on their kind of app.

An inventory on 2026-12-11 found:
- **About 60 audit items still open.** Most of them are in the release workflow, approve and plan files, exploration safety, provider setup, where projects can live, and dead code.
- **Phase 8's planned work doesn't exist yet.** There are no release triggers, CI runs aren't linked to release records, there's no service layer and no UI.
- **No automated test runs the whole pipeline**, so a change can break the chain without any test failing.
- **The documentation describes several things that aren't true any more:** SQLite, three AI providers, the folder names, and the demo.

The remaining Phase 7.5 work and Phase 8's non-UI work touch the same files, so they become one phase. The UI is built last, after the client's features, so its screens are built once, on the finished workflows.

**The order of the work:**
1. **Phase 8 (this plan):** a real-world check, a safety net, the fixes, the release triggers, the cleanup and the docs.
2. **Phase 9:** the client's features: importing their document format, and multi-role journeys (see `claude/multi-role-journeys-assessment.md` in the project).
3. **Phase 10:** the local UI, built on the finished workflows.

**Phase 8 is done when:**
1. A real run on a public website (The Internet) has worked end to end, and its notes are recorded.
2. One automated test runs the whole pipeline (import → plan with a fake AI → generate → validate → approve → release → run → report) on the Release Demo, V1 then V2, and catches a planted regression. CI runs it.
3. Every BLOCKING audit finding is fixed with a test, and every other audit item is fixed, explicitly accepted, or moved to Phase 9 or 10 with a reason.
4. A release can be run from CI with one click (a release ID as input), and the release record shows which CI run produced it.
5. The docs describe what the code actually does.

## 2. Tasks

Prompts are written in full for T0–T3. Later prompts are written when we reach them, because T2's real results may change them.

| # | Task | What you get | Who | Size |
|---|---|---|---|---|
| **T0** | Re-baseline the docs | Phase 7.5 closed, DEC-045 recorded, this plan in the repo | coding agent | docs only |
| **T1** | Full test run on Windows | Proof that every test passes, including the real-browser ones | you | 10 min |
| **T2** | Real rehearsal on The Internet | The whole pipeline run for real, plus notes on what happened | you (with me) | 1–2 h |
| **T3** | Automated whole-pipeline test | The safety net (exit criterion 2) | coding agent | ~300 test lines |
| T4 | CI runs the integration tests | Real-browser tests and the pipeline test run on every push | coding agent | small |
| T5 | Release gate correctness | B2, B3, B9, B14 (a report can't pass while tests are missing or reviews are pending) | coding agent | medium |
| T6 | Release run recording | B5, B6, B7, B8 (for `run --release`), B10 | coding agent | medium |
| T7 | Small release and proposal fixes | B1 (the `propose` part), B11, B13, B15, B16 | coding agent | small |
| T8 | One owner for plan files, plus approve fixes | C maintainability item 1, A7, A14, A15, B4 | coding agent | medium |
| T9 | CI and process hygiene | A11, A6, A16, A12, A17, and the S2 "cannot start" redaction | coding agent | small–medium |
| T10 | AI provider set from config | No global adapter registry (C item 10), A3, `ai-check` uses the shared setup (C item 3) | coding agent | medium |
| T11 | Projects can live anywhere | A10, A13, C item 5 (folder-name rule), test files in an outside folder can find Playwright, plus an acceptance test | coding agent | medium |
| T12 | Browser boundary: design | One decision covering A5, A8, D recommendation 2, the S3 runtime domain guard, and the S2/S5b scan limits | me, then you approve | decision |
| T13 | Browser boundary: build | The design from T12 | coding agent | medium |
| T14 | Dead code, part 1 | C groups D2, D4, D5 and D6, and moving `createFakeAdapter` into the tests | coding agent | medium (deletions) |
| T15 | Dead code, part 2 | C group D1 (the usage ledger, allowed by DEC-044) | coding agent | small (deletions) |
| T16 | Release triggers in CI | A manual "run release" button with a release ID, `release report` as the gate, and the CI run URL saved in the release record | coding agent | medium |
| T17 | Docs match the code | ARCHITECTURE, PROJECT_SPEC, README (all commands, plus the Windows `npm.cmd` form) and the credentials doc | coding agent | docs only |
| T18 | Phase 8 close review | Re-check all four audits, a full run on Windows and in CI, then a decision on what Phase 9 needs | me, then you | review |

**Not in Phase 8, on purpose:**
- **C group D3 (multi-provider helpers):** they stay until the Anthropic adapter exists (DEC-044).
- **C group K (functions kept for the UI):** decided in Phase 10.
- **Moving workflows out of the CLI into services:** done at the start of Phase 10, because only the UI needs it.
- **Audit D's other website-support items** (more roles in locators, hover, iframes, saved sessions, more browsers): added only when a real client page needs them.

**Rough timing:**
- T0–T2: a day or two.
- T3–T11: about a week and a half.
- T12–T18: about a week.

Each task is reviewed before the next one starts, as in Phase 7.5.

---

## T0 — Re-baseline the docs

**Goal:** the repository says what was really decided on 2026-12-11, and the two S7 findings are recorded. These are the findings from my "Step 1" instructions, which were never run.

**Acceptance criteria**
1. `docs/DECISIONS.md` gets **DEC-045** with the text below, in DEC-044's layout. DEC-044 gets a one-line note: "Superseded in part by DEC-045 (demo cancelled; Part B merged into Phase 8)."
2. `docs/IMPLEMENTATION_PLAN.md`:
   - **§11a:** status set to "Phase 7.5 closed after S7 (2026-12-11); S8 moved to Phase 8 as T2; S9 and S10 dropped (DEC-045)".
   - **Under "Known limitations (S7)", add:** "The reachability check reuses an open keep-alive connection, so a partial outage (new connections refused, existing ones served) is not detected; fix in Phase 8."
   - **Also under §11a, add:** "Found while verifying S7: a project folder outside the repository cannot run tests, because its test files cannot resolve @playwright/test; covered by Phase 8 task T11."
   - **The Phase 8 section:** replaced with a short summary and a pointer to `docs/PHASE_8_PLAN.md`. Phases 9 (client features) and 10 (UI) are listed in one line each.
   - **§14 "Immediate next actions":** T0 → T1 → T2 → T3.
3. `docs/PHASE_7_5_PLAN.md` line 3 says "**Status:** Closed after S7 (2026-12-11). S8 continues as Phase 8 task T2; S9 and S10 dropped (DEC-045)." Nothing else in that file changes.
4. `docs/PHASE_8_PLAN.md` is added with the content of this plan, unchanged.
5. `AGENTS.md`:
   - "Required reading" item 2 points to `docs/PHASE_8_PLAN.md` (current phase);
   - "Phase boundaries" marks Phase 7.5 closed and adds "Phase 8 (current)", plus one line each for Phases 9 and 10.

   README.md's status line and document list are updated the same way.

**Draft DEC-045 (edit before committing if you like):**
> **DEC-045 — Phase 7.5 closed; Part B merged into Phase 8; UI last.** Status: Accepted, 2026-12-11. Context: the client demo that shaped Phase 7.5 Part A was cancelled; the client allows about a month and wants the platform to handle their document format and multi-role workflows. Decision: (1) Phase 7.5 closes after S7; rehearsal S8 continues as Phase 8 task T2; S9 and S10 are dropped; `docs/demo/` stays as reference. (2) Phase 7.5 Part B and Phase 8's non-UI work form one Phase 8 (`docs/PHASE_8_PLAN.md`). (3) The order is Phase 8 → Phase 9 (client document-format import and multi-role journeys) → Phase 10 (local UI and the application-service layer it needs). (4) The Anthropic adapter (DEC-044 item 4) moves after Phase 9. (5) DEC-044's rules that client project data is never committed, and that JSON files are the storage, still hold. Consequences: the UI is built once, on the finished workflows; the C-audit "keep for the UI" items (group K) are decided in Phase 10.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md (Scope discipline and which documents you
may edit), docs/DECISIONS.md (DEC-044 and its layout), docs/IMPLEMENTATION_PLAN.md (§11a, the Phase 8 section, §14),
docs/PHASE_7_5_PLAN.md (line 3), README.md (status line and document list), and the new plan file I give you
(docs/PHASE_8_PLAN.md, which I have placed in the repository). This task explicitly allows editing exactly
docs/DECISIONS.md, docs/IMPLEMENTATION_PLAN.md, docs/PHASE_7_5_PLAN.md, AGENTS.md and README.md, and adding
docs/PHASE_8_PLAN.md.

Task T0 (Phase 8). Implement exactly acceptance criteria 1–5 of T0 in docs/PHASE_8_PLAN.md. Use the DEC-045 draft there
without changing its meaning. No code changes. Report each edit with file and line, and git status --short.
```

**How to run T0:**
1. Save the plan file as `D:\ai-qa-platform\docs\PHASE_8_PLAN.md`.
2. Run the prompt.
3. Commit and push:
   ```powershell
   git add docs AGENTS.md README.md
   git commit -m "Phase 8: re-baseline (DEC-045)"
   git push
   ```

---

## T1 — Full test run on Windows (you, about 10 minutes)

**Why:** the "integration" tests use a real browser and the real exploration server, and CI doesn't run them. They're the only proof that S2's password hiding works with the real server.

```powershell
npm.cmd run build
node node_modules/@playwright/mcp/cli.js install-browser --no-remove chromium
npm.cmd test
```

**Expected:** at the end, `Test Files … passed` and `Tests … passed | 1 skipped`. An `EPERM` or "Timeout terminating forks worker" line is a known Windows quirk and is fine.

**Send me:** the last 5 lines. If anything says `failed`, send the full output and stop there.

---

## T2 — Real rehearsal on The Internet (you, with me)

**Why:** this is the old S8. It's the first full run with real AI on a real website since Phase 7.5 changed the generator. It shows where we really are.

**T2a — Setup (10 minutes)**
1. Open https://the-internet.herokuapp.com/login. The page shows the test username and password.
2. Run `notepad .env` and make sure these lines exist:
   ```
   AI_ENABLED=true
   OPENAI_API_KEY=<your key>
   THE_INTERNET_USERNAME=<username from the page>
   THE_INTERNET_PASSWORD="<password from the page>"
   ```
3. Check the AI connection (one tiny OpenAI call): `npm.cmd run qa -- ai-check --live`. Expected: success, with no "missing" or "refused".
4. Set a shortcut, and check the requirements:
   ```powershell
   $C = "project-data/the-internet/project.config.json"
   npm.cmd run qa -- requirements list --config $C
   ```
   Expected: INT-001, INT-002 and INT-003, each `active`.

**Send me:** the output of steps 3 and 4.

**T2b — The pipeline, one command at a time.** Send me each command's full output before running the next.
1. **Explore** (uses OpenAI, a few minutes):
   ```powershell
   npm.cmd run qa -- explore --config $C --requirement "INT-001,INT-002,INT-003"
   ```
   Write down the `exp-…` ID from the `Record:` line.
2. **Plan** (uses OpenAI):
   ```powershell
   npm.cmd run qa -- plan --config $C --requirements "INT-001,INT-002,INT-003" --observations exp-…
   ```
   Write down the `plan-…` ID from the `Plan:` line, without `.json`.
3. **Generate:**
   ```powershell
   npm.cmd run qa -- generate --config $C --plan plan-…
   ```
4. **Validate** (runs each test 3 times):
   ```powershell
   npm.cmd run qa -- validate --config $C --plan plan-…
   ```
   **Stop here.** We review the results together before anything is approved.

**T2c — Approve, run, record.** I'll give you the exact commands after the review. Then I'll draft `docs/demo/REHEARSAL_NOTES.md` from your outputs, for you to commit.

**Done when:** the notes are committed. Any BLOCKING problem found becomes its own task, inserted before T3.

**If something goes wrong:** don't fix it and don't edit any test file. Send me the full output.

---

## T3 — Automated whole-pipeline test (the safety net)

**Why:** audit B found that the tests passed while every bug it found was present, because no test runs the whole chain. From now on, every change must keep this test green.

**Acceptance criteria**
1. **V1, one test file** (`tests/integration/pipeline/release-demo-pipeline.test.ts`), working only in a temporary copy of `project-data/release-demo` (V1 document, no candidates):
   - `requirements import`;
   - `plan` with a fake AI adapter that returns a fixed scenario set stored as a test fixture (the technique used in `tests/unit/planning/plan-command.test.ts`);
   - `generate`;
   - `validate`: 3 real executions against demo V1, started by the test;
   - `approve`;
   - `release create v1`, then `run --release v1`;
   - `release report v1` gives PASS.
2. **V2:**
   - import the V2 document;
   - `release create v2` flags DEMO-003 retired, DEMO-004 changed and DEMO-005 new;
   - the reviews are done as in `docs/audit/B-correctness.md`;
   - `run --release v2` against a temporary V2 copy with a planted regression, then `release report v2` gives FAIL and names the regression;
   - against the real V2, the report gives PASS.
3. **No live AI, and no network beyond `localhost`.** Like the other integration tests, it needs the Playwright browser installed. If the browser is missing, it fails with a message that says so, not a confusing error.
4. **Nothing in the repository changes:** only temporary copies are used, and every server the test starts is stopped at the end.
5. **It runs in under about 3 minutes** on your Windows machine.
6. **Allowed doc edits:** record T3 as done in `docs/IMPLEMENTATION_PLAN.md`, and update the status line of `docs/PHASE_8_PLAN.md`.

**Out of scope:** fixing any bug the test reveals. A known bug (for example B2) is shown with `it.fails` plus a comment naming the finding, and fixed in its own task.

**Prompt**
```text
First, read and understand the repository before changing anything: AGENTS.md, docs/PHASE_8_PLAN.md (Task T3),
docs/audit/B-correctness.md (the "How this was tested" section and "Flows exercised that worked correctly"),
tests/integration/ (how the existing integration tests start servers and link node_modules into temporary projects, for
example tests/integration/cli/validate.test.ts), tests/unit/planning/
plan-command.test.ts (how a fake AI adapter is injected), src/cli/ (the commands this test drives), demo-apps/release-demo/
and project-data/release-demo/. Briefly list what you will reuse before you start.

Task T3. Implement exactly acceptance criteria 1–6. Test code only: no change under src/. If a step fails because of a
known audit finding, mark only that assertion with it.fails and a comment naming the finding, and report it. Verify:
typecheck, build, npm run test:unit, and the new test on its own (raw output). Report the criterion table, raw output
and git status --short.
```

---

## T4–T18 — Scope for later tasks

Each of these gets full criteria and a prompt when we reach it. The audit IDs refer to `docs/audit/`.

- **T4 CI runs the integration tests.** A CI job installs the exploration browser and runs `tests/integration` one file at a time, including T3's test. The unit job stays as it is.
- **T5 Release gate.**
  - B2: a "not run" test makes the report FAIL, and `--keep` refuses a missing file.
  - B3: `release create` refuses while the previous release has pending reviews.
  - B9: refuse when a previous requirement is missing from the registry.
  - B14: refuse, or say so, when the previous record is missing.

  T3's `it.fails` markers for these turn into normal assertions.
- **T6 Release run recording.**
  - B5: refuse `run --release` when role credentials are missing.
  - B6: refuse a run for a release that already has a newer one.
  - B7: write a placeholder record before Playwright starts.
  - B8: check reachability after `run --release`.
  - B10: an "output incomplete" run is recorded as partial.
- **T7 Small fixes.** Split in two: T7a (done, 2026-12-13) and T7b (done, 2026-12-13). B1 (the `propose` part), B11 and B15 move to T7b.
  - B1: `requirements propose` must not advance the document version. Moved to Phase 9 item 1 (see IMPLEMENTATION_PLAN, Known limitations (T7b)).
  - B11: remove repeated IDs from the command line. (Done in T7b.)
  - B13: don't flag tests already planned at the new version. (Done in T7a.)
  - B15: `requirements review --reviewer`. (Done in T7b.)
  - B16: label skipped tests correctly. (Done in T7a.)
  - Also, both done in T7a:
    - carry needs-tests forward, so a requirement with no approved test stays listed until it gets one (the other half of B3);
    - the create side of B14: `release create` refuses when a release named in the project's records has no record file.
- **T8 Plan files.** Split in two: T8a (done, 2026-12-13) and T8b (done, 2026-12-13). A7 (re-render), A15 and A14 move to T8b.
  - One module reads and writes plan files (C item 1). (Done in T8a.)
  - A7: derive file paths instead of trusting them (Done in T8a), and make `approve` re-render the candidate and compare it (Done in T8b.)
  - A15: read the candidate only once. (Done in T8b.)
  - A14: refuse U+2028 and U+2029 in reviewer names. (Done in T8b.)
  - B4: roll back fully when `approve` fails. (Done in T8a.)
- **T9 CI and process hygiene.** Split in four: T9a (done, 2026-12-13), T9b (done, 2026-12-13), T9c (done, 2026-12-13) and T9d (done, 2026-12-13).
  - A6: remove inherited `PLAYWRIGHT_MCP_*` variables. (Done in T9a.)
  - A12: keep `.env` values hidden inside the context object. (Done in T9a.)
  - Redact `validate`'s "cannot start" message. (Done in T9a.)
  - A16: resolve the config, `.env` and `config/` from the platform folder. (Done in T9b.)
  - A11: CI `permissions: contents: read`, and no saved token. (Done in T9c.)
  - A17: the demo app stops reading oversized requests. (Done in T9c.)
  - runner.test.ts must not write into tests/fixtures (AGENTS rule 7). (Done in T9c.)
  - Text files are stored as LF on every OS and project-data/ is kept byte for byte (.gitattributes), so a Windows checkout does not break `requirements import`, validate and approve. (Done in T9d.)
- **T10 AI provider from config.** Split in three: T10a (done, 2026-12-14), T10b (done, 2026-12-14) and T10c (done, 2026-12-14).
  - The adapter is chosen from `config/ai-providers.json` and passed in explicitly; no global registry (C item 10). (Done in T10a.)
  - A3: the key goes only to the official address or to an `https://` address in `.env` (DEC-047); `config/ai-providers.json` may not set `baseUrl`; the inherited `OPENAI_BASE_URL` is never used; `ai-check` shows the address. (Done in T10c.)
  - `ai-check` reuses the shared setup (C item 3). (Done in T10b.)
  - This prepares the Anthropic adapter (DEC-045 item 4).
- **T11 Projects can live anywhere.** Split in four: T11a (done, 2026-12-14), T11b (done, 2026-12-14), T11c (done, 2026-12-14) and T11d (done, 2026-12-14). T11 is done.
  - A10: real-path checks on every folder the platform writes to. (Done in T11c.)
  - A13: role variables must start with the project's prefix. (Done in T11d.)
  - C item 5: remove the rule that a folder name must equal its project ID. (Done in T11b.)
  - Test files in an outside folder can find `@playwright/test`. (Done in T11a.)
  - Acceptance test: a project in a folder outside the repository runs the full pipeline. (Done in T11a.)
- **T12 Browser boundary: design** (a decision document, which you approve). (Done 2026-12-15: DEC-049, approved by the user.) It covers:
  - which requests exploration may make: sub-resources versus page navigation (D recommendation 2);
  - iframe content (A5);
  - where credential placeholders may be filled (A8);
  - a runtime domain guard for generated tests (S3 limitation);
  - the remaining redaction forms (S2) and scanning unescaped values (S5b).
- **T13 Browser boundary: build.** Implements T12, with tests. (Done in T13, 2026-12-15. Tests approved before T13 keep running without the guard until re-planned; their migration is a separate task.)
- **T14 Dead code, part 1.** C groups D2, D4, D5 and D6 and the `createFakeAdapter` move, following audit C's rules for deleting tests without weakening coverage. (Done in T14, 2026-12-18.)
- **T15 Dead code, part 2.** C group D1: the usage ledger and its tests. (Done in T15, 2026-12-18.)
- **T16 Release triggers in CI.** (Done in T16, 2026-12-18.)
  - A manual workflow input `release`. CI runs `run --release <id>`, then `release report`, and the job fails when the report fails.
  - The CI run URL is stored in the release's run record.
  - The release records still live in Git. How CI results come back into the repository is decided in this task: commit from CI, or download and record by hand. (Decided 2026-12-18: download and `release import-run`, DEC-050.)
- **T17 Docs match the code.** (Done in T17, 2026-12-18.) Every line from the 2026-12-11 inventory's "documentation drift" list:
  - SQLite;
  - providers;
  - folder names;
  - the scenario lifecycle;
  - deferred features;
  - README commands, including `explore`, `plan`, `requirements` and `release`, and the Windows `npm.cmd` form;
  - the dead function in `AUTHENTICATION_AND_CREDENTIALS.md`.
- **T18 Close review.** (Done in T18, 2026-12-19.)
  - Re-check every audit finding: fixed, accepted (with a one-line reason in the plan), or moved to Phase 9/10.
  - `npm test` on Windows, and CI green.
  - Update `IMPLEMENTATION_PLAN.md`, then plan Phase 9.

## T18 close review (2026-12-19)

Every finding of the four audits (docs/audit/) was re-checked against the code on 2026-12-19. Fixed names the task. Accepted gives the reason. Phase 9 / Phase 10 means moved there. Exit criterion 3 is met: the only BLOCKING findings were A1, B1, B2 and B3. A1, B2 and B3 are fixed with tests. B1's import part is fixed with a test, and its propose part was moved to Phase 9 by the user on 2026-12-19 (an exception to the criterion, recorded here).

### Audit A (security)

| Item | Status |
|---|---|
| A1 (BLOCKING) | Fixed: S2, T13 |
| A2 | Fixed: S3; runtime guard T13 |
| A3 | Fixed: T10c (DEC-047). Accepted: the OpenAI SDK still reads other OPENAI_* settings, and a non-string baseUrl is dropped; neither changes where the key goes. |
| A4 | Fixed: S4, T16. Accepted: the local HTML report keeps typed values (DEC-042 §3.2, corrected by DEC-044). |
| A5 | Fixed: T13. Accepted: the gateway passes the ### Error section on unchanged; it is one error line and rarely names another host. |
| A6 | Fixed: T9a |
| A7 | Fixed: T8a, T8b. Accepted: approve does not rerun generate's forbidden-code and type checks; that needs a hand-edited plan and a matching hand-written candidate, and approve re-renders the candidate first. |
| A8 | Fixed: T13. Accepted gaps as in DEC-049. |
| A2, A8: tests approved before T13 | Accepted by the user on 2026-12-19: the 22 tests in the three public demo projects keep running without the guard; tests generated from now on get it. |
| A9 | Fixed: S2. Accepted: a hard kill or crash leaves the MCP output folder in the system temp folder, outside the project. |
| A10 | Fixed in part: T11c (folders are checked when the project loads). Accepted: they are not re-checked before each write, and `releases/<id>-report.md` is written in place; that needs a committed file link at that exact path, and links on folders are already refused. |
| A11 | Fixed: T9c |
| A12 | Fixed: T9a. Accepted: parseEnvFile's own result, and copies made by spreading the values, still show them. |
| A13 | Fixed: T11d (DEC-048). Accepted: some older refusal tests fail for two reasons at once; test naming only. |
| A14, A15 | Fixed: T8b |
| A16 | Fixed: T9b. Phase 10: where settings live for a packaged install. |
| A17 | Fixed: T9c |

### Audit B (correctness)

| Item | Status |
|---|---|
| B1 (BLOCKING) | Fixed: S6 (requirements import). Phase 9 (item 1), by the user's decision on 2026-12-19: the propose part, which the audit only suspected; the client document import rewrites this code. |
| B2 (BLOCKING) | Fixed: T5, T18 (an approved test missing from the latest run fails the report, also without a baseline). |
| B3 (BLOCKING) | Fixed: T5, T7a |
| B4 | Fixed: T8a. Accepted: an undo of test files that itself fails ends with a raw error; it needs a file-system refusal during the undo. |
| B5, B6, B7 | Fixed: T6 (B6 also in release import-run, T16) |
| B8 | Fixed: S7, T6, T18 (fresh connection for every reachability check). Accepted: the release record stores no reason for an infrastructure_error (run --release prints it, and so does the CI log); a target that is back up when the check runs is not detected; validate still prints "Execution n/3: failed" for such an execution. |
| B9 | Fixed: T5 |
| B10 | Fixed in part: T6 (run --release). Accepted: validate does not use output_incomplete; never reproduced, the parsed results still decide each test, and the release gate treats such a run as blocked. |
| B11, B15 | Fixed: T7b |
| B12 | Fixed: S6 |
| B13, B16 | Fixed: T7a. Accepted (B16): skipped tests don't block a release on their own; generated tests never skip, and passed → skipped already fails. |
| B14 | Fixed: T5, T7a. Accepted: a deleted release record that no other record names is not detected; records are committed, so Git shows the deletion. |

### Audit C (dead code and maintainability)

| Item | Status |
|---|---|
| Group D1 (usage ledger) | Fixed: T15 |
| Groups D2, D4, D5, D6, createFakeAdapter move | Fixed: T14 |
| Group D3 (multi-provider code) | Accepted (DEC-044 item 4, DEC-045 item 4): kept until the Anthropic adapter, after Phase 9. The same applies to the later leftovers found on 2026-12-19: the unused ProviderErrors members, the unused ContinuationStateRegistry methods and checkContinuationCompatibility, and the provider-secrets helpers with no caller. |
| Leftovers of group D1 | Accepted: ReservedUsage, ReservationReconciliation, RequestUsageMetadata.reserved, BudgetState.windowStart/windowEnd, calculateWindowEnd and the budget window setting that only fills them; removed when the budget code is next changed. The limits apply within one command. |
| Group K (functions kept for the UI) | Phase 10 (item 5) |
| Exports used only in their own file | Accepted: drop export when a file is next changed. |
| Totals, unused imports, test-deletion rules | Fixed: T14, T15, T17 |
| 1 (plan files) | Fixed: T8a |
| 2 (workflow rules in CLI handlers) | Phase 10 (item 1) |
| 3 (AI preconditions) | Fixed: T10a, T10b |
| 4 (registry changes written twice) | Phase 9 (item 1): the client document import changes importRequirements. The update and retire branches that only tests use, and the unread ParseContext fields, go with it. |
| 5 (two ways to find a project) | Fixed in part: T11b. Phase 10: pass the loaded project to the requirements code with the service layer. |
| 6 (very long functions) | Accepted: split a function when it is next changed; parseRequirementBody and importRequirements go with Phase 9 item 1. |
| 7 (no unused-export check) | Phase 10: needs a decision on a new dependency (for example knip). |
| 8 (shared code inside feature folders) | Phase 10, with the service layer (including the merge of the real-path checks). |
| 9 (compatibility aliases) | Fixed in part: T14. Phase 10, with group K. |
| 10 (global adapter registry) | Fixed: T10a |

### Audit D (generality)

| Item | Status |
|---|---|
| D1a, R3 (sign-in rule) | Fixed: S5 |
| D4a, R1 (text checks) | Fixed: S5, S5b. Accepted: a substring check also passes on longer text ("Saved" on "Saved draft"). |
| D17, R2 (requests to other hosts) | Fixed: T13 (exploration.requestHosts). Accepted: the hosts are listed by hand. |
| Windows npm run qa -- | Fixed (docs): S1, T17 |
| Part 3 prediction (The Internet) | Fixed: S5, S5b; T2 approved all five cases. |
| D1d, D15, D16, R4 (CAPTCHA, SSO/MFA, saved sessions) | Accepted already (DEC-042 §3.3; CAPTCHA in docs/demo/SITE_CHECKLIST.md §3) |
| D3a, D21 (target roles, browsers) | Accepted already (this plan, "Not in Phase 8, on purpose") |
| D4b (case-sensitive text) | Accepted already (S5b chose case-sensitive checks) |
| D8a (iframes) | Accepted already (DEC-049) |
| D18a, D19 (HTTP only on localhost, no production) | Accepted already (DEC-015) |
| D7 (single-page apps) | Works; slow content as D14a. |
| D2a, D3b (per-run users, row scoping) | Phase 9 (item 3), already |
| D13a (English document structure) | Phase 9 (item 1), already |
| D14b (exploration limits) | Phase 9, already (REHEARSAL_NOTES) |
| D1c (sign-in page on another host) | Accepted: list that host in allowedDomains and signInPages (DEC-049). |
| D1e (a real password typed into a negative case) | Accepted: the human review before approval catches it. |
| D2b (explore reads only .env) | Accepted: exploration runs locally, never in CI. |
| D3c (getByLabel, getByPlaceholder never rendered) | Accepted: accessible names already include labels and placeholders. |
| D6 (hash routes #/x) | Accepted: write /#/x in requirements. |
| D8b (summary check misses ref=f1e3) | Accepted: generate refuses any ref= before it reaches code. |
| D9 (closed shadow roots) | Accepted: Playwright cannot reach them. |
| D12 (cookie banners) | Accepted: revisit when a real page has one. |
| D1b (HTTP Basic sign-in) | Phase 9, if the client's site uses it |
| D2c (a credential inside a longer value) | Phase 9 (item 3, unique test data) |
| D2d (Role: not checked against the configured roles) | Phase 9 (item 1, check at import) |
| D5 (URL checks compare the full address) | Phase 9 (item 3) |
| D10 (pop-ups and dialogs) | Phase 9, if a client journey needs them |
| D11 (file upload) | Phase 9, if a client journey needs it |
| D13b (Unicode, locale, time zone) | Phase 9, if the client's site is localised |
| D14a (Playwright timeouts) | Phase 9, if the client's app is slow |
| D18b (HTTPS on another port) | Phase 9, if the client's staging address has a port |
| D20 (app under a sub-path) | Phase 9, if the client's app lives under one |
| D22 (hover, drag, double-click, scroll) | Phase 9, when a client journey needs one |
| D23 (hidden, disabled, value and count checks) | Phase 9 (likely needed early, for screen criteria) |

Other open notes from Phase 8: an occasional Vitest "kill EPERM" warning when workers stop on Windows is accepted (the run still exits 0). The three release import-run refusals without tests (invalid release ID, unreadable file, unreadable records) are accepted: they use the same guard pattern as the tested refusals.

## 3. Phases 9 and 10 (outline only)

- **Phase 9: client features.**
  1. Import the client's document format (screen requirements and user journeys; their `.md` files are the source). The automatic conversion was proven on all 210 criteria on 2026-12-11. Also decide how `release create` treats requirements accepted from AI proposals when their document changes (audit B1, `propose` part, moved from T7b).
  2. Independent test material: a subagent writes a small multi-role product's documents in the client's format; another subagent builds that app from the documents, with a V1, a V2 and a secret list of planted bugs.
  3. Multi-role journeys: the test-writing half first (one browser session per role, captured values, row scoping, unique test data), then per-role exploration and planning.
  4. Score the platform against the secret bug list.
  5. The Phase 9 items from the T18 close review: most apply only if the client's app needs them; check each against the client's documents at the start of Phase 9.
- **Phase 10: local UI.**
  1. Move the workflows out of the CLI into application services (C item 2).
  2. A local API.
  3. Screens for projects, documents, exploration, plan review, approvals, runs, releases and reports.
  4. Progress and cancellation.
  5. Decide the C group K items.
  6. A security review before the app is used beyond your own computer: secrets, file permissions, allowed domains, process isolation and generated-code isolation (old Phase 8 item 8).
  7. Optional extra tools (accessibility, visual, performance or security testing), added only when a real need appears (old Phase 8 item 7).
  8. The Phase 10 items from the T18 close review.
