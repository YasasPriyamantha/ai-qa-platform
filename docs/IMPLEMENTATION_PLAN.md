# Implementation Plan — AI-Powered QA Automation Platform

**Document status:** Phase 10 (handover) in progress, plan `docs/PHASE_10_PLAN.md` (DEC-052); Phase 9 (client features) closed (2026-12-27, exit criterion 6 not met), close review `docs/PHASE_9_CLOSE_REVIEW.md`; Phase 8 complete (2026-12-19); then Phase 11 (local UI)
**Planning style:** Small, verifiable increments
**Estimated focused effort:** Approximately 113–196 hours, including the separate hosted-provider/MCP feasibility spike; re-estimate after each phase
**Actual Phase 1 effort:** To be filled in by the user

---

## 1. How to use this plan

Build one phase at a time. Do not ask an AI coding assistant to implement the entire platform in one prompt. For each task:

1. Read the task and its acceptance criteria.
2. Ask the coding assistant to inspect the current repository, applicable documentation, installed versions, and existing changes before editing.
3. Ask it to implement only the current task.
4. Review the files changed and understand the main design decision.
5. Run the relevant automated checks and inspect the actual command output.
6. Review the complete diff and preserve unrelated work.
7. Commit a working checkpoint to Git after review.
8. Update this plan with the actual result, actual effort, issues, and the next task.

The AI coding assistant must not claim tests passed unless it actually ran them and saw successful results. Keep a known-working Git commit before risky changes. Never ask it to reveal hidden chain-of-thought; ask for concise assumptions, decisions, acceptance criteria, verification evidence, and limitations.

Use `reliable-ai-coding` as the coding-assistant skill. It reinforces repository inspection, bounded changes, acceptance criteria, executable verification, diff review, and honest reporting.

## 2. Phase overview

| Phase | Name | Estimated effort | Main outcome |
|---|---|---:|---|
| 0 | Define the project | 3–6 hours | Approved scope, architecture, and implementation plan |
| Pre-Phase 3 spike | Hosted provider + Playwright MCP feasibility | 2–4 hours | Evidence that a hosted provider API can use MCP tools and generate a basic Playwright test |
| 1 | Generic Playwright execution engine | 14–22 hours | Run configured tests and collect trustworthy reports without application-specific logic in the platform core |
| 2 | Project and workflow-document management | 8–14 hours | Separate projects, read Markdown/text requirements, maintain stable IDs and project settings |
| CI-1 | Approved-test CI pipeline (brought forward, DEC-039) | ~1–2 hours | Approved Playwright tests run automatically on every push; no AI involved |
| 3 | Hosted AI provider integration (MVP: OpenAI only, DEC-039) | see `docs/PHASE_3_PLAN.md` | One working provider adapter and a CLI AI check with one live smoke test |
| 4 | Playwright MCP browser exploration | 12–22 hours | Platform backend can explore an approved website through MCP |
| 5 | Requirements, planning, and generation agents | 18–30 hours | Generate traceable candidate scenarios and candidate test code |
| 6 | Validation, execution, and reports | 14–24 hours | Validate generated tests, assess repeatability, execute safely, and create evidence-based reports |
| 7 | Release comparison and regression memory | 14–24 hours | Compare releases and preserve approved tests across versions |
| 8 | Stabilise and complete the platform (Phase 7.5 Part B merged in, DEC-045) | see `docs/PHASE_8_PLAN.md` | Whole-pipeline test in CI, audit items closed, release triggers in CI; then Phase 9 (client features), Phase 10 (handover) and Phase 11 (local UI) (DEC-051) |

**Estimate note:** The combined estimate is provisional. The 2–4-hour feasibility spike is counted separately from the nine implementation phases. Provider API integration, MCP integration, and diagnosing generated-code failures can expand the schedule. Re-estimate after the feasibility spike and after each phase. The local UI is postponed until the CLI workflow is reliable.

## 3. Phase 0 — Define the project

**Goal:** Establish what is being built before generating platform code.

### Task 0.1 — Confirm the product goal

- [x] Record the goal: AI-assisted, release-aware QA automation for browser-based web applications.
- [x] Record the intended progression: personal/portfolio project, useful at work, possible future product.
- [x] Record that the system must not fabricate requirements, hide failures, or falsely claim verification.

**Done when:** The product summary and goals in `PROJECT_SPEC.md` accurately describe the intended system.

### Task 0.2 — Define the MVP scope

- [x] Focus initially on web applications, including applications with multiple roles.
- [x] Include functional, end-to-end, black-box, and regression testing purposes.
- [x] Begin with Markdown and plain-text workflow documents.
- [x] Start with a CLI prototype; add a local web UI later.
- [x] Defer native mobile, comprehensive performance/security testing, multi-user hosting, and advanced infrastructure.

**Done when:** The first version has a clear boundary and a list of features explicitly deferred.

### Task 0.3 — Choose initial technical direction

- [x] Use TypeScript for the new platform, Node.js as the runtime, and Playwright Test as the execution engine.
- [x] Keep the completed JavaScript tutorial project as a separate reference/example rather than converting it into the platform.
- [x] Use Playwright MCP for AI browser exploration and a separate Playwright Test runner for repeatable execution.
- [x] Plan for a local AI model first, behind a replaceable provider adapter; a hosted provider is optional later. (superseded by DEC-028)
- [x] Plan to use Git/files for versioned assets and SQLite for structured metadata when needed.
- [x] Select Vitest for platform unit/integration tests, separate from Playwright tests against target applications.

**Done when:** `ARCHITECTURE.md` and `DECISIONS.md` explain these choices and their rationale.

### Task 0.4 — Define agent permissions and approval gates

- [x] Allow agents to explore approved test environments, analyze requirements, plan tests, and create candidate code.
- [x] Keep generated tests in a candidate area until reviewed.
- [x] Require approval for material changes to expected behavior, test meaning, or retired coverage.
- [x] Prevent silent assertion weakening, false reporting, and unapproved production actions.

**Done when:** Agent trust rules are included in the project specification and architecture.

### Task 0.5 — Establish source-of-truth documents

- [x] Create `PROJECT_SPEC.md`.
- [x] Create `ARCHITECTURE.md`.
- [x] Create `IMPLEMENTATION_PLAN.md`.
- [x] Save the three documents under the repository's `docs/` folder (user-reported).
- [x] Add `DECISIONS.md` as the supporting architecture/implementation decision log.
- [x] Confirm the files are present in the actual repository and commit the reviewed baseline.

**Done when:** The documents are in the repository, reviewed, and committed before feature implementation proceeds.

### Task 0.6 — Set up the coding workflow

- [x] Create the new project folder `D:\ai-qa-platform` and its `docs/` folder (user-reported).
- [x] Place the project documents under `docs/` (user-reported).
- [x] Confirm a Git repository exists and is separate from the JavaScript tutorial project.
- [x] Add or review a minimal `README.md` linking to the project documents.
- [x] Confirm `.gitignore` excludes dependencies, build output, secrets, authentication state, and generated run artifacts without excluding tests.
- [x] Use one bounded coding task per prompt, tests/checks after each change, diff review, and a commit after a working checkpoint.

**Done when:** A clean repository exists with documentation, README, appropriate ignore rules, and a baseline commit. No AI agents or UI need to exist yet.

### Phase 0 acceptance checklist

- [x] The project goal and exclusions are clear.
- [x] The first supported application type and testing purposes are defined.
- [x] The language and execution-engine decisions are recorded.
- [x] The local-first/no-required-paid-AI constraint is recorded.
- [x] Candidate versus approved tests and safety rules are documented.
- [x] The architecture separates MCP exploration from Playwright Test execution.
- [x] Git state, README, ignore rules, and baseline commit are verified in the local repository.

## 4. Pre-Phase 3 — Hosted provider and Playwright MCP feasibility spike

**Estimated effort:** 2–4 focused hours. This experiment is separate from the platform code and does not block Phase 2's deterministic document/requirement work. Complete it before committing substantial effort to Phases 3–5.

**Goal:** Test the riskiest product assumption early: whether a hosted provider API can use Playwright MCP tools and produce a usable Playwright test.

**Note:** This spike replaces the original local-model feasibility experiment per DEC-028, which adopted hosted provider APIs because the development hardware is not suitable for capable local models.

### Spike tasks

1. Select a hosted provider and model for the experiment (e.g., OpenAI GPT-4, Anthropic Claude, Google Gemini). Record the exact provider, model ID, and API version.
2. Configure the provider API key in the local environment (`.env`). Never commit the key.
3. Build or use a disposable MCP client to connect the provider to Playwright MCP. Prefer a small TypeScript proof of concept representative of the planned integration.
4. Ask the model to explore the SauceDemo login page and a small, explicitly described workflow.
5. Give it a requirement with an explicit expected outcome and ask it to produce one Playwright Test file.
6. Run the generated test independently through Playwright Test; do not accept the model's claim that it passed.
7. Record tool-call count, response time, token usage, corrections, browser observations, errors, generated-code quality, and actual test outcome.

### Initial pass/fail criteria

- MCP connection succeeds and the client discovers the tools it needs.
- The model explores the agreed SauceDemo workflow within a pre-agreed tool-call budget (initial target: about 15 calls; adjust only when the workflow genuinely needs more).
- Claims about website elements and outcomes are supported by browser observations; invented controls or results count as a failure.
- The model produces one executable Playwright test with meaningful assertions derived from the supplied requirement.
- The test is independently executed and its actual outcome is recorded.
- The experiment records provider/model, response time, token usage, tool-call count, corrections, errors, and limitations.

Classify the outcome as **green** (criteria met), **amber** (exploration works but generation needs limited correction), or **red** (tool use or generation is not reliable enough). This is a feasibility assessment, not a claim that all applications can be automated. If results are weak, reconsider provider/model choice or the amount of autonomy before implementing the dependent AI phases.

**Done when:** A short feasibility note records the evidence, result, and recommended next decision. Do not copy throwaway experiment code into `src/`.

### Pre-Phase 3 task status

**Task 3.0a — Complete**

Phase 2 handoff audit and provider comparison, including its correction addendum.

**Task 3.0b — In progress**

Demonstrated:

- OpenAI Responses API multi-turn function calling with `store:false` and reasoning-item replay using `gpt-6-luna`.
- Playwright MCP 0.0.86 navigation and page snapshot through a separate direct infrastructure self-test.
- Isolated Phase 1 CLI execution of the existing spike candidate, which passed one test.
- External test dependency resolution using a spike-local junction to the platform's installed `@playwright/test`.

Not yet demonstrated:

- The hosted model itself requesting page snapshots and generating a test from observed page content.

Observed limitation:

- An external project workspace does not automatically discover the platform's `node_modules`; the tested workspace required a scoped junction to the existing Playwright package.

**Superseded by DEC-039 (2026-11-24).** The spike is not rerun. The first live request goes through the platform CLI (Task N4 in `docs/PHASE_3_PLAN.md`), and the first model-driven MCP exploration happens in Phase 4 inside the platform. Accepted risk: a model that does not request page observations is detected in Phase 4.

**Task 3.1 — Complete**

Source-document and architecture alignment, including DEC-034 and DEC-035 corrections.

**Task 3.2 — Complete.** Provider-neutral contracts and secure continuation state (DEC-036, SDK choice provisional until Task N3).

**Task 3.2a — Complete.** Zod 4 canonical structured-output schemas and external tool schemas (DEC-037).

**Task 3.3 — Complete.** Platform provider config, isolated secret resolution, child-process environment filtering, DEC-035 enforcement.

**Task 3.3a — Complete with known limitations; frozen by DEC-039.** Shared request lifecycle, gate order, retry policy and budget checks (DEC-038). Known limitations, to be fixed only if the ledger is ever wired in:
- The usage ledger is not called by the request lifecycle; budget state is passed in by the caller.
- Reservations are per request, not per attempt.
- The two-process ledger lock test is skipped on Windows (EPERM).
- Stale-lock recovery is based on age and does not check whether the owning process is alive; lock release does not check ownership.
- `UnknownPricingPolicy` is still configurable.

**Remaining Phase 3 work:** **Tasks N1–N4 — Complete (2026-11-25).** N1 `c9f3866`, N2 `9559edc`, N3 `9e740b4`, N4 (ai-check command).
Live check: `node dist/cli/index.js ai-check --live` → `{"status":"ok"}` validated locally; model gpt-6-luna; request `req_3c1b003fe58849329a9a347cb6f7c46d`; 5,960 ms; usage input 57 / output 13 / reasoning 0 tokens.
**Phase 3 complete per DEC-039 MVP exit criteria.** Tasks 3.5, 3.6 and 3.6a remain deferred; the usage ledger remains frozen.
Known limitation: in PowerShell, `npm run qa -- <command> --flag` can drop the flag (npm warns "Unknown cli config"); use `node dist/cli/index.js <command> --flag` instead.

## 5. Phase 1 — Generic Playwright execution engine

**Goal:** Make test execution reusable without AI. Phase 1 must work with no model, no MCP server, and no AI-generated code.

**Estimated effort:** 14–22 focused hours.

### Task 1.0 — Repository and environment audit

**Effort:** 30–45 minutes. **Code changes:** None; read-only inspection.

**Goal:** Establish the actual repository state before changing files.

Tasks:

1. Confirm the project root is `D:\ai-qa-platform` and inspect the existing directory structure.
2. Read `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, and `docs/DECISIONS.md`.
3. Inspect Git initialization, current branch, working-tree status, and existing diffs. Do not assume Git is initialized.
4. Check for `README.md`, `package.json`, lockfile, `.gitignore`, and TypeScript configuration files.
5. Record installed Node.js, npm, and Git versions.
6. Confirm the JavaScript tutorial project is separate and will not be modified.
7. Compare the repository against the Phase 0 acceptance checklist and report missing items.

**Acceptance criteria:** The current repository state, installed versions, existing changes, and outstanding Phase 0 setup items are documented. No files are modified.

**Verification:** Provide actual command output or observed results for the environment and Git checks. Do not initialize Git or overwrite files as part of this read-only task.

**Status:** Complete.

### Task 1.1 — TypeScript foundation and platform test setup

**Effort:** 1.5–2 hours.

**Goal:** Prepare the new repository to build TypeScript platform code and test the platform's own logic.

Tasks:

1. Inspect the existing repository and package manager before changing `package.json`.
2. Configure a consistent Node-compatible module system. Do not mix CommonJS and ESM conventions without an explicit reason.
3. Create or configure the shared `tsconfig.json`.
4. Create `tsconfig.build.json` to compile only `src/` into `dist/`; do not emit test files or `playwright.config.ts` into `dist/`.
5. Create `tsconfig.typecheck.json` with `noEmit` to type-check platform source, root Playwright configuration, platform tests, fixture TypeScript files, and target-project Playwright tests.
6. Install and configure Vitest for platform unit and integration tests.
7. Restrict Vitest `include` to `tests/unit/**/*.test.ts` and `tests/integration/**/*.test.ts`; explicitly exclude `tests/fixtures/**` and `project-data/**`, while retaining normal exclusions such as `node_modules`, `.git`, and build output.
8. Use `.test.ts` for Vitest tests and `.spec.ts` for Playwright target/fixture tests.
9. Add package scripts for build, type-check, Vitest, and the CLI command. Compile platform source first, then execute the emitted JavaScript with Node.js.
10. Add or update `.gitignore` for `node_modules`, `dist`, coverage, temporary files, `.env`, Playwright authentication state, and generated project artifacts. Do not ignore source tests or configurations.

**Acceptance criteria:** A minimal platform TypeScript module compiles; the CLI build output is emitted under `dist/`; no-emit type checking covers all relevant TypeScript files; Vitest discovers only platform test files; the package scripts work.

**Verification:** Run the actual build, type-check, and Vitest commands. Confirm a Playwright `.spec.ts` fixture is not picked up by Vitest.

**Status:** Complete.

### Task 1.2 — Install Playwright Test and create the permanent config entry point

**Effort:** 45–75 minutes.

**Goal:** Install the Playwright Test engine and establish the one platform-owned Playwright configuration. Do not create a temporary or per-project Playwright config.

Tasks:

1. Inspect package versions and install `@playwright/test` as a development dependency if it is not already installed.
2. Check whether the browser binary cached from the tutorial project is compatible with the installed Playwright version. Attempt an actual launch; install the matching browser only if absent or incompatible.
3. Create one root `playwright.config.ts` at the platform repository root. It will become the permanent platform-owned config and will be completed in Task 1.3.
4. Establish the required `QA_PROJECT_CONFIG_PATH` and `QA_RUN_DIR` environment-variable contract. The final config must fail fast if either is missing or invalid; it must not use a default project.
5. Do not put SauceDemo selectors, test paths, or application logic into the generic config.

**Acceptance criteria:** `@playwright/test` is installed; the matching browser can launch; the one root Playwright config exists; no per-project or fixture-specific Playwright config is created.

**Verification:** Record actual installed Playwright version and browser launch result. Do not assume a cached browser is compatible merely because it exists.

**Status:** Complete.

### Task 1.3 — Execution configuration schema, loader, and validation

**Effort:** 1.25–2 hours.

**Goal:** Make the platform load and validate which application project should run.

The Phase 1 config must be a strict subset of the later Phase 2 project schema. Use these field names:

```json
{
  "projectId": "saucedemo",
  "name": "SauceDemo Demo",
  "baseUrl": "https://www.saucedemo.com/",
  "environment": "demo",
  "allowedDomains": ["www.saucedemo.com"],
  "testDirectory": "tests/approved",
  "artifactDirectory": "artifacts"
}
```

Tasks:

1. Define a typed `ExecutionConfig` interface matching the Phase 1 fields.
2. Implement loading and runtime validation of project JSON. TypeScript types alone do not validate external JSON.
3. Validate required fields, URL syntax, non-empty allowed domains, and that the base URL hostname matches an allowed domain. Accept exactly `local`, `development`, `demo`, and `staging` for `environment`; reject `production` in Phase 1. Require HTTPS except for `localhost`, where plain HTTP (for example, `http://localhost`) is allowed for local fixtures.
4. Resolve `testDirectory` and `artifactDirectory` relative to the project workspace (the directory containing the project config) and reject path traversal outside it.
5. Validate that the test directory exists. Create the run artifact directory only through the run manager/runner when starting a run.
6. Return actionable validation errors that identify the invalid field.
7. Make the root `playwright.config.ts` read `QA_PROJECT_CONFIG_PATH` and `QA_RUN_DIR`, validate both, and load the selected project config through the shared loader/validator exported from `src/projects/`. Import and reuse that validator; do not reimplement or duplicate project-config validation in `playwright.config.ts`. Fail fast with a clear message if either environment variable is missing or invalid.
8. Ensure the resolved run directory is inside the project's configured artifact directory; do not silently fall back to another project or path.
9. In the same root config, derive Playwright `testDir`, `use.baseURL`, and `outputDir` from the selected project/run paths. Keep `outputDir` separate from the sibling HTML report directory.
10. Set `retries: 0` and do not use `--pass-with-no-tests`. Reporter configuration is deliberately deferred to Task 1.7; do not configure JSON or HTML reporters in Task 1.3.

**Acceptance criteria:** A valid config loads; missing/malformed config, invalid URL/domain, missing test directory, escaping path, missing environment variables, and invalid run directory all fail before browser launch. The same config file is used for all target and fixture projects.

**Verification:** Add Vitest tests for the config loader/validator, including path traversal, unsupported environment values (including `production`), allowed localhost HTTP, rejected non-localhost HTTP, and missing/invalid environment inputs. Confirm the Playwright config reports a clear failure when either required environment variable is absent.

**Status:** Complete. Uses custom runtime validator (DEC-026) rather than Zod.

### Task 1.4 — Create the SauceDemo example project and smoke test

**Effort:** 45–75 minutes.

**Goal:** Prove that the generic engine can execute a test against an external target application.

Create the project under:

```text
project-data/saucedemo/
├── project.config.json
└── tests/
    └── approved/
        └── smoke.spec.ts
```

Tasks:

1. Add the SauceDemo project JSON using the Phase 1 execution schema.
2. Create one approved smoke test that opens the login page and checks the expected login controls.
3. Use `page.goto('/')`; Playwright `baseURL` must come from the selected project config.
4. Use appropriate accessible locators and meaningful assertions.
5. Keep all SauceDemo-specific locators and behavior inside this project directory.
6. Do not import page objects from the separate JavaScript tutorial project.

**Acceptance criteria:** The test is located under `project-data/saucedemo/tests/approved/`; its URL comes from configuration; the test passes when the demo site is reachable; an external-site/network failure is reported honestly.

**Verification:** At this point the runner does not exist yet. From the repository root in PowerShell, manually set the two environment variables and create a run directory under the project's configured artifact directory. For example (adjust paths only if the project layout differs):

```powershell
$projectConfig = (Resolve-Path ".\project-data\saucedemo\project.config.json").Path
$runDir = Join-Path (Resolve-Path ".\project-data\saucedemo").Path "artifacts\manual-task-1-4"
New-Item -ItemType Directory -Force -Path $runDir | Out-Null
$env:QA_PROJECT_CONFIG_PATH = $projectConfig
$env:QA_RUN_DIR = $runDir
npx playwright test --config=".\playwright.config.ts"
Remove-Item Env:QA_PROJECT_CONFIG_PATH
Remove-Item Env:QA_RUN_DIR
```

If PowerShell blocks `npx` with an execution-policy error, use `npx.cmd playwright test --config=".\playwright.config.ts"` instead.

Do not create a SauceDemo-specific Playwright config or invent a temporary shortcut config. Record the actual commands and result; Task 1.5 will later automate this same environment-variable path.

**Status:** Complete. SauceDemo smoke test verified through CLI.

### Task 1.5 (split into 1.5a and 1.5b) — Build the Playwright runner service and deterministic fixtures

**Effort:** 3.5–5 hours.

**Goal:** Execute a selected project's tests programmatically and verify process management without depending only on a public website.

Runner tasks:

1. Create the runner under `src/test-execution/`.
2. Accept a validated project execution configuration and run options.
3. Generate a collision-safe UTC timestamp-based run ID, for example `2026-10-31T19-29-05-123Z`, and create one run directory under the project's `artifactDirectory`.
4. Resolve the installed Playwright CLI entry point from the actual installed package metadata/module resolution. Do not hardcode a guessed `node_modules` path.
5. Launch Playwright by invoking `process.execPath` with the resolved CLI entry point and an argument array. Use `shell: false`; do not concatenate untrusted values into a shell command.
6. Set the working directory to the platform root and pass absolute `QA_PROJECT_CONFIG_PATH` and `QA_RUN_DIR` values in the child environment.
7. Capture stdout, stderr, exit code, signal, start/end time, duration, and timeout state.
8. Enforce a runner-level timeout. On timeout, terminate the complete process tree/group using the OS-specific strategy in `DECISIONS.md`; wait for the child exit event and report cleanup failures.
9. Return structured execution metadata without converting every non-zero exit into an ordinary test failure. Preserve raw process and report evidence for the report parser.
10. Add a configurable/internal runner timeout option for integration tests; do not add unnecessary fields to the Phase 1 project config merely to test timeouts.

Create local fixture projects under:

```text
 tests/fixtures/runner-projects/
 ├── passing/
 │   ├── project.config.json
 │   └── tests/approved/passing.spec.ts
 ├── failing/
 │   ├── project.config.json
 │   └── tests/approved/failing.spec.ts
 ├── no-tests/
 │   ├── project.config.json
 │   └── tests/approved/.gitkeep
 └── hanging/
     ├── project.config.json
     └── tests/approved/hanging.spec.ts
```

Fixture requirements:

- Every fixture has its own minimal `project.config.json` using the same Phase 1 schema. Use `environment: "local"`, `baseUrl: "http://localhost"`, and `allowedDomains: ["localhost"]` for the local `page.setContent()` fixtures; this is the sole permitted plain-HTTP case.
- No fixture has its own `playwright.config.ts`; all fixtures run through the platform-owned root config.
- The passing and failing fixtures use local browser content such as `page.setContent()` and do not require public network access.
- The no-tests fixture has an existing but empty approved test directory. The runner must not pass `--pass-with-no-tests`; zero discovered tests is classified as run status `infrastructure_error` with `reason: "no_tests_found"` (the JSON report may still be successfully collected).
- The hanging test must set `test.setTimeout(0)` before the intentional indefinite wait, ensure the browser/test has started, and be stopped by a short runner-level timeout. If that runner timeout fires, set run status to `timed_out`; if the required JSON report is absent, set report status to `failed`. The timeout remains the primary CLI outcome, rather than being masked by the missing report. This ensures the platform timeout—not Playwright's default per-test timeout—is exercised.
- Fixture projects are excluded from Vitest discovery but included in the no-emit TypeScript type-check.

Process termination requirements:

- **Windows:** on timeout, invoke `taskkill.exe /T /F /PID <pid>` without a shell, then wait for the child exit event. Manually inspect Task Manager or `tasklist` once to confirm no orphaned Playwright/browser processes remain.
- **Linux/macOS:** start the child in its own process group, send SIGTERM to the group, wait a short grace period, then send SIGKILL if needed.
- Keep OS-specific process handling isolated in a small module. Do not attempt fragile recursive process enumeration.

**Acceptance criteria:** The runner can execute the passing/failing/no-tests/hanging fixtures through the same root Playwright config; it distinguishes pass, test failure, timeout, and infrastructure/process errors; the timeout path invokes process-tree/group cleanup; no empty suite is treated as a pass.

**Verification:** Run all four fixtures and record actual results. On Windows, verify process cleanup manually. Test runner startup failure and cleanup failure handling where practical.

**Status:** Complete. Task was split into 1.5a (runner service) and 1.5b (fixtures and process cleanup). Windows timeout cleanup verified manually with Task Manager. Linux/macOS process-group cleanup not verified (no test environment available).

### Task 1.6 — Build the CLI execution command

**Effort:** 1–1.5 hours.

**Goal:** Allow users to execute a configured project through one platform command.

An example target user experience is:

```powershell
npm run qa -- run --config project-data/saucedemo/project.config.json
```

Tasks:

1. Create the CLI entry point under `src/cli/`.
2. Parse and validate the command and config path.
3. Reuse the existing config loader and runner service.
4. Display useful start/progress/final status messages.
5. Return a non-zero CLI exit code for failed execution, timeout, infrastructure errors, unverified results, or required report-collection failure.
6. Provide a concise help message for missing or invalid arguments.
7. Keep application/runner business logic out of CLI parsing code.

**Acceptance criteria:** A user can execute SauceDemo and each local fixture using the same documented CLI command shape and a different config path. Invalid configuration stops before browser launch.

**Verification:** Run valid and invalid CLI invocations and inspect their actual exit codes.

**Status:** Complete. CLI includes 30-minute timeout (verified by unit test only).

### Task 1.7 — Implement report collection, parsing, and execution summary

**Effort:** 1.5–2.25 hours.

**Goal:** Produce accurate machine-readable and human-readable results for every run.

Run directory layout:

```text
project-data/saucedemo/artifacts/<run-id>/
├── results.json
├── html-report/
├── test-output/
└── logs/
```

Tasks:

1. Configure the built-in Playwright JSON reporter to write `results.json` in the run directory.
2. Configure the HTML reporter to write to the sibling `html-report/` directory with `open: 'never'`. This is the only task that configures reporters; Task 1.3 must not configure reporters.
3. Keep Playwright `outputDir` at `test-output/`; do not place the HTML report inside this directory because Playwright may clean `outputDir` before a run.
4. Capture failure traces/screenshots under Playwright's output directory where supported by the installed version.
5. Parse and validate the JSON report, including test statistics/results and the top-level `errors` array. Do not infer a missing error list as proof that there were no errors if the report is malformed or incomplete.
6. Model individual test status, run status, and report-collection status separately as defined in `DECISIONS.md`.
7. Apply the explicit exit-code/report consistency rules. A non-zero exit with all individual tests passed must never pass; show top-level Playwright errors such as setup, teardown, or worker errors when present. If no cause is available, preserve the non-zero exit as an infrastructure error rather than inventing an explanation.
8. Assign `reason: "test_failures"` when the run status is `failed` because one or more individual tests failed. Keep the machine-readable reason separate from its human-readable message; use the other defined reason codes for their corresponding infrastructure, timeout, cleanup, report, or exit/report-mismatch conditions.
9. Treat missing/malformed JSON, zero tests, conflicting exit/report evidence, or required report collection failure as unsuccessful verification. A zero-test run is `infrastructure_error` with `reason: "no_tests_found"`; if the runner-level timeout fired, report `timed_out` as the run status and `failed` as report status when JSON is absent, with timeout shown as the primary CLI outcome.
10. Display total/passed/failed/skipped counts, run status, report status, duration, run ID, and report location. Do not claim that an HTML report exists unless the expected file/folder was verified.
11. Ensure a previous run's directory is never overwritten.

**Acceptance criteria:** JSON and HTML reports are generated and retained; the parser accurately reports test counts and top-level errors; status is consistent with both process and report evidence; the CLI exits non-zero for any unverified or incomplete outcome.

**Verification:** Test passing, failing, no-tests, and hanging fixtures. Include a parser test for a valid report with a top-level error and a deliberately inconsistent process/report combination. Confirm the HTML reporter does not open a browser or leave the process waiting for user input.

**Status:** Complete. JSON and HTML reports persisted; logs/ directory added for stdout/stderr capture.

### Task 1.8 — Final Phase 1 integration and verification

**Effort:** 3.5–5 hours.

**Goal:** Confirm the complete generic execution engine works and its parts are integrated without SauceDemo-specific assumptions in the platform core.

Tasks:

1. Inspect the full Phase 1 implementation and Git diff.
2. Fill any test gaps for configuration validation, CLI arguments, runner outcomes, report parsing, and process cleanup.
3. Verify Vitest does not discover Playwright fixture or project tests.
4. Verify the no-emit type-check includes platform code, root Playwright config, Vitest tests, fixtures, and project Playwright tests.
5. Verify the build emits only `src/` code to `dist/`.
6. Run the complete local fixture suite.
7. Run the SauceDemo smoke test through the CLI and platform-owned Playwright config.
8. Inspect JSON and HTML report artifacts.
9. Confirm `.gitignore` excludes generated artifacts and secrets but does not exclude project tests/configuration.
10. Review the complete diff for unrelated changes, unsafe shell invocation, swallowed errors, missing cleanup, hardcoded SauceDemo behavior, and accidental secrets.
11. Update this plan with actual task status, actual effort, issues, and remaining limitations.

**Acceptance criteria / Phase 1 exit criteria:**

- A configured project can be executed through the platform CLI.
- The same platform-owned Playwright config is used for SauceDemo and runner fixtures.
- The generic platform core contains no SauceDemo-specific selectors or page objects.
- Invalid project config or missing required environment variables stops execution before browser launch.
- Passing, failing, no-tests, and hanging fixtures produce the expected outcomes.
- Timeout cleanup uses the OS-specific process-tree/group strategy.
- JSON/HTML reporting works; top-level JSON errors are displayed; missing or contradictory evidence never results in a pass.
- Platform tests and target-application Playwright tests are discovered by their correct runners only.
- Build, type-check, and relevant tests pass with observed evidence.

**Final output from the coding assistant:** List changed files, commands actually run, test/build/type-check results, artifacts produced, unverified items, and remaining risks. Do not state that Phase 1 is complete unless all exit criteria are met.

**Status:** Complete.

### Phase 1 completion summary

**Verification evidence:**

- 209 tests passing (Vitest unit and integration tests)
- `npm run build` passing
- `npm run typecheck` passing
- All four runner fixtures verified through CLI (passing, failing, no-tests, hanging)
- SauceDemo smoke test verified through CLI
- Windows timeout cleanup verified manually (Task Manager inspection)
- JSON reports (`results.json`) persisted in run directories
- HTML reports (`html-report/`) persisted in run directories
- Logs (`logs/stdout.log`, `logs/stderr.log`) persisted in run directories

**Decisions added during Phase 1:**

- DEC-026: Custom config validator — Uses a hand-written runtime validator instead of Zod to avoid adding a dependency for Phase 1's simple schema
- DEC-027: interrupted/timedOut mapping — Individual `timedOut` is normalized to test `failed`; individual `interrupted` is tracked separately and is not an ordinary failure/skipped; interrupted without platform timeout yields `infrastructure_error` with `playwright_process_error`; platform runner timeout yields `timed_out` with `runner_timeout`

**Limitations:**

- Linux/macOS process-group cleanup: Implemented but not verified (no test environment available on Windows)
- 30-minute CLI timeout: Verified by unit test only; not exercised in real-time integration test

**Actual effort:** To be filled in by the user.

## 6. Phase 2 — Project and workflow-document management

**Status:** Complete (verified 2026-11-18)

**Goal:** Represent different application projects independently and make requirements traceable.

**Original tasks and evidence:**

1. ✅ Extend the Phase 1 execution config using the same existing field names; add fields rather than rename/rewrite the schema.
   - `src/projects/phase2-config.ts` extends `ExecutionConfig` with optional `roles`, `documents`, `description`
   - Phase 1 fields unchanged; Phase 1-only configs remain valid

2. ✅ Create project workspace creation and loading functions.
   - `src/projects/service.ts`: `createProject()`, `loadProject()`

3. ✅ Store project data in separate directories and test cross-project isolation.
   - `tests/unit/projects/isolation.test.ts` (843 lines)
   - Verifies separate configs, resolved paths, file modification isolation

4. ✅ Load Markdown and plain-text documents and preserve original document versions/hashes and source references.
   - `src/documents/service.ts`: `ingestDocument()` creates immutable SHA-256 content-addressed snapshots
   - `documents/sources/<hash>.<ext>` storage with `documents.json` registry

5. ✅ Define the structured Markdown requirement authoring convention, including author-assigned stable IDs, expected results, and expected outcomes for every negative case.
   - `docs/REQUIREMENTS_AUTHORING_CONVENTION.md` (467 lines)
   - ID pattern: `^[A-Z][A-Z0-9]*-\d+$`
   - Negative cases require `: <expected outcome>` format

6. ✅ Define and validate the requirement schema. Reject missing/duplicate IDs; never reuse retired IDs.
   - `src/requirements/parser.ts` (1271 lines) with line-numbered diagnostics
   - `src/requirements/validation.ts` with `checkForDuplicateIds()`
   - `src/requirements/registry.ts` (1814 lines) with identity/lifecycle rules

7. ✅ Define how AI-proposed IDs and structured interpretations from free-form documents enter a human review/approval process.
   - `src/requirements/proposals.ts` (1613 lines)
   - `createProposal()` does not modify registry; `acceptProposedRequirement()` is the ONLY path to authoritative registry

8. ✅ Add role profiles and authentication configuration. Store credential environment-variable names, not secret values, in project config.
   - `src/projects/phase2-config.ts`: `RoleProfile` with `credentials` mapping names to env-var names
   - `src/projects/phase2-loader.ts`: Validates env-var name format, rejects raw secrets

9. ✅ Support local `.env` only when Git-ignored and provide `.env.example` with names/placeholders only.
   - `.gitignore`: `.env`, `.env.*`, `!.env.example`
   - `.env.example` (57 lines) with naming conventions

10. ✅ Define role-specific setup and authentication-state storage conventions. Treat Playwright `storageState` files as secrets and exclude them from Git and logs.
    - `docs/AUTHENTICATION_AND_CREDENTIALS.md` (293 lines)
    - `.gitignore`: `**/auth-state.json`, `**/storage-state.json`, `**/.auth/`
    - `storageStatePath` validated for `.auth/<role-id>.json` convention

11. ✅ Add tests for missing documents, malformed configs, path handling, duplicate IDs, and cross-project isolation.
    - 999 tests total (27 test files)
    - Tests cover path containment, traversal attacks, sibling-prefix attacks, duplicate IDs, lifecycle rules

**Extra scope completed (not in original list):**

- **Task 2.6a**: Deterministic structured-Markdown parser (`src/requirements/parser.ts`)
- **Registry import**: All-or-nothing import from immutable snapshots with 11-step validation (`importRequirements()`)
- **Task 2.12a (DEC-032)**: CLI validates Phase 2 config before Playwright starts
- **Task 2.12 sensitive property detection**: Enhanced to detect compound names (userPassword, db_password) and nested objects
- **DEC-033**: Role ID format convention documented

**Task 2.11 — Local demo app V1/V2 — Deferred:**

- **Purpose:** Provide reproducible V1 and V2 behavior for Phase 7 release-comparison demonstrations
- **Status:** Not implemented in Phase 2; must be completed before Phase 7
- **Note:** Phase 5 task 13 requires a second demo application; if the local app is not ready, another application may be used

**Exit criteria verification:**

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Create two projects without mixing settings | ✅ | `isolation.test.ts` verified |
| Structured document yields validated stable requirement records | ✅ | Two-version test (`tests/integration/requirements/two-version-import.test.ts`) |
| Role/credential configuration represented safely | ✅ | Phase 2 loader rejects secrets, sensitive property detection enhanced |
| AI extraction remains reviewed proposal | ✅ | `proposals.ts` enforces human acceptance |

**Build/test evidence:**

```
Test Files  27 passed (27)
     Tests  999 passed (999)
  Duration  159.23s
```

- `npm run build`: Success
- `npm run typecheck`: Success
- `npm run qa -- run --config project-data/saucedemo/project.config.json`: SUCCESS (1 test passed)

**Remaining limitations:**

- Actual authenticated execution (login scripts, storageState generation) deferred per DEC-024
- Document registry cross-reference validation during CLI execution not implemented
- Release-to-release comparison deferred to Phase 7

**Hosted-API documentation alignment status:**

The following files have been aligned with DEC-028 and DEC-034 (multi-provider support):

| File | Status |
|------|--------|
| `PROJECT_SPEC.md` | ✅ Aligned — Header, §3, §4, §8, §9, §10, §11, §12 updated |
| `ARCHITECTURE.md` | ✅ Aligned — §2 diagram, §3.4, §10, §11 updated |
| `IMPLEMENTATION_PLAN.md` | ✅ Aligned — Phase table, §4, §7, §8, references updated |
| `AUTHENTICATION_AND_CREDENTIALS.md` | ✅ Aligned — §2 updated for multi-provider keys |
| `AGENTS.md` | ✅ Aligned — Status updated to Phase 2 complete |
| `README.md` | ✅ Aligned — AI strategy updated |
| `.env.example` | ✅ Aligned — Provider-specific key placeholders added |

**Principles preserved from DEC-028:**
- Non-AI platform core operates without paid services
- Paid AI API calls disabled until explicitly approved
- Multiple provider-specific keys may coexist
- Credentials are platform secrets, never project-role config

**Decisions recorded:**

- DEC-028: Hosted AI provider API adopted (supersedes DEC-006, DEC-007)
- DEC-029: File/JSON storage through Phase 5
- DEC-030: Document reference vs registry responsibilities
- DEC-031: Project ID lowercase slug convention
- DEC-032: CLI validates Phase 2 config before execution
- DEC-033: Role ID format convention

## 7. Phase 3 — Hosted AI provider integration

**Goal:** Let the platform call one hosted provider (OpenAI) through the provider-neutral interface, and prove it with one live request through the CLI.

**Scope (DEC-039):** The contracts, schemas, secret handling and lifecycle are complete (Tasks 3.2–3.3a). Remaining work is in `docs/PHASE_3_PLAN.md`:

1. N1: repository cleanup; tests pass on Windows and Linux.
2. N2: approved-test CI pipeline (also CI-1 in the phase table).
3. N3: OpenAI adapter (Responses API), mock-tested.
4. N4: `ai-check` CLI command and one user-run live smoke test.

**Deferred:** Anthropic, Gemini and OpenAI-compatible adapters (DEC-034 remains the target architecture); the persistent usage ledger and cross-process locking (DEC-038).

**Exit criteria:** The OpenAI adapter passes its mock tests; `npm run qa -- ai-check --live` returns a locally validated structured result within the per-run limits of `config/ai-budget.json`; the output is recorded here.

## 8. Phase 4 — Playwright MCP browser exploration

**Goal:** Let the platform's own backend call browser tools.

Tasks:

**Status: Complete (2026-11-26).** P1 `286f38d`, P2 `d873910`, P3 + P1 cleanup fix `e41f6f1`, P4 `1cd0dbf`.
Live run: `node dist/cli/index.js explore --config project-data/saucedemo/project.config.json` → stop reason `completed`; 1 page (login page, no links without login); tool calls 2 (`browser_navigate`, then `browser_snapshot` requested by the model itself, which closes the Task 3.0b question); 3 AI requests; tokens input 2,730 / output 438; record `exp-20261126T132458Z-07f2ba`; all summary claims linked to evidence `ev-001`, none unsupported.
Known limitations: on Windows, Chromium can take more than 5 s to exit after close() (it does exit; integration tests wait up to 30 s); the summary omitted the Login button; evidence links are not yet checked against evidence text (Phase 5); provider/key/budget checks are duplicated in `ai-check` and `explore` (extract if a third command needs them).

1. Read the current official Playwright MCP instructions and current MCP TypeScript SDK documentation.
2. Install and configure the Playwright MCP server in a development environment.
3. Build a standalone MCP client check that connects, lists tools, and closes cleanly.
4. Wrap the connection in the platform MCP adapter.
5. Validate tool arguments and apply timeouts/cancellation.
6. Enforce approved domains before navigation and re-check navigation destinations where possible; do not rely only on a prompt for domain security.
7. Ask the configured hosted provider/model to perform a limited read-only exploration of a demo site.
8. Store returned observations as structured records with project/release context and evidence metadata.
9. Test connection failure, tool error, wrong domain, prompt-injection content, timeout, and browser cleanup behavior.

**Exit criteria:** A command run by the platform backend explores an approved demo site and saves observations. It must work independently of VS Code's MCP configuration.

## 9. Phase 5 — Requirements, test-planning, and generation agents

**Goal:** Turn requirements and observations into candidate test cases and code.

**Task breakdown:** `docs/PHASE_5_PLAN.md` (Tasks Q1–Q6; design decisions DEC-041). Every item below is mapped to a task there.

**Status: Phase 5 complete (2026-11-27).**

Tasks:
- Q1 `8a19ceb`: `requirements import` / `requirements list` CLI over the Phase 2 parser and registry; SauceDemo requirements, roles and registry.
- Q2 `f17a4a5` (+ `4338bf0`): interactive requirement-guided exploration, credential placeholders, evidence-text check; `locked_out_user` role.
- Q3 `0c7cc97` (+ `4a51322`): scenario planner with validated, requirement-traced output; mcp-output deleted after every exploration; 180 s AI timeout, 12,000 output tokens.
- Q4 `d9e6ee2` (+ `5a31b82`): template-based candidate generation into `tests/candidates/`; planner asserts only quoted text.
- Q5 `fc3ec7b`, `0973f4a`: `requirements propose` / review; SauceDemo checkout notes accepted as REQ-004 to REQ-006.
- Q6 `973d228`: release demo app V1, its requirements and approved CI smoke test; REQ-006 marked unresolved.

Live demonstration (figures read from `observations.json` and the plan files; model `openai/gpt-6-luna`):

*SauceDemo.* Requirements: REQ-001–003 imported from `docs/requirements.md`; REQ-004–006 from proposal `prop-1795778256507-0945b039` (checkout notes, status `accepted`); REQ-006 later marked unresolved ("tax display not agreed").

| Exploration | Requirements | Stop reason | Pages | Tool calls | AI requests | Tokens in / out |
|---|---|---|---:|---:|---:|---:|
| `exp-20261127T083915Z-dbfe2c` | REQ-003 | completed | 2 | 13 | 13 | 36,900 / 2,362 |
| `exp-20261127T093524Z-2d9873` | REQ-001, REQ-002 | ai_request_limit | 2 | 22 | 20 | 62,223 / 2,332 |
| `exp-20261127T101141Z-d50936` | REQ-003 | ai_request_limit | 3 | 19 | 20 | 61,262 / 2,629 |

| Plan | Requirements | Scenarios | Rejected | Not covered | Questions | Tokens in / out |
|---|---|---:|---:|---:|---:|---:|
| `plan-20261127T102111Z-8b4e28` | REQ-001–003 | 6 (SCN-0001–0006) | 0 | 0 | 1 (REQ-002 placeholders not observed) | 3,116 / 3,363 |
| `plan-20261127T103359Z-4c3780` | REQ-003 | 1 (SCN-0007) | 0 | 0 | 0 | 1,959 / 1,029 |

Generate: 6 written (SCN-0001–0005, SCN-0007). SCN-0006 skipped: its only check is `visible` on button "Cart, 1 items", which is not in the REQ-003 expected-result quote. Skip reason observed in the live generate output: `step 7: expected "Cart, 1 items" is not in an expected-result quote`. REQ-003 was re-planned after the Q4 follow-up as SCN-0007, which checks the quoted badge text `1`. No candidate checks the REQ-002 placeholders.

*Release Demo (local app V1).* Requirements: DEMO-001–004 imported from `docs/requirements.md`.

| Exploration | Requirements | Stop reason | Pages | Tool calls | AI requests | Tokens in / out |
|---|---|---|---:|---:|---:|---:|
| `exp-20261127T170734Z-c524de` | DEMO-001, DEMO-002 | ai_request_limit | 2 | 19 | 20 | 45,951 / 1,649 |
| `exp-20261127T170955Z-f3b18f` | DEMO-003, DEMO-004 | completed | 2 | 9 | 9 | 17,415 / 1,006 |

| Plan | Requirements | Scenarios | Rejected | Not covered | Questions | Tokens in / out |
|---|---|---:|---:|---:|---:|---:|
| `plan-20261127T171129Z-333e91` | DEMO-001–004 | 8 (SCN-0001–0008) | 0 | 0 | 2 (DEMO-004 placeholder; no absence assertion) | 1,731 / 4,359 |

Generate: 8 written, 0 skipped. These Release Demo files (documents, registry, plan, candidates) are untracked in Git at the time of this record.

Exit criteria (`docs/PHASE_5_PLAN.md` §1):
1. *Requirements plus observations produce traceable scenarios and files:* met. Both apps: requirements → explorations → plans (each lists `explorationIds`; every scenario has `requirementIds`, `requirementVersions` and expected-result quotes) → candidate files with a header naming scenario, requirements, plan and explorations.
2. *Never written to `tests/approved/`, never promoted:* met. `src/planning/generator.ts:239-240` refuses a candidate folder that overlaps the approved folder; test `generate-command.test.ts` "never overwrites a candidate without --replace, never touches the approved folder, and enforces the file limit". The only Phase 5 change under `tests/approved/` is the hand-written Release Demo smoke test (Q6).
3. *SauceDemo and one different application:* met. SauceDemo (6 candidates) and the local Release Demo app V1 (8 candidates), above.

Known limitations / LATER:
- Placeholder checks are not generated (SauceDemo REQ-002, DEMO-004).
- No "absence" assertion: DEMO-004 "no task is added" checks only the message.
- `getByText('1')` for the SauceDemo cart badge may match more than one element.
- `checkCredentialPresence` reads `process.env`, not the parsed `.env` (Phase 6).
- The planner line "a target is a role and accessible name exactly as observed" can conflict with the quote rule for visible checks (cause of the SCN-0006 skip).
- Proposed requirement IDs are not checked against other pending proposals.
- Coverage is matched by quote, so a short quote can count for two cases.
- Scenario IDs can be reused if a plan file is deleted before generation.
- SauceDemo SCN-0007 reaches the product page through "View details…" instead of the URL.
- SauceDemo REQ-004/REQ-005 not yet explored or planned; REQ-006 unresolved.
- `generate` needs the devDependencies `typescript` and `@playwright/test`.
- Chromium exits slowly on Windows, and `close()` can race on a startup failure.
- Vitest worker-timeout warning in `tests/unit/mcp/tool-gateway.test.ts`.

Tasks:

1. Implement structured requirement ingestion using the Phase 2 schema and stable author-assigned IDs.
2. For unstructured documents, let AI propose a structured version and IDs for human approval; preserve the original source.
3. Flag missing, ambiguous, or conflicting expected results.
4. Add release-aware requirement classifications: new, changed, unchanged, retired, unresolved.
5. Define a test scenario schema and test category labels. Categories belong to scenarios, not requirements.
6. Implement the planner prompt/module and validate its output.
7. Link every candidate scenario to one or more requirement IDs.
8. Require explicit expected outcomes for positive and negative scenarios; assertions must trace to requirement text.
9. Implement candidate test generation using a small set of templates and conventions.
10. Generate tests in a restricted candidate workspace, not the approved directory.
11. Use stable Playwright locators; never persist temporary MCP snapshot references.
12. Add code/schema validation, file-count limits, tool-call limits, and generation stop conditions.
13. Test on SauceDemo and at least one different demo application as capability improves.

**Exit criteria:** A workflow document plus exploration observations produce traceable candidate scenarios and test files. Candidate output is not automatically promoted to the approved suite.

## 10. Phase 6 — Validation, execution, and reporting

**Goal:** Execute generated tests safely and produce evidence.

**Task breakdown:** `docs/PHASE_6_PLAN.md` (Tasks V1–V4; design decisions DEC-042). Every item below is mapped to a task there. Item 9 (AI failure hypotheses) and `storageState` are deferred (DEC-042 §3, §8).

**Status: Phase 6 complete (2026-11-28).**

Tasks:
- V1 `687e924`: `run` passes role credentials from `.env` (or the inherited environment) to Playwright and warns about missing names.
- V2 `3c73a65` (+ `da94409`, live validations): `validate`, three separate executions per plan with a recorded verdict per scenario.
- V3 `2877330`: `approve` / `reject` by a named reviewer; ANSI codes stripped from new validation reasons.
- V4 `bfb9270`: CI runs approved tests of both apps with role credentials from GitHub secrets; README and AGENTS updated.

Live results (read from the plan files; reviewer `Yasas`, all decisions 2026-11-28 UTC):

| Plan | Scenario | Requirements | Final status | Verdict | Validation reason | Decision reason |
|---|---|---|---|---|---|---|
| saucedemo `plan-20261127T102111Z-8b4e28` | SCN-0001–0005 | REQ-001 (0001–0004), REQ-002 (0005) | approved | validated | – | – |
| | SCN-0006 | REQ-003 | draft | – (never generated) | – | – |
| saucedemo `plan-20261127T103359Z-4c3780` | SCN-0007 | REQ-003 | rejected | failing | 3/3: `locator.click` strict mode violation, "View details for Sauce Labs Backpack" resolved to 2 elements | Ambiguous button; REQ-003 says to open `/inventory-item.html?id=4` directly. Planner fix, then re-plan. |
| release-demo `plan-20261127T171129Z-333e91` | SCN-0001–0005 | DEMO-001 (0001), DEMO-002 (0002–0005) | approved | validated | – | – |
| | SCN-0006 | DEMO-002, DEMO-003 | rejected | failing | 3/3: `expect(locator).toBeVisible()` failed | `getByRole('listitem', { name })` never matches a list item's text. Planner fix, then re-plan. |
| | SCN-0007 | DEMO-004 | rejected | failing | 3/3: `expect(locator).toBeVisible()` failed | Opens `/tasks.html` without signing in; redirected to sign-in. Planner fix, then re-plan. |
| | SCN-0008 | DEMO-004 | rejected | failing | 3/3: test timeout of 30000 ms exceeded | Same as SCN-0007. |

Validation runs: 8b4e28 `2026-11-28T08-22-08-771Z`, `…08-22-19-812Z`, `…08-22-28-619Z` (all passed); 4c3780 `2026-11-28T08-31-09-348Z`, `…08-31-12-802Z`, `…08-31-17-103Z`; 333e91 `2026-11-28T08-41-13-861Z`, `…08-42-00-644Z`, `…08-42-47-821Z` (each execution `failed` overall because SCN-0006–0008 failed; SCN-0001–0005 `passed` in all three). Approved: 10 files, `SCN-0001`–`SCN-0005.spec.ts` in each app's `tests/approved/`. Rejected: 4.

CI: the GitHub Actions run on `bfb9270` is green (confirmed by the user): the approved-tests job ran the 10 approved AI-planned tests plus the two smoke tests, with role credentials from GitHub secrets.

Requirement coverage by approved tests: SauceDemo REQ-001 and REQ-002; Release Demo DEMO-001 and DEMO-002. No approved test yet for SauceDemo REQ-003 or Release Demo DEMO-003 and DEMO-004. SauceDemo REQ-004/REQ-005 were never planned; REQ-006 is unresolved.

Exit criteria (`docs/PHASE_6_PLAN.md` §1):
1. *Validated and run in three executions with a recorded verdict:* met. Each scenario's `validation` field in the three plan files (verdict, reason, three run IDs); test `tests/integration/cli/validate.test.ts` "validates the passing candidate and marks the failing one needs-revision (failing), exiting 1".
2. *Actual outcomes and evidence:* met. Each run directory under `project-data/<app>/artifacts/<run-id>/` holds `results.json`, `html-report/` and `logs/`; failed tests have `test-failed-1.png` and `trace.zip` (e.g. `saucedemo/artifacts/2026-11-28T08-31-09-348Z/test-output/SCN-0007-…/`); test "ran three separate executions, each in its own run directory with JSON and HTML reports".
3. *Reviewers control promotion:* met. `src/cli/approve-command.ts:81-89` refuses unless `validated`, unchanged since validation, requirements unchanged and no existing file; `:126-129` writes the approval header with `flag: 'wx'`; tests in `tests/unit/planning/approve-command.test.ts`. All 10 approvals and 4 rejections name the reviewer.
4. *Approved AI-planned tests for both apps green in CI with secrets:* met. `.github/workflows/ci.yml:46-49, 72-73`; green run on `bfb9270` (user-confirmed).

**Next task, before Phase 7:** a small planner fix for the three defects found by validation:
1. When a requirement names a URL path to open, use a `goto` step to that path (SauceDemo SCN-0007 clicked an ambiguous "View details" button: strict mode violation).
2. A scenario with a role signs in through its credential placeholders before steps that need a signed-in user (Release Demo SCN-0007/0008 opened `/tasks.html` without signing in).
3. `visible` checks and action targets use only roles whose accessible name is reliable; text shown on the page uses a `text` assertion (Release Demo SCN-0006 used `getByRole('listitem', { name })`, which never matches).

Then re-plan, generate, validate and approve REQ-003, DEMO-003 and DEMO-004.

**Done (2026-11-28):** F1 (`69c0023`) added the sign-in and reliable-role checks and the open-by-URL instruction to the planner. Re-planning (`30f8121`) produced SauceDemo SCN-0008 (REQ-003) and Release Demo SCN-0009–0011 (DEMO-003, DEMO-004); all four were validated 3/3 and approved by Yasas. Every testable requirement now has approved tests: 14 approved AI-planned tests in total, green in CI. Still uncovered: SauceDemo REQ-004/REQ-005 (never explored or planned) and REQ-006 (unresolved).

Known limitations / LATER:
- `storageState` deferred (DEC-042 §3.3); no AI failure analysis (§3.8).
- Before any project with non-public credentials runs in CI, stop uploading traces and HTML reports (§3.2).
- `approve`/`reject` argument parsing has no unit test.
- The approval date in the header and record is UTC.
- Validation reasons saved before V3 (all four rejected scenarios above) still contain ANSI colour codes in the plan files.
- A hung execution can take up to the 30-minute runner timeout.
- SauceDemo SCN-0006 (plan 8b4e28) was never generated and stays `draft`.
- Phase 5 LATER items that are still open stay listed in §9.

Tasks:

1. Add candidate-test syntax and TypeScript checks.
2. Run candidate tests in a controlled subprocess/workspace with timeouts.
3. Validate test IDs, requirement links, and assertion-to-requirement traceability.
4. Run each candidate in three separate executions initially, with Playwright retries disabled for each execution. Flag inconsistent outcomes as unstable; three successful runs are evidence, not a guarantee of no future flakiness.
5. Require human review to confirm assertions represent documented expected behavior rather than merely observed current website behavior.
6. Parse Playwright JSON including top-level errors and retain native HTML output.
7. Capture traces/screenshots/logs according to configuration.
8. Normalize test, run, and report statuses without collapsing distinct failure causes.
9. Separate observed facts from AI failure hypotheses.
10. Add approval/rejection workflow for candidate tests.
11. Test that a failed run, missing report, empty test suite, or inconsistent process/report result is never reported as passing and that artifacts are not fabricated.

**Exit criteria:** A candidate test can be validated and run; a report shows actual outcomes and available evidence; reviewers control promotion to approved.

## 11. Phase 7 — Release comparison and regression memory

**Goal:** Preserve valid tests and compare releases.

**Task breakdown:** `docs/PHASE_7_PLAN.md` (Tasks R1–R5 and a live walkthrough; design decisions DEC-043). Every item below is mapped to a task there. Item 4 (AI semantic-change suggestions) is deferred (DEC-043 §2).

**Status: Phase 7 complete (2026-11-28).**

Tasks (plan `a594ba7`):
- R1 `76fd86b`: `release create` snapshots requirements into `releases/<id>.json`, classifies them against the previous release, and lists affected tests and "needs tests". Release Demo `v1` created.
- R2 `37ab4ec`: `release review` confirms requirement changes and keeps or retires affected tests with reviewer and reason; retiring moves the file to `tests/retired/`, undone if a record write fails.
- R3 `c427b9e` (+ `858c97f`, v1 baseline): `run --release` appends a run summary to the release; `release report` compares it with the previous release's latest run and flags regressions.
- R4 `2a6e5c5`: demo app V2 (`npm run demo:v2`) with the planted regression and `requirements-v2.md`; shared reachability pre-flight: with no HTTP response from the base URL within 10 s, `run --release` refuses and `validate` marks candidates blocked.
- R5 `f4aa580` (with the V2 walkthrough files): regression fixed; CI starts `demo:v2`; `release report` recomputes "needs tests" from the current plan files (shared `findNeedsTests`, `src/releases/release.ts:198`) instead of printing the list stored at creation.

Walkthrough (read from `project-data/release-demo/releases/` and the plan files; reviewer `Yasas`; times UTC, 2026-11-28):

*V1 baseline.* Release `v1` (no previous release): DEMO-001–004 all `new`, no affected tests, needs tests none. Run `2026-11-28T15-51-44-387Z` failed 9/9 because the demo app was not running (`net::ERR_CONNECTION_REFUSED`; the reason for the R4 pre-flight). Run `2026-11-28T16-04-22-757Z` passed 9/9; `v1-report.md`: PASS, no baseline.

*V2 import and release `v2`* (previous `v1`): DEMO-001 and DEMO-002 unchanged; DEMO-003 retired; DEMO-004 changed (content version 1→2); DEMO-005 new. Affected: SCN-0009 (DEMO-003), SCN-0010 and SCN-0011 (DEMO-004). Needs tests at creation: DEMO-004, DEMO-005. Review decisions (`v2.json` `reviews`):

| Item | Action | Reason |
|---|---|---|
| DEMO-003, DEMO-004 | confirm | V2 removes the predefined task list (DEMO-003) and changes the empty-title message (DEMO-004). |
| SCN-0009 | retire | DEMO-003 is retired in V2: the predefined task list is gone. |
| SCN-0011 | retire | DEMO-004 changed the empty-title message; this test checks the old one. |
| SCN-0010 | keep | DEMO-004's change only affects the empty-title message; adding a task is unchanged. |

SCN-0009 and SCN-0011 are in `tests/retired/`, status `retired` with a `retirement` record (release `v2`).

*New tests on V2:*

| Plan | Scenario | Requirement | Outcome |
|---|---|---|---|
| `plan-20261128T162937Z-a472e0` | SCN-0012 add a task | DEMO-004 v2 | validated 3/3; rejected: duplicate of the kept SCN-0010 |
| | SCN-0013 empty title | DEMO-004 v2 | `draft`: skipped by generate, its step 5 asserts URL `/tasks.html`, which is not in its quote |
| | SCN-0014 sign out | DEMO-005 v1 | validated 3/3; approved |
| `plan-20261128T163845Z-9fad10` (re-plan of DEMO-004) | SCN-0015 add a task | DEMO-004 v2 | validation `blocked` by the pre-flight ("Target http://localhost:4310 is not reachable…"); rejected: duplicate of SCN-0010 |
| | SCN-0016 empty title | DEMO-004 v2 | first validation (16:53, with SCN-0015) blocked because the app was not running; only SCN-0015's record still shows it. Validated 3/3 (`2026-11-28T17-14-47-283Z`, `…17-14-49-736Z`, `…17-14-52-034Z`); approved |

*Regression.* v2 run `2026-11-28T16-41-21-292Z` (before SCN-0016): only SCN-0004 failed (V2 showed `Password is required` without the period); 7 others passed. `release report` classified it as a **regression** because its only requirement, DEMO-002, is `unchanged` (`src/releases/report.ts:93`). That report file was overwritten by the later report; the evidence is the failed run stored in `v2.json`.

*After R5.* Run `2026-11-28T17-15-49-590Z` passed 9/9. `v2-report.md`: PASS, 0 regressions, 0 pending reviews; 7 still passing (SCN-0001–0005, SCN-0010, smoke), 2 retired (SCN-0009, SCN-0011), 2 new (SCN-0014, SCN-0016); needs tests: none (`v2.json` still stores DEMO-004, DEMO-005, by design).

CI: green on `f4aa580` against demo V2 (`.github/workflows/ci.yml:62` starts `npm run demo:v2`; user-confirmed). Release Demo active suite: SCN-0001–0005, SCN-0010, SCN-0014, SCN-0016 and the smoke test.

Exit criteria (`docs/PHASE_7_PLAN.md` §1):
1. *Valid V1 coverage stays active without re-approval:* met. DEMO-001/002 unchanged; SCN-0001–0005 and the smoke test kept their Phase 6 approvals, needed no review and are `still passing` in `v2-report.md`. Test `release-command.test.ts` "flags approved scenarios linked to flagged requirements through the plan files".
2. *Approved tests for new behaviour through the pipeline:* met. SCN-0014 (DEMO-005, new) and SCN-0016 (DEMO-004 version 2, changed): explored, planned, generated, validated 3/3, approved; report needs tests: none.
3. *Flagged, confirmed by a named reviewer with a reason, never deleted:* met. `v2.json`: DEMO-003/004 and SCN-0009/0010/0011 all `reviewed`, five `reviews` by Yasas with reasons; retired files moved, not deleted (`src/cli/release-command.ts:139-166`); tests in `release-review.test.ts` (retire moves the file unchanged; rollback when a write fails).
4. *Report against the V1 baseline flags the regression; clean after the fix; CI on V2:* met. Regression run and classification above (report file since overwritten); clean `v2-report.md` against baseline run `2026-11-28T16-04-22-757Z`; CI green on `f4aa580`. Test `release-report.test.ts` "classifies each test and separates regressions from requirement-change failures".

Known limitations / LATER:
- The release report file is overwritten on each call; keep one per run.
- `release create` should warn when a newer document version has not been imported.
- A failure inside a rollback is not handled (`approve`, `release review`).
- The same ID given twice gives an unclear message.
- A run that fails to start under `--release` has no test.
- The planner still sometimes asserts text that is not in the quote (SCN-0013); consider rejecting it at plan time.
- Re-planning a changed requirement produces duplicates of kept tests (SCN-0012, SCN-0015).
- SCN-0010 stays linked to DEMO-004 version 1 by review decision.
- AI semantic comparison deferred (DEC-043 §2); one base URL per project (§3.7).
- `readPlanFiles` lives in `approve-command.ts`.
- Earlier phases' LATER items that are still open stay listed in §9 and §10.

Tasks:

1. Define release records and stable project/test/requirement IDs.
2. Store document versions, hashes, release metadata, and source references.
3. Implement deterministic requirement comparison using author-assigned IDs and structured fields.
4. Use AI to suggest semantic changes only where deterministic comparison is insufficient.
5. Preserve comparison evidence and let a reviewer correct classifications.
6. Map approved tests to requirements and retain test/requirement history.
7. Select the active approved suite for a release.
8. Run the active suite against the new target release.
9. Compare current and prior results and highlight newly failing tests.
10. Record approvals and reasons for changed/retired requirements and tests.
11. Demonstrate V1 and V2 workflow documents: stable IDs persist for the same requirement, new IDs are added for new requirements, and valid V1 tests remain active.

**Exit criteria:** A V2 run keeps valid V1 coverage, adds approved tests for new behavior, flags changed/retired requirements for review, and compares results with the V1 baseline.

## 11a. Phase 7.5 — Stabilisation before Phase 8

**Goal:** Fix what the four audits (`docs/audit/`) found before Phase 8. Part A fixes only what a live demo on a startup's web app needs; Part B does the rest of the stabilisation after the demo (superseded by DEC-045: Part B merged into Phase 8).

**Task breakdown:** `docs/PHASE_7_5_PLAN.md` (Part A: Tasks S0–S10, of which S8–S10 are run by the user; design decisions DEC-044). Part B is planned in its own document once Part A is done (plan §6) (superseded by DEC-045: Part B merged into Phase 8).

**Status: Phase 7.5 closed after S7 (2026-12-11); S8 moved to Phase 8 as T2; S9 and S10 dropped (DEC-045).** S0 done (DEC-044, commit `fcb1b00`). S1 done (`docs/demo/`, 2026-12-02). S2 done (commit `61ebf18`). S3 done (commit `cbfddca`). S4 done (2026-12-02; the CI artifacts are checked on the next CI run). S5 done (2026-12-02). S5b done (2026-12-02; case-sensitive text checks). S6 done (2026-12-02). S7 done (2026-12-02; target down during `validate` gives `blocked`).

**Known limitations (S2):**
- `validate` prints an unredacted error when Playwright cannot start (`src/cli/validate-command.ts:104`); fix in Part B. (fixed in T9a)
- Control-character escapes (`\xNN`) and YAML single-quoted strings (`''`) are not among the redacted forms; fix in Part B. (fixed in T13)
- A hard kill or crash leaves the MCP output folder in the OS temp folder (outside the project); accepted.

**Known limitations (S3):**
- Generated tests have no runtime domain guard; a click on an observed link can still lead to another host, where later steps run; fix in Part B with the browser-boundary track. (fixed in T13 for newly generated tests; tests approved earlier get the guard only when re-planned, DEC-049)

**Known limitations (S5):**
- A text check of 4+ characters also passes on a longer text that contains it with the same case (for example "Saved" in "Saved draft").
- A quote found in both a requirement's expected result and one of its negative cases counts as the expected result, so that scenario must still sign in with the requirement's role; accepted.

**Known limitations (S5b):**
- A text value containing `$(`, `.locator(` or `css=` is skipped by `generate`, because the expected-result comment repeats it (since Q4; fails safe); fix in Part B by scanning the unescaped values. (fixed in T13)
- A text value containing an absolute URL on an allowed host is skipped, because the URL scan reads the escaped pattern (`www\.host`) as host `www` (since S5b; fails safe); fix in Part B by scanning the unescaped values. The credential-literal check still reads the whole file, comments included. (fixed in T13)

**Known limitations (S6):**
- A failed import rewrites `documents.json` in the platform's JSON format, so a hand-edited or CRLF copy (for example from a Git checkout) gets the same content but not the same bytes; accepted.

**Known limitations (S7):**
- An execution recorded as `infrastructure_error` because the target went down still prints `Execution n/3: failed` and keeps `failed` in its run folder (only the plan record and the verdict line give the reason), and a target that is back up when the check runs is not detected; accepted.
- The reachability check reuses an open keep-alive connection, so a partial outage (new connections refused, existing ones served) is not detected; fix in Phase 8. (fixed in T18)

**Found while verifying S7:** a project folder outside the repository cannot run tests, because its test files cannot resolve `@playwright/test`; covered by Phase 8 task T11; fixed in T11a.

## 12. Phase 8 — Stabilise and complete the platform

**Goal:** Finish stabilising the platform before the client's features and the UI. Phase 7.5's remaining work (Part B) and Phase 8's non-UI work form one phase (DEC-045): a real rehearsal on a public website, an automated whole-pipeline test, fixes for the open audit items, release triggers in CI, dead-code removal, and docs that match the code.

**Task breakdown and exit criteria:** `docs/PHASE_8_PLAN.md` (Tasks T0–T18; exit criteria in its §1).

**T3 done (2026-12-11):** `tests/integration/pipeline/release-demo-pipeline.test.ts` runs the whole pipeline (requirements import → plan with a fake AI adapter → generate → validate, 3 real executions → approve → release create → run --release → release report) on a temporary copy of the Release Demo, V1 then V2. Against a temporary V2 copy with the planted regression, the v2 report gives FAIL and names SCN-0003; against the real V2 it gives PASS. No live AI and only `localhost`; about 45 s on Windows. No step needed `it.fails`. Fixtures (fixed model output, observation records): `tests/fixtures/release-demo-pipeline/`.

**T4 done (2026-12-11):** a new `integration` job in `.github/workflows/ci.yml` installs both Chromium builds (the runner's and Playwright MCP's) and runs `tests/integration`, T3's test included, one file at a time (DEC-046). It uses no secrets and no AI settings, uploads no artifacts, and can only read the repository. The other jobs are unchanged. Locally on Windows: 8 files and 42 tests passed in about 4 minutes. The first CI run of the job had not been observed when this note was written.

**T5 done (2026-12-11):** release gate correctness (audit B2, B3, B9, B14). `release report` gives FAIL when a baseline test is neither run nor retired (`not run`) and lists it as `NOT RUN:`. `release review --keep` refuses a test whose approved file is missing, as `--retire` does. `release create` refuses, and writes nothing, while the previous release has pending reviews ("finish release review for <previous> first", with the pending requirement and test IDs), or when a requirement of the previous release is missing from the registry. `release report` refuses when the previous release's record is missing. Each finding has a unit test that fails on the old code. The T3 pipeline test passes unchanged.

**Known limitations (T5):**
- `release create` does not refuse while the previous release still has "needs tests" (the other half of B3): a requirement that is new in one release without a test is `unchanged` in the next, so the next release does not list it; fix LATER. (fixed in T7a)
- `not run` is found only against the baseline run: an approved test whose file is missing is not reported if it never ran in the baseline (for example in a first release, or one approved after the baseline run); fix LATER. (fixed in T18)
- `release create` takes the most recently created *existing* record as the previous release, so if that record was deleted it silently compares with an older one (the `create` side of B14); fix LATER. (fixed in T7a)

**T6 done (2026-12-11):** release run recording (audit B5, B6, B7, B8 for `run --release`, B10). `run --release <id>` refuses, with exit 1, before Playwright starts and recording nothing, when a role credential variable is missing from the root `.env` and the environment (it names the variables; plain `run` still only warns), and when a release created after `<id>` exists (it names it). Before Playwright starts, the release record holds the run as unfinished (run ID `unfinished-<start time>`, `infrastructure_error`, report `failed`, no tests), so a CLI killed during the run leaves the latest run blocked and `release report` gives FAIL; the finished run, or a run that cannot start, replaces that entry, so each run has one entry. After the run, `checkTargetReachable` runs again; if the target is unreachable, the run is recorded as `infrastructure_error` and the message is printed. A run whose output was not fully collected (`outputIncomplete`) is recorded with report status `partial`, so the report treats it as blocked. Each finding has a unit test that fails on the old code. The T3 pipeline test passes unchanged.

**Known limitations (T6):**
- A run recorded as `infrastructure_error` because the target was unreachable after it keeps no reason in the release record (a run summary has no message field); the reason is only printed by `run --release`, and `release report` says only that the run is blocked; fix LATER. (T18 close review: see `docs/PHASE_8_PLAN.md`)
- `validate` does not yet treat an execution whose output was not fully collected as blocked (the `validate` side of B10); fix LATER. (T18 close review: see `docs/PHASE_8_PLAN.md`)
- The post-run reachability check has the S7 limits: a target that is back up when the check runs is not detected, and a reused keep-alive connection can hide a partial outage. (keep-alive part fixed in T18)
- The unfinished entry's `finishedAt` is the time the run started, and the entry of a killed run stays in the record as a blocked run after later runs; accepted.

**T7a done (2026-12-13):** release correctness follow-ups (the needs-tests half of audit B3, B13, B16, and the `release create` side of B14). "Needs tests" now lists every active, resolved requirement in the release snapshot that has no approved test at its current content version, whatever its classification, so a requirement left without a test stays listed in later releases. It is still only a list and does not change PASS or FAIL. `release create` no longer flags an approved test whose recorded version of every changed requirement it covers is already the current content version. Tests linked to retired, missing or unresolved requirements stay flagged. `release report` labels skipped tests: a new class `skipped` for skipped → skipped, failed → skipped and skipped → passed or failed (labelled "skipped" or "skipped in baseline", never "fixed"); passed → skipped stays `newly failing` and still counts as a regression, labelled "(skipped)". `release create` refuses, writing nothing, when a release named by another record's `previousReleaseId`, a plan retirement's `releaseId` or a `releases/<id>-report.md` file has no record; the message names the release. This resolves the first and third T5 limitations. Each item has a unit test that fails on the old code. The T3 pipeline test passes unchanged. B1 (`requirements propose`), B11 and B15 move to T7b.

**Known limitations (T7a):**
- A deleted release record that nothing else names (no later record, retirement or report refers to it) is still not detected, so `release create` compares with the most recent remaining record; fix LATER. (T18 close review: see `docs/PHASE_8_PLAN.md`)
- A skipped test only fails the report when it passed in the baseline. A test skipped in both runs, failed then skipped, or new and skipped is labelled but does not make the report FAIL; decide LATER whether skipped tests should block a release. (T18 close review: see `docs/PHASE_8_PLAN.md`)
- "Needs tests" needs an approved test at the requirement's current content version, so a requirement whose only test was kept with `release review --keep` after a change (for example an editorial one) stays listed until a test for the new version is approved. This follows DEC-043 §3 ("a current approved test"); accepted.
- Any file named `<x>-report.md` in `releases/` counts as naming release `x`, so a hand-written file with that suffix blocks `release create` until it is renamed; accepted.

**T7b done (2026-12-13):** CLI ID lists and the requirements reviewer (audit B11, B15). Every comma-separated ID list on the command line is split by one helper in `src/cli/args.ts` that trims, drops empty items and removes repeats in first-seen order, so `release review --scenario SCN-x,SCN-x --retire` retires once and exits 0, and `--keep` and `--confirm` record one decision per ID. `requirements review` requires `--reviewer <name>`, checked with the same rule as `approve` (one shared function), and records the trimmed name on accepted and rejected items instead of `cli`; records written earlier are not rewritten. An ID in both `--accept` and `--reject` was already refused; the message now names it once. Each change has a unit test that fails on the old code. The T3 pipeline test passes unchanged. B1 (the `propose` part) moves to Phase 9 item 1.

**Known limitations (T7b):**
- `requirements propose` on a changed document still makes the new version current, so requirements accepted from an earlier version of that document show as `missing, pending confirmation` at the next `release create`, and their tests are flagged as affected; a failure in one of those tests is then reported as 'affected by requirement change', not as a regression (audit B1, `propose` part). The plan's one-line fix ('propose must not advance the document version') does not work: `requirements propose` needs the new version in `documents.json` for its source check, and a requirement accepted from it would then be the one classified `missing`. The real question is what `missing` means for requirements from AI proposals, which cannot be found in a changed document automatically. Moved to Phase 9 item 1. (fixed in P9, except an AI requirement whose text changed; see Known limitations (P9))

**T8a done (2026-12-13):** one owner for plan files, paths from the scenario ID, all-or-nothing plan saving (audit C maintainability item 1, the first half of A7, B4). `src/planning/plan-store.ts` is now the only code that reads or writes `specs/candidates/<plan-id>.json`; `plan`, `generate`, `validate`, `approve`, `reject` and the `release` commands all go through it, and the release code no longer imports plan functions from a CLI file. A scenario's candidate file is always `tests/candidates/<scenarioId>.spec.ts` and its approved file `<testDirectory>/<scenarioId>.spec.ts`; `approve`, `validate` and `release review --keep/--retire` use these derived paths, and a plan whose recorded `candidateFile` or `approval.approvedFile` differs is refused when it is loaded, naming the plan file, the scenario and both paths, so a damaged or hand-edited plan can no longer make `release review --retire` move a file outside the project or `approve` copy another file. Retired scenarios keep their recorded approved path. All 8 committed plans still load. Saving several plans is all or nothing: when one write fails, the plans already written are written back as loaded, so a failed `approve` no longer leaves an `approved` record without its file and can be run again. If a write-back fails too, `approve` keeps that scenario's approved file and `release review` keeps that scenario's file in `tests/retired/`, and the message names the plan and the file. `release review` now rewrites plans in its undo only when the plans were saved and the release record write failed. Each change has a unit test that fails on the old code. The T3 pipeline test passes unchanged.

**Known limitations (T8a):**
- Changing `testDirectory` after tests were approved makes every command that loads plans refuse until it is set back, because the recorded approved paths no longer match; there is no command to move the approved folder. Accepted; revisit in T11 if projects need to move their test folder.
- Undo steps that touch test files (`approve` removing a file it wrote, `release review` moving a file back) still end with a raw error if the file system refuses; only failed plan write-backs are reported. Fix LATER. (T18 close review: see `docs/PHASE_8_PLAN.md`)

**T8b done (2026-12-13):** `approve` checks the candidate against the generator and reads it once (the second half of A7, A15), and reviewer names refuse line terminators (A14). The candidate file is read once per scenario, and the hash check, the new render check and the approved file all use those same bytes, so a file changed after the checks can no longer be approved. Like `validate`, `approve` renders each scenario from its own plan and refuses it when the plan no longer renders or the file differs from what the generator renders, even when the recorded hash matches the file. `isReviewerName` also refuses U+2028, U+2029 and the C1 controls U+0080–U+009F, which would end the `// Approved test` header line and turn the rest of it into code; `release review` now uses it instead of its own copy, so `approve`, `reject`, `release review` and `requirements review` refuse the same names. Format characters such as U+200D, used in Sinhala, are still allowed. Each change has a unit test that fails on the old code. The T3 pipeline test passes unchanged.

**Known limitations (T8b):**
- `approve`, like `validate`, does not rerun `generate`'s forbidden-pattern and TypeScript checks (out of scope for T8b). The render check narrows the gap to a hand-edited plan whose new rendering would fail those checks, with a candidate written by hand to match that rendering.

**T9a done (2026-12-13):** three secret leaks closed (audit A6, A12, and the S2 "cannot start" line). `buildPlaywrightMcpLaunch` drops every inherited variable whose name starts with `PLAYWRIGHT_MCP_`, in any case, before the provider-key filter, so a Playwright MCP setup in the user's shell or IDE (for example `PLAYWRIGHT_MCP_CDP_ENDPOINT` or `PLAYWRIGHT_MCP_INIT_SCRIPT`) can no longer make exploration attach to their real, logged-in browser; other variables, such as `PATH` and `PLAYWRIGHT_BROWSERS_PATH`, are kept. `createSecretResolutionContext` puts a frozen copy of the `.env` values into the context (`hideEnvValues`, next to `SecureSecretStore`): `values[name]` reads the same, so `ai-check`, `explore` and `loadAiSetup` are unchanged, but `JSON.stringify` and `util.inspect` show only the variable names; the `AI_ENABLED` value stays in `enablement.rawValue`. `validate` redacts its `could not start` console line with the same credential forms as the stored reasons. Each change has a unit test that fails on the old code (for the `validate` test only on the console line: the plan record was already redacted). The real-server MCP integration tests pass.

**Known limitations (T9a):**
- `parseEnvFile`'s own result, which `run`, `generate` and `validate` read directly for role credentials (`src/cli/run-command.ts`, `src/cli/generate-command.ts`), is still plain data; none of them prints it; accepted.
- A copy made by spreading or iterating the context's `envFile.values` (`{ ...values }`, `Object.entries`) shows the values again, because code that reads them must keep working; accepted.

**T9b done (2026-12-13):** platform files always come from the platform folder (audit A16). `src/platform-root.ts` exports `PLATFORM_ROOT`, the folder above `src/` (`dist/` when built); `generate`'s TypeScript check and the default `project-data/` folder now use it instead of their own computations. The runner passes the platform's own `playwright.config.ts` by its full path and starts Playwright in the platform folder, so running `node <repo>/dist/cli/index.js run …` from another folder no longer executes that folder's `playwright.config.ts` with role credentials in its environment. `run`, `validate`, `plan`, `explore`, `generate`, `ai-check` and `requirements propose` read `.env` and `config/` from the platform folder unless a test passes another folder, and `loadBudgetConfig` now requires its folder. A relative `--config` path is still resolved from the current folder. Both changes have a unit test that fails on the old code. `ai-check` run from another folder prints the same lines as `npm run qa -- ai-check` from the platform folder. `run` started from a folder whose `playwright.config.ts` throws ran the Release Demo's 9 approved tests against demo V2, and all passed. The integration tests pass.

**Known limitations (T9b):**
- `.env` and `config/` are read from the platform folder. If the platform is ever installed as a package for other users, where their settings live must be decided (Phase 11, with the service layer; Phase 10 keeps the fork model, DEC-052 item 11).
- Four unused defaults still depend on the current folder: `parseEnvFile`'s default path, `loadProvidersConfig`'s default, `createSecretResolutionContext(options = {})` and `DEFAULT_LEDGER_PATH`. Nothing calls them with the default; remove them with the dead code (T14, T15). (three removed in T14, DEFAULT_LEDGER_PATH in T15)

**T9c done (2026-12-13):** CI token, demo app request limit and runner test writes (audit A11, A17, AGENTS rule 7). `ci.yml` has a top-level `permissions: contents: read` (the integration job's own block is gone), and every `actions/checkout` step sets `persist-credentials: false`, so the token is not kept for `npm ci` scripts and the Playwright tests; a green CI run on the pushed commit was confirmed. The Release Demo's `readForm` destroys the request once the body passes `MAX_BODY_BYTES`, so the rest of an oversized upload is never read; the new demo app test fails on the old code, where the server read all 20,971,582 bytes. `runner.test.ts` runs the fixture projects from a copy under `os.tmpdir()` (without their `artifacts/` folders, with a `node_modules` junction), so it writes nothing under `tests/fixtures`.

**Known limitations (T9c):**
- An oversized request to the demo app now gets a closed connection (the client sees a socket error), not the 400 page; accepted, since only a broken or hostile client sends one.
- Two unit tests still write into the repository and delete their folders afterwards: `tests/unit/test-execution/run-id.test.ts` (`test-temp-run-id/`) and `tests/unit/model-providers/budget.test.ts` (`tests/fixtures/budget-config-*`); move them to `os.tmpdir()` before the close review (T18). (fixed in T18)

**T9d done (2026-12-13):** line endings stay the same on every computer. A new `.gitattributes` stores and checks out text files as LF on every OS (`* text=auto eol=lf`) and keeps `project-data/` byte for byte (`project-data/** -text`), because document copies are named by the hash of their exact bytes and plans record the hashes of requirement documents and candidate tests. No code changed: the platform still hashes exact bytes, and the index did not change (all tracked files are still stored as LF). A clone of the T9c commit with `core.autocrlf=true` wrote CR bytes into 326 of its 327 files, and 0 of 8 document copies, 0 of 4 requirement documents and 0 of 27 candidates matched their recorded hashes; the same clone checked out with the new `.gitattributes` had no file with a CR byte, and 8/8, 4/4 and 27/27 matched. In that clone a CRLF file added under `project-data/` was stored with its CRLF bytes, and one added under `src/` was stored as LF.

**Known limitations (T9d):**
- Existing working folders keep their old CRLF copies, and `git status` does not list them. Run this once in every existing working folder, right after committing .gitattributes and before any other `git add`: `git rm --cached -r -q .` then `git reset --hard`. It rewrites every tracked file from the commit (ignored files such as `.env` and untracked files are not touched). It discards every uncommitted change, staged or not, so commit first, naming the files (`git add .gitattributes docs/IMPLEMENTATION_PLAN.md docs/PHASE_8_PLAN.md`), not with `git add -A`, which could stage an old CRLF copy under project-data/ with its CRLF bytes. If `git reset --hard` fails (for example a file in use on Windows), the index may be left empty: close the program and run `git reset --hard` again before any other Git command. Until this is done, a later `git add` of an old CRLF copy under project-data/ stores its CRLF bytes.
- Files under project-data/ are not normalized by Git. A platform-written file committed with CRLF by mistake keeps its CRLF bytes and breaks its hash. Check with `git ls-files --eol project-data | Select-String 'i/crlf'`: only requirement documents and their copies in documents/sources/ may be listed.
- A requirement document saved with CRLF keeps its CRLF bytes in Git, so its hash is the same on every OS; saving it later with LF creates a new document version.

**T10a done (2026-12-14):** the AI adapter is chosen from config and passed in (audit C item 10). `LifecycleContext` has a required `adapter`, and `executeRequest` sends the request through it; an adapter whose type differs from the provider's gets the same PROVIDER_NOT_FOUND error as before ("No adapter for …") and is not called. `globalAdapterRegistry` is deleted: the exploration loop, the planner, the proposer and `ai-check` pass their adapter with each request, so two AI operations in one process (the Phase 11 server) cannot swap adapters. The rule "only the openai-responses adapter is supported" is now only in `createAdapterForProvider` (`src/model-providers/adapter-for-provider.ts`). `loadAiSetup` returns its adapter, which explore, plan and `requirements propose` use unless a test passes one; `ai-check --live` uses it too and keeps its own message. A test that runs two requests at once with their own adapters, and a test that `loadAiSetup` returns the adapter, both fail on the old code.

**Known limitations (T10a):**
- The `AdapterRegistry` class (`adapter-interface.ts`) has no production use now, only its own tests. It is not in an audit C group; remove it with the dead code in T14. (removed in T14)

**T10b done (2026-12-14):** `ai-check` uses the shared AI setup (audit C maintainability item 3). `src/cli/ai-setup.ts` has two steps: `inspectAiSetup` gathers the secret context, the first enabled provider, whether its key is present, the budget result and the adapter choice, and refuses only if the provider config cannot be loaded or no provider is enabled; `checkAiFacts` returns the first refusal (AI enabled, API key, budget, adapter) or the setup. `loadAiSetup` is both steps, with the same refusals as before; explore, plan and `requirements propose` still call it. `ai-check` prints its status lines from the facts (the offline output is unchanged) and, with `--live`, refuses with `checkAiFacts`'s title before any request, so it refuses exactly when the other AI commands would, for the same reason. `runRequestGate` still checks again inside each request (DEC-038). Changed `ai-check` messages: "Cannot load AI provider configuration" is now "AI check refused: cannot load AI provider configuration"; "No enabled provider in config/ai-providers.json" (and "Invalid provider configuration", which could not happen) is now "AI check refused: no valid enabled provider in config/ai-providers.json"; "Live check supports only the openai-responses adapter, not <type>" is now "Live check refused: only the openai-responses adapter is supported, not <type>". Two tests that compare `ai-check`'s refusals with `loadAiSetup`'s fail on the old code.

**T10c done (2026-12-14):** the OpenAI key goes only to the official address or to an address the user sets in `.env` (audit A3, DEC-047). `createOpenAIAdapter` takes its base URL (default `https://api.openai.com/v1`) and always passes it to the SDK, so the SDK never reads an inherited `OPENAI_BASE_URL`; `providerConfig.baseUrl` is ignored. `createAdapterForProvider` decides the address: a `baseUrl` in `config/ai-providers.json` is refused; else `AI_PROVIDER_<ID>_BASE_URL` from `.env` (never the process environment) is used if it is an `https://` address without a user name, password, query or fragment, and refused otherwise; else the official address. These refusals are the adapter refusal of the shared setup, so explore, plan, `requirements propose` and `ai-check --live` stop before any request. `ai-check` prints `Endpoint:` after the `API key:` line, with the address and its source (`official` or `from .env AI_PROVIDER_<ID>_BASE_URL`), or `not usable (<reason>)`. `.env.example` shows the optional variable, commented out. Seven tests fail on the old code, among them a real SDK client with a stubbed `fetch` and `OPENAI_BASE_URL` set to a decoy, and a request through the adapter from `inspectAiSetup` that goes to the `.env` address it reports.

**Known limitations (T10c):**
- The OpenAI SDK still reads other settings from the shell: `OPENAI_ORG_ID`, `OPENAI_PROJECT_ID`, `OPENAI_CUSTOM_HEADERS`, `OPENAI_LOG`, `OPENAI_ADMIN_KEY` and `OPENAI_WEBHOOK_SECRET`. None of them changes the address. Out of scope for T10c.
- The config loader drops a `baseUrl` that is not a string (for example a number) instead of refusing it; the key then goes to the official address.
- `docs/AUTHENTICATION_AND_CREDENTIALS.md` does not list `AI_PROVIDER_<ID>_BASE_URL` yet (docs drift, T17). (fixed in T17)

**T11a done (2026-12-14):** test files in a project folder outside the repository can find `@playwright/test` (found while verifying S7). The runner gives the Playwright process `NODE_PATH` set to the platform's `node_modules`, followed by the parent's `NODE_PATH` when it has one. It is set after the role variables, so a role variable named `NODE_PATH` cannot replace it. Playwright's worker processes inherit it, so `validate`, `run` and `run --release` run a project's tests with no link or copy in the project folder. Test files inside the repository load as ES modules, which ignore `NODE_PATH`, so nothing changes for them. The whole-pipeline test no longer links `node_modules` into its temporary folder, and first checks that `@playwright/test` cannot be found from that folder. On the old code 7 of its 9 tests fail: validate finds no tests, and `run --release` prints "Cannot find module '@playwright/test'". Two runner unit tests also fail on the old code.

**Known limitations (T11a):**
- A project folder whose own or a parent folder's package.json says `"type": "module"`: its test files load as ES modules, which ignore `NODE_PATH`, so they still cannot find `@playwright/test`.
- A project folder inside a tree whose `node_modules` already has `@playwright/test`: Node finds that copy before `NODE_PATH`, so the tests use it instead of the platform's.
- A tsconfig `paths` alias to `@playwright/test/index.mjs` would cover both cases, but CommonJS test files would then need Node 22.12 or later (to `require` an ES module), and the user runs Node 22.11.
- `NODE_PATH` points at `<platform>/node_modules`; an install where npm puts `@playwright/test` elsewhere is not supported.

**T11b done (2026-12-14):** a project folder's name no longer has to equal its project ID (C item 5). `loadProject` takes an optional `workspace`, the project folder itself: it is used as given, and the config's `projectId` must equal the `projectId` argument (the folder name is not compared); without it nothing changes. `requirements import`, `requirements propose` and `requirements review` pass the folder of the config they loaded, as `run`, `plan` and `release` already did. The whole-pipeline test now uses a folder named `client-copy-of-release-demo`; on the old code its 9 tests fail, first at V1 import with "Project 'release-demo' not found at …". Three `loadProject` unit tests and a `requirements propose`/`review` CLI test also fail on the old code.

**Known limitations (T11b):**
- The requirements and proposals functions still read and validate the project config again (C item 5); they now find it through the folder the CLI passes.
- `loadProject` uses a given `workspace` with no containment or real-path check; the CLI trusts the config path, as `run`, `plan` and `release` do. Real-path checks are A10 (T11c).
- `createProject` and `projectExists` still look only under `<projectDataRoot>/<projectId>` and ignore `workspace`; nothing in `src/` calls them.

**T11c done (2026-12-14):** a project folder from somewhere else, for example a client's Git repository, can no longer make the platform write outside it through a link (A10). At the end of `loadProjectConfig`, which every command uses to load a project, each folder the platform writes to is checked: the configured `testDirectory` and `artifactDirectory`, and `documents`, `documents/sources`, `requirements`, `requirements/proposals`, `specs/candidates`, `tests/candidates`, `tests/retired`, `observations` and `releases`. If the folder exists, or else its nearest existing parent up to the project folder, its real path must be inside the real project folder; a broken link is refused. A refusal is a `ConfigValidationError` naming the folder, so the command stops before anything is written. Links that stay inside the project, and a project folder reached through a link, still work. This covers the T11b limitation about a given `workspace` for the folders the platform writes to; the project folder itself is still trusted by design. On the old code 14 of the 16 new tests fail: 13 loader tests, because nothing is thrown, and a `requirements import` CLI test, which returns 0.

**Known limitations (T11c):**
- Checked once, when a command loads the project; a link made while a command runs is not caught.
- A link to a single file inside those folders is not checked; `release report` writes `releases/<id>-report.md` with a plain write that follows such a link (to decide in T18). (T18 close review: see `docs/PHASE_8_PLAN.md`)
- `src/documents/atomic-fs.ts` has a similar real-path check for document snapshots; merging the two is not scheduled (audit C maintainability item 8; to decide in T18). (T18 close review: see `docs/PHASE_8_PLAN.md`)
- The list of folders in `src/projects/loader.ts` must be updated when a command starts writing to a new folder.
- Links between platform folders inside the project (for example `tests/candidates` → `tests/approved`) are still allowed and get past the lexical overlap checks in `generate` and `release review --retire`.
- A user who deliberately links `artifacts` to another drive is now refused; there is no setting to allow it.

**T11d done (2026-12-14):** one project's configuration can no longer use another project's credentials from the shared `.env` (A13, DEC-048). At the end of `loadPhase2ProjectConfig`, after the DEC-032/DEC-035 and `storageStatePath` checks, which stay, every role credential variable name must start with the project's prefix: the project ID in upper case, with each `-` changed to `_`, followed by `_` (`release-demo` → `RELEASE_DEMO_`). The first name that does not is refused with a `ConfigValidationError` that names the field (`roles[<i>].credentials.<key>`) and the prefix, never the variable name, and has `[REDACTED]` as its value; a project ID that starts with a digit cannot have roles. Every command that loads a project gets the rule before any browser types a credential; no file under `src/cli/` changed. The committed projects and the CI secrets already follow it. 42 existing tests needed a fixture change: 36 (32 unit, 4 integration) broke only because of a fixture name, and 6 refusal tests were renamed so that each is again refused only by its own check. On the old code 3 of the 5 new tests fail: two loader tests, because nothing is thrown, and a `requirements import` CLI test, which returns 0.

**Known limitations (T11d):**
- Project IDs that extend each other (`shop` and `shop-admin`) can still name each other's variables in one direction (accepted, DEC-048).
- A project can still name a non-project variable that starts with its prefix (project `github` and `GITHUB_TOKEN`); only AI provider keys are blocked by name (accepted, DEC-048).
- A project ID that starts with a digit, or a project ID `ai-provider` or starting with `ai-provider-`, cannot have roles (accepted, DEC-048).
- Some older refusal tests (`AI_PROVIDER_` names, mixed-case or invalid names) now fail for two reasons, their own and the prefix; their names cannot be made to fit (to review in T18). (T18 close review: see `docs/PHASE_8_PLAN.md`)

**T13 done (2026-12-15):** the browser boundary of DEC-049, as the user approved it on 2026-12-15 (T12) with three choices: keep `--allowed-origins` and add `exploration.requestHosts` (Rule 2 option A); `signInPages`, defaulting to `baseUrl`, with the-internet set to `["/login"]`; and the guard only in newly generated tests. The exploration gateway passes on only the result, error, code, page and snapshot sections, writes other tabs and dialogs as one fixed line, withholds every iframe's content, accepts as element targets only references from the latest snapshot (outside iframes), and lets credential placeholders be typed only on a sign-in page. Every newly generated test blocks page navigations to other hosts, records redirect steps there, fails at the end if a page left the allowed hosts, and types credentials only on a sign-in page. During the task the user also approved one addition to the prompt's guard: a non-GET page navigation (a form post) is fetched without following redirects, and a redirect to another host is blocked, because routing does not see redirects and a 307 sent the post body to the other host. Redaction covers the two YAML forms, and `generate` scans code outside comments and strings and plan data unescaped.

**Known limitations (T13):**
- Tests approved before T13 (19 generated and 3 smoke tests) have no browser-boundary guard. Each gets it only when it is planned, generated, validated and approved again; migrating them is a separate task, to be scheduled by the user (DEC-049). (accepted by the user on 2026-12-19; see DEC-049)
- Existing candidates must be regenerated (`generate --replace`) before `validate` or `approve` accepts them.
- The gateway uses the last page address it saw; a page that moves on its own before a credential is typed is an accepted gap (DEC-049).
- A key pressed while focus is inside a frame is not blocked (`browser_press_key` has no target; accepted, DEC-049).
- `--allowed-origins` does not cover WebSocket connections or redirects (accepted; the page-address check covers pages).
- Blocked requests during exploration show only as a console error count; find a site's extra hosts in a normal browser's network panel.
- The guard checks only the first answer to a form post: a 307 or 308 chain that passes through an allowed host before leaving is recorded and fails the test, but its body is not stopped (not tested).
- The server's `### Error` section is passed on as it is; a Playwright error that describes an element (for example an `<iframe src=…>` that intercepts a click) could name another host (not tested).

**T14 done (2026-12-18):** dead code, part 1 (audit C groups D2, D4, D5 and D6, the `AdapterRegistry` class and three unused default parameters). `src/` lost 2,495 lines and gained 12: the message and request validation that was never wired in (including `model-providers/validation.ts`), unused predicates, builders and error classes, the test-only requirement mutators and the duplicate requirement validators, parser functions and types, the small project and document leftovers, and `DEFAULT_ENV_PATH` and `DEFAULT_PROVIDERS_CONFIG_PATH`. The fake AI adapter moved from `src/` to `tests/helpers/fake-adapter.ts`. The tests lost 3,443 lines and gained 343 (139 of them the moved fake adapter): 252 unit test cases whose subject was a deleted symbol are gone, 38 were rewritten to check the live code without a deleted helper, and 2 import tests were added (a snapshot path that escapes the documents folder; earlier history entries kept, newest first). Unit tests went from 2,161 to 1,911. The table of registry rules and the tests that now cover them is in the T14 report.

**Known limitations (T14):**
- `ParseContext.documentsDir` and `ParseContext.snapshotPath` are no longer read (only the deleted `parseRequirementDocument` used them); `importRequirements` still fills them in.
- The `update` and `retire` branches of `applyRequirementChange` (with `applyRetireChange`) run only in tests; production calls it only with `type: 'register'` (`acceptProposedRequirement`). Remove them or give them a caller when the registry mutation code is next changed (audit C maintainability item 4).

**T15 done (2026-12-18):** dead code, part 2 (audit C group D1, the frozen usage ledger, allowed by DEC-044). `src/` lost 1,119 lines and gained 6 (comments only): `model-providers/ledger.ts` (the ledger's persistence, lock file, reset and safety checks) with its barrel exports, and the per-attempt reservation helpers `ReservationResult`, `isWindowExpired`, `generateReservationId`, `createReservation`, `reconcileReservation` and `calculateTotalReservation`. The tests lost 1,400 lines and gained 2: all of `ledger.test.ts` (84 cases, including the two-process lock test that was skipped on Windows) and 12 cases whose subject was a deleted helper (usage 7, budget 4, estimation 1); one setup line in `usage.test.ts` now builds its reserved value as a plain object. Unit tests went from 1,911 passed and 1 skipped (Windows) to 1,816 passed and none skipped. AI budgets are still counted per run in memory from `config/ai-budget.json` (DEC-039). `.gitignore` no longer lists `.test-ledger-*/`; `.qa-platform/` stays ignored.

**Known limitations (T15):**
- ReservedUsage, ReservationReconciliation and RequestUsageMetadata.reserved (usage.ts) are no longer created by anything; remove them when the usage types are next changed.
- The comment above `ReservedUsage` ("They are reconciled against observed usage when the response arrives") is no longer true; it goes with those types.
- AGENTS.md (the Phase 3 and CI-mode lines) still names the usage ledger as deferred; T17 rewords it. (fixed in T17)

**T16 done (2026-12-18):** release runs in CI (DEC-050). On 2026-12-18 the user chose download and import over CI committing or opening a pull request, so CI's token stays read-only. A new, manually started "Release run" workflow (`.github/workflows/release.yml`, inputs: project and release ID) runs `run --release <id> --ci-run-url <address>` and then `release report`, fails when either fails, and uploads the updated release record, its report and the runs' `results.json` and logs (never the HTML report, traces or test output). Run summaries carry an optional `ciRunUrl`, which `release report` shows. The new `release import-run` command checks a downloaded record and appends only its new runs to the local record; the user then runs `release report` and commits (README, "Release runs in CI"). Unit tests went from 1,816 to 1,847.

**Known limitations (T16):**
- The Release run workflow starts Release Demo V2; update it when a new demo version is added.
- The job's time limit (about 20 minutes) is shorter than the runner's own (30 minutes); a run cut off by the job leaves a blocked placeholder run.
- The workflow was not run by the agent; the user runs it once after the commit (see the T16 report). (run by the user on 2026-12-18: passed, recorded in commit ef8037e)

**T17 done (2026-12-18):** docs match the code (documentation only; no code, test, workflow, config or project data changed). README, AGENTS.md, `.env.example`, `ARCHITECTURE.md`, `PROJECT_SPEC.md`, `AUTHENTICATION_AND_CREDENTIALS.md` and `docs/demo/DEMO_RUNBOOK.md` now say: JSON files and Git (no SQLite, no migrations); one AI adapter (OpenAI Responses, first enabled provider, key from `.env` only, DEC-047 address rule); the real project folders and `src/` folders; the scenario lifecycle from `SCENARIO_STATUSES`; which parts are deferred or not built (service layer, orchestrator, AI failure analysis, `storageState`, blocker detection, scheduled release runs); and every CLI command (README "Commands"), with the Windows `npm.cmd` form. `DECISIONS.md` got the four T17 edits (DEC-010 note, bold lead-ins in DEC-048 and DEC-050, a DEC-049 consequence on form posts). Unit tests unchanged at 1,847.

**Known limitations (T17):**
- `npm test` and `npm run test:integration` run the integration files in parallel, unlike CI (DEC-046); the docs say to prefer `npx vitest run tests/integration --no-file-parallelism`. Changing the scripts is a `package.json` change for a later task.
- The README "Commands" section and the `ARCHITECTURE.md` §3.1 list are kept in step with `help` by hand; nothing checks them.
- The `ARCHITECTURE.md` §2 diagram still draws the Application Services and Orchestrator nodes (target design); the line under it says they are not built.
- AGENTS.md "Project structure" (outside the sections T17 covered) does not list `config/` or `demo-apps/`.
- `ARCHITECTURE.md` §3.4's adapter responsibilities (capability checks, schema lowering, continuation state) were not re-checked one by one against `src/model-providers/openai-adapter.ts`.

**T18 done (2026-12-19):** Phase 8 close review. Two fixes: `release report` gives FAIL, with a `not run` row, when a scenario approved before the latest run finished is missing from that run, also in a first release or when it was approved after the baseline run (audit B2); and `checkTargetReachable` uses `node:http` or `node:https` with `agent: false`, so every check opens its own connection and an idle connection from an earlier check can no longer hide a server that refuses new ones (audit B8). Two test-folder changes: `run-id.test.ts` and the "Budget config loading" block of `budget.test.ts` now use a folder from `mkdtemp` under `os.tmpdir()` instead of writing into the repository (AGENTS rule 7). The new tests fail on the old code, and the Release Demo's v1 and v2 reports still give PASS (checked on a copy). The close review ("T18 close review" in `docs/PHASE_8_PLAN.md`) gives every audit finding a status: fixed, accepted with a reason, or moved to Phase 9 or 10. The user decided two things on 2026-12-19: B1's `propose` part moves to Phase 9 (item 1), and the 22 tests approved before T13 are accepted without the browser-boundary guard (DEC-049). Exit criteria and their evidence: 1 T2; 2 T3, T4; 3 the close review; 4 T16 and the Release run of 2026-12-18; 5 T17, T18. Phase 8 is done; a green CI run on this commit was confirmed. Unit tests went from 1,847 to 1,852.

**Known limitations (T18):**
- Hand-written tests with no scenario (for example `smoke.spec.ts`) are still found missing only against the baseline run.
- A test approved after the latest run finished is not counted until the next run; runs have no start time, so `finishedAt` is used.
- A test approved but not yet pushed when a CI Release run starts is missing from that run, so after `release import-run` the report gives FAIL with `NOT RUN`; push approvals before starting the workflow.

**Phase 9 demo milestone: Demo task 1 (2026-12-20):** multi-actor tests on the Service Desk demo website, for the demo on 2026-12-22. The website (`demo-apps/service-desk/`, built independently from the documents, `npm run demo:service-desk`, http://localhost:4320) and its documents (`project-data/service-desk/docs/`, SD-001 to SD-025, journeys J01 and J02) are copied in unchanged. The new project `service-desk` has five roles, one per account, with DEC-048 variable names (`SERVICE_DESK_*` in `.env.example`). Three hand-written test files in `project-data/service-desk/tests/approved/` (J01 approved and booked, J02 rejected, access rules) sign in each actor in its own browser context, carry the request number from one actor to the next and check only rows and items that hold that number. They are a deliberate exception to "Only `approve` writes to `tests/approved/`" (AGENTS.md): hand-written for this demo and to be replaced by generated tests in Phase 9 task P16. When a test fails, `run` prints a "Failed tests:" list with the step it failed at (the failing `test.step` and its failing nested steps, joined with ›), `run --release` records it in the release record (optional `failedStep`), and `release report` appends it to its `REGRESSION:` lines in the console and in the report file. Each of the three demo bug switches makes `run` fail at a step of the actor it affects. Release `v1` of the project (one clean run, report PASS) is kept in `project-data/service-desk/releases/`. Unit tests went from 1,852 to 1,863.

**Known limitations (Demo task 1):**
- worker1 and worker2 are separate roles (`worker1`, `worker2`) only because a config role holds one account today; DEC-051 (Phase 9) separates actors from roles. (fixed in P4)
- The hand-written tests have no DEC-049 browser guard (the app is on localhost only). (moot after P16: the files are in `tests/retired/`)
- The Service Desk project is not in CI yet; it joins in Phase 9 task P8. (fixed in P7+P8)
- The hand-written tests have no plan or scenario, so `release create` and `release report` list SD-001 to SD-025 under "Needs tests", and a missing test file is found only against the baseline run (T18). (fixed in P16: the files are in `tests/retired/`)
- README "Project Structure" still describes `demo-apps/` as the Release Demo app only. (fixed in P1)

**Phase 9 task P2 (Phase 8 end-check fixes, 2026-12-23):** four gaps found in the Phase 8 end check (2026-12-19) are closed. `generate` never renders or writes a scenario whose status is `approved`, `rejected` or `retired`, with or without `--replace`: it is listed as skipped with the reason `<status>: candidate files of decided scenarios are not regenerated`, before the "exists; use --replace" check; a plan whose scenarios are all decided writes nothing and returns 1. Every `run` (with or without `--release`) now checks the plans before Playwright starts and prints one warning per approved scenario whose approved test file is missing, with its workspace-relative path, then one line saying that `release report` lists such tests as not run; a plan file that cannot be read gives one warning with the reason, and the run, its exit code and its release record are unchanged. A project without plans (Service Desk) gets no warning. `countRunRequest` and the exploration loop's token limits (output, input, and a budget-gate refusal before any request) have tests, and `tests/unit/ci-workflow.test.ts` checks `ci.yml` as `release-workflow.test.ts` checks `release.yml`: read-only permissions, `persist-credentials: false` on every checkout, no HTML report, test output or trace in any upload, no `${{` in a `run:` block, and no secrets in the integration job. Unit tests went from 1,863 to 1,883.

**Known limitations (P2):**
- `countRunRequest` counts unknown input usage as zero, which under-counts a request that was actually sent and goes against the rule in `src/model-providers/usage.ts` ("never replace unknown values with zero"); a safer rule is the pre-flight input estimate. Fix LATER.

**Phase 9 task P1 (2026-12-23):** the final Phase 9 plan (`docs/PHASE_9_PLAN.md`) and DEC-051 are recorded, with an "Amended in part by DEC-051" line in each decision it amends. The stale lines in AGENTS.md, README.md, `ARCHITECTURE.md` and this document are fixed: Phase 9 is current, Phase 10 is the handover phase and Phase 11 the local UI (DEC-051 item 16), and the green CI runs are recorded as confirmed.

**Phase 9 task P4 (2026-12-24):** actors and roles in the config (DEC-051 items 1 and 2, D2d). A config lists any number of `roles` (labels) and `actors` (accounts, each with one role, optional `aliases`, `credentials`, optional `publicKeys` and `storageStatePath`). After loading, every reader uses one list, `config.actors`; an old-shape config, whose roles hold the credentials, gets one actor per role with the same ID, and all of its credentials stay secret. A config that mixes both shapes is refused. Placeholders are `{{credential:<actorId>.<key>}}`. With `actors`, `username` is public by default: `generate` no longer refuses it, the exploration gateway types it without scrubbing it, and `validate` does not redact it; `publicKeys: []` keeps it secret, and a password, secret or token can never be public. The planner is told each actor's ID, role, aliases and placeholder names, and accepts a sign-in by any actor with the requirement's role. `run` and `run --release` name the actor of a missing variable. `requirements import` warns about a `Role:` that is not a configured role. Service Desk has four roles and six actors, with the new account customer2 in the demo app. The SauceDemo config moved to the new shape too, with the same IDs, variables and `storageStatePath`, approved by the user: its role ID `standard_user` is spelled like the username, so `generate` refused every SauceDemo sign-in scenario while usernames were secret, and DEC-051 item 2 makes them public only in the new shape. The release-demo and the-internet configs are unchanged. Unit tests went from 1,883 to 1,923.

**Known limitations (P4):**
- The Service Desk registry still holds the requirements of the five-account document; it is refreshed in P10 (DEC-051 item 15). (done in P10)
- `createProject` (`src/projects/service.ts`) still writes only old-shape configs.
- The planner is not told the actors' public values yet. (fixed in P5)
- The explorer is not told the actors' public values yet. (done in P13)

**Phase 9 task P5 (2026-12-24):** multi-actor scenarios, the core (DEC-051 items 1, 2, 6, 7 and 12). A scenario may list `actors`, and each step then names its actor; a new action `save` reads a value from the screen with a template from the requirement text (`Request <number> has been submitted.`), and `{{saved:<name>}}` and the run marker `{{run}}` are allowed in typed values and expected text. The generated test opens one browser context per actor when the actor first acts, with the DEC-049 guard on each, keeps it until the test ends, names every step after its actor and allows 30 seconds per actor, at least 60. The rules are in `src/planning/scenario-rules.ts` and are applied by the planner and by the generator. The planner's answer schema stays strict (the new fields are nullable), an answer without them still parses, and the planner is told each actor's public credential values. New optional config field `runMarkerLabel` (default `qa-run`). Scenarios without actors render byte-identically: `tests/fixtures/generator-golden/` holds the output for the 19 approved scenarios, made before the change. An integration test generates, validates (3 of 3, with three request numbers and markers), approves and runs a hand-written two-actor Service Desk plan, and shows that the guard fails a test whose second actor leaves the allowed hosts. Unit tests went from 1,923 to 1,985.

**Known limitations (P5):**
- Markers in addresses, and acting on the row that holds a value, follow in P6 (done); exploration records that name an actor follow in P13 (done in P13).
- A `save` pattern is anchored to the element's raw text, so a message with spaces or line breaks around it in the HTML source is not found, and the step fails with the saved name. Fix LATER, before a client app needs it. (fixed in P6)
- The planner does not refuse checks on fixed record numbers, counts or empty lists; its instructions forbid them, and the check in code follows in P15 (DEC-051 item 12). (done in P15, for journey scenarios)

**Phase 9 task P6 (2026-12-24):** rows, addresses and new checks, for scenarios with actors only (DEC-051 items 4, 6 to 10 and 12; D3a, D2a/D3b, D5, D23, and the typographic part of D13b). A step may carry `within`: the row or list item that contains a saved value or the run marker. A `goto` and a url check may hold `{{saved:<name>}}` after a literal path, once the same actor has seen the value, or when the next step checks that access is denied; url checks compare the path only. New checks: hidden, disabled, field value, count and order. New action `back`. `wait` on a check opens the page again every second, for up to 10 seconds, after another actor's step. A `save` accepts spaces and line breaks around the message, and a curly quote or dash in an expected text matches the other forms of the same mark. The planner and the generator apply the same rules (`src/planning/scenario-rules.ts`), and `approve` shows the new checks to the reviewer. Three choices to know:
- A hidden element's locator may have been observed by any actor, not only the step's own, because it is hidden for that actor by design. This departs from DEC-051 item 7.
- A row is found with `filter({ has: page.getByText(…) })`, not `hasText`: Playwright joins the cells of a row without a space (`REQ-0001Fix kitchen tap`), so a whole-word `hasText` never matches a Service Desk row. The order check reads `innerText` for the same reason.
- "At most N" is no sighting of a saved value, because it also passes when nothing is there.

An integration test generates, validates (3 of 3), approves and runs a hand-written four-actor Service Desk plan in which the work comes back to customer1; a second scenario runs Back, field value, count, order and hidden. Unit tests went from 1,985 to 2,053.

**Known limitations (P6):**
- A hidden check passes on a page that has not opened yet, and a target hidden inside a row passes when the row is missing. The planner is told to check first that the right page is open; the reviewer checks it too.
- `wait` does not reload a page whose address has a `#` part, because the browser stays on the page. Fix LATER, before a client app needs it.
- Curly quotes and dashes in a scenario without actors render as before, and are not matched in their other forms.

**Phase 9 tasks P7 and P8, done as one task (2026-12-24):** the multi-actor safety net, and Service Desk in CI. `tests/integration/pipeline/service-desk-pipeline.test.ts` is the multi-actor twin of the T3 pipeline test: a fake AI returns a fixed plan with the approved journey, the rejected journey and the access rules (at least one access-denied check for each of the four roles), the real planner, generator, three-run validation, approval and release commands do the rest, and the test serves the Service Desk app itself. Release v1 gives PASS. With the switch `no-worker-notification`, release v2 gives FAIL with one regression, whose `REGRESSION:` line names worker1's notification step; `rejected-visible-to-worker` and `wrong-booking-time` each fail one journey at the step of worker1 and of customer1. The requirements are a fixed copy in `tests/fixtures/service-desk-pipeline/`, so P10's document switch does not move the test. CI runs it in the integration job, without secrets. The approved-tests job of `ci.yml` starts Service Desk and runs its approved tests with one secret per account variable (twelve), and `release.yml` accepts the project `service-desk`. Nothing in `src/` changed. The two tasks became one because P5 and P6 had already proved the generator in real browser runs; committing generated Service Desk tests and retiring the hand-written ones moves to P16, where tests planned by the real AI replace them, so no committed plan claims an exploration that never happened. Unit tests went from 2,053 to 2,061.

**Known limitations (P7+P8):**
- The Service Desk tests that CI runs are still the hand-written ones, under the Demo task 1 exception, until P16. (fixed in P16: the files are in `tests/retired/`)

**Phase 9 task P9 (2026-12-24):** requirement registry, B1 and cleanup. `release create` now counts an active requirement whose recorded source hash is not its document's current version as present when its source text is still in that version: the lines of its `lineRange` in the old snapshot, without blank lines around them, must appear in the current snapshot as consecutive whole lines, and only spaces and tabs inside or around a line may differ. Otherwise, or when a snapshot cannot be found or read, it stays `missing`, as before. So a requirement accepted from an AI proposal no longer shows as missing after `requirements propose` on a changed document, its tests are not flagged, and a failure in one of them is a regression again. The registry is not written, and the release record keeps the recorded hash. Cleanup (audit C items 4 and 6), without a change in behaviour: import and register share one helper that copies, stamps and saves the registry; the `update` and `retire` branches of `applyRequirementChange`, which only tests used, are removed; `importRequirements` and `parseRequirementBody` are split into steps; and `ParseContext` loses `documentsDir` and `snapshotPath`, which nothing read.

Existing tests deleted or changed in P9 (for exit criterion 7):
- Deleted from `registry.test.ts`, because they tested only the removed branches: "should reject retired-ID reactivation on update", "should successfully retire via applyRequirementChange", "Test A: should reject cross-document ownership conflict via applyRequirementChange" and "Test B: should successfully update requirement and preserve history via applyRequirementChange". The import tests check the same rules; two new import tests check the details they did not (both documents named in the conflict message; the priority, source document and reason in the history, and the retirement reason).
- `proposals.test.ts`: the setup of "acceptance fails if proposed ID was previously retired" and "retry fails when existing requirement has different status (retired)" writes the retired requirement into the registry directly, because the `retire` branch is gone. Their assertions are unchanged.
- `parser.test.ts`: the `createContext` helper drops the two removed `ParseContext` fields.

Unit tests went from 2,061 to 2,086: 4 deleted, 29 added.

**Known limitations (P9):**
- An AI requirement whose source text changed stays missing and flagged in every release; moved to Phase 10, confirmed in P19 (moved after Phase 10, DEC-052 item 13). Until then, confirm it with `release review --confirm` in each release.
- Authored documents, a rare case: a new document version was added but its import did not complete. A failed `requirements import` restores `documents.json`, so this needs a failed restore, a killed process, or `requirements propose` run on an authored document. Requirements whose text is unchanged now count as present, instead of all being missing. The last requirement of a document that ends with a line break still counts as missing, because its recorded line range ends one line after the text.
- Authored documents, another rare case: a block that is still word for word in the document but is no longer parsed, for example because it is now inside a fenced code block, counts as present. A changed heading level changes the text of the heading line, so that requirement stays missing.

**Phase 9 task P10 (2026-12-24):** import of the client's screen-requirements format. A document entry of a project config may have `"kind": "screen-requirements"`. `requirements import` then reads screens, appendices and acceptance criteria with author-assigned IDs (`docs/client-format/FORMAT.md` §1 and §2), stores each criterion as a requirement and each section's text once in `requirements/sections.json`, and reports what it cannot import with its line. The text of a criterion's own section and the document-level text count as requirement text for quotes and typed values in `plan`, `generate`, `validate` and `approve`. Service Desk uses its client-format document, with SD-001 to SD-025 and its release history kept: 25 criterion items found = 25 imported + 0 criterion problems, 25 IDs found, and 15 sections (13 screens, 1 appendix, 1 document-level). Release v2 lists all 25 as changed (version 1 to 2); the user confirmed the v2 review on 2026-12-24. P3's documents entered the repository in `docs/client-format/`.

Existing tests changed in P10 (for exit criterion 7): `multi-actor.test.ts` and `multi-actor-rows.test.ts` (both the unit and the pipeline files) and `actor-credentials.test.ts` read the old Service Desk registry and config from the frozen copies in `tests/fixtures/service-desk-v1/`. Only the source paths changed.

Unit tests went from 2,086 to 2,131.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- A partial import exits 0: criteria with a problem are listed, the others are imported.
- An ID defined twice: none of its definitions is imported, and the registry keeps an earlier record.
- An item with an ID but no sentence is a criterion problem. A screen number used twice is a document problem, and the texts are kept as one section.
- Priority is medium, because the format has none.
- Criteria have no role, so the role check doesn't apply to them.
- The title is the first 80 characters of the sentence, cut at a word boundary.
- Each cited criterion needs at least one quote from its own sentence. Whether a journey quote counts is for P15. (decided in P15: it does, for the IDs its part cites)
- The criterion sentence counts as a denied outcome, for opening an address the actor has not seen.
- The document-level text counts for every criterion of the document.
- Appendices are sections of their own, not document-level text.
- Text is stored as written and compared with its typographic characters folded. An ellipsis is not folded. `---` separators and comments are not part of a section's text.
- The section ID uses the author's screen number (`<documentId>#S<n>`), so renumbering a screen gives a new section.
- DEC-051's Amends list should add "DEC-043 §1: optional section versions" when P11 adds them. (fixed in P19)

**Known limitations (P10):**
- Typography in checks: P6's typographic widening applies to actor scenarios only. A single-actor check of text written with curly quotes stays exact. This is for P15 or P16 to decide.
- A criterion written with curly quotes and quoted with straight ones is accepted, but `plan` still lists it as not covered, because that comparison did not change.
- The release comparison of sections moved to P11 (done in P11).
- P4 added customer2 to the old Service Desk document without importing it again, so the v1 snapshot in `documents/sources/` has five accounts. The removed file's last text is only in Git (commit `282b719`).

**Phase 9 task P11 (2026-12-24):** import of the client's journeys, and release comparison of screen text. A document entry may have `"kind": "journeys"`. `requirements import` then reads each journey with its actors, preconditions, numbered steps (actor, action, expected result, cited IDs), outcome and alternative paths (`docs/client-format/FORMAT.md` §1 and §3), checks its actor names against the project's actors and its cited IDs against the requirement registry, and stores it with its problems and a content version in `requirements/journeys.json`. It never writes the registry or `sections.json`. A scenario planned from screen criteria records the versions of their sections (`sectionVersions`). `approve` refuses it when one changed since, and `release create` flags an approved test whose screen text changed or was removed since the previous release. Release records also hold the journey versions, and `release create` lists the changed journeys, as information only.

| Document | Journeys | Steps | Paths | Distinct cited IDs | Problems |
|---|---|---|---|---|---|
| `docs/client-format/journeys.md` | 3 | 63 (30, 21, 12) | 9 | 25 | 0 |
| `docs/client-format/example/journeys.md` | 3 | 18 (6, 7, 5) | 3 | 12 | 1 (j1: J03 step 1 names no actor) |
| Service Desk import (`service-desk-journeys`) | 3 found = 3 stored + 0 not stored | 63 | 9 | 25 | 0; every actor matched |

One existing test changed in P11: in `tests/unit/projects/document-kind.test.ts`, "refuses an unknown kind, journeys included" no longer lists `journeys`, and expects the new message.

Unit tests went from 2,131 to 2,185.

The problem kinds:
- `j1`: the first step of a journey with several actors names no actor;
- `j2`: a step names two actors;
- `j3`: the steps are not one numbered list, or have no label;
- `j4`: a journey ID is used twice;
- `j5`: a path without a valid ID of its journey, or with an ID used twice;
- `j6`: a name that matches no actor, or several;
- `j7`: a step's actor who is not on the actor line;
- `j8`: a cited ID that is not an active requirement;
- `j9`: no actor line;
- `document`: a level-2 heading, or text after a journey's `---`, that belongs to no journey.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- A journey with problems is stored with them, and the import exits 0. P15 refuses to plan it. (done in P15)
- A journey ID used twice: no occurrence is stored, and an earlier record is kept as it is, not retired.
- An actor name matches an actor's ID, name or alias, ignoring case.
- A step names its actor with "As <name>, …" or "As the <alias>, …" at its start, or "Sign in (again) as <name>" anywhere in the action. Text in double quotes or backticks never names one. A name also ends at `(` and `;`. "As A and B, …" names both when B is on the actor line.
- Two actors in one step (`j2`) are compared after matching, so an alias and an ID of one actor are not a problem.
- An unknown name is reported where it is written, not again at each step that inherits it. `j7` is not checked in a journey without an actor line.
- An entry of a cited bracket group that is not an ID, such as a range, is reported by `j8`.
- No import order is enforced: journeys imported before the screen document report every cited ID, and importing them again clears that without a new version.
- The journey key is `<documentId>#<journeyId>`.
- A section counts as changed or removed compared with the previous release record, so the first release with a snapshot flags nothing.
- A test planned at a changed section's current version is not flagged. That exception is for changed sections only: a removed section always flags its tests.
- A changed section changes no requirement's classification.
- A test that newly fails in a release where one of its sections changed or was removed is reported as "affected by requirement change", not as a regression.
- `approve` refuses a scenario whose recorded section version is not the current one, or whose section was removed.
- The document-level section is not recorded in scenarios: its text changes with every edit, so it would flag every test.
- From P10: a second criteria list in one section is still imported.
- **For the Amends list:** DEC-043 §1, §3 and §6 gain optional section and journey versions, and tests flagged by changed screen sections; scenarios gain the optional field `sectionVersions`. DEC-043's "Amended in part" line was fixed in P19.

**Known limitations (P11):**
- A change in the document-level text, which holds test data, never flags a test.
- The first release with a section snapshot flags nothing for sections.
- Alternative paths have no parsed actor.
- `release create` does not notice a deleted `sections.json` or `journeys.json`: the new record then has no snapshot, and the next one is a first snapshot again.
- From P10's audit: P10's denied-outcome rule is broad. Any part of a cited criterion's sentence counts as a denied outcome. P15 or P16 should limit it to the denial clause.

**Phase 9 task P12 (by the user, 2026-12-24, at commit `618468c`):** local import of the client's documents, in a private project outside the repository. Counts only:
- **Screen document:** 210 items found = 210 imported + 0 criterion problems; 210 IDs found; 23 sections; 0 problems.
- **Journeys:** 19 found = 19 stored + 0 not stored; 3 with problems; 125 steps, 27 alternative paths, 179 distinct cited IDs; 6 problems (`j1`: 1, `j3`: 1, `j6`: 4).
- No aliases were needed.
- The 6 problems are findings about the documents: a journey written as a table, names of people who aren't supplied accounts, and one first step that names no actor. P15 refuses to plan journeys with problems.
- This meets exit criterion 1's local half.

**Known limitations (P12):**
- Text written after the names on a journey's actor line is read as part of the last name; it is still reported as `j6`.
- A journey's stored problems are a snapshot from its last import, so P15 must check them again at plan time, or require a fresh import. (done in P15: checked again at plan time)
- The parser splits a step at the first `→`, even without spaces.
- A step that starts with "As" (any case, no comma needed) takes the following words as an actor name; a wrong name is reported as `j6`.
- A bracket group is split on commas only, so an entry that is not an ID (a range, or a `;` list) is reported as `j8`, and is also counted in "distinct cited IDs".
- P11 has no explicit test that old plan files load, and no new "prints exactly as before" test; existing tests cover both.

**Phase 9 task P13 (2026-12-24):** explore as one actor (DEC-051 items 1, 2 and 7). `explore` has the option `--actor <actorId>`: a project with one actor uses it by default, and a project with several must name one. `explorationSetup` (`src/cli/exploration-setup.ts`) builds what one actor's exploration may type, what is scrubbed and what the agent is told; P14 calls it once per agent. The gateway types only the exploring actor's values, refuses any other placeholder before a browser call, and scrubs every actor's secret values. A requirement-guided agent is told its actor, role, public values and own placeholders. The observation record is version 3 and names its actor; version 2 is still read, and the planner's per-actor rule from P5 is unchanged. Exit criterion 5's evidence: the exploration half is the test "refuses actor A's placeholder in actor B's exploration, types B's, and scrubs A's password from what the AI reads" (`tests/unit/exploration/explore-actor.test.ts`), run through the real `explore` command with a fake AI and a fake browser connection; the generated-test half is P5's test that actor B can never type actor A's placeholder (`tests/unit/planning/multi-actor.test.ts`, refused case "another actor's placeholder"). Unit tests went from 2,185 to 2,200.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- `--actor` is required when a project has several actors, which changes SauceDemo's and Service Desk's `explore`.
- Such a project can't explore anonymously.
- A project with no actors writes a version 3 record without `actor`.
- Version 3 without `actor` is accepted, and counts for every actor.
- Other actors' secrets are scrubbed (`scrubOnly`), and their public values are neither typed nor shown.
- The agent is told only its own actor's public values.
- The refusal of an unknown placeholder now reads "not this exploration's actor, or no such key, or its value is not set in .env".
- **For the Amends list:** DEC-051 item 7 gains a consequence line.

**Notes for P15:** the planner message doesn't show which actor each observation belongs to. (done in P15)

**Notes for P18:** the private config's `baseUrl` and `allowedDomains` are placeholders. If the client's test usernames are real people's email addresses, set each actor's `publicKeys: []` (DEC-051 item 2) before any AI run.

**Phase 9 task P14 (2026-12-24):** journey exploration, one AI agent per actor (DEC-051 items 1, 2, 7 and 10; D14b). `explore --journey <journeyId>` explores one imported journey. The actors take turns in journey order; each has its own AI conversation, browser (its own MCP connection), gateway and temporary output folder, all kept when its turn comes again. An agent is offered only its own actor's placeholders, and every goal message is scrubbed of all actors' secret values. The runner (`src/exploration/journey.ts`) sets the order and the limits, saves one version 3 record per agent and removes every browser's folder on success, failure or Ctrl+C; it calls no browser tool itself. The request–tool loop moved from `loop.ts` to the resumable `ExplorationAgent` (`src/exploration/agent.ts`), and `runExploration` is a thin wrapper over it, with the same messages and instructions. An integration test with real Playwright MCP servers and the local Service Desk app shows customer1's request in admin1's browser, and customer1 still signed in on return. Unit tests went from 2,200 to 2,250.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- A turn is a run of consecutive steps by one actor.
- Each turn ends with a full summary that stays in the agent's conversation, and the last one is the record's.
- The journey stops at the first turn that doesn't complete.
- Alternative paths are shown to every agent as context only.
- The plan says limits "per agent and per journey"; P14 built "per turn and per journey", because an agent's work is its turns.
- Default limits: per turn, tool calls max(30, 6 × steps) and AI requests max(15, 5 × steps); per journey, 200 tool calls and 30 minutes. `--max-tool-calls` (1 to 500) and `--max-minutes` (1 to 120) override the two journey limits.
- Every requested tool call counts, refused ones included, so a printed count can be above its limit (for example 31/30).
- When a turn's limit is capped by what is left of the journey, its stop reason is the journey's (`journey_tool_limit`, `budget_limit`).
- `exploration.mode` must be `interactive`.
- The Service Desk config became interactive, which also changes plain `explore --actor` on Service Desk, and gained `signInPages`.
- Records have the optional field `journey`, with the run ID all agents share.
- A journey record's `requirementIds` are the IDs its own agent's steps cite.
- The agent's own placeholders are not scrubbed from its goals: they hold no value, but an actor ID can equal a secret username. Any other actor's placeholder in journey text is replaced with `[REDACTED]`.
- An agent whose later turn threw an error is saved with the stop reason and summary of its last finished turn. Such a record can still say `completed`. (done in P15: `plan --journey` refuses a run in which a turn is missing)
- **For the Amends list:** the observation record (DEC-040 §8) gains the optional `journey` field and new stop reasons.

**Known limitations (P14):**
- The committed `config/ai-budget.json` (20 requests) can't complete J01, which needs roughly 60–80 requests and 400k+ input tokens. (P16 raised it to 160 requests, as `config/ai-budget.json` now says)
- Exploration creates data without a run marker, so repeated runs leave rows with the same title.
- Evidence IDs start at `ev-001` in every agent's record.
- The time limit doesn't cut off an AI request that is already running, as in a single exploration.

**Notes for P15:**
- Find one run's records by `journey.runId`. (done in P15)
- The record's summary is the last turn's. (done in P15: used as it is)
- Key evidence by exploration ID when combining records. (done in P15: evidence is listed per record, and locators count per actor)
- Alternative paths were not performed. (done in P15: the planner is told)
- From P13: the planner message doesn't show which actor each observation belongs to. (done in P15)

**Notes for P16:**
- Raise `config/ai-budget.json` before the live run (for example about 120 requests, 800k input and 80k output tokens), and set a spending cap.
- J01 needs about 95 tool calls.
- The Service Desk config is now interactive.

**Phase 9 task P15 (2026-12-24):** journey planning (DEC-051 items 5, 6, 7, 12 and 17). `plan --journey <journeyId> --observations <IDs>` plans one imported journey from the records of one complete `explore --journey` run, and keeps exactly one scenario per path: the main path, and the alternative paths chosen with `--paths`. The requirements are those the journey's steps, its outcome and the chosen paths cite. Before any AI request, the journey is checked again against today's config and registry (`checkJourney` in `src/requirements/journeys.ts`, the same checks as the import), and the records must be of this journey, of one run and of its current version, with every turn completed (`src/planning/journey-plan.ts`). The journey's text counts as requirement text for typed values, templates, rows and expected text, through one helper that the planner and the generator share (`src/planning/journey-text.ts`), so `generate`, `validate` and `approve` accept exactly what `plan` accepted. A number in expected text must come from a saved value, the run marker or a value typed earlier. Each scenario stores its `journey` (key, ID, path, content version), its test names it in the header, and `generate`, `validate` and `approve` refuse it once the journey changed. The planner message names each observation's actor. Tests use a fake AI only; live runs are P16. Unit tests went from 2,250 to 2,309.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- A quote from a journey part counts toward the own-sentence rule, and toward `notCovered`, for the IDs that part cites.
- Exactly one scenario per path. The main path is always planned; other paths only with `--paths`. A path without an accepted scenario is listed as not covered.
- The AI returns `journeyPath` ("main" or a path ID). It is never stored; the platform stores `journey`, including the key.
- Journeys are re-checked at plan time. An actor name that now stands for another actor than at import is refused too.
- `approve` (like `generate` and `validate`) refuses a scenario whose journey changed, was retired or is gone.
- A record of another journey is refused, and the run must be complete, of one run ID and of the current journey version. A turn counts only in the record of its own actor and with the same steps. A plain exploration is allowed beside the run.
- The outcome text also counts in path scenarios, although a path may stop before the end.
- The test-data rule is checked in code for journey scenarios only. In plain actor scenarios it stays an instruction.
- A number inside a record number counts, so `REQ-0001` and `REQ-9999` are both refused in expected text. An address check may also hold the numbers of an address opened earlier in the scenario, because J03-A opens `/customer/requests/REQ-9999`; a text check may not.
- For a journey scenario, expected texts and quotes are compared with typography folded.
- The planner's instructions gained one line: "Set journeyPath to null unless the message has a journey block."
- **For the Amends list:**
  - DEC-051 item 6: the stored `journey` gains `key`; the planner output gains `journeyPath`, and the platform fills `journey`;
  - DEC-041 §1: journey quotes trace to the IDs of the part they come from;
  - DEC-051 item 12: checked in code for journey scenarios.

**Question for P19:** `release create` lists a changed journey as information only (DEC-051 item 14), while a changed screen section flags its tests (P11). Should approved tests planned from a changed journey be flagged too? (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

**Known limitations (P15):**
- P10's denied-outcome rule is wider in journey plans, where about 20 criteria are planned together. P16's reviewer checks that every `goto` with a saved value the actor hasn't seen is followed by an access-denied text.
- `notCovered` doesn't fold typography, and P10's limitation on typography in single-actor checks is still open.
- Steps that act on email or SMS are not planned; the AI is told to list them as manual, and no code checks it.
- Plain actor scenarios rely on the instruction for the test-data rule.
- The test-data rule compares single numbers: after "2027-01-10" is typed, "Notifications (10)" passes it.
- Journey text reaches the AI as written, like requirement text: `plan` does not scrub a secret value or a placeholder that a document contains. `explore --journey` does.

**Notes for P16:**
- Raise the budget first (P14's note), including the per-request limits. The J01 planner message with `--paths J01-B` is about 56,000 characters with the small fixture records, plus about 6,700 characters of instructions; real snapshots make it larger.
- J01: `explore --journey J01`, then `plan --journey J01 --paths J01-B,J01-C,J01-E --observations <the printed IDs>`.
- J02: the same with `--paths J02-A,J02-B`. J03: the same with `--paths J03-A,J03-B`, because J03 tests that two customers stay apart.
- J01-D needs a second tab, which the action set can't do; expect a question.
- Exit criterion 4 needs one access-denied check per role. The journeys give customer (J03-A) and auditor (J01-E); admin and worker come from a plain plan of the screen criteria, for example `plan --requirements SD-005,SD-006,… --observations …`.

**Phase 9 task P16 fix (2026-12-26):** journey planning fixes found in the live rehearsal. P16 explored J01 with the real AI without problems, but `plan --journey J01 --paths J01-B,J01-C,J01-E` kept 0 of 14 scenarios. Ten were extra scenarios outside the journey, refused for their null `journeyPath`: the journey block's closing line and the instruction to plan every requirement's cases invited them. The model also quoted criterion sentences that no browser step can check (such as "exactly one notification is created"), and wasn't told that every quote needs an expect step. The screen-text header contradicted the rule that a journey quote counts for the criterion its part cites. The model reported a third contradiction itself: "each actor signs in once", while J01 and J03 have actors who sign out and come back. Small mistakes rejected whole path scenarios (J01-C for one reason, J01-E for two), with no second chance and no record of what the model wrote. What changed: journey plans ask only for the main path and the chosen paths, and say how journey quotes count and how to open another actor's record or a link with a changing number; for all plans, an actor that signs out signs in again in its own browser, and every quote needs an expect step; rejected scenarios are sent back once with their reasons, and the corrected ones that pass the same checks are kept; the plan file stores the repair round (`repair`) and the model's own version of every rejected scenario (`tries`). No check accepts or refuses anything different, and exploration and observation records are unchanged. Tests use a fake AI only. Unit tests went from 2,309 to 2,326.

**Choices this task made that DEC-051 doesn't settle (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The repair round: one extra AI request, the same checks, matched by title. Both requests share the command's budget.
- The plan file gains the optional fields `tries` and `repair`.
- When the budget refuses the repair request, `repair.sent` is 0, because nothing was sent.
- The instructions now allow an actor to sign in again after signing out.
- Journey plans ask only for path scenarios, and are told how to open another actor's record and a link with a changing number.
- `tries` keeps the model's `journeyPath`; P15's "never stored" applies to kept scenarios.
- **For the Amends list:** DEC-051 Consequences, "Signing in once": each actor keeps one browser for the whole test; an actor that the journey signs out signs in again in that browser.

**Known limitations (P16 fix):**
- There is one repair round only, matched by title.
- The repair request resends the whole first message and answer, so a plan with rejections uses about twice the input tokens.
- "Never a null `journeyPath`" and signing in again are instructions only (a null path is still refused in code).
- `tries` makes plan files larger.

**Phase 9 task P16 fix 2 (2026-12-26):** checks that come straight from journey step text. After the P16 fix, the live `plan --journey J01 --paths J01-B,J01-C,J01-E` kept J01-C and J01-E. The main path was refused 15 times: 14 times for a check of step text that no quote held (such as "Signed in as admin1", which stands in step 5), and once for the quote "Accepted", which no check held whole. J01-B was refused for quoting "worker1 receives no notification for this request.", which only a hidden check can check, and a hidden check on a row covers no quote. What changed, for journey scenarios in `plan` only: an expected text without a quote is accepted when a part of the scenario's path holds it and cites one of the scenario's IDs, and that part's text is stored as an expected result; a model quote that no check covers is dropped when its criterion keeps a covered quote; `plan` prints both under the scenario; and one more journey line says what covers a quote and how to check something absent. Counts, plans without a journey and the other rules are unchanged. Tests use a fake AI only. Unit tests went from 2,326 to 2,345.

**Choices this task made (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The platform supplies a missing journey quote from the first citing part that holds the text (the chosen path first), against the first of its IDs the scenario lists.
- A part is added once. When two checks need different halves of one step, the added quote is the step's whole text, so that `generate` finds both in it.
- An unchecked model quote in a journey scenario is dropped when its criterion keeps a covered quote.
- `generate`, `validate` and `approve` neither add nor drop quotes. So that they accept what `plan` kept, `plan` applies the role sign-in rule to the added quotes too.
- The own-sentence rule still needs a model quote for each listed criterion.
- **For the Amends list:** DEC-041 §1 and DEC-051 item 5: in a journey scenario, an expect value held by a citing journey part is accepted, and the platform records that part as the quote; an unchecked journey quote is dropped when its criterion keeps a covered one.

**Known limitations (P16 fix 2):**
- An added quote is the whole expected part of the step (or the whole step text, with its "→" and "[SD-…]"), so the candidate file lists more text than the one check needs.
- The first part that holds a text may not be the step the check belongs to (a hidden "Approve" gets step 6, where Approve is shown).
- The plan file doesn't mark which quotes the platform added or dropped; only `plan`'s printed lines show it.

**Phase 9 task P16 fix 3 (2026-12-26):** journey plans that converge. The live rehearsal planned J01's main path five times. Each answer is one scenario of 114 to 153 steps, and the planner threw it away over any single slip: three plans were rejected, one was kept but `generate` refused it (worker2 checks a heading worker2 never saw), and one was kept but failed validation (it checks that an option inside a closed drop-down is visible). Almost every reason was a small, mechanical slip: a quote given to the wrong criterion, several quoted fragments joined in the model's own words, a quote no check covers, a save one step late, a heading whose name holds a marker. The repair round fixed the reasons it was sent, but the next answer slipped somewhere else, so one round and one fix at a time didn't converge. What changed, for journey scenarios in `plan` only: the platform repairs these slips itself in a copy of the model's scenario (`src/planning/journey-adjust.ts`), checks the copy again, up to five times in all, and records every change in the kept scenario's `adjustments`, which `plan` prints; whatever is left goes back to the AI for up to three repair rounds; a journey scenario with a locator its actor never saw is no longer kept; and the reason for an unseen address says how to fix it. For all plans, three instructions are clearer (`hidden`, `order`, and drop-down options and headings with a saved value), and `--plan` accepts the ID without `plan-` or with `.json`. Plans without a journey are checked, repaired and stored as before. Tests use a fake AI only. Unit tests went from 2,345 to 2,397.

The recorded answers of the five live plans, checked with today's code (`tests/unit/planning/journey-adjustments.test.ts`). All ten are kept, without a repair round, and all ten pass `generate`, tsc included:

| Plan | Answer | Result | Adjustments |
|---|---|---|---|
| 27d5ed | round 1 | kept | Q1; S5 three times |
| 27d5ed | round 2 | kept | Q4 |
| 85cfd0 | round 1 | kept | Q1; Q2 twice; S2; S3; S6 |
| 85cfd0 | SCN-0003 | kept | S6 |
| 7fc0aa | round 1 | kept | Q1; Q2 twice; S1 three times; S2 four times |
| 7fc0aa | SCN-0004 | kept | S1 three times |
| 7e4e21 | round 1 | kept | Q2; S2 four times; S3; S4; S5 four times |
| 7e4e21 | round 2 | kept | Q2 |
| 9c1a01 | round 1 | kept | Q2; S1 twice; S2 three times; S4 |
| 9c1a01 | round 2 | kept | Q4; Q5 (SD-021); S1 twice |

One run of the ten generated tests against the local demo app, outside the test suite: seven passed. The other three failed at checks the model wrote and no adjustment touched: the text "Notifications", which matches two elements (27d5ed, both rounds), and an order check of history lines in list items that must hold the request number (7e4e21, round 1).

The recorded answers and observation records are in `tests/fixtures/live-j01/`. They are demo data and are committed on purpose, although `.gitignore` keeps live `observations/` out of Git (DEC-040 §3.8). The records' tool calls, usage and provider, and the plans' `approval` entries, are left out.

**Choices this task made (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- Quotes. Q1: a quote refused for its ID moves to the first listed ID of the journey parts that hold it, else to the first listed ID whose own text holds it. Q2: a quote in no text is split into its quoted fragments when one ID holds them all; they stay with the ID the model named when it is one of those. Q3: a quote that still traces to nothing is dropped. Q4: so is a quote no check covers, also when its criterion has no other. Q5: a criterion with no quote left is removed from the scenario and listed as not covered.
- Steps. S1: a visible or hidden check of an option is removed. S2: a visible check whose name holds a marker becomes a text check. S3: a save moves before the first check, fill or select that uses its value, over checks and saves of the same actor only. S4: a denied text moves directly after the `goto` it is about, over the same actor's checks only. S5: a value on `hidden` or `order` is emptied. S6: a visible check of an element its actor never saw becomes a text check; any other step with such a locator is a reason.
- S3 doesn't move a save before a check that waits, because that check opens the page again.
- A quote the platform added from a citing journey part now also satisfies the own-sentence rule. This replaces P16 fix 2's choice that the rule needs a model quote. Without it, three of the five first answers stay rejected for SD-007, whose own quote moved away.
- Up to three repair rounds for journey plans (four AI requests); one round otherwise. The rounds stop when all scenarios are kept, or when a round keeps nothing new and leaves as many reasons. A later round that the budget refuses or that fails leaves `repair.status` at `done`, with the cause in `detail`; `sent`, `kept` and `rounds` count only the rounds that ran.
- The kept scenario gains the optional `adjustments`; `tries` keeps the model's own version. Reasons and adjustments name steps by the model's numbers. (Corrected in P19: `tries` holds only the rejected answers of earlier rounds (`src/planning/planner.ts`). The kept scenario is the model's answer plus its `adjustments` lines, apart from the quotes the platform supplied, which aren't marked.)
- `--plan` tries the value as given, then without `.json`, then with `plan-` in front.
- **For the Amends list:**
  - DEC-041 §1: in journey scenarios, `plan` re-attributes, splits or drops the model's quotes, and removes a criterion left with no quote.
  - DEC-051 item 7: an unseen locator on a visible check becomes a text check; elsewhere it is a repair reason.
  - The steps the platform edits are now S1 to S9; none adds an expected value or changes an address, a typed value, an actor or a credential placeholder.

**Known limitations (P16 fix 3):**
- S2 and S6 check the text without its role.
- Q5 can lose a criterion's coverage; it is then listed as not covered (SD-021 in 9c1a01, round 2).
- SD-007 stays covered in the recorded answers, but only by the journey steps that cite it (such as step 13), not by a quote from its own sentence.
- A text check made by S2 or S6 can match several elements and then fails in strict mode at `validate`: an honest failure, not a false pass.
- J01-B's unquoted check of a step whose ID it doesn't list is not handled. It matters only when other paths are planned.
- A repair round sends only the last answer. A scenario the model left out of that answer is listed with its reasons, but its last version is not in the message.
- The live odds are estimated from five runs.

**Phase 9 task P16 fix 4 (2026-12-27):** heading checks and list-item scopes. After fix 3, J01's main path was planned, generated, validated 3 of 3 and approved (SCN-0005), and so were J02's two path scenarios (SCN-0007, SCN-0008). J02's main path failed validation 3 of 3 twice (SCN-0006 in plan 9f6ec2, SCN-0009 in plan b6a7ad), for two platform gaps. The text "Notifications" matches both the nav link "Notifications (0)" and the page's heading, so strict mode fails. And auditor1 checked history lines inside a list item containing the request number, which history lines don't hold. What changed, for journey scenarios in `plan` only:
- **Heading fallback:** a heading counts as seen when any record of the plan shows it, not only the actor's own.
- **S7:** a standalone text check whose whole text is the name of such a heading becomes a visible check of that heading.
- **S8:** a list-item scope with a saved value that the checked text doesn't hold is removed; on an `order` check it becomes any list item.

Each S7 and S8 change is a line in `adjustments`. For all plans, one instruction line asks the AI to write both checks this way itself. Otherwise plans without a journey are checked and stored as before. The proof is a browser test in `tests/integration/pipeline/service-desk-pipeline.test.ts`: it repairs the live SCN-0009, generates it and validates it 3 of 3 against the demo app. Tests use a fake AI only. Unit tests went from 2,397 to 2,413.

The recorded answers of fix 3 whose adjustments changed; the other five are as before:

| Plan | Answer | After fix 3 | After fix 4 | Cause |
|---|---|---|---|---|
| 27d5ed | round 1 | Q1; S5 three times | Q1; S5 three times; S7 nine times | S7 |
| 27d5ed | round 2 | Q4 | Q4; S7 nine times | S7 |
| 85cfd0 | round 1 | Q1; Q2 twice; S2; S3; S6 | Q1; Q2 twice; S2; S3; S4 | worker2's "Access denied" heading stays, so S4 moves the permission text |
| 85cfd0 | SCN-0003 | S6 | none | the same heading stays |
| 7e4e21 | round 1 | Q2; S2 four times; S3; S4; S5 four times | the same, and S8 (step 146, `order`) | S8 |

The J02 answers: SCN-0006 is kept with nine S7 lines, and SCN-0009 with seven S7 and two S8 lines; every heading is in the actor's own record. The first answer of plan b6a7ad stays rejected for its two recorded reasons: it checks "All requests" and "Request audit", which none of its quotes and no part of the journey hold, and the platform adds no such quote. SCN-0005 is kept with exactly its stored steps.

J02's plans and records are in `tests/fixtures/live-j02/`, and SCN-0005's plan is in `tests/fixtures/live-j01/approved/`. Like `live-j01`, they are demo data and are committed on purpose, although `.gitignore` keeps live `observations/` out of Git (DEC-040 §3.8). The same fields and the `approval` entries are left out.

**Choices this task made (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The heading fallback is for headings only: they are page text, and validation shows whether this actor sees one. S6 now fires only for a heading that no record shows, and S7 only for one that some record shows, so neither can undo the other.
- S7 needs a text check with no scope, no target and no marker. It skips a check on the page of a `goto` to an address with a saved value, with only that actor's non-waiting checks in between (the window guard), because the denied-address rule and S4 read those steps as text. It names the other actor when only another actor's record shows the heading.
- S8 needs a list-item scope with the marker alone. It leaves the scope when the same actor later opens an address with that value, because the scope may be how the actor saw it. It never changes rows, or `hidden` and `count` checks.
- **For the Amends list:**
  - DEC-051 item 7: in journey plans a heading counts as seen when any record of the plan shows it; a standalone text check whose whole text is an observed heading's name becomes a heading check.

**Known limitations (P16 fix 4):**
- S7 needs an exact heading name, and skips checks inside the window guard.
- A heading seen only in another actor's record is accepted with no adjustment line, unless S7 made it.
- S8 assumes a list item's checked text holds the value that identifies it. In a list that keeps growing, such as notifications, an unscoped partial text can match another run's item. Reviewers should check S8 lines.
- S7 and S8 don't apply to plans without a journey.
- `isDeniedOutcome` is broad: for a screen-requirements criterion it holds for any text of its sentence, heading names included. This also weakens the address rule (for P19). (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

**Phase 9 task P16 fix 5 (2026-12-27):** the last correction round of P16. After fix 4, the live `plan --journey J02` (main path, plan 6c7a4d) kept nothing in three rounds. Three independent reviews replayed all 27 recorded live answers through the real `checkScenario`, then generated and validated them against the demo app, three runs each. They found four causes:
- **Quotes only a listed criterion holds.** "Sign in to Service Desk" (SD-004), "All requests" (SD-011) and "Request audit" (SD-019) are checked but not quoted, and J02's text names none of them. About 4 in 5 of the "is not in an expected-result quote" refusals of the live run were of this kind.
- **Row cells checked outside their row.** All three answers after fix 4 check a request's title and status with no `within`, because fix 4's instruction line, meant for list items, reads as if it held for rows. From the second validation run on, "Rejected" matches other runs' rows.
- **No run marker.** All three answers type "Repair garden fence" without `{{run}}`, which breaks DEC-051 item 12, and nothing enforced it.
- **No heading fallback in plain plans.** No admin1 or customer1 record shows "Access denied", so the plain plan of SD-005 and SD-010 would end as `needs-observation`.

What changed:
1. **Instruction line (all plans):** fix 4's sentence is limited to list items, and says that a row's own cells are checked inside that row.
2. **QC (journey scenarios in `plan`):** an expect value that no quote and no citing journey part holds is quoted from a case of a listed criterion that holds it; `plan` prints, for example, `quotes added from step 5 and criterion SD-004`.
3. **S9 (journey scenarios in `plan`):** an unscoped text without a marker is checked inside the row of the same actor's row check before it.
4. **Run marker (journey scenarios in `plan`):** a scenario that saves a value but types no `{{run}}` is refused with that reason, and one journey line asks for the marker.
5. **Heading fallback:** a heading counts as seen in any record for actor scenarios in plans without a journey too.
6. **Proof:** plan 6c7a4d is a test fixture (`tests/fixtures/live-j02/`), and two browser tests validate live J02 answers 3 of 3 against the demo app.

**Decision: the adjustments stay.** Reverting S1 to S8 was prototyped. It is possible, but it keeps 8 of 27 answers on the first check, needs at least 8 criteria, rewrites about 43 tests and adds one AI request per plan, so it is deferred to P19 with that evidence. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

The recorded J02 answers, checked with today's code. "With the marker" is a simulated repair in the tests, not a live answer: `{{run}}` is added to the typed title and to the checks of exactly that title.

| Answer | Result |
|---|---|
| 6c7a4d rounds 1 and 3 | rejected, only for the missing run marker |
| 6c7a4d round 1, with the marker | kept; quotes from criteria SD-004, SD-011 and SD-019; S9 on steps 16 and 51; validated 3 of 3 |
| 6c7a4d round 3, with the marker | kept; a quote from criterion SD-004; S9 on steps 16 and 52 |
| 6c7a4d round 2 | rejected: SD-004 has no quote of its own sentence, the count "at most 1" is in no quote, and the run marker is missing |
| b6a7ad round 1 | kept; quotes from criteria SD-011 and SD-019; validated 3 of 3 |
| SCN-0006, SCN-0009, SCN-0005 | kept as before |

J01's recorded answers of plans 27d5ed, 85cfd0, 7e4e21 and 9c1a01 type no `{{run}}` either: each is refused only for that, and with the marker each is kept with the same adjustments as after fix 4. Tests use a fake AI only. Unit tests went from 2,413 to 2,442.

**Choices this task made (for P19):** (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- QC: journey parts first; then, of the listed criteria's cases that hold the text, the shortest one, because it is the most specific (SD-011 wins over SD-002). Never a criterion the scenario doesn't list, screen or document text, or a count.
- S9 needs a text check with no scope, no target and no marker, and a row check with the saved marker alone, with only the same actor's unscoped checks in between. It reads the steps as the model wrote them, so a text that S8 took out of a list item, or that S6 made from a heading, is not put into a row. S9 comes before S7.
- The run-marker rule refuses and never edits, because the platform doesn't change typed values. It runs only in `plan` for journey scenarios.
- The heading fallback holds for actor scenarios in plain plans too.
- Fix 4's instruction line is limited to list items.
- The revert of S1 to S8 was considered and deferred (prototype: 8 of 27 answers kept on the first check, at least 8 criteria, about 43 tests rewritten, and one more AI request per plan).
- **For the Amends list:**
  - DEC-041 §1 and DEC-051 item 5: in a journey scenario, an expect value that no quote and no citing journey part holds is accepted when a case of a listed criterion holds it, and the platform records that whole case text as its quote.
  - DEC-051 item 12: in `plan`, a journey scenario that saves a value must type `{{run}}`.
  - Exit criteria 3 and 6: a scenario the platform adjusted still counts as planned by the AI; the model's own version stays in `tries`, and every change is in `adjustments`. This is for P19 to confirm. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`) (Corrected in P19: `tries` holds only the rejected answers of earlier rounds (`src/planning/planner.ts`). The kept scenario is the model's answer plus its `adjustments` lines, apart from the quotes the platform supplied, which aren't marked.)

**Known limitations (P16 fix 5):**
- SCN-0001 and SCN-0002, approved on 2026-12-26, type their title without the run marker (DEC-051 item 12). Their row checks are scoped by the saved number; P19 accepts them or plans J01-C and J01-E again. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The added quote is the whole case text.
- S9 relies on the step before.
- Plain plans get no adjustments or quote supply.
- J03 needs a second saved value of one kind and customer2's credentials; it is deferred.

**Phase 9 task P16 done (2026-12-27).** The live AI rehearsal on Service Desk V1 ran on 2026-12-26 and 2026-12-27. Eleven AI-planned tests are approved, each after 3 passing validation runs and a review: SCN-0001, SCN-0002, SCN-0005, SCN-0007, SCN-0008, SCN-0010, SCN-0011, SCN-0012, SCN-0013, SCN-0015 and SCN-0017. Exit criterion 3 is met with real AI by SCN-0005 (J01's main path: five actors, the work comes back to admin1 and customer1, and the saved request number finds the same record) and SCN-0010 (J02, the rejection path). Exit criterion 4 is met by the notification and status checks in each actor's own screens and one access-denied check per role: customer SCN-0011 and SCN-0017, admin SCN-0012, worker SCN-0005, SCN-0010 and SCN-0013, auditor SCN-0002. Two caveats: P19 still has to confirm that a scenario the platform adjusted counts as AI-planned (P16 fix 5's Amends list), and SCN-0001 and SCN-0002 lack the run marker. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`) Each bug switch makes the right AI-planned test fail at the right actor's step: `no-worker-notification` SCN-0005 at worker1, `rejected-visible-to-worker` SCN-0010 at worker1, and `wrong-booking-time` SCN-0005 at customer1. The notes are in [`docs/demo/P16_REHEARSAL_NOTES.md`](demo/P16_REHEARSAL_NOTES.md). The four hand-written files (`J01-approved-and-booked.spec.ts`, `J02-rejected.spec.ts`, `access-rules.spec.ts` and `service-desk.ts`) moved unchanged from `tests/approved/` to `tests/retired/`, which closes the Demo task 1 exception. AGENTS.md says that only `approve` and `release review` change `tests/approved/`; this move is the exception that `docs/PHASE_9_PLAN.md` P16 makes: "You do this by hand, or as a short coding-agent step, and it is recorded in IMPLEMENTATION_PLAN." The stop rule of at most two J02 main plans after fix 5 ended in success with plan b1d581; a fix 6 prompt was prepared but not used. P15's Notes for P16 that plan J03 are superseded: J03 is deferred.

**Known limitations (P16 live run):**
- All known limitations of P16 fix to P16 fix 5 stay open for P19. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- SCN-0001 and SCN-0002 type their title without the run marker (DEC-051 item 12); their row checks are scoped by the saved number. P19 accepts them or plans J01-C and J01-E again. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- SCN-0010's checks include texts of SD-009, SD-010 and SD-023. The AI listed those IDs, but its quotes held `{{saved:number}}` or `{{run}}`, so the platform dropped the quotes and removed the IDs, and they are reported as not covered.
- A hidden check of an element that no record shows is refused with "use a locator this actor saw, or check its text", which a hidden check can't follow; the AI then returns only a question (plan a6b16d). P19 weighs removing such checks and recording it, or a reason that can be followed. Removing them drops permission-absence checks that could catch a V2 permission bug. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The model is sent only named snapshot elements, not unnamed rows and list items, so it may say it saw no rows.
- The generator renders a text check as an unanchored pattern; strict-mode collisions are handled by scoping, not anchoring.
- Plain plans get one repair round and no adjustments or quote supply, and the AI can use a fixed number seen during exploration (SCN-0014, SCN-0016; rejected at review).
- J03 needs a second saved value of one kind and customer2's record; its journey exploration stopped at turn 1 (15/15 AI requests).
- Two items left for "P15 or P16" move to P19: the typography decision (the P6 limitations) and narrowing P10's denied-outcome rule (the P10 limitations). (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

P16 done: see the paragraph above and `docs/demo/P16_REHEARSAL_NOTES.md`.

P17 recorded its releases as `p17-v1` and `p17-v2`, with only the 11 AI-planned tests in `tests/approved/`.

**Phase 9 task P17 done (2026-12-27).** The 11 AI-planned Service Desk tests were scored against V2, a version with ten secretly planted bugs, at commit `6d3841b` in a fresh clone. Release `p17-v1` against V1: 11 passed. Release `p17-v2` against V2: two runs on a freshly started V2, each with 8 passed and 3 failed. The tests found 1 of 10 bugs (BUG-01) against a pass mark of 7, so exit criterion 6 is not met. No failure counts against the platform, and 2 bugs were caught but not traced (BUG-04, BUG-05). The score is low for three reasons. The platform's journey adjustments removed two right requirements (SD-024 from SCN-0005 and SD-023 from SCN-0010), so the two bugs those tests caught were not traced. SCN-0005 is one long test that stops at its first failure, which hides its later checks for BUG-03 and BUG-09. Five bugs sit in behaviour that no approved test checks, even where the requirement is listed. Cost: USD 0. V2 is in `demo-apps/service-desk-v2/`, and the bug list and the score are in `docs/demo/p17/`: see [`docs/demo/p17/SCORE.md`](demo/p17/SCORE.md). P19 decides what follows. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

**Known limitations (P17):**
- Exit criterion 6 is not met. Rule 6 of the P17 scoring rules applies: no test was changed after the list was opened, and P19 decides. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- The journey adjustments removed two right requirements. In plan 11e24e, SD-024's quote "Job `<number>` has been accepted by `<worker>`." was dropped as "no step checks it", although SCN-0005 checks it with `worker1` in place of `<worker>`. In plan b1d581, SD-023's quote with `{{saved:number}}` was dropped, as P16 already recorded. So these two checks credit SD-021, and the two bugs they caught were not traced. P19 also weighs this when it confirms that adjusted scenarios count as AI-planned. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- SCN-0005 is one long test: a failure early in it hides its later checks (BUG-03, BUG-09). One failing test credits at most one bug, so they could count only if the journey were split.
- Five bugs sit in behaviour no approved test checks, although the requirement is listed: another customer's request (SD-010), a stale "Approve" (SD-007, J01-D), J01's "worker1 accepted the job." history event (SD-020; SCN-0005 checks only the "History" heading), the worker's page of a Booked job (SD-017), and "Assigned worker" once booked (SD-012).
- `p17-v2` is now the newest Service Desk release. `release create` always takes the newest release by creation time as the previous one; there is no option to choose another (`src/cli/release-command.ts`). So the next Service Desk release is compared with a run made against V2. Also, `run --release` refuses every release that has a newer one (`src/cli/run-command.ts`), so only `p17-v2` still takes runs, and a run there would change the committed P17 evidence: record no further runs in `p17-v2`. P19 decides how to handle this. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)
- One unit test depends on the clone's folder name: `tests/unit/projects/service.test.ts` ("should point to platform-root/project-data") expects the path to contain `ai-qa-platform`, so it fails in a clone with another name, such as `D:\p17-fresh`. (decided in P19: see `docs/PHASE_9_CLOSE_REVIEW.md`)

**Phase 9 task P19 done (2026-12-27). Phase 9 is closed, with exit criterion 6 not met.** The close review is [`docs/PHASE_9_CLOSE_REVIEW.md`](PHASE_9_CLOSE_REVIEW.md). Exit criteria 1 to 4 and 8 are met; 5 is partly met (a secret inside a document's text is not removed by `plan`); 7 is met with recorded exceptions, and 16 of its 22 other-project tests were checked; 6 is not met. The user decided to close Phase 9; criterion 6's causes and a retest against a new secret version come first in the next phase, which is planned only when the user asks. DEC-051's Amends list is complete, with the "Amended in part by DEC-051" lines of DEC-040, DEC-041 and DEC-043.

Fixed in P19:
- `README.md`: the bug-switch walkthrough says how `p17-v2` changes the `REGRESSION:` lines.
- `README.md`: the P17 score is a link.
- `README.md`: the project structure names Service Desk V2.
- `README.md`: the status links to the close review.
- `docs/ARCHITECTURE.md`: the layout lists both Service Desk apps and the `service-desk` project.
- `docs/ARCHITECTURE.md`: the exploration loop is in `src/exploration/agent.ts`, which `loop.ts` wraps.
- `docs/REQUIREMENTS_AUTHORING_CONVENTION.md`: `requirements import` warns about a `Role:` that is not a configured role.
- `docs/demo/DEMO_RUNBOOK.md`: configs list `actors`, and placeholders use the actor ID.
- `AGENTS.md`: the project structure lists `config/`, `demo-apps/` and `.github/`.
- `docs/PHASE_9_PLAN.md`: the customer's access-denied checks are SCN-0011 and SCN-0017; the "If P16 did not happen" line is marked as not needed.
- This document: the request budget (160), the hand-written tests' missing guard (moot), the registry refresh (done in P10), what `tries` holds, and the order of the P16 and P17 lines.
- `AGENTS.md`, `README.md`, `docs/PHASE_9_PLAN.md` and this document: Phase 9 is closed, and Phase 10 is not yet planned.
- `tests/unit/projects/service.test.ts`: "should point to platform-root/project-data" no longer depends on the clone's folder name.

Checks on Windows, before the commit: `npm run typecheck` and `npm run build` passed; unit tests 2,442 of 2,442 passed; integration tests (serial) 74 of 75 passed, 1 failed.

CI on the P19 commit (`0629e73`): green, confirmed by the user (2026-12-27).

**Known limitations (P19):**
- The leftover-process check in `tests/integration/mcp/tool-gateway.test.ts` failed intermittently on Windows. In the full run, "returns prompt-injection page text only as tool-result data, and nothing acts on it" failed with 162 processes "still alive". The file alone then failed once in another test ("withholds the message of an alert from an off-site iframe", 7 processes) and passed once (8 of 8). P19 changed nothing under `src/` or `tests/integration/`. Likely cause of the first failure: `descendants()` (`tests/integration/mcp/process-tree.ts`) follows parent process IDs, which Windows reuses, so it counted Windows' own processes. The cause of the second is not known. Not fixed in P19.

**Phase 10 task T1 done (2026-12-28).** The Phase 10 plan (`docs/PHASE_10_PLAN.md`) and DEC-052 are recorded. The user approved them on 2026-12-28, with the 10 tasks as planned, the client's month still ending about 2027-01-11, an AI budget of up to USD 2.50 for T5 to T7, and the licence to be decided by T9. Docs only: no code or test changed; unit tests 2,442 of 2,442 passed.

**Phase 10 task T2 done (2026-12-28).** In scenarios with actors the platform, not the AI's quotes, decides which requirements each check proves, by `docs/TRACE_RULES.md` (DEC-053; `src/planning/trace.ts`, `src/planning/canonical.ts`). Every expect step stores its `requirementIds`; a listed requirement that no check proves is removed with a warning; every plan stores its `coverage`, and `plan` and `approve` print it. The code that added, moved, split and dropped quotes is gone. Scenarios without actors keep their rules.
- **Pinned results:** every pinned credit, negative case, synthetic check and coverage count holds, and the results of the recorded plans are kept in `tests/fixtures/trace-golden/`. The pin that every recorded scenario renders was wrong for SCN-0003 of plan `85cfd0`: its recorded step 109 (heading "Access denied") is marked as needing an observation, and a rule older than T2 refuses such a step at render time. A follow-up (T2's correction round) changed its test: it now expects exactly that one refusal, and shows that SCN-0003 renders once that step is marked observed. The other nine recorded scenarios pass `generate`, the check of `validate` and `approve`.
- **Differences from the reference:** none. Coverage is 255 items with 136 covered (SCN-0005) and 165 with 87 (SCN-0010); the pipeline answer loses only SD-010, in its J02 scenario.
- **Checks credited by R3 / by R4 / R7.4 lines (no requirement for a check of absence):** SCN-0001 0/0/0, SCN-0002 0/0/0, SCN-0003 12/0/0, SCN-0004 5/1/0, SCN-0005 9/0/0, SCN-0006 8/2/0, SCN-0007 1/0/0, SCN-0008 0/0/0, SCN-0009 8/2/0, SCN-0010 5/2/0.
- **Tests:** unit 2,442 before, 2,502 after the follow-up, all passing (the follow-up added a test of four instruction lines); integration 75 of 75 before and after. **Lines changed in `src/`:** 745 (532 added, 213 removed).
- **Readings of the rules:**
  - an AI quote that equals a check's text is not logged as ignored;
  - an unknown requirement ID from the AI is still refused, as before;
  - a match that spans several clauses stores the whole text as its quote;
  - `partNames` was removed with its last caller.

  In the golden files each ID of a step shows the first rule that credited it, so by the log lines SCN-0006 and SCN-0010 have one more R3 credit each (9 and 6).

**Known limitations (T2):**
- R3's "last cited ID" is measured on these documents.
- R7's absence wording is English.
- Bare-number presence checks get mostly wrong IDs (3 right and 14 wrong in the recorded plans).
- A leaked notification is traced only through scope text or a journey part on that page.
- Coverage can't see states such as "while Booked", so BUG-10's case stays uncovered.
- The rules weren't prototyped on plain actor plans or backticked documents.
- A check that only screen or document text holds stands but credits nothing.
- A count's number must stand in a listed requirement's own text or a cited journey part, which is stricter than before.
- No live plan has used these rules yet (T5).
- A count's number is credited wherever it stands as a whole number in a requirement's own text, so a row count of 404 is credited to SD-012, whose text names "HTTP status 404".

**Phase 10 task T3 done (2027-01-01).** An earlier Claude Code session wrote T3's code, tests and most of its doc edits, including the plan's "Amended in T3" note (its files are dated 2026-12-28), but did not finish or report; a second session stopped at the prompt's step 1 because the tree was not clean, and the user committed the unfinished, unreviewed work as it was, as `d096c12` (CI green, confirmed by the user on 2027-01-01). Two independent reviews then checked it against the T3 prompt: every code and test requirement was met; this record, the "T3 done" line, the report and the old-code check were missing, and the plan's Status line already listed T3 as done on 2026-12-28. This follow-up (T3's correction round) rewrote one test that also passed on the old code, added four tests, restored one assertion, made the proof test also check that one more fixture folder is unchanged, ran the checks and the old-code check, dated T3 done 2027-01-01, and wrote this record; it changed nothing in `src/`. What changed:
- **A second saved value:** a `save` may set `saveAs`, its effective name; the rules, the generator's saved map and the save repair use that name, and the trace reads `{{saved:<saveAs>}}` as the template's slot (`docs/TRACE_RULES.md` D1, D2).
- **A second page:** a step may set `page` to `tab` (a second page in the actor's context) or `session` (a second guarded context that signs in again); the first step on each page is a goto, the trace keeps D6 and R7.2 per page, the repairs never cross pages, and such steps are titled `<actor> (<page>): …`. Without `page`, generated code is unchanged: a reviewer rendered four real actor scenarios with the old and the new code (`service-desk-multi-actor`, `service-desk-multi-actor-rows`, SCN-0005 of plan `11e24e` and SCN-0010 of plan `b1d581`) and got identical files.
- **Path plans:** `plan --paths` plans only the listed paths (`JourneyPlan.mainPath`); without `--paths` nothing changes.
- **Turn limits:** `explore --journey` takes `--max-turn-requests` (1 to 60) and `--max-turn-tool-calls` (1 to 200), still capped by the journey's tool limit and the budget.
- **Proof** (`tests/integration/pipeline/second-values-and-pages.test.ts`, fake AI, Service Desk V1): `plan` kept all three scenarios in one model request with no refusal (SCN-0001 SD-009 and SD-010; SCN-0002 SD-007, SD-009 and SD-013; SCN-0003 SD-009), with two adjustment lines on SCN-0002 (`also matches SD-009: stored step 16`, `also matches SD-013: stored step 16`). customer2's check of `Request {{saved:number2}} has been submitted.` is credited SD-009, as customer1's check of `{{saved:number}}` is. `validate` passed 3 of 3 for each, and all three passed on V1. The three faults each failed only their own scenario, at `customer2: expect text "You do not have permission to open this page."`, `admin1 (tab): expect text "This action is not available for this request."` and `customer1 (session): expect text "Submitted" in row containing "{{saved:number}}"`.
- **Deviations from the T3 prompt:** SCN-0002 lists SD-007, which the prompt didn't name, to credit the stale-tab text (J01-D cites SD-007); no extra observation record was needed; T3's docs step and checks were finished by this follow-up, and the Status line's date changed from 2026-12-28 to 2027-01-01.
- **Existing tests changed in T3** (plan T3 AC6), each allowed by the T3 prompt's step 8 or the "Amended in T3" note:
  - `tests/unit/exploration/journey.test.ts`: "parses --journey and its limits" — also parses the two new options and finds them in the help, because `explore` gained them;
  - `tests/unit/exploration/journey.test.ts`: "refuses %j" — eight new rows for the two new options (without `--journey`, out of range, not a number); the old rows are unchanged;
  - `tests/unit/planning/journey-plan.test.ts`: "is the journey's block with only the chosen paths, and exactly the cited requirements" — two instruction lines now ask only for the listed paths, because a path plan no longer plans the main path;
  - `tests/unit/planning/journey-plan.test.ts`: "refuses a check whose text no listed requirement and no part citing one holds" — its two main scenarios are now J01-C scenarios, because the plan has `--paths`;
  - `tests/unit/planning/journey-plan.test.ts`: "counts a path's text only for that path" — compares J01-B with J01-C instead of with the main path, for the same reason;
  - `tests/unit/planning/journey-plan.test.ts`: "keeps one scenario per chosen path, lists a missing path, and prints both" — J01-D takes the place of the main path, also in the messages and printed lines, for the same reason;
  - `tests/unit/planning/journey-plan.test.ts`: "stores key, ID, path and version, and never journeyPath; a scenario without a journey has neither" — stores J01-C and J01-B instead of the main path and J01-B, for the same reason; the check of a main scenario's stored journey is back since this follow-up, in "plans only the main path without --paths, with the lines and the message of before";
  - `tests/unit/planning/journey-plan.test.ts`: "names the main path in the header, and refuses the scenario once its journey is taken out of the plan" — its helper `validated()` now plans the main path without `--paths`; no expectation changed;
  - `tests/unit/planning/journey-plan.test.ts`: "generate and approve refuse a scenario whose journey %s" — the same helper change; no expectation changed;
  - `tests/unit/planning/journey-quotes.test.ts`: every test that plans with the file's default options — they no longer list J01-C, because the tests plan main scenarios; no expectation changed;
  - `tests/unit/planning/journey-adjustments.test.ts`: "repairs a journey plan until its scenario is kept in the third repair round" — the answer sent back now holds `saveAs` and `page` as null;
  - `tests/unit/planning/journey-adjustments.test.ts`: "sends only the scenarios that are still rejected" — plans J01-B and J01-C instead of the main path and J01-B, because the plan has `--paths`;
  - `tests/unit/planning/journey-adjustments.test.ts`: "prints the coverage, prints and stores the adjustments with the trace lines last, and keeps the model's own version in tries" — the stored try now holds `saveAs` and `page` as null;
  - `tests/unit/planning/plan-repair.test.ts`: "asks a journey plan only for path scenarios, and says how its quotes count" — plans without `--paths`, because it checks the main path's instruction line;
  - `tests/unit/planning/plan-repair.test.ts`: "refuses a correction for a path that is already kept, and keeps one for a free path" — J01-C takes the place of the main path, because the plan has `--paths`;
  - `tests/unit/planning/plan-repair.test.ts`: "keeps a corrected scenario, and stores what the model wrote first" — the file's `step` helper now sets `saveAs` and `page` to null, because the stored try holds them;
  - `tests/unit/planning/plan-repair.test.ts`: "sends the first message, the first answer, and the rejected titles with their reasons" — the same helper change, because the answer sent back holds them;
  - `tests/unit/planning/plan-repair.test.ts`: "rejects a correction that is still wrong, with its last reasons, and exits 1 when nothing was kept" — the same helper change, because the stored tries hold them;
  - `tests/unit/planning/plan-repair.test.ts`: "only records a scenario with another title, or a second one for a title already matched" — the same helper change, because the stored tries hold them.
- **Tests:** unit 2,502 before, 2,549 of 2,549 passed after this follow-up (which added four); integration 75 before, 80 of 81 passed after (Windows; `tool-gateway.test.ts` failed once, in "withholds the file name of a download started by an off-site iframe", where browser processes were still alive after the wait; run alone, all 8 of its tests passed). **Lines changed in `src/`:** 280 (186 added, 94 removed), all in `d096c12`, under the amended estimate of 300–450; this follow-up changed none.
- **Old-code check** (the T3 tests run with `src/` from `8339d08`): 46 T3 tests fail and 8 pass on both versions, as expected.
  - `second-values-and-pages.test.ts` (unit): 28 fail and 6 pass. The refusals "missing on a second save of one slot", "with the first save's slot name" and "used before its save" pass because the old code, which ignores `saveAs`, gives the same message; "moves the denied text directly after its goto on the same page" because that repair is older than T3; "lets one page open what the actor has seen on another" because the old code ignores pages; "leaves the code of a scenario without a second page as it was" because that code must not change.
  - `journey.test.ts`: the 11 tests of the turn limits and their options fail.
  - `journey-plan.test.ts`: the `--paths` test fails; "plans only the main path without --paths, with the lines and the message of before" passes by design, because nothing changes without `--paths`.
  - `plan-repair.test.ts`: "explains a second saved value and a second page (Phase 10 T3)" fails.
  - The pipeline test: 5 fail; "used no live AI and left the repository unchanged" passes, because the old code also makes one fake request and changes no file.

**Known limitations (T3):**
- Each actor has at most one tab and one session (accepted).
- A path plan's scenario still re-writes the main steps up to the branch; reusing an approved main path comes after Phase 10.
- The three proof scenarios are plain scenarios with actors, not journey plans; no live plan has used `saveAs` or `page` yet (T5).
- The per-turn options are proven only with a fake AI; whether 60 requests and 200 tool calls per turn let J03 finish is first seen in T5.
- Each AI step now carries `"saveAs":null,"page":null`, about 8 more output tokens a step (accepted; the 112-step J01 plan used about 17,000 output tokens).
- No generator golden covers the code of a scenario with actors; the byte-for-byte check without `page` was a reviewer's one-off comparison.
- When an actor's tab comes before its own page, the own page's first-goto refusal still says "a new browser context starts on an empty page".
- For T4: `tests/unit/planning/second-values-and-pages.test.ts` pins step titles and rendered save and text code, and the pipeline test pins the three failing titles. T4's step numbers, requirement IDs and exact-text rendering change both, so T4's allowed tests must name both files (the "Amended in T3" note names only the pipeline test).

**Phase 10 task T4 done (2027-01-01).** Every failed check now counts. What changed:
- **Soft checks:** in scenarios with actors, the outermost assertion of each check is soft (`expect.soft`, `expect.soft.poll`, or `expect.soft(async …).toPass` for a `wait` check), so the test runs on and fails at its end. Assertions inside `toPass`, saves and actions stay hard. Single-actor code has no soft check.
- **Traceable titles:** each step title starts with its stored step number (`[32] worker1: …`), and each check's title ends with its requirement IDs or `(no requirement)`. The `// Requirements:` header of such a test is the union of its steps' IDs. `stepTitle`, and so `approve`'s `Check:` lines, are unchanged.
- **Every failed step recorded:** the report parser keeps every failed top-level step with its error (colour codes removed, secret credential values as `[REDACTED]` in every form, one line, at most 300 characters). The run summary prints them all, and the release record stores them in the optional `failedSteps`; `failedStep` stays the first.
- **Compared check by check:** a still-failing test that fails at a step the baseline didn't have gets a `NEW FAILURE:` line and counts as a regression, unless a linked requirement changed or the baseline has no step data. `release report` lists every failed step (`FAILED STEP:` lines, and `## Failed steps` in the file).
- **Exact text:** a literal text of 4 or more characters matches only at word boundaries in every new render (texts, items of an order, and the text that finds a row). Shorter texts stay exact, and a text with `…` stays a fragment.
- **Proof:**
  - Release v3 of `service-desk-pipeline.test.ts` has two faults in J01. Its record holds both failed steps, `[32] worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}" (SD-022)` and `[53] customer1: expect text "Booked time: 10:00" (SD-010)`. The report prints one `NEW FAILURE:` line, for step 53 (v2 failed only at step 32), `FAILED STEP:` lines for both, no `REGRESSION:` line, and `FAIL (1 regression(s))`.
  - Late change under `wait` (`multi-actor-rows.test.ts`): with the old status shown in three responses, only the check's third try saw the new one; exit code 0, `1 passed`, all three hidden responses used.
- **Existing tests changed in T4,** each allowed by the plan or its "Amended in T4" note:
  - 13 goldens regenerated, one line each, because their text check is now anchored: release-demo SCN-0003, 0004, 0005, 0010 and 0016; saucedemo SCN-0001 to 0004; the-internet SCN-0002 to 0005. The doc comment of `generator-golden.test.ts` says why;
  - `tests/unit/planning/generate-command.test.ts`: four tests — the anchored patterns, and the helper that reads a pattern accepts the `u` flag;
  - `tests/unit/planning/actor-credentials.test.ts`: one test — the anchored pattern;
  - `tests/unit/planning/multi-actor.test.ts`: three tests — numbered titles with IDs, and anchored patterns;
  - `tests/unit/planning/multi-actor-rows.test.ts`: the rendered-code tests — soft checks, numbered titles with IDs and anchored patterns; `patternOf` accepts the `u` flag;
  - `tests/unit/planning/second-values-and-pages.test.ts`: two tests — numbered titles;
  - `tests/unit/cli/output.test.ts`: one test — it pinned "no error message text"; it now checks every failed step with its cleaned error, a result with only `failedStep`, and that the test's own raw error is still not printed;
  - `tests/unit/releases/release-report.test.ts`: two tests — the recorded entry has `failedSteps`, and the file has the section `## Failed steps`;
  - `tests/integration/pipeline/service-desk-pipeline.test.ts` and `second-values-and-pages.test.ts`: the expected step titles; the first also gains the v3 test. `multi-actor-rows.test.ts` only gains the switch and the late-change test.
  - `tests/unit/reporting/report-parser.test.ts` was allowed to change but didn't need to.
- **Tests:** unit 2,549 before, 2,595 of 2,595 passed after; integration 81 before, 83 of 83 passed after (Windows). **Lines changed in `src/`:** 234 (159 added, 75 removed), below the estimate of 300–450.
- **Old-code check** (the new tests run with `src/` from `cd58f04`): 35 of the 48 new tests fail and 13 pass on both versions, because they pin what must not change: an edge next to punctuation, a text under 4 characters and the two fragments with `…` or `...` (each on both paths), a text with a saved value at both edges, a record without either field, a record with only `failedStep`, a test without failed steps, and the late change (a hard `toPass` also retries).
- **Deviations from the T4 prompt:**
  - the generated `escapeText` helper also writes `>` as `\x3E`, because a saved value that holds `>>` would break an anchored pattern just as a literal one does;
  - the old-code check was run twice for two files: the first time, one new test failed on a mistake in its own test config, and one row passed on the old code only because of letter case.

**Known limitations (T4):**
- Actions have no timeout, so after a failed soft check an action that can't proceed waits until the test's timeout; its step error is `Test ended.`, and no later step of that test runs, so the checks after it are not seen.
- Each failed soft check first waits for its expect timeout (5 s; 10 s for a `wait` check), so a test with many failed checks can reach its test timeout, with the same effect.
- Single-actor tests have no steps, so they record no failed step, and `NEW FAILURE` can't apply to them. In Service Desk these are scenarios with one person: 5 of the 11 tests approved in Phase 9, and any T5 plain plan with `actors` null. Section 4 of the plan traces them by their `// Requirements:` header.
- A failure outside any step (the browser guard, checked after the test) is in no failed step, and a test timeout shows only as `Test ended.` on the running step. The release record keeps no error for a test without failed steps, so T8 has none to show for it.
- `failedSteps` lists every failed step, actions and saves included; only expect steps carry IDs.
- Approved tests aren't re-rendered, so the already approved actor tests keep hard checks and titles without numbers. A candidate generated before T4 must be regenerated and validated before `approve`. A re-approved test's steps are renumbered, so on its first compared run all its still-failing steps count as new.
- A number followed by a decimal point or comma still passes: "Total: 10" passes on "Total: 10.5".
- Plans made before T2 change their `// Requirements:` header at render time to the union of their steps' IDs (the rows fixture lists 8 IDs and renders 7).
- Playwright's error repeats the locator, so with a long text the 300 characters can end before its call log.

**Later phases (DEC-052):**
- **Phase 9 — Client features (closed 2026-12-27, with exit criterion 6 not met; `docs/PHASE_9_PLAN.md`):** import the client's document format, and multi-actor journeys.
- **Phase 10 — Handover (in progress; `docs/PHASE_10_PLAN.md`):** detection the platform owns (traces, coverage, every failed check), a blind retest on Service Desk V3, a plain-language QA report, company setup with `init`, and safety (DEC-052).
- **After Phase 10:** the client features Service Desk can't prove (except a second session, built in Phase 10), a reset command, the Anthropic adapter, sign-in by saved session, B1's reworded-text part and a client rehearsal, in an order decided when they are planned (DEC-052 item 13).
- **Phase 11 — Local UI:** the application-service layer, a local API and screens, built on the finished workflows (DEC-045's Phase 10, including group K and T18's C2, C5, C7–C9 and A16), and free exploration by AI agents.

## 13. Development rules for every phase

- Keep the last working commit before a feature change.
- Prefer small pull-request-sized changes, even when working alone.
- Inspect the repository, versions, instructions, and working tree before editing.
- Write automated tests for business logic and validation as part of the task that introduces them; do not defer all tests to a final phase task.
- Use mocked model/MCP adapters for most unit tests; reserve real model/browser checks for integration tests.
- Keep real model calls out of routine unit tests to reduce flakiness and cost.
- Do not introduce a database, abstraction, or agent library before a current requirement justifies it.
- Make generated output inspectable and reproducible where possible.
- Record what failed, what was not tested, and what remains uncertain.
- Update this document after each task/phase with actual effort, outcome, and lessons learned. This is the single source of truth for implementation progress.
- Follow the scope rules in `AGENTS.md` and the review rules in `docs/REVIEW_RULES.md` (DEC-039): build only what a current feature needs, and accept a task once its acceptance criteria are met.

## 14. Immediate next actions

1. Phase 10 (`docs/PHASE_10_PLAN.md`): T5, a live rehearsal on V1. Independent helpers build Service Desk V3 in secret (T7).

## References

- Playwright TypeScript: https://playwright.dev/docs/test-typescript
- Playwright configuration: https://playwright.dev/docs/test-configuration
- Playwright running tests: https://playwright.dev/docs/running-tests
- Playwright reporters: https://playwright.dev/docs/test-reporters
- Playwright authentication: https://playwright.dev/docs/auth
- Playwright MCP: https://playwright.dev/docs/getting-started-mcp
- Vitest configuration: https://vitest.dev/config/
- MCP TypeScript SDK v2 client: https://ts.sdk.modelcontextprotocol.io/v2/get-started/first-client.html
- OpenAI API: https://platform.openai.com/docs/api-reference
- Anthropic API: https://docs.anthropic.com/en/api
- Google AI Gemini API: https://ai.google.dev/api
- Node.js child processes: https://nodejs.org/api/child_process.html
