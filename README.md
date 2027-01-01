# AI QA Automation Platform

An AI-powered QA automation platform for browser-based web applications. Combines documented requirements, AI-assisted browser exploration, generated test candidates, repeatable test execution, and release-to-release test history.

## Current Status

**Phase 10, handover**: in progress; see [`docs/PHASE_10_PLAN.md`](docs/PHASE_10_PLAN.md).

**Phase 9, client features**: closed (2026-12-27), with exit criterion 6 not met; see [`docs/PHASE_9_PLAN.md`](docs/PHASE_9_PLAN.md) and the close review, [`docs/PHASE_9_CLOSE_REVIEW.md`](docs/PHASE_9_CLOSE_REVIEW.md). Phase 11 (local UI) follows Phase 10 (DEC-052). Phases 1–8 are complete (Phase 8 on 2026-12-19); Phase 7.5 closed after S7 (2026-12-11).

- Works today, through the CLI: requirement import, AI exploration and planning, template-based candidate tests, three-run validation, human approval, runs of the approved tests with trustworthy pass/fail reporting, and release records with regression reports (see [Commands](#commands)).
- Detailed progress: [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md).

### Two operating modes

- **AI-assisted authoring (on demand):** AI explores a site and plans requirement-traced tests, the platform writes them from templates, and a human approves them. Works today.
- **CI execution (every pipeline run):** only approved Playwright tests run. No AI calls.

## Project Documentation

Complete project specifications and architecture are maintained in the `docs/` directory:

- **[PROJECT_SPEC.md](docs/PROJECT_SPEC.md)** — Product requirements, goals, and success criteria
- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System design and component responsibilities
- **[IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)** — Phased task breakdown with acceptance criteria
- **[DECISIONS.md](docs/DECISIONS.md)** — Architecture and implementation decision record
- **[PHASE_10_PLAN.md](docs/PHASE_10_PLAN.md)** — Phase 10 plan (in progress)
- **[PHASE_9_PLAN.md](docs/PHASE_9_PLAN.md)** — Phase 9 plan (closed 2026-12-27, exit criterion 6 not met)
- **[PHASE_8_PLAN.md](docs/PHASE_8_PLAN.md)** — Phase 8 plan (complete)
- **[PHASE_7_PLAN.md](docs/PHASE_7_PLAN.md)** — Phase 7 task list (complete)
- **[PHASE_7_5_PLAN.md](docs/PHASE_7_5_PLAN.md)** — Phase 7.5 stabilisation plan (closed after S7)
- **[PHASE_6_PLAN.md](docs/PHASE_6_PLAN.md)** — Phase 6 task list (complete)
- **[PHASE_5_PLAN.md](docs/PHASE_5_PLAN.md)** — Phase 5 task list (complete)
- **[REVIEW_RULES.md](docs/REVIEW_RULES.md)** — Rules for writing and reviewing coding tasks
- `docs/archive/` — Historical phase breakdowns (not current instructions)

## Technology Stack

- **Language:** TypeScript (ES Modules)
- **Runtime:** Node.js 22.11+
- **Browser automation:** Playwright Test
- **Platform tests:** Vitest
- **Initial interface:** CLI (local web UI in Phase 11)
- **AI strategy:** one hosted provider API today, OpenAI (Responses API), chosen in `config/ai-providers.json`. More providers are the target design (an Anthropic adapter after Phase 10, DEC-052). The platform remains local-first for CLI, files, and tests

## Development

**Windows PowerShell:** `npm run qa -- …` loses the `--`, and npm then swallows the flags. Use `npm.cmd run qa -- …` (Windows only) or `node dist/cli/index.js …` (works in every shell), for example `npm.cmd run qa -- requirements list --config project-data/the-internet/project.config.json`. The rest of this README writes `npm run qa -- …`.

```bash
# Install dependencies
npm install

# Build platform
npm run build

# Type-check all TypeScript
npm run typecheck

# Fast unit tests
npm run test:unit

# Integration tests (real browser and Playwright MCP server), one file at a time, as CI runs them (DEC-046)
npx vitest run tests/integration --no-file-parallelism

# Only the whole-pipeline tests, import to release report, with a fake AI: Release Demo, and Service Desk with several actors
npx vitest run tests/integration/pipeline --no-file-parallelism

# All platform tests; npm test (and npm run test:integration) run files in parallel, so prefer the two commands above
npm test

# Execute project tests via CLI
npm run qa -- run --config project-data/saucedemo/project.config.json

# Start the platform's Playwright MCP server, list its tools and close it
npm run qa -- mcp-check --config project-data/saucedemo/project.config.json
```

### Browser for Playwright MCP (Phase 4)

`@playwright/mcp` 0.0.86 ships its own Playwright (1.66.0-alpha), which needs a different Chromium build (v1255) from the runner's `@playwright/test` 1.64.1 (v1248). Install it once with the MCP package's own installer:

```bash
node node_modules/@playwright/mcp/cli.js install-browser --no-remove chromium
```

`--no-remove` keeps the runner's Chromium build; without it, Playwright may delete browser builds it thinks are unused. `mcp-check` does not need the browser (it starts no browser); exploration does.

## Commands

The full list, as `npm run qa -- help` prints it. Each step is its own command; `npm run qa -- help` also explains every flag.

**Run**

- `npm run qa -- run --config <project-config-path> [--release <id> [--ci-run-url <url>]]`: run the approved tests; with `--release`, add the run to `releases/<id>.json`. Every run first warns about each approved scenario whose test file is missing (`release report` lists such tests as not run); the run itself is unchanged

**Requirements**

- `npm run qa -- requirements import --config <project-config-path> --document <documentId>`: the document entry's `kind` in the project config says how it is read:
  - `"requirements"` (the default): one section per requirement ([`docs/REQUIREMENTS_AUTHORING_CONVENTION.md`](docs/REQUIREMENTS_AUTHORING_CONVENTION.md)). Any error stops the import
  - `"screen-requirements"` (markdown only): screens with acceptance criteria that have their own IDs ([`docs/client-format/FORMAT.md`](docs/client-format/FORMAT.md)). Criteria with a problem are listed with their line and the others are imported; screen texts go to `requirements/sections.json`
  - `"journeys"` (markdown only): user journeys whose steps name an actor and cite those IDs (FORMAT §3). Each journey is stored with its problems in `requirements/journeys.json`; actor names are checked against the project's actors and cited IDs against the registry, so import the screen requirements first
- `npm run qa -- requirements list --config <project-config-path>`
- `npm run qa -- requirements propose --config <project-config-path> --document <documentId>` (AI)
- `npm run qa -- requirements review --config <project-config-path> --proposal <id> --reviewer <name> [--accept <IDs>] [--reject <IDs>]`

**Explore and plan** (AI)

- `npm run qa -- explore --config <project-config-path> [--actor <actorId>] [--start <url>] [--requirement <ID>[,…]]`: saves `observations/<exploration-id>/`. `--actor` is required for projects with several actors.
- `npm run qa -- explore --config <project-config-path> --journey <journeyId> [--max-tool-calls <n>] [--max-minutes <n>] [--max-turn-requests <n>] [--max-turn-tool-calls <n>]`: explores one imported journey with one AI agent and one browser per actor, in journey order, and saves one observation record per actor. Needs `exploration.mode` `interactive`.
  - Limits of the whole journey: 200 tool calls (`--max-tool-calls`, 1 to 500) and 30 minutes (`--max-minutes`, 1 to 120). Each turn also has its own limits, which follow its number of steps (15 AI requests and 30 tool calls, or 5 and 6 per step); `--max-turn-requests` (1 to 60) and `--max-turn-tool-calls` (1 to 200) set them for every turn.
  - All agents share the AI requests and tokens of `config/ai-budget.json`. The journey stops at the first turn that doesn't complete.
- `npm run qa -- plan --config <project-config-path> --requirements <IDs> --observations <exploration-IDs>`: saves `specs/candidates/<plan-id>.json`
- `npm run qa -- plan --config <project-config-path> --journey <journeyId> [--paths <IDs>] --observations <exploration-IDs>`: plans one imported journey instead, with one scenario for its main path, or, with `--paths`, one for each listed alternative path instead (for example `J01-B,J01-C`).
  - The requirements are those the journey cites. The observations are all the records of one complete `explore --journey` run, as that command prints them.
  - The journey is checked again before any AI request. If it changes later, `approve` refuses its scenarios until they are planned again.
  - `plan` repairs small slips in a journey scenario's steps itself, such as a save placed too late, and derives which requirements each check proves by `docs/TRACE_RULES.md`. It prints each change and keeps it in the scenario's `adjustments` in the plan file.
- Rejected scenarios are sent back with their reasons, once or for a journey up to three times; the plan file keeps the model's versions in `tries`.

**Generate, validate, approve, reject** (no AI; see [Validating and approving tests](#validating-and-approving-tests))

- `npm run qa -- generate --config <project-config-path> --plan <plan-id> [--replace]`: `--replace` overwrites existing candidate files, except those of approved, rejected or retired scenarios, which `generate` never rewrites
- `npm run qa -- validate --config <project-config-path> --plan <plan-id> [--scenario <IDs>]`
- `npm run qa -- approve --config <project-config-path> --scenario <IDs> --reviewer <name>`
- `npm run qa -- reject --config <project-config-path> --scenario <IDs> --reviewer <name> --reason <text>`

**Release** (no AI)

- `npm run qa -- release create --config <project-config-path> --release <id>`: lists the approved tests to review because a requirement or their screen text changed since the previous release, and the changed journeys (information only)
- `npm run qa -- release review --config <project-config-path> --release <id> --reviewer <name> --reason <text> (--requirement <IDs> --confirm | --scenario <IDs> --keep | --scenario <IDs> --retire)`
- `npm run qa -- release report --config <project-config-path> --release <id>`
- `npm run qa -- release import-run --config <project-config-path> --release <id> --file <path>` (see [Release runs in CI](#release-runs-in-ci))

**Checks**

- `npm run qa -- ai-check [--live]`: AI provider, key and budget status; `--live` sends one bounded request (AI)
- `npm run qa -- mcp-check --config <project-config-path>`
- `npm run qa -- help`

**Commands that need AI** (`explore`, `plan`, `requirements propose`, `ai-check --live`) use the one built adapter, OpenAI Responses, from the first enabled entry in `config/ai-providers.json`. They need, in the root `.env`, `AI_ENABLED=true` and the API key in the variable that entry names in `apiKeyEnvVar` (today `OPENAI_API_KEY`), plus a `config/ai-budget.json` file. The key is read only from `.env`, never from the shell environment, and is sent only to `https://api.openai.com/v1` or to an `https://` address you set in `.env` as `AI_PROVIDER_<ID>_BASE_URL` (DEC-047). Budget limits apply within one command; nothing is recorded between commands. CI never calls an AI provider.

## Roles and actors

A project config lists its `roles` (labels) and its `actors` (accounts). Each actor has one role, and several actors may share a role (DEC-051):

```json
{
  "roles": [
    { "roleId": "customer", "name": "Customer" }
  ],
  "actors": [
    {
      "actorId": "customer1",
      "name": "Customer 1",
      "roleId": "customer",
      "aliases": ["Alice"],
      "credentials": { "username": "MYAPP_CUSTOMER1_USERNAME", "password": "MYAPP_CUSTOMER1_PASSWORD" }
    },
    {
      "actorId": "customer2",
      "name": "Customer 2",
      "roleId": "customer",
      "credentials": { "username": "MYAPP_CUSTOMER2_USERNAME", "password": "MYAPP_CUSTOMER2_PASSWORD" },
      "publicKeys": []
    }
  ]
}
```

- `credentials` holds environment variable names, never values. Plans and tests use the placeholder `{{credential:<actorId>.<key>}}`.
- `publicKeys` lists the credential keys whose values are not secret. Without it, `username` is public, so tests may check or select a username shown on screen; everything else is secret. A password, secret or token can never be public.
- **Set `"publicKeys": []` when usernames are real people's email addresses:** public values may reach the AI provider.
- `aliases` are other names for the actor. List every name a journeys document uses for that account that is not its `actorId` or `name`, written as on the journeys' actor lines: for `**Actors:** Dispatcher, customer1` add `"Dispatcher"`, which also matches a step "As the dispatcher, …". Case is ignored. An alias can belong to only one actor. `requirements import` reports each name it cannot match.
- A requirement's `Role:` is a role ID; any actor with that role satisfies it. `requirements import` warns when no role has that ID.

A config without `actors`, whose roles hold the `credentials`, still works: each role is one actor with the same ID, and all of its credentials are secret. Details: [`docs/AUTHENTICATION_AND_CREDENTIALS.md`](docs/AUTHENTICATION_AND_CREDENTIALS.md) §3.

### Multi-actor scenarios

A planned scenario can list its `actors`; each step then names its actor. The generated test gives every actor a guarded browser context of its own, opened when the actor first acts and kept until the test ends, and names each step after its number and its actor (`[16] admin1: click button "Sign in"`). Each actor starts with a `goto` and signs in through its own steps with its own placeholders. A step can also act in a second tab of its actor (`page: "tab"`) or in a second signed-in browser of the same account (`page: "session"`), and a `save` can store a second value under its own name (`saveAs`). A check's title ends with its requirement IDs (`[37] admin1: expect text "…" (SD-021)`), or `(no requirement)`; a broken check no longer stops the test, and the run and `release report` list every failed step (tests approved before Phase 10 T4 keep their old titles and stop at their first failure).

- **`save`** reads a value from the screen. Its template is copied from the requirement text and has one slot, `<name>` or `{name}`: `Request <number> has been submitted.` saves `number`.
- **`{{saved:number}}`** is that value and **`{{run}}`** is a marker unique to each test run. Both work in typed values and expected text, for every actor.
- **Rows:** a step with `within` acts on, or checks, only the row or list item that contains a saved value or the run marker.
- **Addresses:** `/admin/requests/{{saved:number}}` opens a record, but only after the same actor has seen the value on its own screen, or to check that access is denied. Address checks compare the path only.
- **More checks:** hidden, disabled, field value, count (exact only for rows that hold the run's own data, or "at most N") and order.
- **`back`** presses the browser's Back button, and **`wait`** on a check opens the page again every second, for up to 10 seconds, until another actor's change shows.
- **`runMarkerLabel`** (optional, in the project config) is the label the marker starts with: 1 to 30 letters, digits, spaces or hyphens, with no space at either end. Default `qa-run`.

A scenario without actors works, and renders, exactly as before.

## Validating and approving tests

AI-planned tests reach CI in five steps (DEC-042, `docs/PHASE_6_PLAN.md`):

1. **Generate** candidates from a plan: `npm run qa -- generate --config <config> --plan <plan-id>`.
2. **Validate** them in three separate runs: `npm run qa -- validate --config <config> --plan <plan-id>`. Each scenario becomes `validated`, `needs-revision` or `blocked`.
3. **Read** each `validated` candidate file in `tests/candidates/` and check that its assertions match the documented requirements.
4. **Approve or reject**: `npm run qa -- approve --config <config> --scenario <SCN-…> --reviewer "<name>"` copies it into `tests/approved/`; `npm run qa -- reject --config <config> --scenario <SCN-…> --reviewer "<name>" --reason "<text>"` records why not.
5. **Commit** the approved files and the updated plan, then push. CI runs the approved tests of SauceDemo, Release Demo and Service Desk.

Candidates are never edited by hand. `validate` refuses a changed candidate file and `approve` refuses one changed since validation. Fix a bad candidate by re-planning, not by editing it.

CI gets role credentials from these GitHub Actions repository secrets (Settings → Secrets and variables → Actions), with the same values as your `.env` (the Service Desk values are in [`demo-apps/service-desk/README.md`](demo-apps/service-desk/README.md)):

- `SAUCEDEMO_STANDARD_USER_USERNAME`, `SAUCEDEMO_STANDARD_USER_PASSWORD`
- `SAUCEDEMO_LOCKED_OUT_USERNAME`, `SAUCEDEMO_LOCKED_OUT_PASSWORD`
- `RELEASE_DEMO_USERNAME`, `RELEASE_DEMO_PASSWORD`
- `SERVICE_DESK_CUSTOMER_USERNAME`, `SERVICE_DESK_CUSTOMER_PASSWORD`
- `SERVICE_DESK_CUSTOMER2_USERNAME`, `SERVICE_DESK_CUSTOMER2_PASSWORD`
- `SERVICE_DESK_ADMIN_USERNAME`, `SERVICE_DESK_ADMIN_PASSWORD`
- `SERVICE_DESK_WORKER1_USERNAME`, `SERVICE_DESK_WORKER1_PASSWORD`
- `SERVICE_DESK_WORKER2_USERNAME`, `SERVICE_DESK_WORKER2_PASSWORD`
- `SERVICE_DESK_AUDITOR_USERNAME`, `SERVICE_DESK_AUDITOR_PASSWORD`

A missing secret makes the tests that need it fail with "Environment variable … is not set".

## Release runs in CI

A release run can be started from GitHub Actions (DEC-050). CI never writes to the repository, so you bring its results back by hand:

1. Create the release locally (`npm run qa -- release create --config <project-config-path> --release <id>`), commit and push.
2. In GitHub, open **Actions → "Release run" → "Run workflow"**, choose the project and enter the release ID. The job runs `run --release <id>` and then `release report`, and fails when either fails.
3. When it finishes, download its artifact and extract it into a new folder outside the repository. Never extract it into `project-data/`: that would overwrite the local record. It holds `releases/<id>.json`, `releases/<id>-report.md`, and each run's `artifacts/<run>/results.json` and `logs/`.
4. `npm run qa -- release import-run --config <project-config-path> --release <id> --file <extracted releases/<id>.json>` adds only the new runs to your local record, after checking the file.
5. `npm run qa -- release report --config <project-config-path> --release <id>` writes the report you commit (the one in the download is only for reading).
6. Commit the release record and its report.

The workflow uses the same GitHub Actions secrets as CI: `RELEASE_DEMO_USERNAME` and `RELEASE_DEMO_PASSWORD` for `release-demo`; `SAUCEDEMO_STANDARD_USER_USERNAME`, `SAUCEDEMO_STANDARD_USER_PASSWORD`, `SAUCEDEMO_LOCKED_OUT_USERNAME` and `SAUCEDEMO_LOCKED_OUT_PASSWORD` for `saucedemo`; the twelve `SERVICE_DESK_*` secrets for `service-desk`, whose app the workflow starts itself. A missing secret makes the release run refused, and the job fails. The download is kept for 14 days. If you record a run locally while a CI run is going, that CI run's import may be refused; start a new Release run.

## Multi-actor demo (Service Desk)

`demo-apps/service-desk/` is a small local website with four roles and six accounts (customer1, customer2, admin1, worker1, worker2, auditor1). The project `project-data/service-desk` runs AI-planned tests against it (Phase 9 task P16): each actor signs in in its own browser context, and the request number is carried from one actor to the next (journeys J01 and J02 and the access rules). The earlier hand-written tests are in `tests/retired/`. CI runs the AI-planned approved tests, and the Release run workflow accepts the project `service-desk`. A separate pipeline test, `tests/integration/pipeline/service-desk-pipeline.test.ts`, plans the same journeys with a fake AI and shows that each bug switch below fails at the right actor's step.

Phase 9 task P17 ran the AI-planned approved tests against a version with ten planted bugs (`demo-apps/service-desk-v2/`). They found 1 of 10, so exit criterion 6 is not met; the score is in [`docs/demo/p17/SCORE.md`](docs/demo/p17/SCORE.md).

1. **Start the app** in its own terminal: `npm run demo:service-desk` (or `node demo-apps/service-desk/server.mjs`). It prints `Service Desk listening on http://localhost:4320`, keeps its data in memory and starts empty each time.
2. **Add twelve lines to `.env`**, one username and one password per account, with the values from the "Demo accounts" table in [`demo-apps/service-desk/README.md`](demo-apps/service-desk/README.md):
   ```
   SERVICE_DESK_CUSTOMER_USERNAME=…
   SERVICE_DESK_CUSTOMER_PASSWORD=…
   SERVICE_DESK_CUSTOMER2_USERNAME=…
   SERVICE_DESK_CUSTOMER2_PASSWORD=…
   SERVICE_DESK_ADMIN_USERNAME=…
   SERVICE_DESK_ADMIN_PASSWORD=…
   SERVICE_DESK_WORKER1_USERNAME=…
   SERVICE_DESK_WORKER1_PASSWORD=…
   SERVICE_DESK_WORKER2_USERNAME=…
   SERVICE_DESK_WORKER2_PASSWORD=…
   SERVICE_DESK_AUDITOR_USERNAME=…
   SERVICE_DESK_AUDITOR_PASSWORD=…
   ```
3. **Run the project** (after `npm run build`): `node dist/cli/index.js run --config project-data/service-desk/project.config.json`. The tests may run again and again against one app start; they check only their own request.
4. **Practise a failure with a bug switch** (PowerShell). Stop the app, then start it with one of the switches from the demo README:
   ```powershell
   $env:SERVICE_DESK_BUG='no-worker-notification'; node demo-apps/service-desk/server.mjs
   ```
   It prints `WARNING: demo bug 'no-worker-notification' is active …`. In a second terminal, run the project as in step 3: the run fails, and its "Failed tests:" list names the actor's step that failed, for example `failed at step: worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}"`. With `run --release <id>`, `release report` shows the same step on its `REGRESSION:` line. Afterwards stop the app, clear the switch with `Remove-Item Env:SERVICE_DESK_BUG` and start it again.

   **Before you use `run --release` here:** the newest Service Desk release is now `p17-v2`, and its latest run already failed SCN-0002, SCN-0005 and SCN-0010. `release create` always compares with the newest release, so a bug switch that fails SCN-0005 or SCN-0010 shows as "still failing"; since Phase 10 T4 it is also a `NEW FAILURE:` when it fails at a step other than the one `p17-v2` recorded, as each switch in the table below does. Record no runs in `p17-v2` (see [`docs/PHASE_9_CLOSE_REVIEW.md`](docs/PHASE_9_CLOSE_REVIEW.md) section 3). To see `REGRESSION:` lines again, first record a release with a clean V1 run, then the bug-switch release after it.

| `SERVICE_DESK_BUG` | Failing test | Failing step |
|---|---|---|
| `no-worker-notification` | SCN-0005 | `worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}"` |
| `rejected-visible-to-worker` | SCN-0010 | `worker1: expect row containing "{{saved:number}}" hidden, opening the page again while waiting` |
| `wrong-booking-time` | SCN-0005 | `customer1: expect text "Booked time: 10:00"` |

## Project Structure

```
ai-qa-platform/
├── src/              # Platform source code
├── tests/
│   ├── unit/         # Platform unit tests
│   ├── integration/  # Platform integration tests
│   └── fixtures/     # Runner test fixtures
├── config/           # AI provider and budget files (ai-providers.json, ai-budget.json)
├── demo-apps/        # The local demo apps: the Release Demo, Service Desk, and Service Desk V2 (demo-apps/service-desk-v2/, used only in P17)
├── project-data/     # Target application projects
├── dist/             # Compiled output (excluded from Git)
└── docs/             # Project documentation
```

## License

UNLICENSED - Private project
