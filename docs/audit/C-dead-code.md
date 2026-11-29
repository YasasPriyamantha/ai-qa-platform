# Audit C: dead code and maintainability (clean-up proposal)

**Date:** 2026-11-29 · **Commit:** `c0d51ca` (working tree clean apart from `docs/audit/`) · **Scope:** `src/` (84 files, 28,833 lines) and the tests that use it.
**Review only.** Nothing in the repository was changed apart from creating this file. All scripts and the trial deletion ran in a scratch folder outside the repository.

## Summary

- **Production entry points:** `src/cli/index.ts` (`npm run qa`, which CI uses) and `playwright.config.ts`. Nothing in `project-data/`, `demo-apps/` or `tests/fixtures/` imports `src/`.
- **Reachability:** `src/` has 917 top-level declarations. **193 can't be reached from either entry point** (181 of them exported). They are about 4,550 lines including their doc comments.
- **Proposal:** **DELETE about 4,000 lines of `src/` (14%)** in six groups (D1–D6). I checked this by applying the whole DELETE list to a copy of `src/` and type-checking it. Production code compiled. The only errors were 11 imports that became unused, which a clean-up task would also remove. There were no missing-symbol errors. After the deletion `src/` would have 82 files and 24,820 lines.
- **Tests that go with it:** `tests/unit/model-providers/ledger.test.ts` and `tests/unit/model-providers/validation.test.ts` go entirely, and 24 more files lose part of their content. That is about **422 of 2,024 test cases and about 5,100 of 39,709 test lines**.
- **KEEP for now (about 660 lines):** project creation, proposal listing and editing, and the registry and document read helpers. These match Phase 8 screens. Decide on them when the Phase 8 scope is written.
- **MOVE (126 lines):** `createFakeAdapter` is test code in `src/`; move it into `tests/`.
- **A decision is needed first.** DEC-039 says code for deferred features is "kept but frozen … removed only by a later explicit decision". That covers D1 (the ledger) and D3 (multi-provider scaffolding), so they need a new decision record (DEC-044, written by you). D2, D4, D5 and D6 aren't deferred features. They only need a scheduled clean-up task (AGENTS.md scope rule 10).

## How this was checked

1. **Symbol graph.** TypeScript 7 is the native compiler and has no JavaScript API, so I wrote a Node script for this audit (kept in the scratch folder, not in the repository). It strips comments, string contents and regex literals. Then it splits each file into top-level declarations, resolves every named import through the `index.ts` barrels to the file that defines the name, and records which other declarations each one references. Reachability starts from every declaration in the two entry points. A barrel re-export alone doesn't count as use.
2. **Manual confirmation** with searches for each large candidate: `ledger.ts`, `validation.ts`, `validateRequest`, `SchemaRegistry`, `convertSchemaForProvider`, `createFakeAdapter`, `createProject`, `resolveProviderSecret`, the registry mutators and others. I found no dynamic or string-based access. The only dynamic imports are `adapter-interface.ts:275-315`, inside `createFakeAdapter`.
3. **Trial deletion.** I copied `src/` to the scratch folder, removed every DELETE declaration and its re-exports, and ran `tsc --project tsconfig.build.json --noEmit`. The result was 11 errors, all TS6133, TS6192 or TS6196 (unused imports), and none of the "cannot find" kind. Then I type-checked the copied `tests/` against the reduced `src/`. The 26 test files named below failed, and no others did.
4. **Test impact** was counted per `it(…)` block that refers to a DELETE symbol. It is approximate: it doesn't count shared setup or helpers.
5. **Line counts** include each declaration's doc comment. File sizes are from `wc -l`.

## The earlier scan's claims

| Claim | Verdict | Evidence |
|---|---|---|
| `ledger.ts` (960 lines) is imported only by `model-providers/index.ts` and used only by tests | **Confirmed** | Only importers: `src/model-providers/index.ts:298-332` and `tests/unit/model-providers/ledger.test.ts:28`. The only mentions of "ledger" in `ai-check-command.ts:10`, `loop.ts:54` and `budget.ts:646` are comments saying it isn't used. |
| `model-providers/validation.ts` (476 lines) has no production importer | **Confirmed** | Only `index.ts:186-193` and `tests/unit/model-providers/validation.test.ts` |
| About 450 exports are used only by tests or barrels | **Partly.** The figure is 404 by my count, and fewer than half of them are dead. | 404 exported names have no production importer outside their own file. 181 of them are dead. The other 223 are used inside their own file (mostly types), so only the `export` keyword is unneeded. That isn't dead code. |
| "Most of `projects/service.ts`" | **Partly** | 5 of its 14 declarations are dead, but they are 333 of its 655 lines (`createProject` alone is 225). |
| Large files | **Confirmed** | After the proposed deletion: `registry.ts` 1,813→1,574, `parser.ts` 1,270→1,204, `phase2-loader.ts` 1,168→1,121, `proposals.ts` 1,612 (unchanged, KEEP items) |
| No ESLint or Prettier | **Confirmed** | No config files and no dependency. `tsconfig.json` has `noUnusedLocals`, but it can't detect unused **exports**. |
| `readPlanFiles` lives in `approve-command.ts` but release code uses it | **Confirmed, and wider** | `release-command.ts:18` (used at `:64`, `:112`, `:207`). Four more places read or write plan files separately (maintainability item 1). |

## Candidates

"Used by" means: **prod** = reachable from an entry point; **tests** = only tests import it; **nobody** = only a barrel re-exports it.

### D1. Frozen usage ledger and per-attempt reservations: DELETE after DEC-044 (1,066 lines)

| Candidate | Lines | Used by | Kept on purpose by a decision? | Recommendation |
|---|---:|---|---|---|
| `src/model-providers/ledger.ts` (whole file: persistence, lock file, reset, safety checks) | 960 | tests | **Yes.** DEC-038 is the design. DEC-039 §4 freezes it ("the code stays, but it is not wired in or extended"), and DEC-039's consequences say "removed only by a later explicit decision". | **DELETE after DEC-044.** It has never been wired in (DEC-039 context). `PHASE_3_PLAN.md:16` records open defects: the two-process lock test is skipped on Windows, stale-lock recovery doesn't check whether the lock owner is still alive, and reservations are counted per request, not per attempt. Reviving it would mean rework anyway. DEC-039 revisits the ledger only "if CI or concurrent AI sessions are introduced", and Phase 8 (local UI, release triggers) plans neither. Git keeps the code at `c0d51ca`. |
| `budget.ts:297` `ReservationResult`, `:617` `isWindowExpired` (only caller `ledger.ts:29`), `:669` `generateReservationId` | 39 | tests / ledger | DEC-039 §4 | DELETE with the ledger |
| `usage.ts:313` `createReservation`, `:331` `reconcileReservation` | 53 | tests | DEC-038 per-attempt reservations (frozen) | DELETE |
| `estimation.ts:480` `calculateTotalReservation` | 13 | tests | same | DELETE |

### D2. Message and request validation that was never wired in: DELETE (734 lines)

| Candidate | Lines | Used by | Decision? | Recommendation |
|---|---:|---|---|---|
| `src/model-providers/validation.ts` (whole file: `validateMessage`, `validateMessageSequence`, `validateToolCorrelation`, …) | 476 | tests | None. It is a Task 3.2 contract that no DEC names. | **DELETE** |
| `request.ts:437` `validateRequest`, with `:531` `validateMessageOrder`, `:144` `validateExternalToolSchema`, `:176` `validateToolParameterSchema`, `:127` `isPlainObject`, `:422` `RequestValidationResult` and `:604` `DEFAULT_REQUEST_OPTIONS`; plus the optional adapter member `validateRequest?` (`adapter-interface.ts:194`), which nothing calls | 257 | tests | DEC-037 states the rule "plain JSON Schema objects are rejected". Live code already enforces it: `extractJsonSchema` (`request.ts:213-221`) throws, and it is called through `convertCanonical` (`openai-adapter.ts:256-265`, used at `:148` and `:251`). | **DELETE.** The lifecycle never validates requests (`lifecycle.ts` has no call to it). |

### D3. Multi-provider scaffolding (DEC-034 target, deferred by DEC-039 §3): DELETE after DEC-044 (690 lines)

| Candidate | Lines | Used by | Decision? | Recommendation |
|---|---:|---|---|---|
| `schema.ts:323` `SchemaRegistry`, `:597` `convertSchemaForProvider` and its helpers (`:699-826`), the `SchemaConversion*` types (`:275-321`) | 340 | tests | DEC-037 "Implementation" lists a provider schema-conversion interface. DEC-034 is the target architecture. DEC-039 freezes deferred-feature code. | **DELETE after DEC-044.** The OpenAI adapter uses `extractJsonSchema` directly. A second adapter would be written against its own SDK when it is needed, and this code has never run against a second provider. |
| `config-conversion.ts:165-282` (`convertProviderConfigEntries`, `getSuccessfulConfigs`, `isCapabilitySupported/Unsupported/Unknown`, `requireCapability`, `categorizeSchemaKeywords`) | 118 | tests | DEC-034 | DELETE |
| `model-providers/types.ts:264` `isValidProviderKeyName`, `:287` `providerIdentitiesMatch` | 25 | tests | DEC-034 key naming | DELETE |
| `provider-secrets/secret-resolver.ts:145-246` (`resolveProviderSecret`, `isAiProviderEnabled`, `getProviderConfig`, `getAvailableProviderIds`, `getResolutionWarnings`); `provider-secrets/types.ts:139-203` (`SecretResolutionResult/Error/ErrorCode`, `LegacyKeyWarning`, `ProviderSecretMap`); `config-loader.ts:244` `findProvider`; `secure-store.ts:143` `createSecureStore`; `child-env-filter.ts:118` `createFilteredChildEnvFromContext` | 207 | tests / nobody | DEC-034's credential design is implemented by the live `createSecretResolutionContext` (`secret-resolver.ts:39`). These are unused alternatives. | DELETE. `resolveProviderSecret` repeats the checks of `runRequestGate` (item 3). |

### D4. Unused predicates, builders and error classes: DELETE (501 lines)

| Candidate | Lines | Used by | Decision? | Recommendation |
|---|---:|---|---|---|
| `messages.ts:17` `MessageRole`; `:295-474` `isSystemMessage`, `isUserMessage`, `isAssistantMessage`, `isToolResultMessage`, `extractToolCalls`, `hasToolCalls`, `getAssistantText`, `hasRefusal`, `getRefusalReason`, `systemMessage`, `assistantTextMessage`, `assistantToolCallMessage` | 147 | tests / nobody | none | DELETE |
| `errors.ts:240-314` (`isRateLimitError`, `isQuotaError`, `isContextLengthError`, `isDefinitelyNotRetryable`, `hasAmbiguousRetrySafety`, `isRetryable`, `requiresBackoff`), `:653` `ProviderException` | 67 | tests | none | DELETE |
| `response.ts:250-289` (`isSuccessResponse`, `isErrorResponse`, `successResponse`, `errorResponse`) | 37 | tests | none | DELETE |
| `usage.ts:58` `isUnknownUsage`, `:376` `addUsageValues`, `:386` `hasCompleteUsage` | 26 | tests | none | DELETE |
| `budget.ts:324` `NoBudgetConfiguredError`, `:339` `BudgetExceededError`, `:719` `BudgetConfigLoadError` (never thrown), `:710` `DEFAULT_BUDGET_CONFIG_PATHS` (marked `@deprecated`), `:824`/`:833` `isBudgetConfigSuccess/Error` | 69 | tests / nobody | DEC-038 defines the error *codes*, and the live `loadBudgetConfig` returns them as data | DELETE |
| `estimation.ts:426` `quickSizeCheck` | 36 | tests | none | DELETE |
| `schema.ts:827-870` `isValidStructuredOutput`, `isInvalidJsonOutput`, `isSchemaInvalidOutput`, `isRefusalOutput`, `isIncompleteOutput` | 40 | tests | none | DELETE (see the test notes below) |
| `adapter-interface.ts:133` `isAdapterError` | 6 | tests | none | DELETE |
| `child-env-filter.ts:139` `getFilteredVariableNames`, `:178` `checkPreservedWindowsVariables` | 69 | tests | DEC-019 and DEC-040 require filtering, which the live `createFilteredChildEnv` (`:65`) does. These two are diagnostics. | DELETE |
| `application/version.ts:5` `PLATFORM_NAME`, `:7` `getVersionInfo` | 4 | tests | none | DELETE |

### D5. Requirements: duplicate or parallel code: DELETE (741 lines)

| Candidate | Lines | Used by | Decision? | Recommendation |
|---|---:|---|---|---|
| `registry.ts:1548` `registerRequirement`, `:1617` `updateRequirement`, `:1719` `retireRequirement`, `:1115` `ChangeOperationType` | 239 | tests. Their own doc comment says "@internal Exported for testing only" (`registry.ts:1546`). | none | **DELETE.** They are a second copy of rules that production runs in `applyRequirementChange` (`:1184-1523`) and `applyImportPlan` (`:1023-1106`). Their tests therefore prove things about code that production never runs (item 4). |
| `requirements/validation.ts:845` `validateRequirementsForProject` and its types (`:741-823`), `:552` `SourceReferenceValidationContext`, `:719` `validateSourceReference`, `:40` `RequirementValidationError`, `:110` `isValidRequirementId`, `:411` `isValidNegativeCase`, `:423` `assertValidRequirement`, `:501` `isStructurallyValid`, `:526` `isValidButUnresolved` | 365 | tests / nobody | none. Import validation goes through `importRequirements`. | DELETE |
| `parser.ts:407` `parseRequirementDocument`, `:1213` `isValidRequirementIdFormat`, `:1227` `getWarnings`, `:1241` `getDiagnosticsForRequirement` | 66 | tests / nobody | `PHASE_5_PLAN.md:79` said to reuse `parseRequirementDocument`, but the CLI path parses the snapshot inside `importRequirements` | DELETE |
| `requirements/types.ts:264` `RequirementRegistry`, `:373` `Proposal`, `:463` `RequirementChangeType` | 71 | nobody (only re-exported) | none | DELETE. They parallel the live `RequirementRegistryWithHistory` (`registry.ts:104`) and `ProposalRecord` (`proposals.ts`), the kind of duplicate contract AGENTS.md rule 3 forbids. |

### D6. Small project and document leftovers: DELETE (128 lines)

| Candidate | Lines | Used by | Decision? | Recommendation |
|---|---:|---|---|---|
| `documents/service.ts:586` `verifySnapshot` | 30 | tests | none | DELETE |
| `projects/service.ts:641` `resolveProjectPath` | 23 | tests | none | DELETE |
| `phase2-loader.ts:273` `isValidEnvVarName` (wraps `validateEnvVarName`, `:303`), `:500` `checkRoleCredentialPresence` | 47 | tests | `AUTHENTICATION_AND_CREDENTIALS.md:125` documents `checkRoleCredentialPresence`. `run` uses `checkCredentialPresence` (`run-command.ts:154`). | DELETE, and update that doc line |
| `projects/storage.ts:120` `getDocumentSnapshotPath`, `:135` `getRelativeSnapshotPath` | 28 | tests | none. Live code uses `resolveDocumentSnapshotPath` (`:184`). | DELETE |

### K. KEEP until the Phase 8 scope is decided (about 660 lines)

| Candidate | Lines | Used by | Reason |
|---|---:|---|---|
| `projects/service.ts:271` `createProject` (with `:95` `CreateProjectInput`, `:234` `cleanupWorkspace`), `:609` `projectExists`; needs `loader.ts:55` and `phase2-config.ts:114` `Phase2ProjectConfig` | ~360 | tests. Also fixture setup in `tests/integration/requirements/two-version-import.test.ts` and `tests/unit/projects/isolation.test.ts`. | Phase 8 exit criterion "a user can manage a project … through the local UI" (`IMPLEMENTATION_PLAN.md:953`) and task 3, "screens for projects" (`:946`) |
| `proposals.ts:822` `listProposals`, `:1472` `editProposedRequirement` (+ `EditOptions`), `:1585` `getProposalSummary` (+ `ProposalSummary`) | 203 | tests | Phase 8 task 3, the "requirement/test-plan review" screen. The CLI review only accepts or rejects. |
| `registry.ts:269-310` `isActiveId`, `getActiveRequirements`, `getRetiredRequirements`; `:1778-1816` `getRequirementHistory`, `getAllRequirementIds`, `getRegistryStats` | 71 | tests (two are assertions in `two-version-import.test.ts:263-267`, `:346`, `:434`) | Phase 8 requirement screens |
| `documents/service.ts:525` `getDocument`, `:540` `getAllDocuments` | 28 | tests | Phase 8 "document upload" screen |

**Rule:** if the Phase 8 plan doesn't name a caller for an item here, delete it in the same clean-up (DEC-039 §6).

### SIMPLIFY LATER

- **MOVE to `tests/`:** `adapter-interface.ts:202` `FakeAdapterBehavior` and `:242` `createFakeAdapter` (126 lines), used by `lifecycle.test.ts` and `adapter-interface.test.ts`. This test double sits in `src/` and uses dynamic imports (`:275-315`) to avoid a module cycle.
- **Duplicate names and wrappers** that are live but redundant: see maintainability item 9.
- **223 exported names used only in their own file** (mostly types): drop the `export` keyword when a file is next touched. Not worth a separate task.

## DELETE list: totals and tests that go with it

| Group | `src` lines | Needs DEC-044? |
|---|---:|---|
| D1 ledger and reservations | 1,066 | yes |
| D2 message and request validation | 734 | no |
| D3 multi-provider scaffolding | 690 | yes |
| D4 unused predicates, builders, error classes | 501 | no |
| D5 requirements duplicates | 741 | no |
| D6 project and document leftovers | 128 | no |
| Barrel re-export lines for these names | ~150 | – |
| **Total** | **≈4,010** (trial deletion: 28,833 → 24,820 lines, 84 → 82 files) | |

`model-providers/` plus `provider-secrets/` would shrink from 10,553 to about 7,500 lines.

**Imports left unused by the trial deletion** (remove them in the same task): `config-conversion.ts:16-17`, `schema.ts:18`, `child-env-filter.ts:17`, `secret-resolver.ts:15`, `:22`, `requirements/parser.ts:19`, `:29`, `requirements/validation.ts:17`, `:20`, `:21`.

**Test files** (cases that call a DELETE symbol / all cases in the file, with approximate lines):

| Test file | Cases | ≈ Lines | Notes |
|---|---:|---:|---|
| `tests/unit/model-providers/ledger.test.ts` | 83/83 | 1,262 (whole file) | Also removes the source of stray `.test-ledger-*` folders (`.gitignore`) |
| `tests/unit/model-providers/validation.test.ts` | 32/32 | 418 (whole file) | |
| `tests/unit/model-providers/request.test.ts` | 51/60 | 577 | Keep the `isExternalToolSchema` (`:605`) and `isCanonicalSchema` (`:629`) blocks |
| `tests/unit/requirements/registry.test.ts` | 29/99 | 369 | Blocks `:287`, `:335`, `:501`, `:562`, `:2168`, `:2409`. See the note below. |
| `tests/unit/requirements/parser.test.ts` | 9/75 | 375 | Blocks `:1384` and `:2290`. Move the snapshot-resolution checks onto `parseRequirementContent` or the import path if they aren't covered there. |
| `tests/unit/requirements/validation.test.ts` | 27/110 | 359 | |
| `tests/unit/model-providers/schema.test.ts` | 27/78 | 346 | Blocks `:559`, `:690`, `:811`; other tests use the guards only to narrow types |
| `tests/unit/model-providers/usage.test.ts` | 22/35 | 258 | |
| `tests/unit/model-providers/messages.test.ts` | 29/35 | 194 | |
| `tests/unit/provider-secrets/secret-resolver.test.ts` | 13/30 | 150 | |
| `tests/unit/model-providers/config-conversion.test.ts` | 12/27 | 119 | |
| `tests/unit/model-providers/budget.test.ts` | 13/68 | 113 | |
| `tests/unit/model-providers/errors.test.ts` | 19/60 | 96 | |
| `tests/unit/model-providers/adapter-interface.test.ts` | 6/24 | 84 | `isAdapterError` used for narrowing |
| `tests/unit/model-providers/response.test.ts` | 7/19 | 72 | |
| `tests/unit/model-providers/types.test.ts` | 14/24 | 60 | |
| `tests/unit/projects/storage.test.ts` | 5/22 | 43 | |
| `tests/unit/documents/service.test.ts` | 3/60 | 42 | |
| `tests/unit/projects/phase2-loader.test.ts` | 6/130 | 41 | |
| `tests/unit/provider-secrets/child-env-filter.test.ts` | 4/38 | 39 | |
| `tests/unit/model-providers/estimation.test.ts` | 4/29 | 32 | |
| `tests/unit/projects/service.test.ts` | 3/67 | 32 | |
| `tests/unit/projects/isolation.test.ts` | 2/39 | 20 | |
| `tests/unit/model-providers/lifecycle.test.ts` | 1/71 | 13 | `hasAmbiguousRetrySafety` used as an assertion |
| `tests/unit/provider-secrets/config-loader.test.ts` | 2/14 | 9 | |
| `tests/unit/version.test.ts` | 2/3 | 8 | |
| **Total** | **≈422 of 2,024** | **≈5,100** | |

**Conditions for deleting tests without weakening coverage (AGENTS.md rule 6):**
- Where a test uses a deleted helper **only to narrow a type or assert**, rewrite the line rather than delete the test. This applies to `schema.test.ts` (output guards), `adapter-interface.test.ts` (`isAdapterError` → `!result.success`) and `lifecycle.test.ts` (`hasAmbiguousRetrySafety` → compare `retrySafety`).
- `registry.test.ts:2168` "Public mutator validation" and `:2409` "History status field" test rules only through the test-only mutators. Before deleting them, confirm that the same rules are asserted through `applyRequirementChange` ("Safe public mutation API", `:3140`), and move any missing assertion there. Retired-ID reuse is already covered through import (`:1026`, `:1606`).
- Documents to update in the same task: `AUTHENTICATION_AND_CREDENTIALS.md:125` and `ARCHITECTURE.md:110` (the ledger is "frozen"). DEC-038 gets a superseded note through DEC-044.

**Draft DEC-044 for you to edit (I didn't touch `DECISIONS.md`):** "Remove the frozen usage ledger, cross-process locking and per-attempt reservation code (DEC-038 persistence and locking sections, frozen by DEC-039 §4), and the unused multi-provider schema-conversion and capability helpers (DEC-034/DEC-037 implementation notes). DEC-034 stays the target architecture and DEC-038's design stays the reference. If CI, concurrent AI sessions or a second provider need them, they are re-implemented then; the old code is in Git at `c0d51ca`."

**Suggested order:** (1) one clean-up task for D2, D4, D5, D6 and the `createFakeAdapter` move (about 2,100 `src` lines, no decision needed); (2) DEC-044, then D1 and D3 (about 1,750 lines); (3) the K items at Phase 8 scoping.

## Maintainability problems (ranked)

1. **Plan files have no owning module.** Reading and writing `specs/candidates/*.json` is written five times, and release code imports it from a CLI file. `approve-command.ts:34-41` (`readPlanFiles`) and `:72-80` (`savePlans`) are imported by `release-command.ts:18`; separate copies are in `validate-command.ts:46-51` and `:120`, `planning/generator.ts:235-237` and `:273`, and `planning/planner.ts:137-143`. Any change to plan storage touches five files, and the Phase 8 API needs the same operations. Fix: `src/planning/plan-store.ts` (`listPlans`, `loadPlan`, `savePlans`).
2. **Workflow rules live in CLI handlers that print and return exit codes.** The approval rules and copy are in `approve-command.ts:81-160`; review, retire moves and rollback in `release-command.ts:98-188` (rollback `:139-166`); the three-run orchestration and verdicts in `validate-command.ts:35-131`; exploration orchestration in `explore-command.ts:46-187`. Phase 8 task 2 is "a local API layer that calls existing application services" (`IMPLEMENTATION_PLAN.md:945`), but these four workflows have no service to call. Fix at the start of Phase 8: extract functions that return result objects and keep the CLI as a printer.
3. **AI preconditions are checked in three live places, and a dead fourth.** They are in `cli/ai-setup.ts:21-46`; again in `cli/ai-check-command.ts:68-131`, which rewrites the same sequence with prints instead of calling `loadAiSetup`; and again in `lifecycle.ts:376-553` (`runRequestGate`). The gate re-checks the placeholder key at `:451` even though `getEnvSecret` already rejects placeholders (`env-parser.ts:193-196`). The dead fourth copy is `secret-resolver.ts:145-212`. DEC-038 requires the gate. The other copies mean that changing a rule, such as "only openai-responses" (`ai-setup.ts:43`), takes three edits. Fix: `ai-check` calls `loadAiSetup`, or a variant that also returns diagnostics.
4. **Registry mutation is written three times, and tests cover the copy production doesn't use.** The three versions are `applyImportPlan` (`registry.ts:1023-1106`), `applyRequirementChange` with `applyRetireChange` (`:1184-1523`), and the test-only mutators (`:1548-1777`). `createHistoryVersion` is called from five places (`:1064`, `:1379`, `:1484`, `:1661`, `:1752`). `importRequirements` is one 340-line function (`:547-886`). Fix: delete the test-only copy (D5) and share one "apply a versioned change" helper between import and single changes.
5. **There are two ways to find a project, and they apply different rules.** CLI commands load by config path (`loadPhase2ProjectConfig`, `phase2-loader.ts:579`). The requirements and proposals APIs take a `projectId` and load the project again with `loadProject` (`service.ts:490`), passing `projectDataRoot: dirname(workspace)` (`proposer.ts:167`, `proposal-command.ts:108`; calls at `proposals.ts:537`, `:730`, `registry.ts:556`, `:1192`). That second load re-reads and re-validates the config, and it refuses a folder whose name differs from `projectId` (`service.ts:584-589`). The path loaders (`loader.ts`, `phase2-loader.ts`) don't check this. So `requirements import/propose/review` reject a folder name that `run`, `plan` and `release` accept. I read this in the code but didn't run it. There is also a third loader, `loadProjectConfig` (`loader.ts:66`), used through the Playwright config (`environment.ts:73`). Fix: pass the already-loaded config or workspace into the requirements and proposals APIs.
6. **Very long functions.** 47 functions are 80 lines or longer. The worst are `parser.ts:614-1007` `parseRequirementBody` (394), `reporting/status-model.ts:119-482` `reconcileRunResult` (364), `registry.ts:547-886` `importRequirements` (340), `proposals.ts:1006-1270` `acceptProposedRequirement` (265), `cli/args.ts:116-368` `parseArgs` (253), `lifecycle.ts:569-801` `executeRequest` (233), `process-manager.ts:122-341` `launchPlaywrightProcess` (220), `proposals.ts:530-712` `createProposal` (183) and `process-cleanup.ts:192-369` `terminateUnix` (178). Split them when a task touches them; `parseRequirementBody` and `importRequirements` first.
7. **Barrels hide unused code, and nothing checks for unused exports.** `model-providers/index.ts` (352 lines) re-exports 270 names, and production uses none of 110 of them. `requirements/index.ts` re-exports 114 (32 unused) and `provider-secrets/index.ts` 40 (15 unused). `noUnusedLocals` (`tsconfig.json`) doesn't report exports, and there is no linter. Production code imports both through barrels and through deep paths (`proposer.ts:28` → `documents/service.js`; `release-command.ts:11` → `documents/atomic-fs.js`; `release.ts:14-15` → `documents/index.js`). This is how about 4,000 lines piled up. Fix: after the clean-up, add an unused-export check to CI. That needs a dependency decision (for example knip) or a small script like the one used here.
8. **Shared infrastructure sits inside feature modules.** The atomic JSON writer for plans and releases is `atomicWriteRegistry` in `documents/atomic-fs.ts` (used at `approve-command.ts:76`, `validate-command.ts:120`, `generator.ts:273`, `release-command.ts:11`), while `generator.ts:205-209` does its own temp-file-and-rename. Path safety lives in `projects/` but `documents/` and `requirements/` depend on it (`atomic-fs.ts:28`, `documents/service.ts:47`, `proposals.ts:30`). The SHA-256 helper is in `documents/service.ts:142`, with a private copy at `registry.ts:517` and inline versions at `approve-command.ts:95`, `:147` and `planning/validator.ts:80`. The exit codes are defined in `run-command.ts:54-55` and imported by all 11 other CLI files. Fix: a small `src/shared/` (atomic write, path safety, hash) when these files are next changed.
9. **Compatibility aliases hide which function is the real one.** `isPathContained` is in `path-safety.ts:84`, with a wrapper at `service.ts:197`. `isRelativePathContained` is in `path-safety.ts:130`, with a wrapper at `loader.ts:55`. `projects/index.ts` exports the wrappers (`:36`, `:99`) and also the originals under the aliases `isPathContainedShared` and `isRelativePathContainedShared` (`:117-118`). `PROJECT_ID_PATTERN` is exported twice (`:103`, and `:123` as `PROJECT_ID_VALIDATION_PATTERN`). The requirement ID format has three checkers: `validateRequirementId` (`validation.ts:71`), `isValidRequirementId` (`:110`, dead) and `isValidRequirementIdFormat` (`parser.ts:1213`, dead). Fix: keep one name each; behaviour doesn't change.
10. **The adapter registry is global, mutable state.** `globalAdapterRegistry` (`adapter-interface.ts:373`) is filled at `ai-check-command.ts:138`, `exploration/loop.ts:201`, `planning/planner.ts:207` and `requirements/proposer.ts:98`, and read by `lifecycle.ts:622`. That makes it a hidden input to `executeRequest`. In a long-running Phase 8 server, two operations running together would overwrite each other's adapter, because the last one registered for a type wins. Fix: pass the adapter in `LifecycleContext`.

## Not verified and limitations

- I didn't run Vitest on the reduced copy. The deletion was checked by type-checking only: production compiled, and exactly the 26 test files listed failed to compile.
- The symbol graph is my own static analysis, not the compiler's. It would miss property access by computed string, and I found none. It treats a declaration as used if a live declaration mentions its name, so a type mentioned only by another type counts as used. If anything, that under-reports dead code.
- The test line counts are per `it(…)` block plus the two whole files. They don't count shared fixtures that might also become unused.
- Item 5 (the folder-name rule) comes from reading the code. I didn't reproduce it.
- I didn't check the git history of each candidate. Whether a candidate is "kept on purpose" is judged only from `docs/DECISIONS.md` and the current plans.
