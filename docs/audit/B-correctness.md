# Audit B: correctness (wrong results, corrupted state, failures reported as success)

**Date:** 2026-11-28/29 · **Scope:** review only; nothing in the repository was changed except this file. **Commit:** `c0d51ca`.

## How this was tested

- **Workspace:** a copy of `project-data/release-demo` in a temp folder under `os.tmpdir()`
  (`%TEMP%\claude\…\scratchpad\audit\project-data\release-demo`), with a `node_modules` junction to the repository's, the same way `tests/integration/cli/validate.test.ts` does it. It started from the **V1** requirements (snapshot `documents/sources/6b8f32f9….md`), the copied `observations/` and the hand-written `smoke.spec.ts`.
- **CLI:** the real `node dist/cli/index.js …` (after `npm run build`), run from the repository root (the runner needs `playwright.config.ts` there) with `--config <temp copy>`. Below, `qa` means `node dist/cli/index.js` and `$C` means the temp copy's `project.config.json`.
- **No live AI:** `plan` ran through `executePlanCommand` with a fake OpenAI client (the technique of `tests/unit/planning/plan-command.test.ts`), replaying the scenarios of the committed plans; `rootDir` pointed at a temp `.env` with a fake key.
- **Apps:** `npm run demo:v1` / `demo:v2` (`node demo-apps/release-demo/server.mjs v1|v2`), plus throwaway copies in the temp folder: V2 with the planted regression re-introduced (`Password is required` without the full stop; the repository's V2 has it fixed since R5), a V2 that stops accepting connections after N requests, and a V2 that delays every response by 1.5 s. All servers were stopped afterwards.
- **States used for branching** (fresh copies per experiment):
  - **V1 state:** V1 imported; two plans generated and validated three times; all eight scenarios approved (temp IDs SCN-0001…0008; temp SCN-0006/0007/0008 correspond to the repository's SCN-0009/0010/0011); `release create v1`; `run --release v1` (9 passed).
  - **V2-created state:** V2 document imported; `release create v2`: DEMO-003 retired, DEMO-004 changed, DEMO-005 new; SCN-0006/0007/0008 pending.
  - **V2-final state:** reviews done (confirm DEMO-003 and DEMO-004, retire SCN-0006 and SCN-0008, keep SCN-0007); new V2 tests planned, generated, validated, SCN-0011 (sign out) and SCN-0013 (empty title) approved, two duplicates rejected; `run --release v2` passed; `release report v2` PASS.

## Findings (most severe first)

Severity: **BLOCKING** means wrong results or a false PASS in normal use. **LATER** means a real bug that needs an unusual condition. **NIT** means minor. "Suspected" means not reproduced.

---

### 1. BLOCKING: a failed `requirements import` still advances the document version, so `release create` marks every requirement `missing` and hides regressions

**Where:** `src/cli/requirements-command.ts:56` (ingest runs before the import) and `:67-70` (nothing is undone on failure); `src/releases/release.ts:147-151` (`missing` means the source hash differs from the document's *current* version).

**Steps (from the V1 state):**
1. Append a second `## DEMO-001: Duplicate` section to `docs/requirements.md`.
2. `qa requirements import --config $C --document release-demo-requirements` exits 1 with "Import failed: the document has parse errors; **the registry was not changed**". But `documents/documents.json` now has 2 versions, and the never-imported one is current.
3. `qa release create --config $C --release v2` exits 0:
   ```
   DEMO-001: missing, pending confirmation   … DEMO-004: missing, pending confirmation
   Unchanged requirements: 0
   Affected tests (pending review): SCN-0001 … SCN-0008 (all 8)
   ```
   The record is permanent (a release is never overwritten).
4. Consequence: confirm and keep everything, start the V2 copy with the planted regression, then run `qa run --release v2` and `qa release report --release v2`:
   ```
   Tests: 6 still passing, 3 newly failing
   Result: FAIL (0 regression(s))
   | SCN-0004 … | passed | failed | newly failing: affected by requirement change (DEMO-002 (missing)) |
   ```

**Actual:** wrong classification of all requirements, 8 needless reviews, and the planted regression reported as "affected by requirement change". **Expected:** `documents.json` unchanged after a failed import, DEMO-001…004 `unchanged`, SCN-0004 a **regression**. (If the user fixes the document and re-imports *before* `release create`, it recovers; verified.)

**Smallest fix:** in `importDocument`, keep the document registry as loaded before `ingestDocument` and write it back when `importRequirements` fails. The content-addressed snapshot file can stay.

**Same root cause (suspected, from reading the code):** `requirements propose` (`src/cli/proposal-command.ts:57`) also ingests a new current version without importing. Requirements accepted from an earlier proposal keep the old hash (`src/requirements/proposals.ts:1178`), so they would become `missing` after any later `propose` on a changed document.

---

### 2. BLOCKING: `release report` passes when an approved test silently stops running

**Where:** `src/releases/report.ts:83` (classification `not run`) and `:101` (`passed` ignores `not run`). Related: `src/cli/release-command.ts:133-137` (`--keep` doesn't check that the approved file exists).

**Steps (from the V2-final state):**
1. Delete `tests/approved/SCN-0002.spec.ts` by hand, the way a bad merge would. Its plan still says `approved`.
2. `qa run --config $C --release v2`: 8 passed, exit 0.
3. `qa release report --config $C --release v2`:
   ```
   Tests: 6 still passing, 1 not run, 2 retired, 2 new
   Result: PASS (0 regression(s))          exit 0
   | SCN-0002.spec.ts > SCN-0002: Sign in with the demo account | SCN-0002 | passed | - | not run |
   ```
   `release review … --scenario <id> --keep` also succeeds for an affected test whose approved file is missing (verified with SCN-0006 in the V2-created state).

**Actual:** a test that passed in the baseline and is neither run nor retired gives PASS, exit 0. **Expected:** FAIL. `not run` is not one of the six classes in DEC-043 §6, and the release report is the gate.

**Smallest fix:** in `buildReleaseReport`, add `&& !tests?.some((t) => t.classification === 'not run')` to `passed`, and print the `not run` tests in the summary. Also refuse `--keep` when the approved file is missing, as `--retire` already does.

---

### 3. BLOCKING: creating the next release drops the previous release's pending reviews and "needs tests", and the new release reports PASS

**Where:** `src/cli/release-command.ts:57-66` (`release create` picks the previous release but never looks at its `review: "pending"` items); `src/releases/release.ts:198-205` (needs tests only counts requirements that are `new`/`changed` *in this release*).

**Steps (from the V2-created state):**
1. `qa release review --config $C --release v2 --reviewer A --reason obsolete --scenario SCN-0006,SCN-0008 --retire` prints "Still pending in release v2: 3" (DEMO-003, DEMO-004 and SCN-0007 are left undecided).
2. `qa release create --config $C --release v3`: "Unchanged requirements: 5 · Affected tests (pending review): none · Needs tests: none".
3. `qa run --config $C --release v3`: 7 passed.
4. `qa release report --config $C --release v3`:
   ```
   Baseline: no baseline
   Tests: 7 new
   Pending reviews: 0; needs tests: none
   Result: PASS (0 regression(s))          exit 0
   ```
   Meanwhile `release report --release v2` still says "Pending reviews: 3; needs tests: DEMO-004, DEMO-005 … FAIL".

**Actual:** two unconfirmed requirement changes, an unreviewed affected test and a new requirement (DEMO-005) with no test at all, yet the current release passes. **Expected:** the decisions DEC-043 §4 requires are not silently skipped. Phase 8's release triggers will create releases automatically, which makes this path likely.

**Smallest fix:** `release create` refuses while the previous release has any `review: "pending"` item: "finish `release review` for <previous> first".

---

### 4. LATER: `approve` across several plans: if a later plan write fails, an earlier plan keeps `approved` for a file that was deleted

**Where:** `src/cli/approve-command.ts:152-157`, with `savePlans` at `:72-80` (writes plans one by one and stops at the first failure).

**Steps (V2-created copy):**
1. Plan two single-scenario plans with the fake adapter (DEMO-001 → SCN-0009, DEMO-002 → SCN-0010), then `generate` and `validate` both (validated).
2. Make the second plan file read-only (`attrib +R …\plan-…-53642b.json`).
3. `qa approve --config $C --scenario SCN-0009,SCN-0010 --reviewer Auditor` exits 1:
   "Approval failed: cannot write …53642b.json: Registry update failed: EPERM … Details: **No approved file was kept.**"
4. State: `tests/approved/SCN-0009.spec.ts` is gone, but the first plan has `SCN-0009 approved` with `approvedFile: tests/approved/SCN-0009.spec.ts`. `qa approve --scenario SCN-0009` now refuses: "already decided … SCN-0009 (approved)".

**Actual:** an `approved` record with no file. It can't be repaired without editing the plan by hand (forbidden), it counts as an approved test for "needs tests", and retiring it fails. **Expected:** all or nothing.

**Smallest fix:** on failure, rewrite the already-written plans with the original scenarios before deleting the files (`savePlans(plans, originals)`, as `release review`'s `undo` does at `release-command.ts:161-164`).

---

### 5. LATER: `run --release` with role credentials missing records a failed run, and the report calls the failures regressions

**Where:** `src/cli/run-command.ts:154-158`: missing credentials only print a warning, even with `--release`. (`validate` treats the same case as `blocked`: `src/planning/validator.ts:84-85`.)

**Steps (V2-final copy, fixed V2 running):** run `executeRunCommand($C, <folder without .env>, 'v2')` from `dist/cli/run-command.js` with `RELEASE_DEMO_USERNAME`/`PASSWORD` unset. The CLI does the same when the root `.env` lacks them. The tests fail with "Environment variable RELEASE_DEMO_USERNAME is not set", and the run is recorded as `failed`.
`qa release report --release v2`:
```
REGRESSION: SCN-0002 … SCN-0003 … SCN-0004 … SCN-0005 …
Result: FAIL (4 regression(s))
```

**Actual:** an environment problem is recorded as four product regressions in a committed release record. **Expected:** refused and not recorded, like the unreachable-target pre-flight.

**Smallest fix:** in `executeRunCommand`, when `releaseId` is set and `!presence.allPresent`, refuse ("role credential variables not set: …") before running, and record nothing.

---

### 6. LATER: a run tagged with an older release silently replaces the newer release's baseline

**Where:** `src/cli/run-command.ts:128-139` (any existing release ID is accepted).

**Steps (V2-final copy, fixed V2 running):**
1. `qa run --config $C --release v1`: "recorded in release v1 (passed, 9 tests)".
2. `qa release report --config $C --release v2`:
   ```
   Baseline: v1 run 2026-11-28T18-29-17-950Z
   Tests: 9 still passing
   | SCN-0011.spec.ts > SCN-0011: Sign out from the task list | SCN-0011 | passed | passed | still passing |
   ```
   The sign-out test, which can't pass on V1, now shows as passing in the "V1 baseline", and the retired tests vanish from the report. When this happened against the regressed V2 (in one experiment), SCN-0004 was reported as `still failing` instead of a regression.

**Actual:** the baseline is no longer a V1 run, and regression detection is defeated. **Expected:** a run can't be added to a release that already has a successor.

**Smallest fix:** refuse `run --release <id>` when a release created after `<id>` exists.

---

### 7. LATER: an interrupted `run --release` records nothing, so an older passing run keeps standing in as "latest"

**Where:** `src/cli/run-command.ts:160-191`: only `ProcessStartupError` is recorded (`:183-187`). There is no signal handling, and no summary is written until the run ends (`:202`).

**Steps (V2-final copy, latest v2 run passed; V2 served with every response delayed by 1.5 s):**
1. Start `qa run --config $C --release v2`. Once Playwright prints "Running 9 tests", kill the CLI process tree (`taskkill /T /F`), as Ctrl+C or closing the terminal would.
2. `releases/v2.json` still has 2 runs; the latest is the old passed one. An orphan `artifacts/2026-11-28T18-28-58-979Z` exists.
3. `qa release report --release v2`: "Latest run: 2026-11-28T18-24-12-887Z (passed) · Result: PASS", exit 0.

(Killing only the Playwright child is handled correctly: it is recorded as `infrastructure_error`, the report says "blocked", and the result is FAIL.)

**Actual:** the code's own rule, "so an older run cannot stand in for it" (`:183`), is broken for interrupted runs. **Expected:** the latest attempt is blocked.

**Smallest fix:** before starting Playwright, append a placeholder summary (`runStatus: "infrastructure_error"`, `reportStatus: "failed"`, `tests: []`), and replace it with the real summary at the end.

---

### 8. LATER: the target going down during `validate` is recorded as `needs-revision (unstable)`, not `blocked`

**Where:** `src/cli/validate-command.ts:77-84` (one pre-flight check only) and `:89-105`. Same gap in `run --release`: `src/cli/run-command.ts:141` (suspected for runs; same code shape).

**Steps (V2-created copy):** plan, generate and validate a fresh draft SCN-0011 (DEMO-001) against a V2 server that stops accepting connections after the pre-flight request and execution 1's page load:
```
Execution 1/3: passed   Execution 2/3: failed   Execution 3/3: failed
SCN-0011: needs-revision (unstable): failed in 2 of 3 executions: Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:4310/
```

**Actual:** an environment failure is recorded as a test defect, contrary to DEC-042 §4 (an untrustworthy execution means `blocked`) and the R4 carry-over intent. For `run --release`, the same crash would record failures that the report calls regressions. **Expected:** `blocked`, with the reason "target not reachable".

**Smallest fix:** call `checkTargetReachable` again after each execution (and after the `run --release` run). If the target is unreachable, mark that execution `infrastructure_error`.

---

### 9. LATER: `release create` with a missing or emptied requirement registry writes a permanent empty snapshot; earlier requirements are not classified at all

**Where:** `src/releases/release.ts:153-163`: the comparison iterates only the *current* snapshot, so a requirement in the previous release that is absent from the registry gets no class. Also `src/releases/report.ts:78-80` (`not in release` counts as a change, so it is never a regression).

**Steps (V2-final copy):**
1. Delete `requirements/registry.json`. `qa requirements list` prints "No requirements in the registry", exit 0.
2. `qa release create --config $C --release v3` exits 0: "Unchanged requirements: 0 · Affected tests: none · Needs tests: none". `v3.json` has 0 requirements.
3. With the regressed V2: `qa run --release v3`, then `qa release report --release v3`:
   `Result: FAIL (0 regression(s))`, with SCN-0004 "newly failing: affected by requirement change (DEMO-002 (not in release))".

**Expected:** previous requirements absent from the registry are flagged (or the release is refused), and SCN-0004 is a regression.

**Smallest fix:** in `buildReleaseRecord`, refuse when any requirement of the previous snapshot is absent from the registry.

---

### 10. LATER (suspected): a run the CLI rejects for incomplete output is stored as passed, and the report can PASS

**Where:** `src/releases/release.ts:91-104` (`summarizeRun` keeps only `runStatus` and `reportStatus`) against `src/reporting/status-model.ts` `shouldExitNonZero` (`outputIncomplete` forces exit 1 while `runStatus` stays `passed`). `outputIncomplete` is set when the pipes stay open more than 1 s after exit (`src/test-execution/process-manager.ts:294-298`).

**Steps:** not reproduced (it needs a descendant process holding stdout). The code path is: `run --release` exits 1, the record says `passed`/`complete`, and `release report` returns PASS.

**Smallest fix:** in `summarizeRun`, record `reportStatus: "partial"` when `outputIncomplete` is set, so `runState()` returns `blocked`. The same applies to `validate`'s execution status.

---

### 11. NIT: repeated IDs in `release review`: `--retire` crashes with a raw error, and `--keep`/`--confirm` record duplicate decisions

**Where:** `src/cli/args.ts:353` (no de-duplication) and `src/cli/release-command.ts:142-148`, `:161-163`.

**Steps (V2-created copy):**
- `qa release review … --scenario SCN-0006,SCN-0006 --retire` prints `Fatal error: ENOENT: no such file or directory, rename '…\tests\retired\SCN-0006.spec.ts' -> '…\tests\approved\SCN-0006.spec.ts'` and exits 1. The final state is consistent (the file is back, nothing recorded); only the message is wrong.
- `… --scenario SCN-0007,SCN-0007 --keep` and `… --requirement DEMO-004,DEMO-004 --confirm` exit 0, and `reviews` gets each decision twice.

**Smallest fix:** de-duplicate the IDs in `parseArgs` (`[...new Set(ids)]`), as `approve` effectively does.

---

### 12. NIT: `plan` exits 0 when every scenario was rejected

**Where:** `src/cli/plan-command.ts:105`.

**Steps:** fake model returns only the three task scenarios of the first committed plan, then `plan … --requirements DEMO-003,DEMO-004`:
"Stop reason: completed · Scenarios: 0/20 · Rejected: …(3)", `PLAN_EXIT=0`. (`generate` then exits 1, so the pipeline still stops.)

**Smallest fix:** exit 1 when `set.scenarios.length === 0`.

---

### 13. NIT (not reproduced, from reading the code): affected tests include scenarios already planned at the new content version

**Where:** `src/releases/release.ts:168-175` (no check of `requirementVersions` against the current version).

**Scenario:** import V2, then plan, validate and approve a DEMO-004 v2 test, *then* `release create v2`. The new test is listed as pending review because DEMO-004 is `changed`, although it already tests version 2.

**Smallest fix:** skip scenarios whose `requirementVersions[id]` equals the current content version for every flagged requirement.

---

### 14. NIT: the report says "this release has no previous release" when the previous record is missing

**Where:** `src/cli/release-command.ts:213` and `src/releases/report.ts:132`.

**Scenario (from reading the code):** `previousReleaseId: "v1"` but `v1.json` was deleted. The report prints "No baseline: this release has no previous release." and can PASS with every test `new`.

**Smallest fix:** refuse (or say so) when `previousReleaseId` is set but not found.

---

### 15. NIT: `requirements review` records the reviewer as `cli`

**Where:** `src/cli/proposal-command.ts:112` and `:120` (`reviewer: 'cli'`).

Every accepted or rejected proposal's audit trail names "cli" instead of a person. `approve`/`reject`/`release review` all require `--reviewer`.

**Smallest fix:** add `--reviewer` to `requirements review`, validated as in `approve`.

---

### 16. NIT (not reproduced, from reading the code): skipped tests are labelled misleadingly in the release report

**Where:** `src/releases/report.ts:84-85`.

Baseline `passed` to latest `skipped` is labelled "newly failing: regression" (conservative, so acceptable). Baseline `skipped` to latest `skipped` is labelled "still failing", and baseline `skipped` to latest `passed` is labelled "fixed".

**Smallest fix:** label `skipped` explicitly.

---

## Flows exercised that worked correctly

- **Full V1 → V2 flow without live AI:** requirements import (V1: 4 new; repeat: 4 unchanged) → plan (fake adapter, 2 plans, 8 scenarios; the planner's checks rejected the 3 scenarios the original run also rejected) → generate (8 written; repeat: all skipped "exists; use --replace", exit 1) → validate (3 real executions each against demo V1, all `validated`) → approve (8) → `release create v1` (all new, needs tests none) → `run --release v1` (9 passed, recorded) → report v1 (no baseline, PASS, exit 0).
  Then V2: import (DEMO-005 new, DEMO-003 retired, DEMO-004 changed, DEMO-001/002 source updated) → `release create v2` (exactly the plan's expected flags, affected tests and needs tests) → review: confirm, retire (files moved byte-identical, plans `retired` with `retirement`), keep → plan/generate/validate/approve new V2 tests, reject duplicates → `run --release v2` against the regressed V2 copy: **SCN-0004 flagged as REGRESSION**, report FAIL, exit 1 → fixed V2: 9 passed, report PASS, exit 0; the recomputed "needs tests" was cleared (R5 carry-over works). Running the report twice gives the same result.
- **Wrong inputs refused with exit 1 and no state change:** unknown document; unknown or traversal plan ID; unknown scenario mixed with a valid one (`approve`); approving twice; reject without `--reason`; whitespace reviewer; invalid release ID `V1`; re-creating `v1`; `run --release nope`; report with no run yet (FAIL, "has no run yet"); review of an unknown requirement, a requirement that isn't pending, a test that isn't affected, an unknown release, both `--keep` and `--retire`, and re-retiring a retired test; approving a retired scenario; missing config file; corrupt release JSON and corrupt plan JSON (all release commands refuse); retiring a test whose approved file is missing.
- **App down:** `validate` marks candidates `blocked` with the R4 reason and runs nothing; `run --release` refuses and records nothing. `run` without `--release` behaves as before (tests fail, exit 1).
- **Interruption of the Playwright process** during `run --release`: recorded as `infrastructure_error`; the report says "blocked", FAIL.
- **R2 rollback:** retire with the release record read-only gives "Moved files were moved back"; the approved folder, `tests/retired/` and the plan files are identical to before.
- **`missing` and `unresolved` classifications** (a DEMO-001 section removed, an `### Unresolved` section added to DEMO-005): both flagged with the correct affected tests; unresolved excluded from needs tests.
- **Repository records:** every `approved` and `retired` scenario in both projects' plan files has its file in place with a matching SHA-256; `tests/approved/` holds exactly the approved scenarios plus `smoke.spec.ts`.

## Test suite (raw output)

`npm run typecheck`: exit 0 (no output). `npm run build`: exit 0 (no output). `npm test` (unit and integration; the MCP Chromium build 1255 was already installed):

```
 Test Files  72 passed (72)
      Tests  2054 passed | 1 skipped (2055)
   Start at  23:46:00
   Duration  165.06s (transform 7.43s, setup 0ms, import 35.64s, tests 298.54s, environment 31ms)
NPM_TEST_EXIT=0
```

The skipped test is `tests/unit/model-providers/ledger.test.ts:1184` (`skipIf(win32)`, frozen ledger code, DEC-039). A separate verbose run of `tests/integration/mcp` and `tests/integration/cli` confirmed that the real-MCP tests actually execute:

```
 Test Files  5 passed (5)
      Tests  15 passed (15)
```

None of the findings above is covered by an existing test: the suite passes while every reproduced bug is present.
