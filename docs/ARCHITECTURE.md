# Architecture — AI-Powered QA Automation Platform

**Document status:** Revised Phase 0 baseline, updated in Phase 8 (T17); Phase 8 complete (2026-12-19)  
**Architecture style:** Local-first modular monolith with replaceable adapters  
**Primary language:** TypeScript  
**Initial interface:** CLI; local web UI later  
**Initial target application:** SauceDemo, followed by at least one different demo web application

**Built today:** a CLI only. All records are JSON and Markdown files in the project folder and in Git; there is no database. One AI adapter (OpenAI Responses). The pipeline commands (§3.1) import requirements, explore, plan, generate, validate, approve, run and manage releases; release records live in Git. The local UI and the application-service layer come in Phase 11 (DEC-051). Sections on parts that are not built say so.

---

## 1. Architecture goals

The platform must test different web applications without rewriting its generic core. Application-specific requirements, configuration, data, candidate tests, approved tests, and run artifacts belong to each project. Generic orchestration, MCP integration, execution management, reporting, and release comparison belong to the platform.

Start as a modular monolith rather than separate microservices. Most components are TypeScript modules in one Node.js application. The Playwright MCP server runs as a separate process because it is an external tool. There is no local AI runtime (DEC-028): the model provider is a hosted API. Keep module boundaries clear enough that selected components can be separated later if deployment needs change.

The Phase 1 execution engine must work without AI or MCP. It proves the deterministic test execution path before AI is introduced.

**Operating modes (DEC-039):**

- **AI-assisted authoring (on demand):** model provider, MCP exploration, planning and generation produce *candidate* tests for human approval. This mode can be slow and incurs API costs.
- **CI execution (every pipeline run):** only *approved* Playwright tests of the projects run through the test execution service. CI never calls an AI provider, and there is no usage ledger. CI has three jobs: the build and unit tests; the approved tests of both apps; and the integration tests, which use the real Playwright MCP server against local sites only (DEC-046). A manual "Release run" workflow runs `run --release` and `release report`; its results come back through `release import-run` (DEC-050). CI never writes to the repository.

## 2. High-level architecture

```mermaid
flowchart TD
    U[User / CLI] --> APP[Application Services]
    APP --> PROJ[Project and Configuration Service]
    APP --> DOC[Document and Requirement Service]
    APP --> ORCH[Agent / Workflow Orchestrator]
    ORCH --> LLM[Model Provider Adapter]
    LLM --> HOSTED[Hosted Provider APIs]
    ORCH --> MCPCLIENT[MCP Client Adapter]
    MCPCLIENT --> MCP[Playwright MCP Server]
    MCP --> SITE[Approved Target Website]
    ORCH --> PLAN[Test Planning and Generation]
    PLAN --> CAND[Candidate Tests and Specs]
    APP --> RUN[Test Execution Service]
    RUN --> PW[Playwright Test Runner]
    PW --> SITE
    RUN --> ART[Artifacts and Reports]
    DOC --> STORE[Project Workspace / Git]
    PLAN --> STORE
    ART --> DB[(JSON Files and Git)]
    APP --> DB
    DOC --> DB
    ORCH --> DB
```

The diagram shows logical responsibilities, not separate deployable services. The initial implementation is local-first and driven manually through the CLI. Not built yet: the Application Services layer (Phase 11, DEC-051) and the orchestrator (§3.5); today the CLI handlers call the modules directly. Later, a local web UI will call the same application services.

## 3. Core components

### 3.1 CLI / entry point

Responsibilities:

- Parse commands and validate arguments.
- Select a project and, when applicable, a release.
- Invoke the platform modules rather than implement business logic in CLI handlers (the application-service layer is Phase 11, DEC-051).
- Display progress and final status.
- Return a non-zero process exit code when configuration, execution, verification, or required report collection fails.

The CLI is the first interface because it is easier to test than a full dashboard. The later web UI must call the same application services; business logic must not live only in UI code.

Commands today (flags: README, "Commands"):

- `run`: run the approved tests; with `--release`, add the run to the release record.
- `requirements import`, `list`, `propose`, `review`: import requirements from a declared document; list them; ask the AI to propose them from a free-form document; accept or reject proposals.
- `explore`: let the AI explore the site through Playwright MCP and save observations; with `--journey`, one AI agent per actor explores a journey.
- `plan`: ask the AI to plan requirement-traced scenarios from requirements and observations.
- `generate`: write candidate tests from a plan with fixed templates (no AI).
- `validate`: run candidates in three executions and record a verdict per scenario.
- `approve`, `reject`: a named reviewer's decision; `approve` copies tests into the approved folder.
- `release create`, `review`, `report`, `import-run`: snapshot and compare requirements; keep or retire affected tests; write the regression report; import a CI Release run.
- `ai-check`, `mcp-check`, `help`: check the AI setup and the Playwright MCP server; show help.

### 3.2 Project and configuration service

Responsibilities:

- Create, load, and validate each project configuration.
- Store project ID, name, base URL, approved domains, environment, test directory, artifact directory, and references to secret-managed credentials. The config has no release field: the release ID is given on each command, and the previous release is the one created most recently (DEC-043).
- Keep each project's documents, candidate tests, approved tests, and artifacts separated.
- Resolve project-relative paths to absolute paths and reject path traversal outside the project workspace.

The Phase 1 execution configuration is a strict subset of the later project configuration and uses these field names:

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

The example is illustrative. Supported Phase 1 `environment` values are exactly `local`, `development`, `demo`, and `staging`; `production` is rejected. HTTPS is required for non-localhost targets. Plain HTTP is permitted only for `localhost` (including a localhost fixture URL such as `http://localhost`). Later phases added document, role, authentication, sign-in and exploration fields (no release field), but must not rename the Phase 1 fields. `testDirectory` and `artifactDirectory` are relative to the project workspace. Raw passwords, tokens, cookies, and session state must never be stored in the ordinary project JSON file.

In Phase 1, configuration validation must at least confirm required values and URL syntax; verify that the base URL hostname appears in `allowedDomains`; verify that `environment` is one of `local`, `development`, `demo`, or `staging` (reject `production`); permit plain HTTP only for `localhost`; confirm that the configured test directory exists; and ensure resolved paths remain inside the project workspace. This initial check is not a complete browser navigation sandbox. Stronger navigation restrictions are required before autonomous MCP exploration is enabled.

### 3.3 Document and requirement service

Responsibilities:

- Load Markdown and plain-text workflow documents first.
- Preserve original source documents and source references.
- Extract candidate structured requirements and validate model output against a schema.
- Keep requirement IDs, source references and extraction status. (`introducedInRelease` and `lastChangedInRelease` are declared but never written; release history lives in the release records.)
- Flag missing, ambiguous, or conflicting expected behavior for review.

Structured documents should use author-assigned stable requirement IDs. The same tracked requirement keeps its ID across releases; a new requirement gets a new ID; retired IDs are preserved and never reused. The AI may propose IDs while structuring free-form documents, but a human must approve them before they become authoritative. Each negative case must include its expected outcome. AI observations of current website behavior must not be treated as business requirements.

### 3.4 Model provider adapter

The model provider adapter is a provider-neutral port that separates agent/workflow logic from provider-specific API details.

**Implementation status (DEC-039):** The MVP implements only the OpenAI adapter. The Anthropic, Gemini and OpenAI-compatible adapters below remain the target design but are deferred (the Anthropic adapter after Phase 10, DEC-052). The persistent usage ledger (DEC-038) was removed in T15 (DEC-044); its design stays the reference, and the MVP enforces per-run limits from `config/ai-budget.json` plus the provider's account spend limit.

**Direct provider adapters (target design; only OpenAI is built):**

- **OpenAI adapter:** Direct integration with OpenAI Responses API.
- **Anthropic Claude adapter:** Direct integration with Anthropic Messages API.
- **Google Gemini adapter:** Direct integration with Google AI Gemini API.

**Configurable OpenAI-compatible adapter (target design, not built):**

A separate configurable adapter supports providers implementing the OpenAI-compatible Chat Completions API dialect. This adapter is distinct from the native OpenAI Responses adapter. Feature support (tool use, structured output, streaming) is verified per provider/model, not assumed from API compatibility.

**Provider-specific credentials:**

- Only the first enabled provider in `config/ai-providers.json` is used (`src/cli/ai-setup.ts`), and it must be `openai-responses`, the only adapter built. Its `apiKeyEnvVar` names the key; today `OPENAI_API_KEY`.
- The other key names (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `AI_PROVIDER_<ID>_API_KEY`) are reserved; project role credentials may not use them.
- No universal API key or universal API protocol is assumed; no mandatory gateway.
- Credentials are platform secrets stored in `.env`, never in project-role configuration.
- Target design: switching provider does not require changes to business/agent logic; no silent fallback between providers.
- **Where the key is sent (DEC-047):** only to `https://api.openai.com/v1`, or to an `https://` address set in `.env` as `AI_PROVIDER_<ID>_BASE_URL` (no user name, password, query or fragment; `<ID>` is the provider ID in upper case, every character other than A–Z and 0–9 changed to `_`). `config/ai-providers.json` may not set `baseUrl`, and an inherited `OPENAI_BASE_URL` is never used.

**Credential boundary implementation (Task 3.3):**

- The platform credential boundary parses the root `.env` file using Node.js built-in `util.parseEnv` into a separate in-memory secret map.
- Provider keys are never loaded into `process.env`; they remain in the isolated secret map.
- The selected key is passed explicitly to the adapter as a parameter, not through environment variables.
- The in-memory secret map uses `SecureSecretStore` to prevent accidental serialization of secret values through `JSON.stringify`, `util.inspect`, or error messages.
- Provider secrets found in inherited OS environment variables are removed from Playwright child process environments to prevent leakage.
- The `AI_ENABLED` flag is fixed in code and cannot be redirected through configuration; only the exact value `"true"` enables provider calls.

**Responsibilities:**

- Provide a single internal interface for sending instructions and structured context to a model.
- Map provider-specific request/response formats to the shared internal representation.
- Perform model-level capability checks (tool use, structured output, context limits).
- Convert canonical structured-output schemas to provider-specific formats; apply local runtime validation after response.
- Handle multi-turn tool-call and tool-result message sequences.
- Preserve opaque provider continuation state where needed for multi-turn conversations.
- Normalize model outputs, completion reasons, token usage, and surface malformed responses.
- Disable SDK automatic retries; expose retry safety metadata in normalized errors.
- Implement data minimization: send only necessary context; never include secrets in prompts.
- Record request metadata without credentials or full payloads: observation and plan files record the provider, model and usage; proposal files record the provider and model (`createdBy`).

**Responsibility boundaries (DEC-036):**

- **Platform credential boundary (Task 3.3):** Resolves the selected provider secret from the root `.env` only, never from the process environment, and passes it explicitly to the adapter. Credentials never leak outside this boundary.
- **Shared request lifecycle (Task 3.3a):** Owns timeout enforcement, cancellation handling, retry execution, and usage budgets. Decides whether and when to retry based on error metadata, Retry-After headers, and budget constraints.
- **Provider adapters:** Translate provider-specific requests, responses, errors, and continuation state. Perform capability checks and safe diagnostic extraction. Underlying SDK automatic retries are disabled.
- **Tool execution:** the exploration loop runs the model's tool calls through the MCP tool gateway, which authorizes each one (`src/exploration/agent.ts`, which `src/exploration/loop.ts` wraps for a single exploration; `src/mcp/tool-gateway.ts`). Tool calls are translated but not executed by provider adapters.

**Request lifecycle:**

1. Agent prepares a request using the internal interface.
2. Shared lifecycle applies timeout and tracks usage budget.
3. Credential boundary resolves the provider secret and passes it to the adapter.
4. Adapter converts the request to provider-specific format, including schema lowering.
5. Adapter sends the request with SDK retries disabled.
6. Adapter normalizes the response to the shared format, extracting continuation state.
7. Adapter validates structured output against the canonical schema.
8. Adapter returns the normalized response or a typed error with retry safety metadata.
9. Shared lifecycle decides whether to retry based on error metadata and budget.

Do not couple business logic directly to one provider's response format. Model output is untrusted input and must be parsed and validated. Providers using another API protocol require a provider-specific adapter.

### 3.5 Agent / workflow orchestrator

**Not built.** There is no orchestrator and no stored agent-task record: each command (§3.1) is one step the user runs by hand, with its own limits. The text below is the target design.

Responsibilities:

- Execute bounded workflow steps in a known order.
- Pass each agent only relevant requirements, observations, tools, and project context.
- Store step status, outputs, errors, and attempts.
- Enforce retry limits, timeouts, iteration limits, maximum generated files, and approval checkpoints.
- Stop and surface blockers when the model, browser, or target website cannot proceed.
- Record inspectable tool calls and material decisions while redacting secrets.

Initial agent roles can be ordinary TypeScript modules/functions using the same underlying model:

1. **Requirements Analyst:** proposes requirements from free-form documents (`requirements propose`); release comparison is deterministic, not AI (DEC-043 §2).
2. **Explorer:** uses browser tools to gather site observations.
3. **Planner:** proposes test scenarios and categories.
4. **Generator:** not an AI role: `generate` writes candidate test files from fixed templates (DEC-041 item 2).
5. **Failure Analyst (deferred, DEC-042 §8):** summarizes failures using runner evidence and offers clearly labeled hypotheses.

Separate AI models, multi-agent frameworks, or autonomous services are not required for the MVP.

### 3.6 MCP client adapter and Playwright MCP

Responsibilities of the adapter:

- Start the platform's own pinned Playwright MCP server (DEC-040 §2) and connect to it.
- Discover available tools and their input schemas.
- Call tools with validated arguments.
- Return tool observations and errors to the exploration loop.
- Handle connection lifecycle, timeouts, cancellation, and clean shutdown.

Playwright MCP is used for AI-assisted exploration and interaction. It is not the source of truth for automated test pass/fail results. Relevant exploration findings should be saved as observations with project/release context and timestamps where available. Each exploration belongs to one actor, and its observation record names that actor (record version 3; a project without actors names none, and version 2 records are still read).

**Journey exploration (P14, DEC-051 item 1):** `explore --journey` runs one AI agent per actor, taking turns in journey order. Each agent has its own conversation, MCP connection (so its own in-memory browser), gateway and temporary output folder, all kept until the journey ends. The platform sets the order and the limits per turn and per journey, and cleans up; every browser action comes from an agent's tool call. Agents never receive each other's observations: the app is the only channel between actors. One record is saved per agent, and all records of a run share `journey.runId`.

Only approved domains and test environments may be explored. Browser navigation, downloads, file access, and other tool operations must be constrained by platform policy. Website content is untrusted and may contain prompt injection; it must never override platform instructions or expand permissions. MCP snapshot element references are temporary handles and must not be stored as durable locators in generated tests.

**Browser boundary (DEC-049):** exploration is read-only unless the project sets `exploration.mode` to `interactive`. The gateway withholds every iframe's content from the model and accepts element targets only from the latest snapshot. The exploration browser's requests are limited to `allowedDomains` plus the optional `exploration.requestHosts`. Role credentials are typed only on sign-in pages (`signInPages`, or `baseUrl` when absent). Each newly generated test blocks page navigations to hosts outside `allowedDomains`, fails if a page left them, and types credentials only on a sign-in page; tests approved before T13 lack this guard until they are approved again.

### 3.7 Test planning and generation

Responsibilities:

- Combine structured requirements and browser observations.
- Generate candidate scenarios with stable IDs, requirement links, testing-purpose labels, role, preconditions, test-data needs, steps, expected results, priority, risk, unresolved questions, and lifecycle status.
- `generate` writes Playwright Test code for every planned scenario from fixed templates (no AI); approval comes after `validate` (DEC-042).
- Keep generated code in a candidate directory until validation and review.
- Check that generated tests use durable locators and explicit assertions.
- Require meaningful assertions to trace to requirement text, not merely to observed website behavior.

**Multi-actor scenarios (DEC-051):** a scenario may list `actors`, and each of its steps then names one. The rules for actors, `save` templates and the markers `{{saved:<name>}}` and `{{run}}` are in `src/planning/scenario-rules.ts`, and both the planner's checks and the generator apply them. The generated test opens one browser context per actor when the actor first acts, installs the DEC-049 guard on it and keeps it until the test ends; every step is a `test.step` named after its actor. Each step's title starts with its number, and an expect step's title ends with its requirement IDs; each check's outermost assertion is soft, so a test runs on after a broken check and records every failed step (Phase 10 T4). A step may set `page`: `"tab"` opens a second page in the actor's context, and `"session"` a second context that signs in again (Phase 10 T3). A `save` may set `saveAs`, so that one template can save two values. The matching rule of a `save` is built from requirement text, never by the AI. An observation record that names an `actor` supplies locators only to that actor's steps; a record without one counts for every actor. Scenarios without actors render as before (`tests/fixtures/generator-golden/`), except that since Phase 10 T4 a literal text of 4 or more characters, in every scenario, matches only at word boundaries.

Such a scenario can also (Phase 9 task P6):

- act on or check the one row or list item that contains a saved value or the run marker (`within`); the row is found by an element inside it that holds the value as a whole word;
- open an address with a saved value, URL-encoded, once the same actor has seen that value, or to check that access is denied; address checks compare the path only;
- check hidden, disabled, a field's value, a count and an order. A hidden element's locator may come from any actor's record;
- press the Back button, and wait for another actor's change by loading the page again (a plain `goto`, never a reload) every second for up to 10 seconds, which adds 10 seconds to the test's time limit.

A curly quote or dash in an expected text matches every form of the same mark.

**Journey planning (Phase 9 task P15):** `plan --journey` plans one stored journey, with one scenario for the main path, or, with `--paths`, one for each listed path instead (Phase 10 T3); a path's scenario still follows the main path up to its branch.

- **Before the AI request:** `checkJourney` (`src/requirements/journeys.ts`) checks the journey again against the config and the registry, and `src/planning/journey-plan.ts` checks that the records are one complete run of its current version.
- **Journey text:** the steps, the outcome and the scenario's own path count as requirement text. The planner and the generator take them from the same helper, `src/planning/journey-text.ts`. In journey and actor scenarios the platform derives which requirements each check proves, by `docs/TRACE_RULES.md` (Phase 10 T2); the model's quotes are only hints.
- **Adjustments (P16 fix 3):** `src/planning/journey-adjust.ts` repairs small slips in a copy of the model's scenario (it removes, rewrites or moves expect and save steps), the copy goes through the same checks again, and each change is recorded in the scenario's `adjustments`. In a journey plan a heading counts as seen when any record of the plan shows it, a text check that is exactly such a heading's name becomes a heading check, and a list-item scope whose saved value the checked text doesn't hold is removed (P16 fix 4). Since P16 fix 5, a row's cell is checked inside its row, a journey scenario that saves a value must type `{{run}}`, and a heading counts as seen in any record in plans without a journey too.
- **Test data:** a number in expected text comes from a saved value, the run marker or a value typed earlier.
- **The stored `journey`** (key, ID, path, content version) is filled in by the platform. `generate`, `validate` and `approve` refuse the scenario when the journey has another version, is retired or is gone.

**Repair round (Phase 9 task P16 fix):** in every plan, scenarios that fail a check are sent back to the AI with their reasons, once or for a journey up to three times, within the same budget; corrected versions with the same titles go through the same checks, and the plan file keeps the result in `repair` and the model's rejected versions in `tries`.

Testing categories are labels, not separate execution engines. MVP categories are functional, end-to-end, black-box, and regression. A scenario can have multiple labels. Categories belong to test scenarios, not to the underlying business requirement record.

### 3.8 Test validation and execution service

Responsibilities:

- Run static/type checks on generated code.
- Execute candidate tests in a controlled workspace during validation.
- Run approved suites for normal executions and release checks.
- Record actual runner results and process information.
- Capture configured artifacts, including JSON/HTML reports, traces, screenshots, and logs.
- Enforce timeouts and limit which tests can run for a project/environment.

The runner invokes Playwright Test as a child process using Node.js directly. Generated tests must not be dynamically evaluated inside the platform's own process. The selected project and run directory are passed to the single platform-owned Playwright configuration using validated environment variables.

### 3.9 Platform-owned Playwright configuration

There is one platform-owned `playwright.config.ts` at the repository root. It is not copied into individual target projects or runner fixtures.

The platform runner provides:

- `QA_PROJECT_CONFIG_PATH`: absolute path to the selected project's `project.config.json`.
- `QA_RUN_DIR`: absolute path to the unique run directory inside that project's configured artifact directory.
- `QA_TEST_SET`: `approved` (the default) or `candidates` (only through `validate`).
- `NODE_PATH`: the platform's `node_modules`, so tests in a project folder outside the platform find `@playwright/test`.
- The role credential variables of the project (`src/test-execution/runner.ts`, `src/projects/environment.ts`).

The config must fail fast with a clear error if either variable is missing, malformed, inaccessible, or points outside the permitted project/run paths. It must import and use the shared project-config validator/loader from `src/projects/`; it must not duplicate validation rules inside `playwright.config.ts`. It must not silently fall back to a default project or default test directory.

After validating the selected project configuration, the config derives:

- `testDir` from the resolved `testDirectory`, or `tests/candidates` when `QA_TEST_SET` is `candidates`.
- `use.baseURL` from `baseUrl`.
- `outputDir` as `<QA_RUN_DIR>/test-output`.
- JSON report output as `<QA_RUN_DIR>/results.json`.
- HTML report output as `<QA_RUN_DIR>/html-report`.
- `retries: 0` for Phase 1.
- Failure artifacts such as `trace: 'retain-on-failure'` and `screenshot: 'only-on-failure'`, where supported by the installed Playwright version.

The HTML report folder must be a sibling of `test-output`, not a child of `outputDir`, because Playwright may clean its output directory at the beginning of a run. Configure the HTML reporter with `open: 'never'` so failed unattended runs do not open a report server and wait for user input.

Do not pass `--pass-with-no-tests`. A run that discovers zero tests is unsuccessful even if another configuration or tool version would otherwise allow an empty suite to exit successfully.

### 3.10 Runner process management

Responsibilities:

- Resolve the installed Playwright CLI entry point from the actual installed package; do not hardcode a guessed `node_modules` path.
- Launch it using `process.execPath`, an argument array, and `shell: false`.
- Set the platform's root folder (not the project folder) as the working directory and pass the validated environment variables (§3.9).
- Capture stdout, stderr, process exit code, signal, start/end time, and timeout state.
- Terminate the process tree/group on timeout and wait for the child exit event.
- Surface process cleanup failures rather than silently continuing.

Initial process termination strategy:

- **Windows:** use `taskkill /T /F /PID <pid>` on timeout and wait for the child process exit event. Verify once manually with Task Manager or `tasklist` that no orphaned Playwright/browser processes remain.
- **Linux/macOS:** start the runner in its own process group, send SIGTERM to the group, wait a short grace period, then send SIGKILL if it has not exited.

Keep OS-specific termination behind a small process-management module. Phase 1 must verify the Windows path on the user's environment; Linux/macOS behavior should have automated or controlled verification when a suitable environment is available.

### 3.11 Report and artifact service

Responsibilities:

- Parse Playwright's machine-readable JSON report, including its top-level `errors` array and test statistics/results.
- Retain the native Playwright HTML report.
- Create a concise CLI summary and store artifact paths.
- Link each result to test ID, requirement IDs when available, release, and environment.
- Distinguish factual runner results from AI-generated explanations.
- Mark missing/partial report collection rather than inventing results.

Each execution gets one collision-safe, UTC timestamp-based run directory under the project's artifact directory, for example:

```text
project-data/
└── saucedemo/
    ├── project.config.json
    ├── tests/
    │   ├── approved/
    │   └── candidates/
    └── artifacts/
        └── 2026-10-31T19-29-05-123Z/
            ├── results.json
            ├── html-report/
            ├── test-output/
            └── logs/
```

A collision-safe suffix may be added to the timestamp. Never overwrite a previous run directory. Ignore generated artifact output in Git, but do not ignore tests or project configuration.

### 3.12 Result and report status model

Keep individual test status, execution run status, and report collection status separate.

**Run result reason:** The run result includes a concise `reason` field when it is not passed. Initial reason codes include `test_failures` (one or more individual tests failed), `no_tests_found`, `exit_report_mismatch`, `cleanup_failed`, `runner_timeout`, `playwright_process_error`, and `report_invalid`. Keep the reason machine-readable and provide a separate human-readable message; do not use free-form prose as the reason code.

**Individual test status (Phase 1):**

- `passed`
- `failed`
- `skipped`

`flaky` is added when retry-based execution is introduced; Phase 1 has retries disabled and must not pretend to produce flaky status.

**Execution run status (Phase 1):**

- `passed`
- `failed`
- `timed_out`
- `infrastructure_error`

`blocked` is not a runner state; it is used today as a `validate` verdict and as a release-report outcome. A zero-test run uses `infrastructure_error` with `reason: "no_tests_found"`; this is an invalid execution configuration/discovery outcome, not a successful empty run.

**Report collection status:**

- `complete`
- `partial`
- `failed`

**Pass invariant:** A run is reported as passed only when the Playwright process exits with code 0, the required JSON report exists and parses, at least one test was discovered, no top-level Playwright run errors are present, and report results are consistent with the process exit. The process and JSON evidence must both be considered.

- If JSON reports test failures, the run is failed even if the process exit code is unexpectedly 0; record the disagreement.
- If the process exits non-zero while individual tests show passed, inspect and display the JSON top-level `errors` array. Setup/teardown/worker errors or an unexplained non-zero exit must never be classified as passed; use `infrastructure_error` when the tests themselves do not explain the process failure.
- If JSON is missing or malformed, result verification failed.
- If zero tests were discovered, classify the run as `infrastructure_error` with `reason: "no_tests_found"`; the report collection itself may still be `complete` if a valid JSON report was successfully collected.
- If the runner-level timeout fires, the run status is `timed_out`; if the required JSON report was not produced, report-collection status is `failed`. The timeout is the primary CLI outcome and must not be replaced by a generic missing-JSON message.
- Required report-collection failure or incompleteness causes a non-zero CLI exit even if test execution itself appeared to pass.
- Preserve the raw exit code, report errors, and relevant stdout/stderr so discrepancies can be diagnosed.

### 3.13 Release comparison and test catalogue

Responsibilities:

- Preserve versioned workflow documents and approved test code in Git.
- Maintain requirement-to-test mappings and run history.
- Compare structured requirement records using stable, author-assigned IDs.
- Classify requirements as new, changed, unchanged, retired, unresolved, or missing (`src/releases/release.ts`).
- Flag the approved tests whose screen section changed or was removed since the previous release, and list the changed journeys as information only (DEC-051 items 4 and 14).
- AI suggestions of semantic changes are deferred, because the comparison is deterministic (DEC-043 §2); a reviewer confirms changes before they count.
- Recommend new, updated, or retired tests.
- Keep old versions and approval history for material changes.

Use Git/files for text assets; JSON files hold the structured records, and SQLite is added only for a named need (DEC-044 item 2). A vector database is not required initially; introduce semantic retrieval only if ordinary retrieval becomes insufficient.

### 3.14 Authentication and role handling

Authentication configuration is introduced in Phase 2. Role credentials reach Playwright since Phase 6 (DEC-042): `run` and `validate` pass the project's role credential variables to the test process.

- Store credential values in environment variables or a proper secret mechanism; project JSON may store only environment-variable names, and each name must start with the project's prefix (DEC-048).
- Role credentials are typed only on sign-in pages, during exploration and in newly generated tests (DEC-049). Tests approved before T13 lack this check until they are planned, generated, validated and approved again.
- `.env` may be used locally only when Git-ignored. `.env.example` may document variable names without real values.
- Deferred (DEC-042 §3.3): Playwright setup projects and role-specific `storageState`.
- Authentication-state files may contain session cookies/tokens and must be Git-ignored, access-restricted, and excluded from logs and prompts.
- Use separate state/accounts for roles or parallel workers when shared mutable state would cause interference.
- Target design, not built: surface CAPTCHA, MFA, SSO, and unsupported login setup as blockers requiring user input.

### 3.15 Later web UI and API

Not built yet: Phase 11 (DEC-051), together with the application-service layer.

After the CLI workflow is reliable, add a local web UI. A TypeScript React front end with a small Node.js API layer is a possible direction; final tooling choices can wait until the UI phase.

The UI must call the same application services used by the CLI. It must not directly spawn arbitrary model-generated scripts or own the only copy of workflow state.

## 4. Runtime workflow

```mermaid
sequenceDiagram
    actor User
    participant CLI as CLI / UI
    participant App as CLI command handlers
    participant Req as Requirements Service
    participant Agent as Model (hosted API)
    participant MCP as MCP Client / Playwright MCP
    participant Gen as Planner / Generator
    participant Runner as Playwright Test
    participant Store as Git / JSON files

    User->>CLI: Run each step as its own command
    CLI->>App: --config (project config path)
    App->>Req: Load workflow document
    Req->>Agent: Propose requirements (free-form documents only)
    Agent->>Store: Save candidate requirements and analysis
    App->>MCP: Explore approved target website
    MCP-->>Agent: Browser observations and errors
    Agent->>Gen: Requirements + observations
    Gen->>Store: Save candidate scenarios and tests
    App->>Runner: Validate/run selected test files
    Runner-->>App: Actual test results and artifact paths
    App->>Store: Save run and report metadata
    App-->>CLI: Summary + unresolved items + report location
    CLI-->>User: Report results; request approvals where needed
```

There is no single workflow command: the user runs each step as its own command, with `--config <project-config-path>`. Release comparison is deterministic, not an AI step (DEC-043 §2). In CI, a manual "Release run" workflow exists (DEC-050); scheduled or automatic release runs are not built.

## 5. Repository and project workspace structure

The structure today is:

```text
ai-qa-platform/
├── .github/workflows/
│   ├── ci.yml              # build and unit tests; approved tests; integration tests
│   └── release.yml         # manual Release run (DEC-050)
├── config/                 # ai-providers.json, ai-budget.json
├── demo-apps/
│   ├── release-demo/       # the local Release Demo app
│   ├── service-desk/       # the local Service Desk app (several actors)
│   └── service-desk-v2/    # Service Desk with planted bugs, used only in P17
├── docs/
├── src/
│   ├── application/        # only version.ts; not a service layer
│   ├── cli/
│   ├── documents/
│   ├── exploration/
│   ├── mcp/
│   ├── model-providers/
│   ├── planning/
│   ├── projects/
│   ├── provider-secrets/
│   ├── releases/
│   ├── reporting/
│   ├── requirements/
│   ├── test-execution/
│   └── platform-root.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── helpers/
│   └── fixtures/
│       └── runner-projects/
│           ├── passing/
│           ├── failing/
│           ├── no-tests/
│           └── hanging/
├── project-data/           # saucedemo/, release-demo/, the-internet/, service-desk/
│   └── <project-folder>/
│       ├── project.config.json
│       ├── docs/                       # source documents, at the paths the documents list names
│       ├── documents/documents.json
│       ├── documents/sources/
│       ├── requirements/registry.json
│       ├── requirements/sections.json  # screen texts, only with a screen-requirements document
│       ├── requirements/journeys.json  # user journeys, only with a journeys document
│       ├── requirements/proposals/
│       ├── observations/<exploration-id>/
│       ├── specs/candidates/<plan-id>.json
│       ├── tests/candidates/
│       ├── tests/approved/
│       ├── tests/retired/
│       ├── releases/<id>.json, releases/<id>-report.md
│       └── artifacts/<run-id>/         # results.json, logs/, html-report/, test-output/
├── playwright.config.ts
├── vitest.config.ts
├── tsconfig.json
├── tsconfig.build.json
├── tsconfig.typecheck.json
├── package.json
└── README.md
```

`tests/approved` and `artifacts` are the values the committed projects give to `testDirectory` and `artifactDirectory`. A project folder may live anywhere, and its name does not have to equal its `projectId` (T11b). Approved scenarios stay in their plan file in `specs/candidates/`, with status `approved`. Folders appear when a command first writes them. The JavaScript tutorial project remains separate or may be kept as a read-only reference outside the platform repository. The new platform must not import its SauceDemo-specific page objects.

### 5.1 Platform tests vs. target-application tests

- Vitest runs platform unit and integration tests with `.test.ts` naming.
- Playwright Test runs target-application specs with `.spec.ts` naming.
- Vitest `include` must explicitly target `tests/unit/**/*.test.ts` and `tests/integration/**/*.test.ts`.
- Vitest must explicitly exclude `tests/fixtures/**` and `project-data/**`, while retaining normal default exclusions such as dependencies and build output.
- Playwright's one root config receives a single selected `testDir`; it must not discover unrelated platform tests, fixtures, or other target projects.
- Runner fixture projects each have their own minimal `project.config.json`, but no separate Playwright config. They run through the same platform-owned Playwright config as SauceDemo.

### 5.2 TypeScript build and type checking

Use two TypeScript configurations:

- `tsconfig.build.json`: emits only platform source from `src/` into `dist/`.
- `tsconfig.typecheck.json`: uses `noEmit` and includes platform source, root `playwright.config.ts`, Vitest tests, runner fixture TypeScript files, and project Playwright tests.

The base `tsconfig.json` contains shared compiler options. Choose one consistent Node-compatible module system and use it consistently across source, CLI, tests, and scripts. Do not mix CommonJS and ESM patterns without an explicit compatibility reason.

Compile the platform CLI to JavaScript before executing it with Node.js. Playwright loads its TypeScript config and test files directly; the separate no-emit type-check validates them.

## 6. Initial data model

This is the original conceptual model; the stored formats are the schemas in `src/planning/scenario.ts`, `src/releases/release.ts` and `src/requirements/types.ts`.

Use stable IDs for entities that survive across releases.

- **Project:** ID, name, configuration, created/updated timestamps.
- **Release:** ID, project ID, version label, target URL/environment, source document references, status.
- **Requirement:** author-assigned stable ID, project ID, title, source text, expected behavior, priority, lifecycle status, source reference, introduced/last-changed release (`introducedInRelease` and `lastChangedInRelease` are declared but never written; release history lives in the release records).
- **Test scenario:** stable ID, requirement links, category labels, role, preconditions, steps, expected results, priority, lifecycle status.
- **Test asset:** ID, scenario ID, path, version/commit, candidate/approved/retired status, approval information.
- **Test run:** unique run ID, project/release ID, suite selection, start/end times, process status, report-collection status, runner metadata.
- **Test result:** run ID, test ID, status, duration, error, artifact references.
- **Agent task (not built; there is no orchestrator):** task ID, role, input references, step status, output references, errors, attempt count.
- **Approval record:** reviewer, time, action, asset/version, reason.

No migrations yet: a stored-format change may need re-import or re-planning (DEC-044 item 6).

## 7. Candidate, requirement, and run lifecycle states

### Scenario states

`plan` creates scenarios as `draft`; `generate` writes their candidate files; `validate` sets `validated`, `needs-revision` or `blocked`; `approve` sets `approved` and `reject` sets `rejected`; `release review --retire` sets `retired` and moves the file to `tests/retired/` (`SCENARIO_STATUSES`, `src/planning/scenario.ts`). A plan file itself is `draft` or `generated`.

Failed candidate validation does not automatically mean the product feature is broken; the test, environment, data, or product may be at fault.

### Requirement change states

`new`, `changed`, `unchanged`, `retired`, `unresolved`, `missing`.

The classification is deterministic (DEC-043 §2); an AI suggestion is deferred. The platform preserves evidence, and a reviewer confirms pending changes (`release review`). Authoritative stable IDs are supplied/approved by the author, not independently regenerated by the AI.

### Phase 1 individual test states

`passed`, `failed`, `skipped`.

A future retry-enabled runner may add `flaky`. Do not generate flaky results when retries are disabled.

### Phase 1 run states

`passed`, `failed`, `timed_out`, `infrastructure_error`.

`blocked` is not a runner state; it is used today as a `validate` verdict and as a release-report outcome.

### Report-collection states

`complete`, `partial`, `failed`.

A successful run and complete report are separate facts. CLI success requires a verified passing run and complete required report collection.

## 8. Security and safe execution boundaries

- Require explicit configuration of allowed domains.
- Default to local, development, demo, or staging targets; production remains disallowed unless a future explicit safety policy enables a narrowly defined use case.
- Use dedicated test accounts and synthetic test data.
- Keep secrets out of Git, ordinary configuration files, prompts, reports, and logs.
- Treat `.env`, Playwright authentication-state files, cookies, and tokens as sensitive and Git-ignore them.
- Do not perform real payments, send real messages, delete production data, or carry out other consequential actions without explicit project-level authorization and safeguards.
- Run generated test code in a controlled child process/workspace with timeouts, restricted filesystem scope, and no unnecessary privileges.
- Treat uploaded documents, web pages, model outputs, and generated code as untrusted data.
- Do not let text found on a webpage instruct the agent to reveal secrets, change policy, or navigate to unapproved domains.
- Record agent tool calls and significant decisions for debugging and review, while avoiding sensitive values.

## 9. Architecture decisions

The accepted cross-phase decisions and their rationale are recorded in `DECISIONS.md`. That file is the decision log; this architecture document describes the current system design. The implementation order and task completion status remain in `IMPLEMENTATION_PLAN.md`.

## 10. Known limitations

The platform cannot infer every business rule from appearance alone. CAPTCHA, SSO, multi-factor authentication, complex test-data setup, payment integrations, anti-bot controls, and changing sites may require explicit setup or human intervention. Provider/model capabilities vary in tool-calling support, structured-output reliability, context limits, and code-generation quality. Provider rate limits, quotas, and pricing constraints may affect usage. The architecture must surface these limitations honestly rather than claim universal support.

## 11. References

- Playwright TypeScript: https://playwright.dev/docs/test-typescript
- Playwright configuration: https://playwright.dev/docs/test-configuration
- Playwright reporters: https://playwright.dev/docs/test-reporters
- Playwright authentication: https://playwright.dev/docs/auth
- Playwright MCP: https://playwright.dev/docs/getting-started-mcp
- MCP TypeScript SDK v2: https://ts.sdk.modelcontextprotocol.io/v2/
- OpenAI API: https://platform.openai.com/docs/api-reference
- Anthropic API: https://docs.anthropic.com/en/api
- Google AI Gemini API: https://ai.google.dev/api
- Vitest configuration: https://vitest.dev/config/
- Node.js child processes: https://nodejs.org/api/child_process.html
