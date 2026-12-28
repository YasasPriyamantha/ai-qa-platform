# Architecture and Implementation Decisions

**Document status:** Initial decision record, established before Phase 1  
**Project:** AI-Powered QA Automation Platform

This file records decisions that affect multiple phases. `IMPLEMENTATION_PLAN.md` remains the single source of truth for task order, progress, and completion status. `PROJECT_SPEC.md` defines product requirements; `ARCHITECTURE.md` defines the system structure.

A decision may be revisited when evidence or requirements change. When that happens, add a new decision or mark the old one superseded; do not silently rewrite history.

---

## DEC-001 — Use TypeScript for new platform code

**Status:** Accepted

**Decision:** Build the new QA platform in TypeScript on Node.js. Keep the completed JavaScript tutorial project separate as a reference/demo; do not migrate it into the platform.

**Reason:** TypeScript provides stronger interface checking for a growing modular codebase. Choosing it now avoids a later platform-wide conversion. Playwright supports TypeScript tests and configuration, with a separate type-check step.

**Consequences:** Maintain build and type-check configurations. Platform source compiles to `dist/`; Playwright configuration and tests are loaded by Playwright and included in a separate no-emit type-check.

## DEC-002 — Start as a local-first modular monolith

**Status:** Accepted

**Decision:** Start with one local Node.js application and clear module boundaries. Do not introduce microservices or distributed agent infrastructure for the MVP.

**Reason:** A modular monolith is easier to understand, debug, test, and develop incrementally. Clear interfaces leave room for later server deployment or selective separation.

## DEC-003 — Use Playwright Test as the browser execution engine

**Status:** Accepted

**Decision:** Use the open-source Playwright Test package for repeatable browser test execution and native reporting.

**Reason:** The platform should build on Playwright's runner, browser lifecycle, assertions, fixtures, and reporters rather than reimplementing them.

**Consequences:** The platform owns project selection, process management, result normalization, and run artifacts. Playwright remains the source of browser test outcomes.

## DEC-004 — Separate browser exploration from repeatable test execution

**Status:** Accepted

**Decision:** Use Playwright MCP for AI-assisted browser exploration. Use Playwright Test to execute saved, repeatable test files.

**Reason:** Interactive exploration and automated test execution have different purposes. Browser observations help the AI plan tests, but MCP exploration is not proof that an automated test passed.

## DEC-005 — Use custom, bounded AI-agent roles

**Status:** Accepted

**Decision:** Implement agent roles as ordinary TypeScript modules/functions within a bounded orchestrator initially. One model may serve multiple roles. Do not require multiple autonomous services or a multi-agent framework.

**Reason:** The project needs explicit workflow control, inspectable tool calls, timeouts, approval gates, and reproducible outputs more than it needs agent-framework complexity.

## DEC-006 — Local AI first; hosted provider optional

**Status:** Superseded by DEC-028

**Supersession note:** The local-model-first requirement is superseded by DEC-028, which adopts a hosted AI provider API for model inference. The principle that paid AI usage is not mandatory without user approval remains valid.

**Original decision:** No paid AI API or paid Playwright feature is mandatory. Begin with a local model provider (candidate: Ollama) behind a replaceable provider interface. An optional hosted provider may be added later.

**Original reason:** The user's first implementation should run without required subscription/API spending while retaining the option to use a stronger provider later.

**Original consequence:** Local model capability must be experimentally validated against browser tool use and Playwright test generation before substantial AI integration work.

## DEC-007 — Run a standalone local-model/MCP feasibility spike

**Status:** Superseded by DEC-028

**Supersession note:** This local-model feasibility experiment is replaced by a hosted-API/Playwright-MCP feasibility experiment as described in DEC-028. The experimental approach, pass criteria methodology, and honest outcome reporting principles remain valid, but the experiment targets a hosted provider API rather than a local model.

**Original decision:** Run a disposable 2–4-hour proof of concept using a candidate local model, Playwright MCP, and a small client/script before committing substantial effort to Phases 3–5. The spike is separate from platform code and does not block the deterministic Phase 1 runner.

**Original reason:** The platform's central AI workflow depends on the model's ability to call browser tools and generate usable Playwright tests. This risk should be tested early.

**Original initial experiment:** Check hardware first; connect a local model to Playwright MCP; explore the SauceDemo login workflow; generate one Playwright test with requirement-linked assertions; run it independently.

**Original pass criteria:**

1. MCP connection succeeds and available tools can be discovered.
2. The model explores the agreed SauceDemo workflow within a pre-agreed tool-call budget (initial target: about 15 calls; adjust if the workflow genuinely requires more).
3. The model's claims about the page are supported by returned browser observations.
4. It produces one executable Playwright test whose expected assertions trace to supplied requirement text.
5. The test runs through Playwright Test and its actual result is recorded.
6. Model/version, hardware, response time, tool-call count, corrections, errors, and outcome are documented.

**Original outcome classification:** Green (criteria met), amber (exploration works but generation needs limited correction), or red (tool use or generation is not reliable enough). The outcome informs model choice, provider fallback, and scope; it does not silently change the zero-cost-first requirement.

## DEC-008 — Keep candidate and approved tests separate

**Status:** Accepted

**Decision:** AI-generated tests remain candidates until validated and reviewed. Only approved tests enter the active regression suite.

**Reason:** A passing generated test may still assert the wrong behavior or encode an existing defect. Approval must check requirement traceability and meaningful assertions.

## DEC-009 — Use author-assigned stable requirement IDs

**Status:** Accepted

**Decision:** Structured workflow documents use author-assigned IDs (for example, `REQ-012`). An ID is retained for the same tracked requirement across releases; IDs are never reused for unrelated requirements. New requirements receive new IDs; retired requirements remain in history. AI-proposed IDs from unstructured documents require review before acceptance.

**Reason:** Deterministic release comparison depends on stable identity. LLM-generated identifiers can drift between independent extraction runs.

**Consequence:** Phase 2 defines/validates structured requirement records and a Markdown authoring convention. Phase 5/7 may use AI for semantic change suggestions, but human review confirms authoritative changes.

## DEC-010 — Use Git/files for durable text assets and SQLite for metadata later

**Status:** Accepted

**Superseded in part by DEC-044:** the SQLite step is dropped. JSON files remain the storage, and SQLite is added only for a named need.

**Decision:** Version workflow documents, approved test code, and important text artifacts in Git/files. Introduce SQLite for structured project, release, run, and approval metadata when the relevant phase is reached. Do not introduce a vector database for the MVP.

## DEC-011 — CLI first, local web UI later

**Status:** Accepted

**Decision:** Prove the workflow through a CLI before adding a local web UI. The later UI must call the same application services used by the CLI.

## DEC-012 — Use Vitest for platform tests and Playwright Test for target applications

**Status:** Accepted

**Decision:** Use Vitest for platform unit/integration tests. Use Playwright Test for tests executed against configured target applications.

**Reason:** These are different test concerns and should not discover or execute each other's tests.

**Consequences:** Restrict Vitest `include` to `tests/unit/**/*.test.ts` and `tests/integration/**/*.test.ts`; explicitly exclude fixtures and `project-data`. Use `.test.ts` for Vitest files and `.spec.ts` for Playwright tests. The Playwright configuration must set the selected project's `testDir` so it does not scan unrelated project/test files.

## DEC-013 — Compile platform TypeScript before running the CLI

**Status:** Accepted

**Decision:** Compile `src/` into `dist/` and execute the emitted JavaScript with Node.js. Do not depend on runtime TypeScript execution for the platform CLI.

**Consequences:** `tsconfig.build.json` emits only platform source. `tsconfig.typecheck.json` uses no emit and includes platform source, `playwright.config.ts`, platform tests, runner fixtures where applicable, and project Playwright tests. Playwright loads its config and tests directly; `tsc` verifies their types separately.

## DEC-014 — Use one platform-owned, environment-driven Playwright config

**Status:** Accepted

**Decision:** Maintain one `playwright.config.ts` at the platform root. The runner passes validated absolute paths through `QA_PROJECT_CONFIG_PATH` and `QA_RUN_DIR`. The config fails fast with a clear error if either variable is missing, invalid, or points outside the allowed project/run directories. It must not silently fall back to a default project.

**Reason:** The same execution path must be used for SauceDemo and local runner fixtures. It prevents each application or fixture from inventing its own Playwright configuration.

**Playwright config responsibilities:** Set the selected `testDir`, `use.baseURL`, `outputDir`, reporters, retries, and failure artifacts based on the validated project configuration and run directory.

## DEC-015 — Keep Phase 1 configuration a strict subset of the later project schema

**Status:** Accepted

**Decision:** Phase 1 uses the same eventual field names for the basic execution settings: `projectId`, `name`, `baseUrl`, `environment`, `allowedDomains`, `testDirectory`, and `artifactDirectory`. Phase 2 adds fields rather than renaming these.

**Validation rules:** Phase 1 accepts only `local`, `development`, `demo`, and `staging` for `environment`; `production` is rejected. HTTPS is required except for `localhost`, where HTTP is permitted for local fixtures.

**Path rule:** `testDirectory` and `artifactDirectory` are relative to the project workspace; the loader resolves them to absolute paths and rejects traversal outside that workspace.

## DEC-016 — Use separate per-run artifact directories

**Status:** Accepted

**Decision:** Create one unique UTC timestamp-based run directory under the project's artifact directory. A collision-safe suffix may be added. Store `results.json`, `html-report/`, `test-output/`, and logs together inside that run directory.

**Consequences:** Keep Playwright's `outputDir` at `test-output/`; keep the HTML report folder as a sibling, not inside `test-output/`. Configure the HTML reporter with `open: 'never'` so unattended runs do not start a report server or wait for user input. Do not overwrite earlier run folders.

## DEC-017 — Separate test, run, and report-collection statuses

**Status:** Accepted

**Decision:** Model individual test results, overall execution status, and report-collection status separately.

**Initial implementation:**

- Test results: passed, failed, skipped.
- Run status: passed, failed, timed out, infrastructure error.
- Report collection: complete, partial, failed.

Flaky test handling is introduced when retries are enabled. Workflow-level states such as blocked are not implemented by the Phase 1 runner.

**Success invariant:** Never report a verified pass if the process exit code and JSON report are missing, malformed, empty, contradictory, or contain top-level Playwright run errors. A non-zero process exit remains non-success even if all individual tests show passed; parse and display top-level JSON errors to explain likely setup/teardown/worker failures. A zero-test run is `infrastructure_error` with `reason: "no_tests_found"`; the JSON report may still have been collected successfully. Every non-passed run includes a machine-readable `reason` (initial values: `test_failures` (one or more individual tests failed), `no_tests_found`, `exit_report_mismatch`, `cleanup_failed`, `runner_timeout`, `playwright_process_error`, `report_invalid`) and a separate human-readable message. If the runner-level timeout fires, run status is `timed_out`; if required JSON is absent, report status is `failed`, and timeout is the primary CLI outcome rather than a generic missing-report error. Incomplete required report collection produces a non-zero CLI exit.

## DEC-018 — Disable retries and empty-suite success in Phase 1

**Status:** Accepted

**Decision:** Set Playwright `retries: 0` for the initial engine. Do not pass `--pass-with-no-tests`. Treat zero discovered tests as an unsuccessful/invalid execution.

**Reason:** The first runner should expose the actual result without hiding first-attempt failures or accidentally treating an empty suite as success.

## DEC-019 — Use safe, cross-platform child-process management

**Status:** Accepted

**Decision:** Launch Node.js directly with `process.execPath`, a resolved Playwright CLI entry point, and an argument array; do not construct shell command strings or rely on `shell: true`.

**Termination strategy:**

- Windows: on runner timeout, invoke `taskkill /T /F /PID <pid>` and wait for the child process exit event. Manually inspect Task Manager or `tasklist` during verification for orphaned Playwright/browser processes.
- Linux/macOS: start the child in a dedicated process group; send SIGTERM to the group, wait a short grace period, then send SIGKILL if it has not exited.

Cleanup failures must be surfaced. Cross-platform logic should be isolated behind a small process-management module.

## DEC-020 — Keep target-app tests and platform tests in separate locations

**Status:** Accepted

**Decision:** Platform tests live under `tests/unit/` and `tests/integration/`. Fixture Playwright projects live under `tests/fixtures/runner-projects/`. Application-specific approved and candidate tests live under each project workspace, for example `project-data/saucedemo/tests/approved/` and `project-data/saucedemo/tests/candidates/`.

**Consequence:** Vitest must not discover runner fixtures or project Playwright specs. Playwright must execute only the `testDir` selected by the platform-owned config.

## DEC-021 — Use consistent report and process outcomes

**Status:** Accepted

**Relationship:** This decision provides the detailed process/report consistency rules that implement the separate status model established in DEC-017.

**Decision:** Parse the Playwright JSON report, including its top-level `errors` array, as well as test results and statistics. Apply an explicit result matrix rather than guessing from the process exit code alone.

**Minimum rules:**

- Exit 0 + valid report + at least one test + no top-level errors + no test failures: run may pass.
- Any test failure: run fails.
- Non-zero exit with all tests marked passed: run does not pass; parse and display top-level errors, and classify as infrastructure error when the report indicates a global/setup/teardown/worker issue or the cause otherwise cannot be verified.
- Missing/malformed JSON or zero tests: never pass; mark report collection or execution as unsuccessful.
- Exit/report disagreement: preserve both pieces of evidence, explain the discrepancy, and return non-zero from the CLI.

## DEC-022 — Keep Phase 1 reporting distinct from Phase 6 reporting

**Status:** Accepted

**Decision:** Phase 1 implements basic native JSON/HTML report collection, parsing, and CLI summaries. Phase 6 adds candidate-validation reporting, requirement/test traceability, richer evidence presentation, AI failure analysis, and candidate approval workflows.

## DEC-023 — Require candidate assertion review and repeatability checks

**Status:** Accepted for Phase 6

**Decision:** Before a generated candidate is approved, reviewers must verify that meaningful assertions trace to documented requirement text, not merely observed website behavior. Initially run the candidate in three separate executions with retries disabled and flag inconsistent outcomes as unstable. Three successful runs are evidence, not a guarantee of no future flakiness.

## DEC-024 — Add authentication support in stages

**Status:** Accepted

**Decision:** Define role profiles, environment-variable credential references, and authentication-state handling during Phase 2. Implement Playwright setup projects and role-specific `storageState` workflows when test generation and authenticated scenarios are introduced. Never commit authentication-state files or secrets.

## DEC-025 — Maintain implementation scope by phase

**Status:** Accepted

**Decision:** Phase 1 contains no AI or MCP integration. The deterministic execution engine must work without any AI model. Each task is small, tested, and reviewed before the next task begins.

## DEC-026 — Use custom validation for Phase 1 project configuration

**Status:** Accepted

**Decision:** Implement Phase 1 project configuration validation using custom TypeScript code without adding a schema validation library.

**Reason:** The Phase 1 configuration schema is small (7 required fields). A custom validator provides clear, field-specific error messages and avoids adding a dependency for minimal benefit at this stage. The implementation is straightforward to understand for a beginner working with AI coding assistance.

**Consequences:**

- Validation logic is explicit and testable in `src/projects/loader.ts`.
- Error messages are specific and actionable (field name + reason).
- No additional runtime dependencies are needed for Phase 1.
- When AI JSON validation is introduced in later phases, this decision may be revisited. A schema validation library (such as Zod) could be adopted if the complexity of structured output validation justifies the dependency.

**Validation rules implemented:**

1. All seven fields are required: `projectId`, `name`, `baseUrl`, `environment`, `allowedDomains`, `testDirectory`, `artifactDirectory`.
2. URL syntax validation using the URL constructor.
3. `environment` must be one of `local`, `development`, `demo`, `staging`; `production` is rejected.
4. `allowedDomains` must be a non-empty array of strings.
5. `baseUrl` hostname must appear in `allowedDomains`.
6. HTTPS required except for `localhost` (`127.0.0.1` requires HTTPS).
7. Path containment validated using `path.resolve` + `path.relative` with Windows drive-letter case normalization.
8. Test directory must exist; run directory must exist and be inside artifact directory.

## DEC-027 — Distinguish individual timedOut and interrupted Playwright test statuses

**Status:** Accepted

**Relationship:** Clarifies and amends the primary reason precedence in DEC-021.

**Decision:** Handle Playwright's individual test-level `timedOut` and `interrupted` statuses differently:

**Individual `timedOut` mapping:**
- A Playwright test that times out at the individual test level (not the runner timeout) receives status `timedOut`.
- Map `timedOut` to the normalized Phase 1 status `failed`.
- Count it as an ordinary test failure.
- Preserve the original Playwright status in diagnostic information (`originalStatus` field).
- Results in primary reason `test_failures` unless a higher-priority condition applies.

**Individual `interrupted` mapping:**
- A Playwright test marked `interrupted` indicates the worker process or execution was terminated unexpectedly (for example, SIGTERM, external kill, or internal crash).
- Do NOT count interrupted tests as ordinary test failures.
- Do NOT silently map them to `skipped`.
- Track interrupted tests separately in `ParsedReport.interruptedTests`.
- Record `tests_interrupted` as an additional finding with affected test names.

**Interrupted execution precedence:**
- If one or more tests are interrupted AND the platform's runner timeout did NOT fire:
  - Set run status to `infrastructure_error`.
  - Use primary reason `playwright_process_error`.
  - Record `tests_interrupted` as an additional finding.
  - This takes precedence over ordinary `test_failures`.

- If the platform's runner timeout DID fire:
  - Preserve `timed_out` as the run status.
  - Preserve `runner_timeout` as the primary reason.
  - Record `tests_interrupted` as an additional finding if interrupted tests appear in the JSON.

**Reason:** An interrupted test is evidence of abnormal termination, not a test logic failure. Classifying it as `infrastructure_error` with `playwright_process_error` surfaces the execution anomaly rather than hiding it as a test failure. The runner timeout remains the highest priority because the platform explicitly initiated that termination.

**Consequences:**
- The normalized Phase 1 individual test status enum remains `passed | failed | skipped`.
- Interrupted tests are tracked in a separate `interruptedTests` array, not counted in `stats.failed`.
- The amended precedence rule is: `runner_timeout` > `playwright_process_error` (spawn/exit) > `report_invalid` > `tests_interrupted` > `no_tests_found` > `test_failures` > `cleanup_failed` > `playwright_process_error` (signals/errors) > `exit_report_mismatch`.
- Note: `tests_interrupted` comes before `no_tests_found` because interrupted tests ARE discovered tests.
- An interrupted run can never become a successful or ordinary test-failure-only result.

## DEC-028 — Adopt a Hosted AI Provider API for Model Inference

**Status:** Accepted

**Decision:** Use a hosted AI provider API for model inference instead of requiring a local model. The platform itself remains locally run/local-first for its CLI, project files, documents, tests, and artifacts. Model inference is performed by an external provider when implemented.

**Reason:** The development laptop's hardware is not suitable for running the intended capable local model. A hosted provider API allows using more capable models without local hardware constraints.

**Supersedes:** This decision supersedes the local-model-first requirement in DEC-006 and replaces the local-model feasibility experiment in DEC-007 with a hosted-API/Playwright-MCP feasibility experiment.

**Constraints and implementation requirements:**

1. **API key handling:**
   - Authentication uses a platform-level API key, not project-specific application credentials.
   - No real API key may be committed, logged, placed in project configuration, or exposed in prompts or reports.
   - Secret values must be separated from project/application test credentials.
   - The API key belongs in platform-local environment configuration (e.g., `.env`), never in `project.config.json` or project-role credential fields.

2. **Provider selection (deferred):**
   - The provider and model have not yet been selected.
   - Selection must evaluate tool-calling/MCP compatibility, structured-output support, latency, context limits, reliability, pricing, rate limits, and data-handling terms.
   - Provider-specific assumptions must not be added to Phase 2 project configuration.

3. **Paid usage authorization:**
   - Paid API usage is not authorized until the user explicitly approves a spending budget and usage limits.
   - The still-valid principle from DEC-006 that paid AI usage is not mandatory without user approval is preserved.

4. **Implementation architecture:**
   - The future implementation should use a replaceable provider adapter so the platform is not coupled to one vendor.
   - Structured-output validation, mock-provider testing, explicit timeouts, error handling, rate-limit handling, and honest reporting remain important.

5. **Data handling and privacy:**
   - External inference sends selected prompt/context data to a third-party provider.
   - Data minimization and provider data-handling review are required before implementation.
   - External provider calls should be controllable and capable of being disabled.

6. **Testing:**
   - Most tests should use mock providers to avoid API costs and flakiness.
   - Real provider integration tests are reserved for specific verification.

**Consequences:**

- Phase 3 will implement a hosted provider adapter instead of a local model runtime.
- The pre-Phase 3 feasibility experiment targets a hosted API + Playwright MCP instead of a local model.
- `PROJECT_SPEC.md`, `ARCHITECTURE.md` section 3.4, and `IMPLEMENTATION_PLAN.md` Phase 3 must be aligned with this decision before Phase 3 implementation.
- The platform remains local-first for all non-inference operations; only model inference crosses the external API boundary.

## DEC-029 — Project Storage Lifecycle: Files/JSON Through Phase 5, SQLite in Phase 6

**Status:** Accepted

**Superseded in part by DEC-044:** the Phase 6 SQLite step is dropped. JSON files remain the storage, and SQLite is added only for a named need.

**Decision:** Project, document, requirement, and proposal records use file-based JSON persistence through Phase 5. Phase 6 introduces SQLite for structured operational metadata alongside file-based storage for durable documents, specs, tests, and artifacts.

**Reason:** File-based storage is simpler to inspect, debug, and version-control during early development. SQLite adds value when querying structured metadata becomes important (run history, test mappings, release comparisons). Deferring SQLite avoids premature complexity.

**Storage layout (Phase 2–5, project-scoped):**

```text
<project-workspace>/
├── project.config.json             # Project configuration
├── documents/
│   ├── sources/<sha256>.<ext>      # Immutable source snapshots
│   └── documents.json              # Document metadata registry
├── requirements/
│   ├── registry.json               # Authoritative requirement registry
│   └── proposals/<proposal-id>.json # Proposal records
├── tests/
│   ├── approved/                   # Approved test files
│   └── candidates/                 # Candidate test files (future)
└── artifacts/                      # Run artifacts
```

**Storage formats:**

- **UTF-8 JSON** with documented schemas for all registry and record files
- **Immutable snapshots:** Original document content stored by content hash (SHA-256)
- **Registry files:** Single JSON file per registry type with schema version
- **Proposal files:** One JSON file per proposal containing proposed requirements and review records

**Key invariants:**

1. Immutable snapshots are never modified after creation; new content creates new snapshots
2. Registry files include `schemaVersion` for future migration support
3. Retired requirements remain in the registry; IDs are never reused
4. Proposal files preserve the complete proposal lifecycle including reviews

**Phase 6 transition:**

- SQLite database for structured operational metadata: run history, test-requirement mappings, release comparisons, approval workflows
- File-based storage continues for: source documents, document snapshots, test files, artifacts
- Migration utilities convert existing JSON registries to SQLite as needed
- Schema versioning enables forward-compatible migrations

**Directories NOT created prematurely:**

- `requirements/releases/` — Created when release comparison is implemented (Phase 7)
- Any directories for features not yet implemented

**Consequences:**

- Phase 2–5 implementations use file I/O and JSON parsing
- Schema version fields enable non-breaking format evolution
- No external database dependencies before Phase 6
- File-based approach is transparent and Git-friendly for development

## DEC-030 — Document Reference vs. Document Registry Responsibilities

**Status:** Accepted

**Decision:** The `documents` property in `project.config.json` and the `documents.json` registry serve distinct purposes:

1. **`config.documents`** (in `project.config.json`): Declaration of source documents associated with the project
   - Specifies which documents should be tracked
   - Contains: documentId, sourcePath, format
   - Represents the *intent* - "these documents belong to this project"
   - Edited by the user when adding/removing documents from the project

2. **`documents.json`** (in `documents/documents.json`): Authoritative registry of ingested document metadata
   - Contains actual ingested version data with content hashes, snapshots, timestamps
   - Represents the *state* - "these documents have been ingested with these versions"
   - Managed by the platform during document ingestion (Task 2.4)

**Relationship during document ingestion (Task 2.4):**

1. Read document entries from `config.documents`
2. For each document reference:
   - Read content from `sourcePath`
   - Compute SHA-256 content hash
   - Create immutable snapshot at `documents/sources/<hash>.<ext>`
   - Add/update `DocumentRecord` in `documents.json` registry
3. If content differs from the last ingested version, create a new `DocumentVersion`
4. Mark previous versions as `superseded`, new version as `active`

**documentId consistency:**

- The `documentId` must match between `config.documents` and `documents.json`
- `config.documents[i].documentId` corresponds to `documents[documentId]` in the registry
- This enables linking project configuration to ingested document state

**Reason:** Separating declaration (config) from state (registry) allows:
- Users to declare documents before ingestion
- Platform to track version history independently
- Clear distinction between project setup and runtime state
- Re-ingestion to detect changes via content hash comparison

**Consequences:**

- `config.documents` is not redundant with `documents.json` - they serve different purposes
- Document ingestion reads from config.documents and writes to documents.json
- Version history is preserved in the registry, not in the config
- The config remains a simple declaration that doesn't change with each ingestion

## DEC-031 — Project ID Lowercase Slug Convention

**Status:** Accepted

**Amends:** DEC-026 (Phase 1 project ID validation)

**Decision:** Enforce a strict lowercase slug convention for project IDs.

**Format specification:**

- Pattern: `^[a-z0-9]+(?:-[a-z0-9]+)*$`
- Maximum length: 64 characters
- Windows reserved device names are rejected (case-insensitive check): `con`, `prn`, `aux`, `nul`, `com1`–`com9`, `lpt1`–`lpt9`
- Trailing periods and trailing spaces are rejected before the pattern check

**Examples:**

- Valid: `saucedemo`, `my-project`, `test123`, `a1b2c3`
- Invalid: `MyProject` (uppercase), `my_project` (underscore), `alpha.` (trailing period), `alpha ` (trailing space), `con` (reserved name)

**Rationale:**

1. **Case collision prevention:** Windows NTFS is case-insensitive by default. `Alpha` and `alpha` would resolve to the same directory, causing silent collisions. Lowercase-only IDs eliminate this risk.

2. **Filesystem normalization:** Windows silently strips trailing periods and spaces from directory names. `alpha.` becomes `alpha`, causing collisions and confusion. Rejecting these at validation time prevents filesystem-level surprises.

3. **Portable convention:** Lowercase alphanumeric slugs with hyphens are widely used for npm packages, URL paths, and Git repositories. The convention is familiar and works safely across operating systems.

4. **Predictable identity:** Consistent casing improves predictability. Users do not need to remember whether they used `MyProject`, `myProject`, or `my-project`.

**Implementation:**

- One shared validation function: `validateProjectIdFormat()` in `src/projects/validation.ts`
- Both Phase 1 loader (`validateConfigInMemory`) and Phase 2 service (`validateProjectId`) use this shared function
- Reserved name check uses case-insensitive regex: `/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i`
- Valid IDs that merely begin with reserved prefixes are accepted (e.g., `console`, `content`)

**Breaking change from DEC-026:**

Previously accepted IDs that violate the new convention are now rejected:

- Uppercase letters (e.g., `SauceDemo` → use `saucedemo`)
- Underscores (e.g., `my_project` → use `my-project`)
- Dots (e.g., `project.name` → use `project-name`)

**Existing projects:**

All existing project IDs comply with the new convention:

- `saucedemo` ✓
- `fixture-passing`, `fixture-failing`, `fixture-hanging`, etc. ✓

**Consequences:**

- Platform tests updated to expect lowercase slug validation
- Existing project configurations continue to work unchanged
- New projects must use lowercase slugs
- Error messages guide users toward valid formats

## DEC-032 — QA CLI Validates Phase 1 and Phase 2 Configuration Before Execution

**Status:** Accepted (revised)

**Decision:** The `npm run qa` CLI execution path validates both Phase 1 and Phase 2 configuration structure before Playwright starts. Invalid configuration stops execution with a clear error before tests run.

**Context:** Task 2.12a determined that Phase 2 configuration validation should be performed during CLI execution because:

1. Users normally edit `project.config.json` directly and invoke `npm run qa`. This is the main path through which configuration is checked.
2. `PROJECT_SPEC.md` §7.1 prohibits raw secrets in ordinary configuration files.
3. Phase 2 requires role and credential configuration to be represented safely using environment-variable names.
4. DEC-024 defers actual authenticated execution, not structural validation of configuration.

**Validation layers:**

| Layer | What is validated | When checked |
|-------|-------------------|--------------|
| Configuration structure | Phase 1 fields (baseUrl, testDirectory, etc.) and Phase 2 fields (roles, documents, credential env-var names) | During `loadPhase2ProjectConfig()` before Playwright starts |
| Credential names | Environment-variable names follow uppercase convention, no raw secrets | During configuration loading |
| Credential availability | Whether referenced environment variables are actually set | Only when authenticated workflow explicitly needs credentials (deferred) |
| Authenticated execution | Login scripts, setup projects, storageState generation | Deferred under DEC-024 |

**Implementation:**

The CLI `run` command (`src/cli/run-command.ts`) uses `loadPhase2ProjectConfig()` which:
1. Validates Phase 1 fields via the Phase 1 loader
2. Validates Phase 2 fields: role profiles, credential environment-variable names, document references
3. Rejects raw secret values in credential fields
4. Validates storageStatePath containment within project workspace
5. Rejects project-role references to platform-level `AI_PROVIDER_*` variables

**What is NOT checked during ordinary CLI execution:**

- Whether credential environment variables are actually set (checked only when authenticated execution needs them)
- Whether referenced documents exist in the document registry
- Actual login or authentication workflows

**Phase 1 backward compatibility:**

Phase 1-only configurations remain valid. The Phase 2 loader accepts configurations without roles, documents, or description fields—these Phase 2 fields are optional.

**Playwright configuration:**

The `playwright.config.ts` remains on the Phase 1 loader (`loadPlaywrightConfig()` → `loadProjectConfig()`). The CLI performs Phase 2 validation before launching Playwright, so invalid configs never reach Playwright. This separation keeps the Playwright configuration simple and avoids duplicating validation.

**Consequences:**

- Invalid Phase 2 configuration is rejected before Playwright starts.
- Error messages never include raw secret values (redacted to `[REDACTED]`).
- Credential presence is not checked during ordinary execution.
- Phase 1-only configurations continue to work.
- Authenticated execution remains deferred under DEC-024.

## DEC-033 — Role ID Format Convention

**Status:** Accepted

**Amended in part by DEC-051** (actor IDs follow the role ID rules).

**Decision:** Role IDs use the pattern `^[a-z_][a-z0-9_-]*$` with a maximum length of 64 characters.

**Format specification:**

- Pattern: `^[a-z_][a-z0-9_-]*$`
- Maximum length: 64 characters
- Must start with a lowercase letter or underscore
- Remaining characters may be lowercase letters, digits, underscores, or hyphens
- Windows reserved device names are rejected (case-insensitive check): `con`, `prn`, `aux`, `nul`, `com1`–`com9`, `lpt1`–`lpt9`

**Valid examples:** `admin`, `standard_user`, `power-user`, `_internal`, `user123`

**Invalid examples:** `Admin` (uppercase), `123user` (starts with digit), `con` (reserved name), `user.admin` (contains dot)

**Uniqueness:** Role IDs must be unique within a project. Uniqueness is checked case-insensitively to prevent collisions on case-insensitive filesystems.

**Distinction from DEC-031 (project IDs):**

This convention differs from DEC-031's project ID pattern:

| Aspect | Project ID (DEC-031) | Role ID (DEC-033) |
|--------|---------------------|-------------------|
| Pattern | `^[a-z0-9]+(?:-[a-z0-9]+)*$` | `^[a-z_][a-z0-9_-]*$` |
| Underscores | Not allowed | Allowed |
| Start character | Lowercase letter or digit | Lowercase letter or underscore |
| Use case | Directory names, URL paths | Authentication-state filenames |

**Rationale:**

1. **Underscore support:** Existing role IDs like `standard_user` use underscores. Allowing underscores maintains backward compatibility with common naming conventions.

2. **Filesystem safety:** Role IDs are used as filenames for authentication-state files (`.auth/<role-id>.json`). The pattern ensures safe filenames on Windows and POSIX systems.

3. **Case sensitivity:** Lowercase-only IDs with case-insensitive uniqueness checks prevent collisions on Windows NTFS.

4. **Leading underscore:** Allows internal/system role IDs to be visually distinguished (e.g., `_system`, `_internal`).

**Implementation:**

- Validation function: `validateRoleIdFormat()` in `src/projects/phase2-loader.ts`
- Pattern constant: `ROLE_ID_PATTERN` in the same file
- Duplicate detection uses case-insensitive comparison

**Consequences:**

- Role IDs like `standard_user` are valid
- Role IDs are distinct from project IDs in allowed characters
- Authentication-state files are safe on all supported platforms

## DEC-034 — Multi-Provider AI API Support

**Status:** Accepted

**Decision:** The platform supports multiple AI provider APIs through direct provider adapters and a separate configurable OpenAI-compatible adapter. Multiple provider-specific API keys may coexist; no universal API key, universal API protocol, or mandatory gateway is assumed.

**Built-in direct API adapters:**

- **OpenAI:** Direct integration with OpenAI Responses API (native OpenAI adapter)
- **Anthropic Claude:** Direct integration with Anthropic Messages API
- **Google Gemini:** Direct integration with Google AI Gemini API

Model IDs (such as specific OpenAI, Anthropic, or Gemini model names) are configuration values selected per provider entry, not hardcoded in business logic or architecture.

**Configurable OpenAI-compatible adapter:**

A separate configurable adapter supports providers implementing the OpenAI-compatible Chat Completions API dialect. This adapter is distinct from the native OpenAI Responses adapter. Feature support (tool use, structured output, streaming) is verified per provider/model, not assumed from API compatibility.

**Credential architecture:**

- Multiple company-specific keys can coexist in the platform environment.
- Each configured provider ID maps to its own secret environment variable:
  - `OPENAI_API_KEY` for OpenAI
  - `ANTHROPIC_API_KEY` for Anthropic
  - `GEMINI_API_KEY` for Google Gemini
  - `AI_PROVIDER_<PROVIDER_ID>_API_KEY` for custom providers (must use reserved namespace)
- Custom provider key names outside the reserved `AI_PROVIDER_` namespace are not allowed.
- The reserved `AI_PROVIDER_` prefix enables project-role validation and Playwright child-process environment filtering to protect custom provider secrets.
- Credentials are platform secrets stored in `.env`, never in project-role configuration.
- Provider calls are disabled by default through `AI_ENABLED=false`.
- Enforcement of the default-disabled flag is implemented in Task 3.3, not yet in the current code.
- Paid API calls remain disabled until explicitly approved by the user.

**Provider extension:**

- Providers using another API protocol require a provider-specific adapter.
- Switching provider does not require changes to business/agent logic.
- No silent fallback between providers; explicit provider selection is required.

**Supersedes:** This decision extends DEC-028 by specifying the multi-provider architecture. DEC-028's core principles (hosted provider APIs, paid usage approval, platform-local for non-inference, provider-neutral interface) remain valid.

**Consequences:**

- Phase 3 implements the multi-provider adapter interface.
- `PROJECT_SPEC.md`, `ARCHITECTURE.md`, and `IMPLEMENTATION_PLAN.md` have been aligned with this decision.
- The generic `AI_PROVIDER_API_KEY` placeholder has been retired; provider-specific keys are used.
- Each provider adapter handles its own authentication, schema conversion, and error normalization.

## DEC-035 — Block Built-In Provider Key Names in Project-Role Credentials

**Status:** Accepted (not enforced at acceptance; implementation completed in Task 3.3)

**Amends:** DEC-032 (CLI validates Phase 2 config before execution)

**Decision:** In addition to the reserved `AI_PROVIDER_*` namespace established in DEC-032, the following built-in provider-specific key names shall be blocked as project-role credential environment variable references:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GEMINI_API_KEY`

**Reason:** These environment variables contain platform-level AI provider secrets. Allowing them as project-role credential references would:

1. Risk exposing provider API keys through project-level credential handling.
2. Create confusion between platform AI credentials and application test credentials.
3. Potentially log or transmit provider keys through test credential workflows.

**Specification:**

The Phase 2 loader (`loadPhase2ProjectConfig()`) shall reject configurations where any role's `credentials` values match these blocked names. The validation error message shall indicate the blocked name and explain that these are reserved for platform AI provider credentials. This check shall run alongside the existing `AI_PROVIDER_*` pattern check from DEC-032.

**Historical note:** This decision was accepted during Task 3.1 (hosted provider feasibility) before the enforcement code was written. DEC-032 established the `AI_PROVIDER_*` namespace reservation; DEC-035 adds the specific built-in provider key names as additional blocked references.

**Implementation status:** Implementation completed in Task 3.3. The Phase 2 loader (`src/projects/phase2-loader.ts`) now rejects built-in provider keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) in addition to `AI_PROVIDER_*` prefixed variables.

**Consequences:**

- Project configurations cannot reference `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY` as test credentials.
- Project test credentials must use a different naming pattern (e.g., `MYAPP_ADMIN_PASSWORD`).
- Platform provider keys remain isolated from project credential workflows.

## DEC-036 — Direct Official SDKs with Thin Adapters (ACCEPTED for OpenAI; PROVISIONAL for others)

**Status:** ACCEPTED for OpenAI (Task N3, 2026-11-25); PROVISIONAL for Anthropic and Google (deferred, DEC-039)

**OpenAI (Task N3):** `openai` 7.64.0 is installed (`package.json`: `^7.64.0`) and used by `src/model-providers/openai-adapter.ts` with the Responses API, `store: false` and `maxRetries: 0`. The API was checked against the installed SDK types.

**Decision:** Use direct official provider SDKs (`openai`, `@anthropic-ai/sdk`, `@google/genai`) behind provider-specific adapters, rather than a unified multi-provider SDK like Vercel AI SDK.

**Verified SDK versions (checked 2026-11-21 via npm):**

- `openai`: 7.62.0 (Responses API, requires Node ≥20 for latest features)
- `@anthropic-ai/sdk`: 1.12.0 (Messages API, TypeScript ≥5.0)
- `@google/genai`: 3.6.1 GA (replaces deprecated `@google/generative-ai`)

Actual installed versions will be verified and pinned when provider adapters are implemented (Tasks 3.4–3.6a).

**Why Vercel AI SDK was not selected:**

The Vercel AI SDK provides a unified abstraction across providers, which offers convenience but conflicts with platform requirements:

1. **Protocol separation (DEC-034):** The platform requires distinct API protocols (OpenAI Responses, Anthropic Messages, Gemini native). A unified SDK may mask these differences.

2. **Opaque continuation state:** Provider-specific thinking blocks, reasoning items, and thought signatures must be preserved exactly. Unified SDKs may normalize or discard this state.

3. **Full error visibility:** Direct SDKs expose provider-specific error codes, rate limit headers (Retry-After), and response metadata needed for accurate normalization.

4. **Feature access:** Provider-unique features (OpenAI web_search/file_search, Anthropic prompt caching, Gemini MCP support) are directly accessible without waiting for unified SDK updates.

**Responsibility clarification:**

Official SDKs provide:
- HTTP transport and connection management
- Authentication header injection
- Vendor-specific API types and serialization

Provider adapters (platform-owned) are responsible for:
- Translating between platform message contracts and provider-specific formats
- Multi-turn tool-call and tool-result message correlation
- Preserving opaque continuation state across turns
- Extracting and normalizing finish reasons, usage, errors
- Schema conversion (Task 3.2a)
- Disabling SDK automatic retries (see below)

**Retry policy ownership:**

IMPORTANT: The shared request lifecycle (Task 3.3a) is the sole owner of retry policy.

- SDK automatic retries must be disabled in provider adapters:
  - OpenAI: `maxRetries: 0`
  - Anthropic: `maxRetries: 0`
  - Google: Configure for single attempt (verify SDK documentation at implementation time)
- Provider adapters must NOT independently implement retry logic
- Adapters expose retry safety metadata (not prescriptive policy) in normalized errors
- Task 3.3a decides retries based on: provider response evidence, request acceptance ambiguity, Retry-After headers, usage budgets, and attempt limits

**Impact on Tasks 3.4–3.6a:**

Each adapter translates between platform contracts and provider API, with SDK retries disabled:

- **Task 3.4 (OpenAI adapter):** Translates to Responses API. Extracts encrypted reasoning items for continuation. Maps function_call/function_call_output correlation. Disables `maxRetries`.

- **Task 3.5 (Anthropic adapter):** Translates to Messages API. Handles tool_use/tool_result blocks. Extracts thinking/redacted-thinking for continuation. Disables `maxRetries`.

- **Task 3.5a (OpenAI-compatible adapter):** Translates to Chat Completions protocol. Maps tool_calls/tool message correlation. Configured per endpoint. Disables retries.

- **Task 3.6/3.6a (Gemini adapter):** Translates to Gemini API (Generate Content or Interactions API, to be evaluated in Task 3.6). Handles function declarations and thought signatures. Disables automatic retries.

**Gemini API selection:**

The choice between Gemini Generate Content API and Interactions API is deferred to Task 3.6, where current official documentation and capabilities will be evaluated.

**PROVISIONAL status:**

This decision remains PROVISIONAL because Task 3.0b has not yet demonstrated:
- The hosted model itself requesting page snapshots via MCP
- Generating a test candidate from observed page content

If Task 3.0b fails or reveals SDK limitations, this decision may be revisited. The contracts defined in Task 3.2 are designed to accommodate either SDK strategy.

**Consequences:**

- Each provider adapter directly depends on its official SDK
- No single unified SDK dependency
- Platform contracts (Task 3.2) remain SDK-agnostic
- Adapters own message/tool translation, NOT retry policy
- SDK version selection may be adjusted when Tasks 3.4–3.6a are implemented

## DEC-037 — Zod 4 for AI Structured-Output Schemas

**Status:** Accepted

**Decision:** Use Zod 4 as the single source of truth for AI structured-output schemas. Both provider JSON Schema generation and local runtime validation derive from the same Zod schema definition.

**Package and Version:** `zod@^4.6.7` (installed as a runtime dependency)

**Exact Resolved Version:** `4.6.7` (verified from `package-lock.json` on 2026-11-22)

**Compatibility Verification:**

| Requirement | Evidence |
|-------------|----------|
| Node.js 22.11.0 | Zod 4 requires Node ≥18 (verified in environment) |
| TypeScript 7.0.2 | Zod 4 provides TypeScript types; tested compatible |
| ESM/NodeNext | Zod 4 exports ESM (`type: 'module'`, proper `import/require` exports) |
| ES2022 build target | Compatible; Zod 4 uses modern JS features |

**Input-Side JSON Schema Generation:**

JSON Schema is generated using `z.toJSONSchema(schema, { io: "input" })`. This produces the schema that describes what the model is allowed to produce (the input to Zod parsing), not the post-transform output. This distinction matters for:

- **Optional fields:** The model may omit them; the generated schema reflects this.
- **Defaulted fields:** The model may omit them; local parsing applies the defaults.
- **Transforms:** Cannot be represented in JSON Schema; conversion returns an unsupported result rather than silently losing semantics.

The `unrepresentable: "throw"` option ensures that schemas containing types that cannot be expressed in JSON Schema (such as `z.date()` or transforms) result in a typed unsupported conversion result, rather than silently weakening constraints.

**Scope:**

- **In scope:** AI structured-output schemas for model responses (Task 3.2a and future adapter tasks)
- **Out of scope:** Phase 1 project configuration validation (unchanged per DEC-026)
- **Out of scope:** Phase 2 requirement/document schemas (not migrated as part of this task)

**Rationale:**

1. **Single source of truth:** Zod 4's native `z.toJSONSchema()` function generates JSON Schema directly from the same schema used for runtime parsing. This eliminates the risk of drift between independently maintained schema definitions.

2. **Distinct validation results:** Zod's `safeParse()` returns structured errors with path information, enabling distinct classification of invalid JSON, schema-invalid data, refusal, and incomplete output.

3. **Provider-neutral:** The canonical schema is a Zod schema; JSON Schema conversion happens per-provider with optional filtering for unsupported keywords.

4. **Future extensibility:** Zod supports complex schema compositions (unions, discriminated unions, recursive schemas) that may be needed for tool definitions.

**DEC-026 Relationship:**

DEC-026 established custom validation for Phase 1 project configuration. That decision remains unchanged. This new Zod dependency is strictly for AI structured-output schemas, not for migrating existing Phase 1/Phase 2 validation logic.

**Implementation:**

- `src/model-providers/schema.ts`: Canonical schema abstraction using Zod
- `CanonicalSchema<T>`: Generic interface wrapping a Zod schema with JSON Schema generation
- `StructuredOutputValidator`: Validates responses with distinct error categories
- Schema conversion interface for provider-specific JSON Schema adaptation

**Structured Output vs. Tool Parameter Schemas:**

The canonical-schema-only requirement applies specifically to structured output schemas (`StructuredOutputMode.schema`). These schemas define the shape of AI model responses and require local runtime validation.

Tool parameter schemas (`ToolDefinition.parameters`) have a different requirement:

- **Platform-defined tools:** Use `CanonicalSchema` to get local validation of tool arguments.
- **External tools (MCP, OpenAPI):** Use `ExternalToolSchema`, which wraps externally supplied JSON Schema with explicit provenance metadata.

This distinction exists because:

1. External tool servers (e.g., Playwright MCP) supply their parameter schemas as JSON Schema at runtime. Requiring manual Zod schema creation for every external tool is impractical.

2. Tool-call arguments returned by the model are untrusted JSON. Their validation belongs to the tool owner/orchestrator before execution, not to the structured-output validator.

3. Structured output validation ensures the AI response matches what the platform code expects. Tool argument validation ensures the tool receives valid inputs—these are different trust boundaries.

The `ExternalToolSchema` type explicitly identifies externally sourced schemas:

```typescript
interface ExternalToolSchema {
  readonly kind: 'external_json_schema';
  readonly source: string;  // e.g., 'mcp:playwright'
  readonly jsonSchema: Readonly<Record<string, unknown>>;
}
```

Plain JSON Schema objects without this wrapper are rejected. This prevents implicit acceptance of arbitrary objects while enabling MCP integration.

**Consequences:**

- Zod is a runtime dependency (2kb gzipped core)
- AI structured-output schemas are defined once in Zod, not duplicated
- Provider adapters receive JSON Schema from the canonical schema, not raw Zod schemas
- Tool parameters accept both canonical and external schemas via discriminated union
- External tool argument validation is deferred to the tool owner/orchestrator (Phase 4)
- Phase 1 and Phase 2 validators remain unchanged

## DEC-038 — Request Lifecycle, Budget Controls, and Usage Ledger

**Status:** Accepted

**Superseded in part by DEC-044:** the usage ledger's persistence, locking and per-attempt reservations, frozen by DEC-039 §4, may now be deleted. This design stays the reference.

**Decision:** Implement a shared request lifecycle service that enforces budget controls, bounded retry, and safe diagnostics before any external provider request.

### Budget Configuration and Default-Deny Behaviour

**Location:** Budget configuration is loaded from `config/ai-budget.json` (platform-level, tracked in Git but not containing secrets).

**Default-deny:** If no valid budget configuration exists, all external provider requests are denied. The platform does not invent permissive fallback limits.

**Required fields:**

```typescript
interface BudgetConfig {
  maxTotalRequests: number;           // Per-window request count limit
  maxInputTokensPerRequest: number;   // Hard per-request input ceiling
  maxOutputTokensPerRequest: number;  // Hard per-request output ceiling
  maxCumulativeInputTokens: number;   // Window-wide input ceiling
  maxCumulativeOutputTokens: number;  // Window-wide output ceiling
  window: BudgetWindow;               // Rolling or fixed window
  costEstimate?: CostEstimateConfig;  // Optional dated pricing
}
```

### Budget Window and Reset

**Window types:** `rolling` (N hours from first request) or `fixed` (calendar-aligned).

**Reset policy:** Budget resets require explicit user action. The ledger records reset history with:
- Timestamp
- Reason (`user_requested`, `window_expired`, `budget_config_changed`)
- Previous state before reset
- Initiator

**No silent reset:** Process startup, budget load failure, or other errors do not automatically reset the ledger.

### Usage Ledger Persistence

**Path:** `.qa-platform/usage-ledger.json` (per-project, Git-ignored via `.gitignore`).

**Format:** JSON with schema version for forward compatibility.

**Atomic writes:** Uses temp-file-and-rename pattern for Windows compatibility. Never leaves a partial write visible.

**Concurrency protection:** Version-based optimistic concurrency control. Concurrent writes from separate processes receive `VERSION_CONFLICT` errors; callers must reload and retry.

**Exclusive lock-file mechanism:** Cross-process locking uses `fs.open()` with the `'wx'` (write exclusive) flag for atomic lock file creation. Lock files are stored at `<ledger-path>.lock` and contain JSON with PID, timestamp, and hostname.

**Stale-lock detection:** A lock is considered stale if older than 5 minutes (configurable). Stale locks may be forcibly removed. The check compares both the file modification time and the timestamp inside the lock content. A legitimate live lock (held by a process actively performing a read-modify-write operation) must NOT be reclaimed merely because it exceeds the threshold—the threshold exists for crashed processes, not slow operations. The lock protects only the ledger read-modify-write operation, NOT the duration of external provider requests.

**Data stored:** Request metadata only (platform request ID, provider ID, model ID, timestamps, token counts, error codes). No prompts, outputs, API keys, tool arguments, or continuation payloads.

### Retry Policy

**Single retry owner:** The lifecycle service owns retry decisions. Provider adapters must NOT implement independent retries or timeout enforcement.

**Permitted classifications:**

| `RetrySafety` | Retry Allowed | Rationale |
|---------------|---------------|-----------|
| `retryable_safe` | Yes | Request definitely did not complete |
| `retryable_with_delay` | Yes (after delay) | Rate limited; respect Retry-After |
| `retryable_ambiguous` | **NO** | Request may have been accepted |
| `unknown` | **NO** | Cannot determine safety |
| `not_retryable` | **NO** | Credentials invalid, content filtered, etc. |

**Maximum attempts:** Configurable, default 3.

**Retry-After cap:** Respects `Retry-After` headers up to a configured maximum (default 60 seconds). Longer delays are capped.

**Budget per attempt:** Every actual external attempt counts against the request budget and is recorded in the ledger.

**Per-attempt reservations:** Each outgoing retry attempt obtains its own budget reservation BEFORE making the external call. If the reservation would exceed any budget ceiling, the retry is refused and the request fails with the last error. This ensures budget protection even under retry scenarios.

**Timeout is not cancellation:** A timeout error is classified as `retryable_ambiguous`, NOT as caller cancellation. The request may have been accepted by the provider. Timeouts are NEVER automatically retried.

**No cross-provider fallback:** If a request fails for one provider, it is not automatically retried against a different provider. Cross-provider fallback requires explicit orchestrator logic.

### Cost Estimation

**Cost is an estimate, not a hard spend cap.** The platform provides cost estimates for informational purposes only.

**Requirements:**
- Pricing requires a trusted source and effective date.
- If pricing is unavailable or outdated, cost is `unknown`, not zero.
- Estimates are clearly marked as estimates in all outputs.

**Example:**

```typescript
interface CostEstimateConfig {
  inputPricePerKToken: number;
  outputPricePerKToken: number;
  pricingSource: string;    // e.g., "OpenAI pricing page"
  pricingDate: string;      // ISO 8601 date
  modelId: string;          // Model this pricing applies to
  maxEstimatedCostUsd?: number;  // Optional soft limit
}
```

### Unknown or Stale Pricing with Monetary Limits

**Invariant:** If a monetary limit (`maxEstimatedCostUsd`) is configured and model pricing is unknown or stale, the request is DENIED before the adapter is called. No configuration value may bypass this rule.

**Pricing staleness:** Pricing is considered stale if the `pricingDate` is more than 90 days old. Stale pricing is treated the same as unknown pricing when a monetary limit exists.

**Without monetary limits:** If no `maxEstimatedCostUsd` is configured:
- Cost may remain `unknown`
- Request and token ceilings must still be enforced independently
- The request may proceed without cost enforcement

This policy is NOT configurable. The `UnknownPricingPolicy` type does not apply when monetary limits are present.

### Budget Loading and Error Codes

**Single location:** Budget configuration is loaded ONLY from `config/ai-budget.json`. There is no fallback to `.qa-platform/budget.json` or any other location. The `.qa-platform/` directory is reserved for runtime data (usage ledger), not configuration.

**Error codes:**
- `BUDGET_NOT_CONFIGURED`: No budget configuration file exists. All requests denied.
- `BUDGET_INVALID`: Budget file exists but contains invalid JSON or fails validation. All requests denied.
- `BUDGET_FILE_NOT_FOUND`: Configuration file path does not exist.
- `BUDGET_FILE_READ_ERROR`: I/O error reading the configuration file.
- `BUDGET_FILE_MALFORMED_JSON`: File content is not valid JSON.
- `BUDGET_VALIDATION_ERROR`: JSON is valid but values fail validation rules.

The adapter is NEVER called for any of these failures. Validation failures surface immediately and explicitly.

### Pre-Request Gate Order

Before invoking any adapter, the lifecycle checks gates in this order:

1. `AI_ENABLED` — Provider inference enabled via `.env`
2. `PROVIDER_CONFIG` — Provider and model configuration valid
3. `API_KEY` — Matching API key present and not a placeholder
4. `CAPABILITIES` — Required provider/model capabilities supported
5. `BUDGET` — Budget available and reservation recorded

If any gate fails, the adapter is never called.

### Safe Diagnostics

Diagnostic output (`LifecycleDiagnostics`) contains only:
- Platform request ID
- Provider/model identifiers
- Timing and duration
- Error codes and retry safety
- Budget check status

Diagnostics never contain:
- API keys or authorization data
- Prompt content or model output
- Tool arguments
- Continuation payloads

**Consequences:**

- No external request without explicit budget approval
- Usage is tracked and bounded at multiple dimensions
- Failed requests due to ambiguous errors preserve at-most-once semantics
- Cost visibility exists but users must understand estimates are not guarantees
- Concurrent CLI usage detects version conflicts rather than corrupting the ledger
- Provider adapters (Tasks 3.4–3.6a) implement only translation, not lifecycle policy

## DEC-039 — MVP-First Scope Reset

**Status:** Accepted

**Superseded in part by DEC-044:** §4: the frozen ledger code may now be deleted instead of being kept.

**Date:** 2026-11-24

**Context:** By the end of Task 3.3a the provider infrastructure (`src/model-providers`, `src/provider-secrets`) had grown to about 10,000 source lines, about 40% of the platform, while no provider adapter, MCP integration or AI workflow existed. An audit of the repository found that the command-line tool reaches only about 29% of the source code, that the usage ledger built in Task 3.3a is not called by the request lifecycle, and that Task 3.3a needed six correction rounds. The product goal is a QA tool whose approved tests can run in a CI/CD pipeline. That goal was being delayed by infrastructure for future scenarios.

**Decision:** Deliver the smallest working product first and add infrastructure only when a working feature needs it.

1. **Two operating modes.** AI-assisted test authoring runs on demand and may be slow. CI execution runs only approved Playwright tests, with no AI calls, MCP exploration or usage ledger. This makes the intent of DEC-004 and DEC-008 explicit.
2. **Approved-test CI is brought forward.** A CI pipeline that builds the platform and runs approved project tests is delivered now, before the provider adapters. It is no longer deferred to Phase 8. Phase 8 keeps the local UI and release triggers.
3. **One provider first.** Phase 3 implements only the OpenAI adapter (Responses API) and a CLI AI check with one live smoke test. DEC-034 remains the target architecture. The Anthropic, Gemini and OpenAI-compatible adapters (old Tasks 3.5, 3.6 and 3.6a) are deferred until AI-generated tests have proved useful with one provider.
4. **Budget controls for the MVP.** Per-run limits from `config/ai-budget.json` (requests, input size, output tokens), enforced by the existing lifecycle gate, plus the provider's own account spend limit, are sufficient for a single user. The persistent cross-run ledger, cross-process locking and per-attempt reservation accounting from DEC-038 are frozen: the code stays, but it is not wired in or extended. Only one AI session per workspace is supported. DEC-038 is revisited only if CI or concurrent AI sessions are introduced.
5. **Task 3.0b is superseded.** Instead of rerunning the disposable spike, the first live smoke test goes through the platform's own CLI path. The first model-driven MCP exploration happens in Phase 4 inside the platform. Accepted risk: if the model still does not request page observations, this is found in Phase 4 instead of beforehand.
6. **Scope discipline.** New code must have a production caller within the same task or the next listed task. A task has at most about six acceptance criteria. Each task allows at most one correction round, and correction rounds add no new requirements. Rules are recorded in `AGENTS.md` and `docs/REVIEW_RULES.md`.

**Supersedes in part:** DEC-034 (implementation order only; the architecture is unchanged), DEC-038 (ledger, locking and cross-run budgets are frozen, not removed), and the Task 3.0b gate in the Phase 3 breakdown.

**Consequences:**

- Remaining Phase 3 work and its order are defined in `docs/PHASE_3_PLAN.md`. The original long breakdowns are archived in `docs/archive/` as historical records and are no longer instructions.
- Code already written for deferred features is kept but frozen. It is removed only by a later explicit decision.
- Phase 3 exits when the OpenAI adapter passes mock tests and one approved live smoke test runs through the platform CLI.

## DEC-040 — Playwright MCP Integration (Phase 4)

**Status:** Accepted

**Superseded in part by DEC-046** (item 10: CI now runs the integration tests, with the real Playwright MCP server, against local sites only).

**Amended in part by DEC-049** (§3: `--allowed-origins` is the exploration browser's request boundary; §4: element targets; §5: what the model never receives).

**Amended in part by DEC-051** (§8: the optional `journey` field and new stop reasons of the observation record) (P14).

**Date:** 2026-11-26

**Context:** Phase 4 lets the configured AI model explore an approved website read-only through Playwright MCP. The design choices below are fixed for the whole phase (`docs/PHASE_4_PLAN.md` §3) so that P1–P4 and Phases 5–7 stay compatible. Package versions and APIs were verified in the installed packages (type definitions, `--help` output and source), not from memory.

**Decision:**

1. **Packages (verified 2026-11-26, pinned exactly in `package.json` and the lockfile):**
   - `@playwright/mcp` **0.0.86** (npm `latest`). It depends on `playwright`/`playwright-core` **1.66.0-alpha-2026-11-18**, which needs Chromium build **v1255**; the runner's `@playwright/test` 1.64.1 uses v1248. The README documents the separate install (`node node_modules/@playwright/mcp/cli.js install-browser --no-remove chromium`). `@playwright/test` is not upgraded.
   - `@modelcontextprotocol/client` **2.4.0** (MCP TypeScript SDK v2). **Reason:** its npm `latest` tag is a stable, non-prerelease 2.x (2.4.0), which is the condition in §3.1; v1 (`@modelcontextprotocol/sdk` 1.32.2) is therefore not used. The client uses the SDK's default version negotiation mode (`legacy`, plain `initialize` handshake), which starts no probe process.
   - Never `npx …@latest` at runtime.
2. **Process model.** The server is started as `process.execPath` plus the package's `cli.js` (resolved from the installed package), an argument array, no shell (DEC-019), detached into its own process group on Linux/macOS only (as the runner does). The environment comes from `createFilteredChildEnv()`, so provider API keys never reach the server or browser. The platform uses its own small stdio transport (`src/mcp/stdio-transport.ts`) that implements the SDK's `Transport` interface with the SDK's `ReadBuffer` and `serializeMessage`. The SDK's `StdioClientTransport` is not used because it hides the child process, creates no process group on Linux and signals only the direct child. Close ends the server's stdin (Playwright MCP then closes its browser and exits); if the server has not exited within 5 seconds, `terminateProcessTree()` stops the whole tree. A failed start (spawn error, early exit, or no handshake within the startup timeout, default 30 seconds) stops the process and raises an error with the exit code and the server's stderr.
3. **Browser settings (verified CLI flags):** `--headless`, `--isolated` (in-memory profile), `--browser chromium` (maps to Playwright's bundled Chromium, `chrome-for-testing`; the server's default would be the Chrome channel), `--image-responses omit`, `--allowed-origins` built from the project's `allowedDomains` (`https://<host>`; for `localhost` also `http://localhost:*`, as in DEC-015) and `--output-dir` set to the exploration's own folder, which is also the server's working directory and therefore its file-access root. The server documents that `--allowed-origins` is not a security boundary and does not affect redirects; it is extra protection only.
4. **Tool allowlist (read-only):** only `browser_navigate`, `browser_snapshot`, `browser_navigate_back` and `browser_wait_for` (exact names from the installed server's `tools/list`) are offered to the model. All other tools are not offered and are refused if requested. Interaction tools and logged-in exploration are deferred to Phase 5 (interaction policy, DEC-024 role credentials).
5. **Domain guard in platform code:** before navigate, the URL must parse, use HTTPS (HTTP only for `localhost`, DEC-015) and have a hostname in `allowedDomains`. After every tool call the page URL is checked again; off-domain stops exploration with `domain_violation`, and the off-domain content is not sent to the model.
6. **Tool definitions** are passed to the model as `ExternalToolSchema` (DEC-037, `strict: false`, schema unchanged); tool results become `ToolResultMessage` text, with MCP errors written as `Tool error: …`.
7. **AI requests** go through `executeRequest()` and the OpenAI adapter, with `config/ai-budget.json` limits and per-run in-memory counting (DEC-039), no ledger. The `ai-check` per-run counter becomes one shared helper in P3.
8. **Observation storage:** `<project-workspace>/observations/<exploration-id>/` with versioned `observations.json` and `evidence/`, git-ignored. It records project, `releaseId` (null until Phase 7), provider and model, limits and usage, stop reason, visited pages and the model summary; model statements are separate from tool evidence and cite evidence IDs.
9. **MCP element references** (for example `ref=e12`) may appear only in raw evidence files, never in the summary or any field meant to become a locator.
10. **CI stays AI-free:** no MCP or AI step in CI. Unit tests use no real MCP server; real-server tests are integration tests (`npm run test:integration`) and run locally.

**Consequences:**

- The platform's MCP server is independent of any IDE MCP configuration.
- Two Chromium builds are installed side by side until `@playwright/test` and `@playwright/mcp` use the same Playwright version.
- `@playwright/mcp` is pre-1.0 and pinned exactly; upgrading it is a deliberate change that re-checks tool names and CLI flags.

## DEC-041 — Requirement-Traced Planning and Template-Based Candidate Generation (Phase 5)

**Status:** Accepted

**Amended in part by DEC-049** (§6–7: element targets, and credentials only on sign-in pages).

**Amended in part by DEC-051** (§1: screen text and journey text count as requirement text for quotes and values, and in journey scenarios `plan` supplies, moves, splits or drops quotes and edits steps; §2: the action and check set; §3: row targets; §4: optional screen section versions in scenarios; §7: actor placeholders and non-secret values) (P11, P15, P16 fix 2, P16 fix 3, P16 fix 5).

**Amended in part by DEC-052** (§1: traces are derived by the platform, quotes are hints, credit is added and placeholders are bounded; §3: literal text checks match at word boundaries; §7: document text is scrubbed of secret values before every AI request that carries it).

**Date:** 2026-11-26

**Context:** Phase 5 turns requirements and Phase 4 observations into candidate test scenarios and files. The main risks are invented expected behaviour, unstable locators, leaked credentials and unreviewable model-written code. These decisions are fixed for the phase (`docs/PHASE_5_PLAN.md` §3) so that Tasks Q1–Q6 and Phases 6–7 stay compatible.

**Decision:**

1. **Requirements are the only source of expected behaviour.** Every expected result in a scenario quotes requirement text (expected result or negative case), checked deterministically by substring after normalising whitespace. Observations only supply pages, roles and accessible names. Unresolved requirements are excluded from planning, with the reason shown.
2. **The AI plans; the platform writes code.** The planner returns structured scenarios (Zod, DEC-037) with a fixed action set (`goto`, `fill`, `click`, `select`, `press`, `expect` for visible, text and URL). The generator renders Playwright code from deterministic templates. No model-written code is saved.
3. **Stable locators only:** `getByRole`, `getByLabel`, `getByPlaceholder` and `getByText`, built from supported observation claims. CSS or XPath selectors, `nth()` and MCP references are rejected.
4. **Scenario IDs** (`SCN-0001`, …) are allocated by the platform, unique within a project and never reused. Each scenario records the content versions of its requirements.
5. **Storage (extends DEC-029):** scenario sets go in `<workspace>/specs/candidates/<plan-id>.json` with lifecycle status (`draft`, `generated`; Phase 6 adds the rest). Candidate tests go in `<workspace>/tests/candidates/<scenario-id>.spec.ts` with a header naming the scenario, requirement, plan and exploration IDs. Candidates are written only after validation, because `npm run typecheck` type-checks `project-data/**/*.ts`. `tests/approved/` is never written in Phase 5.
6. **Interactive exploration is explicit:** optional project config `exploration.mode` is `"read-only"` (default) or `"interactive"`. Interactive adds click, type, select-option and press-key to the gateway allowlist. Everything else stays blocked, and the DEC-040 domain guard applies unchanged.
7. **Credentials never reach the model** (Phase 5 part of DEC-024). The model types placeholders (`{{credential:<roleId>.<key>}}`). The gateway substitutes values from the role's variables, read from the root `.env` through the existing parser, never into `process.env`, and scrubs those values from every tool result, evidence file and log. Generated tests read `process.env.<VARIABLE>`. Passing role credentials to the runner and `storageState` are Phase 6.
8. **Evidence must contain the claim:** an observation claim is supported only if its accessible name occurs in the text of a cited evidence file.
9. **The second demonstration application is Task 2.11's local demo app, V1** (`demo-apps/release-demo/`, no framework, served on `localhost`). V2 follows in Phase 7.

**Consequences:**

- Candidate tests are reproducible from their scenario files and are reviewable as plain Playwright code.
- Some scenarios will be skipped (`needs-observation`) or rejected (quote check) instead of being guessed. That is intended.
- CI stays AI-free. It type-checks candidates but runs only approved tests.

## DEC-042 — Candidate Validation, Human Approval and Credentialed Runs (Phase 6)

**Status:** Accepted

**Corrected in part by DEC-044:** §3.2: the HTML report of every run, not only the traces of failed tests, contains typed credential values, so CI uploads only `results.json` and logs, and HTML reports and traces stay local (audit A finding 4).

**Amended in part by DEC-051** (§2 and §9: role credentials become actor credentials, in runs and in CI).

**Date:** 2026-11-27

**Context:** Phase 5 produced type-checked, requirement-traced candidate tests for SauceDemo and the Release Demo, but none have been run, and nothing may enter `tests/approved/`. Phase 6 must run them, judge their stability, let a person approve the good ones, and have CI run the approved tests, without adding infrastructure that no current test needs (DEC-039). These decisions are fixed for the phase (`docs/PHASE_6_PLAN.md` §3).

**Decision:**

1. **Two test folders, one runner.** Approved tests run with `run`; candidates run only through `validate`. Both use the existing runner and the single platform Playwright config, which selects the folder through one validated environment variable (default: approved).
2. **Role credentials reach Playwright** (completes the runner part of DEC-024). For every credential variable named by the project's roles, the runner passes the value from the parsed root `.env`, otherwise the inherited environment value (how CI supplies GitHub secrets). `.env` wins when both exist. Only role variables are added, and AI provider keys are still stripped. The platform never prints or writes a value. Playwright traces of failed tests can contain typed values. They stay in git-ignored `artifacts/` locally. CI uploads them only because both current apps use public demo credentials. Before a project with non-public credentials runs in CI, CI must stop uploading traces and HTML reports.
3. **`storageState` is deferred.** Generated tests log in through the login form, so no current test needs a saved session. It is added when a site needs it (for example MFA or SSO with a manually exported session, `AUTHENTICATION_AND_CREDENTIALS.md` §7.3) or when login time matters.
4. **Stability check:** three separate executions, retries 0, one worker. Verdicts:
   - all three passed → `validated`;
   - all three failed → `needs-revision` (failing);
   - mixed → `needs-revision` (unstable);
   - no trustworthy result (timeout, infrastructure error, incomplete report, missing result, missing credential) → `blocked`, with the reason.
   Three passes are evidence, not a guarantee.
5. **Candidates are never edited by hand.** A candidate must be byte-identical to what the generator renders from its plan; otherwise it is `blocked` ("regenerate it"). Bad candidates are fixed upstream (requirement, exploration or plan) and re-planned under new scenario IDs.
6. **Lifecycle in the plan file** (extends DEC-041 §5; ARCHITECTURE §7): scenario `status` is `draft`, `validated` (awaiting approval), `needs-revision`, `blocked`, `approved` or `rejected`. Validation and approval details are stored on the scenario. Existing plan files stay valid.
7. **Approval is explicit and human.** `approve --reviewer <name>` promotes only a validated, unchanged candidate whose requirements are still active at the planned content version. It copies it into the approved folder with an approval header line. `approve` is the only platform code that writes to `tests/approved/`. `reject` records a reason. Both are final for that scenario ID.
8. **No AI in Phase 6.** Failures are described by observed facts only (run and test status, error message, reports, traces). AI failure hypotheses (`IMPLEMENTATION_PLAN.md` §10 item 9) are deferred until real use shows the need.
9. **CI runs approved AI-planned tests** with role credentials from GitHub Actions secrets. It stays AI-free and never runs candidates. A missing secret makes dependent tests fail, never pass.

**Consequences:**

- After Phase 6, CI runs approved tests that were planned by AI, generated by templates, validated three times and approved by a person.
- Every approved test traces through its plan file to requirement IDs and content versions, validation runs and a reviewer, which is what Phase 7 needs.
- Sites that need MFA, SSO or saved sessions are not supported yet (§3).

## DEC-043 — Release Records, Deterministic Comparison and Regression Reports (Phase 7)

**Status:** Accepted

**Amended in part by DEC-051** (§1: optional screen section and journey versions in release records; §3: tests flagged by changed screen sections; §6: how the report classes such tests) (P11).

**Amended in part by DEC-052** (§5 and §6: release records keep every failed step, and the report compares check by check).

**Date:** 2026-11-28

**Context:** Phase 6 produced approved, requirement-traced tests running in CI. Phase 7 must keep the valid ones across releases, flag those affected by requirement changes for review, and detect regressions against a previous release, without a database or AI where they aren't needed (DEC-039). These decisions are fixed for the phase (`docs/PHASE_7_PLAN.md` §3).

**Decision:**

1. **Releases are committed JSON files** at `<workspace>/releases/<release-id>.json` (no database). A release is created once and never overwritten. Its previous release is the most recently created existing one. It stores the target, document version hashes and a snapshot of every requirement (ID, status, unresolved flag, content version, source document hash).
2. **Deterministic comparison by author-assigned ID, with no AI in Phase 7.** The classifications are:
   - `new`;
   - `changed` (the content version went up);
   - `unchanged`;
   - `retired`;
   - `unresolved`;
   - `missing` (active, but absent from the current version of its source document).
   AI suggestions for semantic changes (`IMPLEMENTATION_PLAN.md` §11 item 4) are deferred until unstructured documents need them.
3. **Only affected tests are flagged.** Approved scenarios linked to a changed, retired, missing or unresolved requirement are pending review; all others stay active with no action. New or changed requirements without a current approved test are listed as needing tests, which come from the existing pipeline.
4. **Human, recorded review.** `release review` records reviewer, date and reason: requirement changes are confirmed, and affected tests are kept or retired. Retiring moves the approved file to `tests/retired/` (never deleted; Git keeps the history) and sets the scenario status to `retired`. Keeping a test is how a reviewer corrects the consequence of a classification (for example, an editorial change). Only `approve` and `release review` change `tests/approved/`.
5. **The active suite is `tests/approved/`.** `run --release <id>` tags a run and appends a per-test summary to the release record, because Playwright artifacts stay git-ignored. `run` without `--release` is unchanged.
6. **Release report:** the latest run of a release is compared with the latest run of the previous release, matching tests by file. Each test is still passing, newly failing, still failing, fixed, new or retired. A newly failing test is a **regression** when all its linked requirements are unchanged, and is **affected by a requirement change** otherwise. A run that is not clean is reported as blocked, never as passing. The report is committed as Markdown, and it exits 0 only with no regression, no pending review and a passing latest run.
7. **One base URL per project.** The person starts the version under test, and the release ID labels the run.
8. **The demo app's V2 contains one documented, planted regression** to demonstrate detection. It is fixed at the end of the phase.
9. **CI follows the current release.** After Phase 7, the Release Demo CI job runs the active suite against V2. CI stays AI-free.

**Consequences:**

- A new release keeps unaffected approved tests without re-approval, and every retirement or kept test has a recorded reason.
- Regressions are separated from expected failures caused by requirement changes.
- Comparison is limited to a release and its previous release; trends and UI come later. Requirements rewritten under new IDs appear as retired plus new, and the review step catches that.

## DEC-044 — Pre-Phase 8 Stabilisation Decisions (Phase 7.5)

**Status:** Accepted

**Superseded in part by DEC-045** (demo cancelled; Part B merged into Phase 8).

**Date:** 2026-11-29

**Context:** Four audits (`docs/audit/`) found security and correctness defects, about 4,000 lines of unreachable code and narrow website support. A startup demo is due in about two weeks. These decisions were agreed for Phase 7.5 (`docs/PHASE_7_5_PLAN.md` §2).

**Decision:**

1. **Two parts.** A demo-ready Part A, then a Part B before Phase 8 (`docs/PHASE_7_5_PLAN.md`).
2. **JSON files remain the storage,** superseding DEC-029's SQLite step. SQLite is added only for a named need.
3. **The frozen usage ledger may be deleted** (audit C, group D1: DEC-038 persistence, locking and reservations; DEC-039 §4). Its design stays the reference.
4. **Multi-provider support (DEC-034) stays the product requirement.** Part B makes provider choice config-driven (no hard-coded OpenAI adapter, no global adapter registry), and an Anthropic adapter follows right after Phase 7.5. The multi-provider helpers (audit C, group D3) are kept until then; whatever that adapter doesn't use is then deleted.
5. **Example projects stay** in `project-data/` (SauceDemo, Release Demo, The Internet) and `demo-apps/`, labelled as examples, not platform code.
6. **No migrations yet.** Until real users exist, a stored-format change may require re-import or re-planning instead of a migration.
7. **Website support.** Audit D recommendations 1 (partial text matching) and 3 (negative cases without sign-in) are in Part A. The cross-domain and iframe policy is a separate track after Phase 7.5, designed together with audit A finding 5.
8. **Private credentials.** The demo runs locally, never in CI. Part A includes audit A findings 1, 2, 4 and 9.
9. **Client project data is never committed** to this public repository.

**Supersedes in part:** DEC-029 (the SQLite step), DEC-038 (the usage ledger's persistence, locking and per-attempt reservations: the code may now be deleted, not only frozen) and DEC-039 §4 (frozen code). DEC-034 (multi-provider) is not superseded; it stays the target.

**Consequences:**

- Part B is planned in its own document once Part A is done (`docs/PHASE_7_5_PLAN.md` §6).
- `ARCHITECTURE.md` and `PROJECT_SPEC.md` are reconciled with these decisions in Part B, not in Part A.
- The startup's project folder is kept out of Git locally and is never added to CI.

## DEC-045 — Phase 7.5 Closed; Part B Merged into Phase 8; UI Last

**Status:** Accepted

**Amended in part by DEC-051** (item 3: the phase order).

**Amended in part by DEC-052** (item 3: the phase order; item 4: multi-provider support stays the requirement, but the Anthropic adapter comes after Phase 10).

**Date:** 2026-12-11

**Context:** The client demo that shaped Phase 7.5 Part A was cancelled; the client allows about a month and wants the platform to handle their document format and multi-role workflows.

**Decision:**

1. **Phase 7.5 closes after S7;** rehearsal S8 continues as Phase 8 task T2; S9 and S10 are dropped; `docs/demo/` stays as reference.
2. **Phase 7.5 Part B and Phase 8's non-UI work form one Phase 8** (`docs/PHASE_8_PLAN.md`).
3. **The order is** Phase 8 → Phase 9 (client document-format import and multi-role journeys) → Phase 10 (local UI and the application-service layer it needs).
4. **The Anthropic adapter** (DEC-044 item 4) **moves after Phase 9.**
5. **DEC-044's rules** that client project data is never committed, and that JSON files are the storage, **still hold.**

**Supersedes in part:** DEC-044 items 1 (a Part B before Phase 8) and 4 (an Anthropic adapter right after Phase 7.5).

**Consequences:**

- The UI is built once, on the finished workflows.
- The C-audit "keep for the UI" items (group K) are decided in Phase 10.

## DEC-046 — Integration Tests Run in CI

**Status:** Accepted

**Date:** 2026-12-11

**Context:** DEC-040 item 10 kept the real Playwright MCP server out of CI, so the integration tests ran only when someone ran them locally. Phase 8 exit criterion 2 needs CI to run the whole-pipeline test from task T3, which is an integration test. In the Phase 8 T1 run on Windows, one MCP cleanup check timed out, but only when all integration files ran in parallel.

**Decision:**

1. **CI runs the integration tests** (`tests/integration`, T3's test included) in their own job: the real Playwright MCP server and test runner, against local fixture sites and the local demo app only.
2. **One file at a time** (`--no-file-parallelism`).
3. **CI still has no AI step, no AI key and no external site.** Tests that need a model use a fake client. The job uses no secrets, sets no AI setting, uploads no artifacts and can only read the repository.

**Supersedes in part:** DEC-040 item 10 (no MCP step in CI; real-server tests run locally only).

**Consequences:**

- Every push and pull request runs the whole-pipeline test and the real-browser tests.
- The job installs both Chromium builds, the runner's and Playwright MCP's (DEC-040 item 1).
- The approved-test jobs are unchanged: CI runs only the projects' approved tests (DEC-042 item 9). The candidates that the integration tests validate are created by the tests in temporary folders.

## DEC-047 — Where the AI API Key May Be Sent

**Status:** Accepted

**Date:** 2026-12-14

**Context:** Audit A3 (`docs/audit/A-security.md`, finding 3): `config/ai-providers.json` is committed, and the config loader accepted any `baseUrl`, which the OpenAI adapter passed to the SDK. With no `baseUrl`, the SDK read `OPENAI_BASE_URL` from the process environment. So a commit, or a shell setting, could send the API key to any site. On 2026-12-14 the user chose this rule over "official address only" (safest, but no proxy) and "any HTTPS address in config" (HTTPS alone does not stop a wrong destination).

**Decision:**

1. **The API key goes only to the adapter's official HTTPS address** (openai-responses: `https://api.openai.com/v1`), **or to an `https://` address the user sets in their own `.env`** as `AI_PROVIDER_<ID>_BASE_URL`, without a user name, password, query or fragment. `<ID>` is the provider ID in upper case, with every character other than A–Z and 0–9 changed to `_`. Only `.env` is read for it, not the process environment.
2. **`config/ai-providers.json` may not set `baseUrl`;** a provider that sets it is refused.
3. **An inherited `OPENAI_BASE_URL` is never used:** the adapter always passes its address to the SDK.
4. **`ai-check` shows the address and where it came from** (official, or the `.env` variable).

**Supersedes in part:** DEC-036 Task 3.5a "configured per endpoint" (and, for its address, DEC-034's "configurable OpenAI-compatible adapter"): any adapter's non-official address comes only from `.env`.

**Consequences:**

- A commit cannot change where the key is sent; only the user's own `.env`, which Git never commits, can.
- An address that is not valid in `.env`, or a `baseUrl` in the config, stops explore, plan, requirements propose and `ai-check --live` before any request (the adapter refusal of the shared AI setup).
- Each later adapter (the Anthropic adapter after Phase 9) adds its own official address.

## DEC-048 — Role Credential Names Start with the Project's Prefix

**Status:** Accepted

**Date:** 2026-12-14

**Context:** Audit A13 (`docs/audit/A-security.md`, finding 13): all projects share the root `.env` (and `run` and `validate` also fall back to the inherited environment). A project's role credentials could name any variable there, including another project's passwords, which `explore`, `validate` and `run` would then type into that project's site. Only AI provider names were blocked (DEC-032, DEC-035).

**Decision:**

1. **Each role credential variable name must start with the project's prefix:** the project ID in upper case, with each `-` changed to `_`, followed by `_`. Example: project `release-demo` has the prefix `RELEASE_DEMO_`, so `RELEASE_DEMO_PASSWORD` is allowed and `SAUCEDEMO_STANDARD_USER_PASSWORD` is not.
2. **`loadPhase2ProjectConfig` checks it** after the DEC-032 and DEC-035 checks, which stay, so every command refuses such a project when it loads it. The error names the field and the prefix, not the variable name, so a secret pasted into the config by mistake is not printed.
3. **A project whose ID starts with a digit cannot have roles**, because no variable name can start with a digit; its configuration is refused with a message that says so.

**Amends:** DEC-032 and DEC-035 (adds a rule; their blocks stay).

**Consequences:**

- One project's configuration can no longer use another project's credentials, except where one project ID is another followed by `-` and more: project `shop` may name `SHOP_ADMIN_PASSWORD`, which project `shop-admin` would also use.
- A project can still name a variable that belongs to no project but starts with its prefix (project `github` could name `GITHUB_TOKEN`); only AI provider keys are blocked by name.
- A local project whose names do not follow the rule is refused until its names are changed in both `project.config.json` and `.env`. Candidate and approved tests generated with the old names keep them; after renaming, generate, validate and approve them again (approved files are never edited by hand).
- The committed projects (`release-demo`, `saucedemo`, `the-internet`) and the CI secrets already follow it.

## DEC-049 — Browser Boundary for Exploration and Generated Tests

**Status:** Accepted

**Amended in part by DEC-051** (§7: non-secret values).

**Date:** 2026-12-15 (design approved by the user on 2026-12-15, Task T12)

**Context:** Audits A5 and A8, audit D recommendation 2, and the S2, S3 and S5b limitations. Before this decision, content from another host reached the model through iframes behind a redirect, the open-tabs list, dialog messages and download names. The model could also target any element with a CSS selector, including inside an off-site iframe. Credential placeholders were filled into any field on any allowed page, and generated tests could follow a link or a redirect to another host and keep running there. Tests on 2026-12-15 showed that the MCP snapshot does not show an iframe's address, that reference prefixes do not mark frames, that `--allowed-origins` does not cover redirects or WebSockets, and that a route guard inside a test does not see redirects while a request listener does.

**Decision:**

1. **What the model sees:** the gateway replaces every iframe's content with `[iframe content withheld]`, writes open tabs and dialogs as one fixed line each, and passes on only the result, error, code, page and snapshot sections, before the model or an evidence file sees them. The gateway's own messages are passed on unchanged.
2. **What the model may act on:** an element target must be a reference from the latest snapshot that contained a page tree, outside withheld iframe content, and not an iframe's own reference. Selectors, locators and older references are refused, also as a snapshot target.
3. **Requests during exploration:** `--allowed-origins` is the exploration browser's request boundary. It is built from `allowedDomains` plus the optional `exploration.requestHosts` (exact host names). It does not cover redirects or WebSocket connections; the page-address check after every call covers pages, and navigation stays limited to `allowedDomains`.
4. **Sign-in pages:** role credentials are typed only on a sign-in page. A sign-in page is an entry of the optional `signInPages` (a path starting with a single `/`, or a full address on an allowed host), or `baseUrl` when the setting is absent. The gateway refuses a placeholder elsewhere, or when it knows no current address. The `credential()` helper in generated tests fails the test when the page is not a sign-in page.
5. **Generated tests stay on allowed hosts:** each newly generated test blocks page navigations (main page and pop-ups) to hosts outside `allowedDomains`, records every page navigation to such a host (including redirect steps), refuses credentials after such a departure, and fails at the end if one happened. Other requests are not blocked.
6. **Existing tests:** tests approved before this decision do not get the guard. A test gets it only when it is planned, generated, validated and approved again. Approved files are never edited by hand. Migrating the existing approved tests is a separate task, decided by the user.
7. **Scans:** credential redaction also covers Playwright's YAML single-quoted and double-quoted (`\xNN`) forms. `generate` checks forbidden code outside comments and string contents, and forbidden data (MCP references, off-domain addresses, literal credentials) in the unescaped plan strings; the literal-credential check still reads the whole file too.

**Amends:** DEC-040 §3 (`--allowed-origins` is the request boundary, not "extra protection only"), §4 (element targets) and §5 (the model also never receives iframe content, other tabs, dialog text or download names); DEC-041 §6–7.

**Consequences:**

- The model never sees iframe content or other tabs, and can act only on elements from its latest snapshot. Requirements that can only be checked inside an iframe cannot be planned (already true for generated tests).
- A project whose sign-in page is not its `baseUrl` sets `signInPages`; the-internet uses `["/login"]`. A site that loads scripts or APIs from other hosts lists them in `exploration.requestHosts` to render fully during exploration; blocked requests show only as a console error count.
- Existing approved tests (19 generated and 3 smoke tests when this was decided) keep running unchanged and without the guard, until each is planned, generated, validated and approved again. Existing candidates must be regenerated before `validate` or `approve` accepts them. The guard carries `allowedDomains` and the sign-in pages, so a later change to either makes candidates render differently again.
- Guarded tests run a little slower, because routing turns off the browser cache.
- Plan values that only contain code-like text (for example `css=.x`, `$(5)` or `waitForTimeout`) now generate: they are typed or checked as plain text. MCP references, off-domain addresses and literal credential values in plan values are still refused.
- Accepted gaps: a page that moves on its own between two exploration steps; a key pressed while focus is inside a frame; redirects made by the site after a real sign-in.
- (Added in T17, 2026-12-18) As built in T13, the guard also checks form posts: a page navigation that is not a GET is sent once without following redirects, and a redirect to a host outside `allowedDomains` is recorded and blocked, so the form's content is never sent to that host. A page counts as being on an allowed host only over `https:`, or over `http:` on `localhost`.
- (Added in T18, 2026-12-19) On 2026-12-19 the user accepted that the 22 tests approved before T13 in the three public demo projects keep running without the guard; they are not re-planned. Tests generated from now on get the guard.

## DEC-050 — Release Runs in CI

**Status:** Accepted

**Date:** 2026-12-18 (download and import chosen by the user on 2026-12-18, Task T16)

**Context:** Phase 8 task T16. Release records live in Git (DEC-043 §3.5), and CI's token can only read the repository (audit A11). A release run in CI has to leave a record that the user can trust and keep.

**Decision:**

1. **A separate workflow** (`.github/workflows/release.yml`), started only by hand, with a project and a release ID as inputs. It runs `run --release <id> --ci-run-url <address>`, then `release report`. The job fails when either fails. Its token can only read the repository. The release ID reaches the shell only through an environment variable; the workflow checks it against the release ID pattern first, and the platform checks it again.
2. **Each run summary may carry `ciRunUrl`,** the address of the CI run that produced it. `release report` shows it.
3. **CI uploads the updated release record and the report as a download,** with the runs' `results.json` and logs, but never the HTML report, traces or test output (DEC-042 §3.2, corrected by DEC-044). CI never writes to the repository.
4. **`release import-run`** adds to the local release record only the runs it does not have yet, after checking the file: schema, project, release and its creation time, no newer release, and no run older than the local latest run. The imported run becomes the release's latest run. The user then runs `release report` locally and commits.

**Consequences:**

- Bringing CI results back takes four manual steps: download, `release import-run`, `release report`, commit. The download expires after 14 days.
- The report in the download is for reading; the committed report is the one written locally.
- A run recorded locally after a CI run started makes that CI run's import refused; start a new Release run.
- The workflow starts Release Demo V2 for `release-demo`; it must be updated when a new demo version is added.
- Old run records have no CI address; that stays valid.

## DEC-051 — Actors, Journeys and the Client's Document Format (Phase 9)

**Status:** Accepted

**Amended in part by DEC-052** (item 6: the new optional fields `saveAs`, `page` and `requirementIds`, and the plan's `coverage`; item 16: the phase order).

**Date:** 2026-12-23 (design approved by the user on 2026-12-23, Phase 9 task P0)

**Context:** Phase 9 (`docs/PHASE_9_PLAN.md`) makes the platform write, validate and run tests where several people act in turn, each signed in with their own account. It also teaches the platform to read the client's own documents: screen requirements with author-assigned criterion IDs, and user journeys whose steps name an actor and cite those IDs.

Demo task 1 (2026-12-20) did this by hand on the Service Desk demo website. The demo of 2026-12-22 showed three gaps in today's code:
- **A role holds one account,** so `worker1` and `worker2` had to be two roles.
- **Usernames are treated as secrets.** `generate` refuses every credential value, usernames included, and the exploration gateway and `validate` hide them all (`generate-command.ts`, `generator.ts` `forbiddenPatterns`, `tool-gateway.ts`, `validate-command.ts`). Apps show usernames on screen, and when a role ID is spelled like its username (SauceDemo's `standard_user`), every sign-in scenario is refused.
- **Values must already be in the requirement text.** Typed and checked values must appear in the text of the scenario's requirements, so form data that only a journey states can't be used, and a run's own data can't be told apart from older data.

**Decision:**

1. **Roles and actors.**
   - **The two lists.** A project config has `roles` (any number of labels: `roleId`, `name`) and `actors` (any number).
   - **An actor** is one account: `actorId`, `name`, one `roleId`, optional `aliases` (names journeys use for it), `credentials` (key → DEC-048 variable name), an optional `publicKeys` list (DEC-051 item 2) and an optional `storageStatePath`. Two actors may share a role.
   - **ID rules.**
     - Actor IDs follow the DEC-033 ID rules and are unique, ignoring case.
     - Each alias names exactly one actor.
     - The DEC-032, DEC-035 and DEC-048 checks apply to actor credentials.
   - **Placeholders** become `{{credential:<actorId>.<key>}}`.
   - **What the planner and agents are told:** each actor's ID, role, aliases, placeholder names and non-secret values, never secret values.
   - **Browser contexts and agents.** In a test, each actor gets one browser context. From P14, each actor in a journey gets one AI agent. `signInPages` stays project-wide (DEC-049 §4).
   - **Old configs still load.** A config whose roles carry `credentials` (the old shape) still loads: each such role becomes one actor with the same ID, keeping its credentials and `storageStatePath`. So existing placeholders, configs and approved tests don't change. A config that has both credentials on roles and an `actors` list is refused.
   - **The requirement's role.** A requirement's `Role:` is satisfied by any actor with that role. It is reported at import when no role has that ID.
2. **Credentials: secret and not secret.**
   - **Secret by default.** Every credential key is secret unless the actor lists it in `publicKeys`.
   - **Usernames.** With the new `actors` shape, `username` is in `publicKeys` by default. An old-shape config keeps every key secret, as today.
   - **Passwords** can never be public.
   - **Where a non-secret value may appear:** as plain text in requirements, plans, test code, evidence and AI prompts.
     - **To sign in,** it is typed only through its placeholder, on a sign-in page, in its own actor's context.
     - **Anywhere else** it is an ordinary value from the requirement text: it may be typed, selected or checked as plain text, for example choosing `worker1` from a list.
   - **When a project should keep usernames secret:** when they are real people's email addresses, because non-secret values reach the AI provider.
   - **Secret values** stay hidden and refused everywhere, as today.
   - **Each actor's own placeholders only.** Each actor's session, and each actor's agent, is offered only that actor's placeholders. A test shows actor A's placeholder refused in actor B's session, both during exploration and in generated tests.
3. **The journey format** is the client's style, written here in general terms. There is no second journey format.
   - **A journey** has an ID, a title, its actors, preconditions, numbered steps, an optional overall expected outcome, and alternative paths with their own IDs.
   - **A step** reads "action → expected result [cited IDs]". The expected result and the cited IDs may be missing.
   - **Each step's actor.** A step names its actor ("As <actor>, …") or takes the previous step's actor. In a one-actor journey that is the only actor.
   - **Reported as problems:**
     - a first step in a several-actor journey that names no actor;
     - a step that names two actors;
     - a journey whose steps are not a numbered list (for example a table).
   - **Matching actors.** Actor names are matched against actors and their aliases.
   - **The overall outcome** and the alternative paths are kept, with their cited IDs. The planner may plan an alternative path as its own scenario.
4. **A client criterion as a requirement record.**
   - **Criterion IDs.** A criterion ID (`PREFIX-NUMBER`) counts only where a criterion is defined, at the start of an acceptance-criterion item. In journeys, only IDs inside the brackets count as cited. Other `PREFIX-NUMBER` text, such as a record number, is ignored. Criterion IDs are required: a criterion without an ID is reported, and no ID is invented.
   - **The criterion sentence** is the requirement's expected result.
   - **Screen text.** The text of its screen section (what is on the screen, its controls and rules) is stored once per screen and linked from each criterion. Text outside any screen section is stored the same way, as a document-level section. Editing it raises that section's version, not every criterion's.
   - **What screen text counts for.** It counts as requirement text for quotes and typed values. It is not a case the planner must cover.
   - **Release comparison.** A scenario records the versions of the screen sections it used, and `release create` lists the tests affected by a changed section, as it does for changed requirements.
   - **Typographic characters.** Curly quotes and dashes are compared as their plain forms:
     - at import, by P10;
     - in generated checks, by P6.

     Text without them renders exactly as before. An ellipsis that marks left-out words is not matched, so quotes come from the full text.
5. **Journey text as requirement text.**
   - **Typed values and checks.** For a scenario planned from a journey, the journey's step text counts as requirement text for typed values and checks.
   - **Tracing.** A quote taken from a journey step is recorded against that step's cited criterion IDs, so every failure still traces to a requirement.
   - **Before P11.** Until journeys can be imported, the scenarios of P7 type only values from the requirement text, the run marker or saved values.
6. **New scenario fields.** They are all optional in stored plan files, which keep their schema version. In the planner's output schema they are nullable (DEC-037 strict mode). They are:
   - `actors`, and an `actor` on each step. The old one-role field stays for one-actor scenarios, and is empty when `actors` is set;
   - `journey`: journey ID, path ID and journey content version, for a scenario planned from a journey;
   - `save`: read a value from the screen and store it under a name. The pattern is a template taken from the requirement text with one named slot (for example "Request `<number>` has been submitted."). The platform builds the matching rule from it; a pattern written by the AI is not accepted. The document's own placeholder style is used;
   - saved values (`{{saved:<name>}}`) and the run marker (`{{run}}`), in typed text, addresses, expected text and row targets. A placeholder in requirement text matches a saved value of the same name. A typed or checked value passes the text check when, without its markers and saved values, it is requirement text;
   - **the run marker** is a project-set label (default `qa-run`) plus a unique part. The unique part is the same for every actor in one test run, and new for each run and each validation run;
   - acting on the row or list item that contains a saved value or the run marker;
   - record IDs inside addresses (`goto /requests/{{saved:number}}`), with address checks that compare the path only;
   - the browser Back button;
   - a longer time limit for a multi-actor test: 30 seconds per actor, plus 10 seconds for each wait (item 9), and at least 60 seconds.
7. **Locators seen by the right actor.**
   - **From P13, each exploration record names its one actor.** The record gets a new version, and the older version is still read.
   - **A step's locator** must have been observed in an exploration by that step's actor.
   - **Older records,** with no actor, count as seen by every actor until they are replaced. That is how P5 and P7 work before P13.
   - **Exception for hidden elements:** a hidden element's locator may have been observed by any actor, not only the step's own, because it is hidden for that actor by design (P6).
   - **Exception for headings:** a heading counts as seen when any record of the plan shows it, in journey plans (P16 fix 4) and for scenarios with actors in other plans (P16 fix 5).
   - **Heading checks:** in journey plans, a standalone text check whose whole text is an observed heading's name becomes a heading check (P16 fix 4).
   - **Unseen locators:** in journey plans, an unseen locator on a visible check becomes a text check; elsewhere it is a repair reason (P16 fix 3).
   - **Rows and list items.** A row or list item is located through the observed element inside it, plus the saved value or marker it contains.
8. **New actions and checks:**
   - **actions:** the Back button and `save` (item 6);
   - **checks:**
     - hidden, disabled and field value;
     - count: an exact count only of rows that carry this run's marker or a saved value, and "at most N" anywhere;
     - items in a stated order.
9. **Waiting for another actor's change.** A check after another actor's step may open the current address again, as a plain page load, not a reload that could re-send a form. It repeats every second, for up to 10 seconds. This is a cut candidate.
10. **The app is the only channel between actors.**
    - **Picking a record.** A saved value may pick the right record among many.
    - **Addresses.** An actor uses a saved value in an address only after that actor has seen the value on its own screen, except to check that access is denied.
    - **No acting for someone else.** A saved value never lets one actor act for another.
11. **Notifications** are checked in each actor's own screens, separately from the status.
12. **Test data without a reset.** There is no reset or seed command in Phase 9: the client's app can't be reset, and even after a reset, tests that run in parallel would get different record numbers.
    - **Checked by code:** a number in expected text must come from a saved value, the marker, or a value typed earlier in the same scenario.
    - **Checked by people:** the planner's instructions forbid checks that are true only on fresh data, such as an empty-list text or a fixed count. The person reviewing a test before approval checks for them too.
    - **Marked data:** data a test creates carries the run marker.
13. **The inherited "Check" items** from the Phase 8 close review:
    - **built:**
      - D2a and D3b (P4, P6), D3a (P6), D5 path-only checks (P6);
      - D2c, marker half (P5);
      - D14a (P5), D23 (P6), D2d (P4), D14b (P14);
      - D13b, typographic part (P6, P10);
    - **accepted:**
      - D2c, credential half: credentials are typed whole, only on sign-in pages (DEC-049);
      - D5, query order and trailing slashes: path-only checks cover the record-ID case;
      - D13a: the client's documents are in English;
      - D1b, D18b and D20: the client's documents need none of them;
      - D10: the client's documents describe confirmations on the page itself. This is an assumption; P18 did not run, so it is checked at the first client rehearsal (P19);
    - **moved to Phase 10:** D11 (upload), D22 (hover and similar), and the language and time-zone part of D13b.
14. **Journeys at release time.** Journeys are stored with a content version. Release records hold journey versions as an optional field, so old records stay valid. `release create` lists a changed journey as information, not as a gate. This is a cut candidate.
15. **The Service Desk documents.** In P10 the client-format Service Desk documents replace the current ones in `project-data/service-desk`, keeping the SD-001 to SD-025 IDs, so its registry and release history carry on.
16. **The phase order:**
    - **Phase 10, handover:**
      - a plain-language QA report;
      - packaging for a company's own pipeline;
      - the client features Service Desk can't prove: file upload and download, printing, another language, tablet sizes, hover, map pins, sums of several numbers, a person invited during a journey, two sessions of one account, and a result that says the prepared data a journey needs is missing;
      - a reset command;
      - B1's reworded-text part: an AI requirement whose source text changed stays missing until a retire or replace command exists (P19);
      - the Anthropic adapter (DEC-045 item 4).
    - **Phase 11:** the local UI and its application-service layer (DEC-045's Phase 10, including group K and T18's C2, C5, C7–C9 and A16), and free exploration by AI agents.
17. **Also decided for Phase 9:**
    - **Manual steps.** Steps that act on an email or SMS, or that make the app send one, are never automated. The planner leaves them out and lists them as manual.
    - **The format description** of the client's documents is written by independent helpers, not by the coding agent, which never sees the client's documents.
    - **The Internet's approved tests** stay out of CI: a public site would add secrets and flaky runs for a demo project.

**Amends:**
- **DEC-033:** actor IDs follow the role ID rules.
- **DEC-040 §8:** the observation record gains the optional `journey` field and new stop reasons (P14).
- **DEC-041:**
  - §1: screen text and journey text count as requirement text for quotes and values;
  - §1: a journey quote traces to the criterion IDs of the journey part it comes from (P15);
  - §1: in a journey scenario, an expect value held by a citing journey part is accepted, and the platform records that part as the quote; an unchecked journey quote is dropped when its criterion keeps a covered one (P16 fix 2);
  - §1: in journey scenarios, `plan` re-attributes, splits or drops the model's quotes, and removes a criterion left with no quote (P16 fix 3);
  - §1: the steps the platform edits in journey scenarios are S1 to S9; none adds an expected value or changes an address, a typed value, an actor or a credential placeholder (P16 fix 3);
  - §1: in a journey scenario, an expect value that no quote and no citing journey part holds is accepted when a case of a listed criterion holds it, and the platform records that whole case text as its quote (P16 fix 5);
  - §2: the action and check set;
  - §3: row targets;
  - §4: scenarios gain the optional field `sectionVersions` (P11);
  - §7: actor placeholders and non-secret values.
- **DEC-042 §2 and §9:** role credentials become actor credentials, in runs and in CI.
- **DEC-043 §1:** optional screen section and journey versions in release records (P11).
- **DEC-043 §3:** approved tests are also flagged when one of their screen sections changed or was removed (P11).
- **DEC-043 §6:** a test that newly fails after such a change is affected by a requirement change, not a regression (P11).
- **DEC-045 item 3:** the phase order.
- **DEC-049 §7:** non-secret values.
- **DEC-051 item 5:** in journey scenarios the platform records quotes itself, from a citing journey part (P16 fix 2) or a listed criterion's case (P16 fix 5), as under DEC-041 §1 (P16 fix 2, P16 fix 5).
- **DEC-051 item 6:** the stored `journey` gains `key`; the planner output gains `journeyPath`, and the platform fills `journey` (P15).
- **DEC-051 item 12:** the rule for numbers in expected text is checked in code for journey scenarios (P15).
- **DEC-051 item 12:** in `plan`, a journey scenario that saves a value must type `{{run}}` (P16 fix 5).

**Consequences:**

- **Nothing existing breaks.** Existing projects, plans and approved tests keep working unchanged. A project gains actors by listing them, and old role configs keep loading.
- **Usernames.** Tests may check or choose usernames shown on screen, and a role may be named like its username.
- **Signing in once.** Multi-actor tests sign each actor in once and keep its browser until the test ends. That is new behaviour: the Demo task 1 tests sign in again for every step. An actor that the journey signs out signs in again in the same browser (P16 fix).
- **Test data in documents.** Typed data must come from requirement or journey text, the run marker or saved values, so documents that need specific test data must state it.
- **Per-actor locators:** when a project has several actors, `explore` needs `--actor`, and a version 3 observation record without `actor` counts for every actor (P13).
- **Growing data.** Data grows with every run. Checks scoped to the run's own records keep tests stable without a reset.
- **Client data stays local.** The client's documents and project stay local (DEC-044). Only the synthetic Service Desk material is committed.

## DEC-052 — Detection the Platform Owns, and the Handover (Phase 10)

**Status:** Accepted

**Amended in part by DEC-053** (decision 1: the first credit, extra credit and the bounded set follow `docs/TRACE_RULES.md`; decision 4: coverage follows `docs/TRACE_RULES.md`).

**Date:** 2026-12-28 (design approved by the user on 2026-12-28, before task T1 of `docs/PHASE_10_PLAN.md`)

**Context:**
- Phase 9 closed on 2026-12-27 with exit criterion 6 not met: on Service Desk V2, the AI-planned tests found 1 of 10 planted bugs (`docs/demo/p17/SCORE.md`, `docs/PHASE_9_CLOSE_REVIEW.md`). Of the other nine:
  - two were caught but not traced, because the platform's quote rules removed the right requirements (SD-023, SD-024);
  - two were hidden behind an earlier failure in the same test;
  - five were in behaviour that no approved test checks.
- A study of commit `0629e73` (two independent code reviews and one review of the docs and process) added three findings:
  - coverage is overstated when a quote merely holds a check's text;
  - a new failure inside an already failing test is reported as "still failing";
  - text checks of 4 or more characters are unanchored, so "worker1" passes on "worker12".
- It also judged (untested until V3) that the approach is sound, and that the weak point is the contract between the AI and the platform. The AI must keep exact quote bookkeeping across scenarios of about 100 steps, and the platform's repair rules (Q1–Q5) silently remove credit when it slips.
- The user decided on 2026-12-27 that Phase 10 starts with criterion 6's causes and a blind retest. DEC-051 item 16 also places the handover in Phase 10: a plain-language QA report, packaging, the client features Service Desk can't prove, a reset command and the Anthropic adapter. This doesn't fit in the user's limit of 10 tasks.

**Decision:**
1. **The platform derives traces.**
   - In journey and actor scenarios, each check gets one first credit. If cited journey parts hold its text, it is the first listed cited ID of the first such part, taking the check's own actor's parts first, then the chosen path's, then the others. Otherwise it is the one listed criterion with the shortest holding case among those whose clause names the check's actor and page, or else the shortest overall. It is also credited to every other listed requirement whose own text holds the check's text, when all of these hold: the text has at least 3 words; the clause holding it names the check's actor; and, if that clause names addresses, one matches the check's page, comparing whole paths segment by segment. Any other match is logged as "also matches" and credits nothing.
   - Texts are compared after canonicalising: `{{saved:x}}` corresponds to `<x>` or `{x}`, `{{run}}` is removed, and typography is folded.
   - A placeholder that is not a saved value matches only a whole token from a bounded set: the scenario's actor IDs and aliases, their public values, and values typed earlier in the scenario. It never matches freely.
   - A check whose text no document holds is still refused (DEC-041 §1).
2. **The AI's quotes are hints.**
   - The quote rules Q1–Q3 are removed, and Q4 only logs.
   - A listed requirement that no check credits is removed with a visible warning: at `plan`, in the plan's `adjustments`, and at `approve`.
   - Derived quotes are stored in the existing `expectedResults` format, so old plan files stay valid.
3. **Every check carries its requirements.**
   - An expect step of an actor scenario stores the IDs it credits, in an optional step field `requirementIds`.
   - The generated step title ends with them, for example `(SD-021, SD-024)`.
   - The test's `// Requirements:` header is their union.
4. **Coverage is shown, never enforced.**
   - Each plan stores, for every listed requirement and cited journey part, its double-quoted screen texts. Each comes with its clause, the address that clause names before it (if any), and whether a check covers it.
   - `approve` shows the uncovered ones.
   - It never refuses a plan, because states ("while Booked") can only be found heuristically.
5. **Journeys that need more.**
   - A `save` step may set `saveAs`, to save a second value of one kind.
   - A step may set `page`: `"tab"` for a new page in the actor's context, or `"session"` for a new context signed in with the actor's own credentials.
   - A path plan plans only its listed paths.
   - Both fields are optional.
6. **Every failed check counts.**
   - In actor scenarios, each check's outermost assertion is soft (`expect.soft`, or `expect.soft(async …).toPass()` for a `wait` check). Inner assertions, actions, saves and waits stay hard.
   - In actor scenarios, step titles start with their step number and end with their requirement IDs, so repeated titles can be told apart.
   - Release records gain an optional `failedSteps` list (title and error message, with credential values removed). `failedStep` stays as the first.
   - The release report compares check by check: a new failed step inside a test that was already failing is a regression (`NEW FAILURE:`).
   - Literal text of 4 or more characters is matched at word boundaries, in every new render.
7. **Approved files are never re-rendered.**
   - Approved tests keep running as they are.
   - New credit and new behaviour need a new plan and a new approval.
8. **Blind proof.**
   - Phase 10's criterion 6 is measured on Service Desk V3, built secretly by an independent helper from V1 at the T1 commit, under the rules fixed in `docs/PHASE_10_PLAN.md` section 4.
   - One failed check credits at most one bug, replacing P17's "one failing test". The rule is fixed before V3 exists.
   - V3 has a secret switch per bug. A failed check is explained only if a run with a single bug switched on reproduces it, and a disputed failure counts against the platform.
   - The approved set is frozen by its hashes before V3 is unsealed, and "not met" is a valid, recorded outcome.
9. **Live tasks.**
   - Each has a pass rule and a stop rule fixed in the plan.
   - A fix found during a live task is made only in a later planned task (T6, or the next phase), proven on the recorded answers.
10. **The QA report** is deterministic, with no AI (DEC-042 §8 still applies). It reads release records, plans and the registry, and never puts screenshots or credential values in committed files.
11. **Packaging is the fork model.**
    - A company forks or clones the platform and runs `init`, which writes the project's config, prints its `.env` lines, and (unless `--no-workflow`) writes a CI workflow listing exactly the secrets that config names. A client's project and workflow stay outside Git (DEC-044).
    - A real npm package with a separate data folder (audit item A16) moves to Phase 11, with the service layer.
12. **No document secrets reach the AI.** Document text is scrubbed of secret credential values before `plan`, `requirements propose` and `explore --requirement` send it, as `explore --journey` already does.
13. **The phase order** (amends DEC-051 item 16):
    - **Phase 10:** detection (decisions 1–9), the QA report, the fork-model setup, document scrubbing and CI hardening.
    - **After Phase 10, in an order decided when it is planned:** the client features Service Desk can't prove (except a second session of one account, decision 5), the reset command, the Anthropic adapter, sign-in by saved session, B1's reworded-text part, and a client rehearsal with the D10 check.
    - **Phase 11** stays the local UI and the service layer, now including A16, and free exploration by AI agents.

14. **Task size.** Under the limit of 10 tasks, T2 and T9 carry more than the six criteria `docs/REVIEW_RULES.md` suggests. Their prompts keep each criterion observable and name every existing test allowed to change.

**Amends:**
- **DEC-041 §1:** traces are derived by the platform; quotes are hints; credit is added; placeholders are bounded.
- **DEC-041 §3:** literal text checks match at word boundaries.
- **DEC-041 §7:** document text is scrubbed of secret values before every AI request that carries it.
- **DEC-043 §5 and §6:** release records keep every failed step; the report compares check by check.
- **DEC-051 item 6:** the new optional fields `saveAs`, `page` and `requirementIds`, and the plan's `coverage`.
- **DEC-051 item 16, and DEC-045 item 3 through it:** the phase order above.
- **DEC-045 item 4:** multi-provider support stays the requirement, but the Anthropic adapter comes after Phase 10.
- **`docs/REVIEW_RULES.md` rule 2:** the task-size deviation in decision 14 (recorded here, not as an edit to that file).

**Consequences:**
- **Old data stays valid.** Old plan files and release records still load. Approved tests, including the 22 of the other projects, keep running unchanged.
- **Credit needs new approvals.** The 11 Service Desk tests approved in Phase 9 keep their old requirement lists until their scenarios are planned and approved again.
- **Golden files change.** 13 single-actor golden files change once, because of word-boundary matching.
- **Reviewers see more at approval:** each check's requirements, the uncovered texts and any removed requirement.
- **A company's own project** gets its workflow from `init`. The platform's `ci.yml` and `release.yml` keep running its example projects.

## DEC-053 — Trace and Coverage Rules for Task T2 (Phase 10)

**Status:** Accepted

**Date:** 2026-12-28 (approved by the user on 2026-12-28, before task T2 of `docs/PHASE_10_PLAN.md`)

**Context:**
- **DEC-052 decision 1** gave each check one first credit: the first listed cited ID of the first journey part that holds its text. Extra credit needed the clause to name both the check's actor and its page.
- **A code study found that this rule fails T2's own fixtures.** Journey steps cite the sign-in and header requirements first (J01 step 3 cites SD-007, SD-009 and SD-008):
  - SCN-0005 would lose SD-003, SD-008, SD-009 and SD-012;
  - SCN-0010 would lose seven requirements, one of them (SD-009) restored from the AI's list.
- **Three other problems:**
  - the actor test was met by actors named only in "for example" spans (SD-005, SD-011 and SD-019), which would over-credit;
  - checks of absence (a `hidden` check with no text) could credit nothing, so a leaked notification would be caught but never traced;
  - DEC-052 decision 4's page test made coverage depend on a page that stays `/login` after a sign-in click.
- **An independent design was prototyped on the 10 stored scenarios of the recorded journey plans** (in the double-quoted document style), and judged against labels its designer gave by hand:
  - **37 checks** on which the rule variants differ:
    - the new rules: 30 right only, 2 right plus a wrong ID, 5 wrong only;
    - DEC-052's literal rule: 15 right only and 22 wrong only;
  - **all 16 absence checks:** credited with their right requirements;
  - **the requirement lists:** every requirement that a check really checks is kept;
  - **the negative cases** in `docs/PHASE_10_PLAN.md` T2: all passed, apart from "a two-word text credits only its first credit". That holds only where R1 doesn't apply. It was tested on SCN-0010 step 25 ("All requests" → SD-011), but in SCN-0005, R1 gives "All requests" SD-002 and SD-011, and "My requests" SD-002 and SD-008.
  - **The losses against today's lists:**
    - SD-009 in SCN-0007, where customer1 only saves the message and no expect step checks it;
    - SD-002, which the AI listed in SCN-0007 and SCN-0008 and the quote rules removed, stays removed.
- **Two independent reviews of the T2 prompt** then found further problems, each fixed in the rules: backticked screen texts in older documents, count checks, and values that the render-time checks can't see. A reviewer re-implemented the rules as written. On the recorded plans, it gives the same pinned credits and coverage counts as the prototype.
- **A verifier then found that scope text alone loses requirements.** For an absence check whose scope holds the notification's text, scope text alone gave SD-023 where the right answer is SD-021 and SD-023, and SD-024 where it is SD-021, SD-022, SD-024 and SD-025. So R7 credits the union of the scope text and the journey part; on both cases this gives the right IDs (prototype emulation).
- **What was not measured:**
  - the count rule and R4's screen-text step: no recorded check reaches them;
  - R7's scope-text step: only on those two synthetic cases;
  - R7 was measured by a separate script of the prototype;
  - the prototype is not committed; T2's golden files are the repository's evidence.

**Decision:**
1. **`docs/TRACE_RULES.md` holds the full rules:** D1–D8, R1–R7, counts, derived quotes, removal, and C1–C2. They replace DEC-052 decision 1's first-credit and extra-credit sentences, and decision 4's items and its covered test. In short:
   - a journey part of the check's own actor that holds the text credits **every** ID it cites whose own text holds it (R1);
   - otherwise the shortest listed requirement that holds it and fits (R2);
   - otherwise the part's **last** cited ID (R3);
   - otherwise the shortest holder (R4). A check that only a listed requirement's screen or document text holds stands but credits nothing (counts excepted); any other check that R1–R4 can't credit is refused;
   - a text of 3 or more words also credits every other holder that fits (R5);
   - a check of absence is credited with the union of what its scope text gives and what a journey part gives through clauses that state an absence (R7). When neither gives an ID, it is shown at `approve` as a check without a requirement, never refused.
2. **Holding and fitting:**
   - a text of one or two words is held only by a whole quoted text (double-quoted, or backticked but not an address) or an address;
   - actors count only outside "for example" spans;
   - "fits" means the held text's address matches the check's page, or, with no address, its clause names the actor.
3. **Coverage:**
   - items come from the requirements' quoted texts, from the expected-result half of journey steps, and from the whole text of the path and the outcome;
   - a requirement's item is covered by a check credited to that requirement;
   - a journey part's item is covered by a check of that part's actor (any actor for a path or the outcome);
   - an item of either kind is also covered by an action on a target of that name;
   - pages are shown, but not used.
4. **The bounded placeholders lose "public values"** (amending DEC-052 decision 1), because the render-time checks don't have them. They keep actor IDs, aliases and earlier typed values.
5. **Unchanged from DEC-052:** the "own sentence" rule, the refusal of a check that no document text holds, and every other decision.

**Amends:**
- **DEC-052 decision 1:** the first credit, extra credit and the bounded set.
- **DEC-052 decision 4:** coverage.
- **`docs/PHASE_10_PLAN.md`:** exit criteria 1–2 and T2, as its notes list.

**Consequences:**
- **More IDs per check make "Traced" easier.** R1 and R7 can give a check several IDs without the 3-word, actor and page test, for example "All requests" → SD-002 and SD-011, or SCN-0005 step 99 → four IDs.
  - That makes the V3 rule "Traced" (`docs/PHASE_10_PLAN.md` section 4) easier than one first credit would. Rule 3 (one failed check credits one bug) and the single-bug runs limit the effect, but a check with a wrong extra ID that fails in that bug's single-bug run still counts as found.
  - The plan's over-crediting guards (section 6) now hold only for R2 and R5.
  - DEC-053 is decided after V3 was built and sealed, and before it is opened. Its authors haven't seen V3, and no rule in section 4 changes.
- **R3's "last cited ID" is measured on these documents,** not derived from first principles. They cite sign-in and header requirements first.
- **R7's absence wording is English,** written for these documents. Other wording leaves a check without IDs, shown at approval.
- **Bare-number presence checks get mostly wrong IDs** (3 right and 14 wrong in the recorded plans). T2 tells the AI to check a row's title text instead.
- **A leaked notification is traced only through the check's scope text, or a journey part on that page.** T2 tells the AI to put the notification's text in such checks; R7's union keeps the journey part's IDs when it does.
- **Counts are stricter than today.** A count's number must stand in a listed requirement's own text or a cited journey part; screen and document text no longer hold it, because they hold list numbers such as "10.".
- **Not prototyped on plain actor plans or backticked documents.** On the pipeline test's plain plans, a reviewer's re-implementation of these rules removes SD-010 from its J02 scenario and nothing else; T2's golden files pin the actual result.
- **The reviewer sees each check's IDs at `approve`,** and from T4 in each step title.
- **T2's scope:**
  - about 450–650 lines in `src/`;
  - re-planned actor scenarios change their `// Expected` header as well as `// Requirements:`;
  - the AI instructions keep the quote rules for scenarios without actors;
  - the existing tests allowed to change are those in `journey-quotes`, `journey-adjustments`, `multi-actor`, `multi-actor-rows`, `journey-plan`, `screen-text` and `plan-repair` (which pins the instruction text), plus the pipeline test's plan and J02 tests. `plan-command` and `generate-command` pin only single-actor behaviour.
