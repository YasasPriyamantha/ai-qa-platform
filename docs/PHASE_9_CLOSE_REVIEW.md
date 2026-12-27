# Phase 9 close review (task P19)

- **Date:** 2026-12-27.
- **Commit reviewed:** `7aef018`, the P17 record.
- **Reviewed by:** two independent helpers (the exit-criteria evidence, and the docs against the code), cross-checked by me.
- **The user's decision (2026-12-27):** Phase 9 is **closed**, with exit criterion 6 **not met**. By the plan's own definition (all 8 criteria), it is closed, not done. Fixing its causes, and a retest against a new secret version (V3), come first in the next phase, which is planned only when the user asks. V2's bug list is now public, so a re-score against V2 would not be independent.

**A correction to `docs/demo/p17/SCORE.md`:**
- P19 restores its Markdown, which was lost in P17.
- It also corrects one verdict's reason. In the BUG-07 row, SCN-0005's auditor steps also check the "Request audit" list row, as well as "Audit of …" and the "History" heading.
- The verdict and the score don't change: no step checks the history events.

## 1. Exit criteria

| # | Clause | Status | Evidence |
|---|---|---|---|
| 1 | Synthetic documents in the client's format are imported; the counts balance; journey headings are stored or reported; actors are checked; IDs are stable | Met | `tests/unit/requirements/screen-parser.test.ts`, `screen-import.test.ts`, `journey-import.test.ts` |
| 1 | The client's real documents are imported locally, with every criterion accounted for | Met, by the user | The user's local run in P12 (at `618468c`). Only the counts were recorded, in IMPLEMENTATION_PLAN's P12 entry. No client content is in the repository (DEC-044). Only the user can confirm the run itself |
| 2 | Any number of roles and actors; two actors can share a role; a test with more than three roles | Met | `tests/unit/projects/actors.test.ts` (six roles); `tests/integration/pipeline/service-desk-pipeline.test.ts` (four roles; worker1 and worker2 share "worker") |
| 3 | A journey with at least three signed-in actors, where the work comes back to an actor who already acted, in the same browser | Met | SCN-0005 (J01: five actors; work returns to admin1 and customer1; each actor keeps one browser) |
| 3 | Planned by the AI from the journey and the actors' exploration | Met, with the platform's adjustments | Plan `11e24e` (SCN-0005) and plan `b1d581` (SCN-0010). What the platform changed is in section 4 |
| 3 | Validated 3 of 3 times and approved; the rejection path approved too; a saved value finds the same record | Met | `validation.runs` in plans `11e24e` and `b1d581`; SCN-0010 (J02, rejection); `{{saved:number}}` in both |
| 3 | Each run marks its data with a unique run marker | Met | `const RUN` and `{{run}}` in `SCN-0005.spec.ts` and `SCN-0010.spec.ts`. SCN-0001 and SCN-0002, not journey main paths, lack it (accepted in section 3) |
| 4 | Notifications and status checked in each actor's own screens; at least one access-denied check per role | Met | Customer SCN-0011 and SCN-0017; admin SCN-0012; worker SCN-0005, SCN-0010 and SCN-0013; auditor SCN-0002 |
| 5 | Each actor's session and agent is offered only its own credential placeholders, in exploration and in generated tests | Met | `tests/unit/exploration/explore-actor.test.ts`, `tests/unit/planning/multi-actor.test.ts` |
| 5 | No AI ever receives a secret credential value | Partly met | Credential values from `.env` are never sent. But `plan` sends journey and requirement text as written, so a secret that a document itself contains is not removed (`explore --journey` does remove it). Moved to Phase 10, with the reason in section 3 |
| 6 | The AI-planned tests find at least 70% of the planted bugs | **Not met: 1 of 10** | [`docs/demo/p17/SCORE.md`](demo/p17/SCORE.md) |
| 6 | No V2 failure that isn't a planted bug; every found bug traced; reproduced in a fresh copy; the bugs cover the four kinds | Met | `SCORE.md`; `project-data/service-desk/releases/p17-v2.json`; `docs/demo/p17/BUG_LIST.md` |
| 7 | A multi-actor twin of the whole-pipeline test runs in CI; the release report names the failing actor; CI runs the Service Desk tests with one set of secrets per account | Met | `tests/integration/pipeline/service-desk-pipeline.test.ts`; `.github/workflows/ci.yml`; `p17-v2-report.md` (the failed steps name their actors) |
| 7 | Every existing test still passes unchanged, including T3 | Met, with three recorded exceptions and one intermittent Windows failure | **The Windows failure:** `tests/integration/mcp/tool-gateway.test.ts` failed intermittently on Windows in P19, as it once did in Demo task 1. It passed on Linux in this review, and CI runs it on Linux (section 3). **Exception 1:** P9 deleted 4 tests from `registry.test.ts` that tested only removed code, and changed the setup in `proposals.test.ts` and a helper in `parser.test.ts`, with their assertions unchanged (recorded in IMPLEMENTATION_PLAN's P9 entry). **Exception 2:** P13 changed the expected `schemaVersion` from 2 to 3 in existing exploration tests (`explore.test.ts`, `loop.test.ts`), for the new observation-record format. This is accepted: the format changed on purpose, and the tests check the same behaviour. **Exception 3:** P19 fixes `tests/unit/projects/service.test.ts`, which failed in any clone not named `ai-qa-platform`. CI must be green on the P19 commit; the user confirms it |
| 7 | The 22 approved tests of the other projects still pass | Partly checked: 16 of 22 | Release Demo, 9: passed on Linux in this review and in CI. SauceDemo, 7: in CI only; the user confirms CI on the P19 commit. The Internet, 6: not run in Phase 9, because they are kept out of CI (accepted in Phase 8) |
| 7 | The client's project runs only locally | Met | No client project, document or config is in the repository or in `ci.yml` (DEC-044) |
| 8 | Each inherited item is fixed, accepted with a reason, or moved to Phase 10 with a reason; the docs match the code | Met with the P19 commit | Section 2; section 3; the docs fixes listed in IMPLEMENTATION_PLAN's P19 entry |

**Checks run for this review:**

| Where | Unit tests | Integration (serial) |
|---|---|---|
| Linux, `7aef018` | 2,435 passed, 6 skipped (Windows-only) | 75 of 75 passed |
| Windows, the P17 record (`D:\p17-fresh`) | 2,441 passed, 1 failed (the folder-name test, fixed in P19) | 75 of 75 passed |
| Windows, the P19 changes | 2,442 passed | 74 of 75: one intermittent failure in `tests/integration/mcp/tool-gateway.test.ts` (section 3) |

Windows has one unit test more than Linux: `tests/unit/projects/environment.test.ts` defines one test only on Windows.

**Also run on Linux:**
- the Service Desk approved tests: V1 11 of 11; V2 8 passed and 3 failed, at P17's exact steps. This only reproduces P17: the tests are unchanged, nothing was re-scored, and no release was recorded;
- the Release Demo approved tests: 9 of 9.

## 2. Items inherited from the Phase 8 close review

| Item | Final status |
|---|---|
| B1 (`propose` part) | **Fixed** when the requirement's source text is still in its document (P9). **Moved to Phase 10:** an AI requirement whose text changed stays missing until a retire or replace command exists. Reason: Phase 9's documents are imported with author-assigned IDs and never take the AI path. Confirmed here |
| C items 4 and 6 | Fixed (P9) |
| D2d | Fixed (P4; journey actors in P11) |
| D2a, D3b | Fixed (P4, P6) |
| D3a | Fixed (P6) |
| D2c | **Marker half:** fixed (P5). **Credential half:** accepted (DEC-049: credentials are typed only whole, on sign-in pages) |
| D5 | **Path-only checks:** fixed (P6). **Query order and trailing slashes:** accepted (DEC-051) |
| D14a | Fixed (P5) |
| D23 | Fixed (P6) |
| D14b | **Journey limits:** fixed (P14). **The fixed limits of single `explore`:** accepted |
| D13a | Accepted: the client's documents are in English |
| D13b | **Typographic part:** fixed (P6, P10). **Language and time zones:** moved to Phase 10. **The single-actor typography choice handed to P19:** accepted, because a typographic mismatch fails at validate and never passes falsely |
| D10 | Accepted as an assumption: the client's documents describe confirmations on the page itself. P18 did not run, so the assumption is checked at the first client rehearsal |
| D11, D22 | Moved to Phase 10 (file upload; hover and similar) |
| D1b, D18b, D20 | Accepted: the client's documents need none of them |
| Phase 8 end checks | **`generate --replace`, warnings and tests:** fixed (P2). **Stale doc lines:** fixed (P1). **The Internet in CI:** accepted |

## 3. Items handed to P19

| Item | Decision |
|---|---|
| "Choices (for P19)" in the P-task entries of IMPLEMENTATION_PLAN | **Accepted** as recorded where each was made, including P6's departure from DEC-051 item 7 (a hidden element's locator may come from any actor). DEC-051 now names that departure |
| "For the Amends list" items in those entries | **Fixed in P19:** DEC-051's Amends list and the "Amended in part by DEC-051" lines name them |
| Whether a scenario the platform adjusted counts as AI-planned | **Accepted for exit criterion 3,** for the reasons in section 4. **Corrected:** IMPLEMENTATION_PLAN said the model's own version "stays in `tries`". In fact `tries` holds only the model's rejected answers. The kept scenario is the model's answer plus its `adjustments` lines, apart from the quotes the platform supplied, which aren't marked |
| Reverting the step adjustments S1 to S8 | **Not reverted.** The P16 review found the revert bigger and riskier; the adjustments stay recorded in `adjustments` |
| SCN-0001 and SCN-0002 type their title without the run marker | **Accepted.** Their row checks are scoped by the saved request number |
| Narrowing P10's denied-outcome rule | **Moved to Phase 10.** The reviewer check at approval covers it for now |
| Flagging tests planned from a changed journey | **Moved to Phase 10.** `generate`, `validate` and `approve` already refuse new tests from a changed journey. Tests already approved are not flagged |
| A hidden check refused with a reason it can't follow | **Moved to Phase 10,** with the next round of journey planning |
| Unnamed rows not sent to the model; unanchored text checks; plain plans get one repair round; the other P16 fix limitations | **Moved to Phase 10.** The quote check that removed SD-023 and SD-024 is not among them: it is criterion 6's cause 1 (section 5) |
| J03 (two saved values; customer2's record) | **Moved to Phase 10,** with criterion 6's follow-up: J03 walks BUG-02 |
| `plan` doesn't remove a secret contained in a document's text | **Moved to Phase 10.** Until then, a project's documents must not contain secret values |
| `p17-v2` is the newest Service Desk release | **Accepted, with a rule:** record no runs in `p17-v2`. The next Service Desk release is compared with its V2 run, so a test that failed there shows as "still failing", not as a regression |
| The test that depends on the clone's folder name | **Fixed in P19** |
| `tests/integration/mcp/tool-gateway.test.ts` fails intermittently on Windows | **Moved to Phase 10.** Its leftover-process check (`tests/integration/mcp/process-tree.ts`) follows parent process IDs, which Windows reuses. One P19 failure counted 162 processes, which points to that helper. Another counted 7, and its cause is unknown, so a real leftover browser on Windows isn't ruled out. Re-run alone, the file passed 8 of 8. It passed on Linux in this review, and CI runs it on Linux |
| The release comparison of screen sections (PHASE_9_PLAN's cut list) | **Done in P11:** `release create` flags tests whose screen section changed |
| D10 (dialogs), to be checked in P18 | P18 did not run. **Carried:** checked at the first client rehearsal (section 6) |
| Criterion 6 is not met | **Carried to the next phase** (the user's decision): section 5 |

## 4. What the platform changed in the approved journey scenarios

| Scenario | Adjustment lines | What changed |
|---|---|---|
| SCN-0005 (plan `11e24e`) | 4 | 2 quotes moved, 1 quote dropped as unchecked, and SD-024 removed |
| SCN-0010 (plan `b1d581`) | 8 | 3 quotes dropped as not requirement text; 2 steps moved (a denied text); SD-009, SD-010 and SD-023 removed |
| SCN-0007, SCN-0008 | 3 and 2 | quotes dropped; SD-002 removed |

**Overall:**
- **In total:** 17 adjustment lines: 6 requirements removed, 7 quotes dropped, 2 quotes moved, 2 steps moved. No step was rewritten or deleted.
- **Not marked in the plan file:** some quotes the platform supplied from journey text, about 4 in SCN-0005 and 7 in SCN-0010.
- **The decision:** the steps, actors and checks are the model's, so these scenarios count as AI-planned for exit criterion 3.
- **The cost:** the removed requirements cost criterion 6 two traced bugs. That is cause 1 in section 5.

## 5. Criterion 6: what the next phase starts with

These are facts for the next phase's plan, not a plan.

1. **The quote check removes right requirements.**
   - **SD-024 (the coverage check):** the quote "Job <number> has been accepted by <worker>." matched no step, because the placeholder `<worker>` was not matched to "worker1". So it was dropped as "no step checks it", and the requirement was removed. The checked text then credits SD-021.
   - **SD-023 (the trace check):** the quote held `{{saved:number}}`, so it was rejected as "not text of a requirement of this scenario". SD-010's `{{run}}` quote went the same way.
   - **Where:** the functions are in `src/planning/journey-adjust.ts`, `src/planning/scenario-rules.ts`, `src/planning/planner.ts` and `src/planning/journey-text.ts`. A helper estimated the fix at 20 to 40 lines, plus fixture updates; this is not verified.
   - **Getting the credit back** needs new plans and new approvals.
2. **One long test hides later failures.**
   - There is no soft-check option. Every check is a plain `expect`, and a release record holds one failed step per test.
   - One failing test credits at most one bug, so long journeys need splitting, or a different counting rule decided in advance.
3. **Behaviour that no approved test checks.**
   - **Never planned:**
     - J01-D (a stale "Approve");
     - J03 steps 5 and 9 (another customer's request). The cross-customer scenario SCN-0016 was rejected at review.
   - **Checked only by its heading:** J01 step 29 (the history events).
   - **In no journey:** the worker's page of a Booked job, and "Assigned worker" on the admin page once booked (J01 step 29 shows it only on the auditor's page). No plain plan covered them.
4. **A retest needs a new secret version (V3),** built by independent helpers, with rules fixed before it is opened, as in P17.

## 6. Carried to Phase 10

Phase 10's scope is decided when the user asks for it. These items are carried to it:
- **criterion 6's causes and a blind V3 retest** (section 5);
- **the items moved in sections 2 and 3:** B1's reworded text, D11, D22, D13b's language and time zones, the denied-outcome rule, changed-journey flags, the hidden-check reason, the planner limitations, J03, and scrubbing secrets in document text;
- **a client rehearsal** (P18 did not run), which also checks D10;
- **what DEC-051 already places there:** a plain-language QA report, packaging, the client features Service Desk can't prove, a reset command, and the Anthropic adapter.
