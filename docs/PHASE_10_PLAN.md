# Phase 10 Plan: Find bugs reliably, then hand over

**Status:** In progress (approved by the user on 2026-12-28). Done: T1 (2026-12-28), T2 (2026-12-28), T3 (2027-01-01), T4 (2027-01-01).
**Follows:** `docs/PHASE_9_CLOSE_REVIEW.md` (Phase 9 closed on 2026-12-27, with exit criterion 6 not met) and DEC-051 item 16. **Baseline:** commit `0629e73`.
**Decision:** DEC-052 (drafted with this plan, approved with it, and recorded in T1).
**Rules:**
- `AGENTS.md` → *Scope discipline* and `docs/REVIEW_RULES.md` apply to every task.
- At most 10 tasks, with no sub-tasks.
- One correction round at most.
- **Every coding task is proven without live AI:** a fake AI, recorded live answers as fixtures, and local apps.
- **Every live task has its pass rule and stop rule fixed in this plan.**

**Client data:** the client's documents and project never enter this repository, CI, a coding-agent prompt or test evidence (DEC-044).

## 1. What this phase is and why

Phase 9 taught the platform to plan multi-actor journeys from the client's document format. Its blind test was not met: on Service Desk V2, the AI-planned tests found **1 of 10** planted bugs (`docs/demo/p17/SCORE.md`). The other nine:
- **2 were caught but not traced:** the platform itself removed the right requirements.
- **2 were hidden** behind an earlier failure in the same test.
- **5 were in behaviour that no approved test checks.**

A study of the code at `0629e73` (two independent code reviews and one review of the docs and process) found three more weaknesses that would hide bugs:
- **Overstated coverage.** A check of the "History" heading counts as covering a quote that lists four history events.
- **Hidden new failures.** A test that already failed and then fails at a new step is reported as "still failing".
- **Loose text checks.** A text check passes on a longer word or number: "worker1" passes on "worker12", and "Total: 10" passes on "Total: 100".

The study also judged, though this is untested until V3, that the approach itself is sound:
- expected results come only from documents;
- the AI handles navigation and structure;
- tests are generated from templates;
- a human approves.

What fails, in its judgement, is the contract between the AI and the platform:
- the AI must keep exact quote bookkeeping across scenarios of about 100 steps;
- when it slips, the platform silently removes credit instead of saying so.

**Phase 10 has two goals:**
1. **Detection:** the platform, not the AI's bookkeeping, decides which requirement each check proves and what is left unchecked. Every failed check is recorded and compared. The result is proven blind on a new secret version, Service Desk V3. The user decided on 2026-12-27 that Phase 10 starts with this.
2. **Handover:** a company can set up its own project, run it in its CI and read a plain-language QA report. Its documents' secrets never reach the AI.

**Phase 10 is done when:**
1. **Traces the platform derives** *(deterministic)*. In journey and actor scenarios, the platform credits each check to every listed requirement and cited journey part whose text holds it. A placeholder matches only a bounded set of values, never anything.
   - Extra credit needs the clause to name the check's actor and, where it names addresses, the check's page.
   - On every recorded live answer in the repository, the credits are pinned exactly.
   - SD-023 and SD-024 (and SD-009 and SD-010) are kept for SCN-0010 and SCN-0005.
   - Negative cases don't credit.
   - No requirement with a crediting check is ever removed.
   - A removal is shown at `plan` and at `approve`.
2. **Coverage shown before approval** *(deterministic)*. Each plan stores, and `approve` shows, every quoted screen text of each listed requirement and cited journey part, and whether a check covers it, on the named page where the document names one.
   - **Amended by DEC-053 (2026-12-28):** exit criteria 1–2; in T2, the bounded-placeholder definition (no public values), the text-table rows for `count` and "hidden without a target … none", AC1, AC2, AC3's role rule (`comparable`) and count rule, AC4's header sentence, AC5's clause split, item, page and "Covered" rules, AC6's two-word case and pinning scope (the stored scenarios, not every `tries` answer), AC7's render scope (re-planned actor scenarios also change their `// Expected` header) and test list, T2's size (now about 450–650 lines), and section 6's over-crediting guards follow DEC-053 and `docs/TRACE_RULES.md`. The literal rules failed AC6, traced no absence check, and judged coverage by a page that stays `/login` after sign-in.
3. **Journeys that need more** *(deterministic)*. A scenario can save a second value of one kind and give an actor a second tab or a second session. A path plan plans only its path. Pipeline tests with a fake AI prove a J03-like, a J01-D-like and a two-sessions scenario against the local Service Desk, passing on V1 and failing on a planted fault.
4. **Every failed check counts** *(deterministic)*.
   - A journey test with several broken checks records each failed check, numbered, with its requirement IDs and its error message, in the run summary and in the release record.
   - The release report flags a new failed check inside a test that was already failing.
   - Text checks no longer pass on a longer word or number.
5. **Readiness on V1** *(live, pass rule in T5 and T6)*. A fresh set of AI-planned Service Desk tests is approved: J01, J02 and J03, with their alternative paths and plain plans for what no journey reaches. The approved set passes two clean V1 runs and is then frozen. Each criterion SD-001 to SD-025 has a credited check, or a recorded reason.
6. **Blind proof on V3** *(live, rules in section 4)*. On V3, the AI-planned tests find at least 70% of the planted bugs, under the section 4 rules fixed before V3 is built. No V3 failure is left unexplained, every found bug is traced at its failed check, and the result is reproduced in a fresh copy. A result below the mark is recorded as "not met", with its causes. It is not repaired after V3 is opened.
7. **A plain-language QA report** *(deterministic, plus one real use)*. One command writes a report that a non-developer can read:
   - a verdict;
   - results per requirement;
   - each failure with its actor, the expected document text and what happened;
   - new failures;
   - coverage gaps;
   - a trend.

   It is produced at least once from a real release.
8. **Company setup** *(deterministic, plus a check on Windows by the user)*.
   - An `init` command creates a working project and its own CI workflow.
   - The runtime dependencies are correct.
   - A company guide leads from clone to first QA report.
9. **Safety.**
   - No secret written in a document reaches the AI, through any of the three paths that send document text.
   - CI actions are pinned to commit hashes, and secrets don't reach pull-request runs.
   - The Windows test-helper failure is fixed, or recorded as not fixed after ten Windows runs.
   - Every existing test passes on Windows and Linux, apart from changes listed with a reason, and CI is green.
10. **Close review.** Each item carried from `docs/PHASE_9_CLOSE_REVIEW.md` is done, accepted with a reason, or moved with a reason, and the docs match the code.

**Changes from DEC-051 item 16** (each is recorded in DEC-052):
- **Moved to after Phase 10,** in an order decided when that work is planned:
  - the client features Service Desk can't prove (file upload and download, printing, another language and time zones, tablet sizes, hover, map pins, sums of several numbers, a person invited during a journey, the "prepared data missing" result), except **a second session of one account**, which T3 builds;
  - the reset command;
  - the Anthropic adapter.

  Reason: they don't fit in 10 tasks alongside detection, which comes first. The Anthropic adapter must also not change the AI model between the fixes and V3.
- **B1's reworded text** (DEC-051 item 16) moves after Phase 10 too. Phase 9's documents never take the AI path.

**Packaging is the fork model:** a company forks or clones the platform and runs `init`. A real npm package with a separate data folder (audit item A16) moves to Phase 11, with the service layer.

## 2. Tasks

Prompts and guides are written when each task is reached, because earlier results change them. Section 5 says how every prompt is written and checked.

| # | Task | What you get | Who | Size |
|---|---|---|---|---|
| **T1** | Record the plan and DEC-052 | This plan and DEC-052 in the repository; stale lines and P19's loose ends fixed | coding agent | docs only |
| **T2** | Traces and coverage the platform derives | Each check credited to every requirement whose text holds it; no silent removal; a requirement list on every check; coverage shown before approval | coding agent | large |
| **T3** | Journeys that need more | A second saved value of one kind; a second tab or session for an actor; path plans without re-planning the main path; per-turn exploration options for J03 | coding agent | medium |
| **T4** | Every failed check counts | Soft checks in journey tests; numbered step titles with requirement IDs; every failed check with its error in runs and releases; new failures flagged; exact text checks | coding agent | medium |
| **T5** | Rehearsal on Service Desk V1 | A fresh AI-planned test set on V1 with the new platform | you (live AI) | live |
| **T6** | Fixes from the rehearsal, and readiness | Three steps in order: only the fixes T5 needed, proven on its recorded answers; your re-plans; the frozen set and the readiness record | coding agent, you, coding agent | small, plus live |
| **T7** | Blind proof on Service Desk V3 | V3 built secretly by helpers; scored under section 4; the result recorded with V3 and its bug list | helpers, you, a scorer | live |
| **T8** | Plain-language QA report | A readable report per release, from the release records and plans | coding agent | medium |
| **T9** | Company setup and safety | `init` with a CI workflow per project; correct dependencies; a company guide; no secrets from documents to the AI; hardened CI; the Windows flake fixed | coding agent | medium |
| **T10** | Phase 10 close review | Every criterion with its evidence; carried items settled; docs checked against the code | me, helpers, coding agent | review |

**Order and dependencies:**
- T1 first.
- T2 → T3 → T4 → T5 → T6 → T7 is one chain: each changes what the next one plans or measures.
- **V3 is built by the helpers right after T1,** in parallel with T2 to T6. It is built from Service Desk V1 at the T1 commit, and no Phase 10 task changes `demo-apps/service-desk/` before T7.
- **T8 needs T4,** because it reads the recorded failed checks. It comes after T7, so that it is first used on the V3 release.
- **T9 doesn't depend on the chain.** It comes after T8, so that its guide can show the QA report.
- T10 last.

**Rough timing** (assuming the client's month still ends about 2027-01-11, as the Phase 9 plan said):

| Dates | Tasks |
|---|---|
| 2026-12-28 to 12-29 | T1, T2 (V3 built in parallel) |
| 2026-12-30 to 12-31 | T3, T4 |
| 2027-01-01 to 01-03 | T5, T6 |
| 2027-01-04 | T7 |
| 2027-01-05 to 01-07 | T8, T9 |
| 2027-01-08 | T10 |

**If time runs short, cut in this order:**
1. T8's HTML copy (the Markdown report stays).
2. T3's `session` mode and its test (the `tab` mode stays, for J01-D).
3. T9's `init` command and guide (the safety items and the dependency fix stay).
4. T8 as a whole, which moves to the next phase.

T2, T4, T5, T6 and T7 stay: they are the detection goal.

**Not in Phase 10, on purpose:**
- **The client features listed above** (except a second session): each needs a demo app that proves it, and detection comes first.
- **The Anthropic adapter:** V3 must be planned with the same model as the rehearsal. It comes after Phase 10.
- **A reset command:** its target is undefined. The client's app can't be reset, and the run marker already keeps test data apart (DEC-051 item 12).
- **An npm package with a separate data folder** (A16): Phase 11, with the service layer.
- **Sign-in by saved session, single sign-on or two-factor:** after Phase 10. Form sign-in covers Service Desk and the client.
- **A client rehearsal** (carried from P18) and the D10 check: after Phase 10, when the client's app and consent are available.
- **The S1 to S8 step rules:** T2 changes only the quote rules (Q1–Q5) and the S9 trigger. S3 and S4, which move steps, are re-reviewed in the next phase.
- **Reusing an approved main path's steps in a path plan:** after Phase 10. Steps don't record which journey step they implement.
- **AI failure analysis in the report:** still deferred (DEC-042 §8).
- **A usage ledger or a money limit in the platform:** after Phase 10. The provider console's limit stays the safety net, and the whole of P16 cost under USD 0.30.
- **The Internet's tests in CI:** still accepted.

---

## T1: Record the plan and DEC-052 (docs only)

**Goal:** the repository has this plan and DEC-052, with no stale lines about the phases.

**Before T1:**
- An independent reviewer has checked this plan and DEC-052 against the code and the docs. I applied or rejected each finding, with a reason.
- You approve both, and I fill in the approval date.
- You copy both files into the repository yourself with `Copy-Item`. They are never pasted, so no Markdown is lost.

**Acceptance criteria**
1. **`docs/PHASE_10_PLAN.md`:**
   - before any edit, the file matches the approved file's SHA-256;
   - the only edit is its Status line, which becomes "In progress. Done: T1 (date)";
   - `git diff` shows exactly that one changed line.
2. **`docs/DECISIONS.md`:**
   - DEC-052 appended after DEC-051, byte for byte as given (its SHA-256 is checked on a copy);
   - an "Amended in part by DEC-052" line in each DEC that its Amends list names (`docs/REVIEW_RULES.md` is not edited);
   - nothing else in the file changes.
3. **Stale lines:**
   - `AGENTS.md`, `README.md` and the `docs/IMPLEMENTATION_PLAN.md` header and section 14 name Phase 10 as current, with this plan;
   - "Later phases" follows DEC-052;
   - `docs/PHASE_9_PLAN.md`'s "to be confirmed in P19" (B1) says "confirmed in P19";
   - the IMPLEMENTATION_PLAN lines that call DEC-043's Amends line "P19's to fix" say it was fixed in P19;
   - the P19 entry records CI as green on `0629e73` (the user, 2026-12-27);
   - A16's placement follows DEC-052.
4. **Nothing changes** outside `docs/`, `AGENTS.md` and `README.md`.

---

## T2: Traces and coverage the platform derives

**Amended by DEC-053 (2026-12-28):** exit criteria 1–2; in T2, the bounded-placeholder definition (no public values), the text-table rows for `count` and "hidden without a target … none", AC1, AC2, AC3's role rule (`comparable`) and count rule, AC4's header sentence, AC5's clause split, item, page and "Covered" rules, AC6's two-word case and pinning scope (the stored scenarios, not every `tries` answer), AC7's render scope (re-planned actor scenarios also change their `// Expected` header) and test list, T2's size (now about 450–650 lines), and section 6's over-crediting guards follow DEC-053 and `docs/TRACE_RULES.md`. The literal rules failed AC6, traced no absence check, and judged coverage by a page that stays `/login` after sign-in.

**Goal:**
- The platform decides which requirement each check proves, and what each plan leaves unchecked.
- A right requirement is never silently removed.
- Every check stores its requirement IDs, so that a failure can be traced to the check, not only to the test. T4 renders them.

**Applies to:** journey scenarios and actor scenarios (projects with actors). The single-actor path is unchanged.

**Definitions** (used by every criterion below):
- **One shared canonicaliser,** used by `plan` and by the render-time checks in `generate`, `validate` and `approve`:
  - `{{saved:x}}` corresponds to `<x>` or `{x}` (T3 extends this to `saveAs` names);
  - `{{run}}` is removed;
  - typography is folded as in P10.
- **A bounded placeholder.** A placeholder that is not a saved value (such as `<worker>`) matches only a whole token from the scenario's actor IDs and aliases, their public values, and values typed earlier in the scenario. Never a free wildcard.
- **The text of a check:**

  | Assertion | Its text |
  |---|---|
  | `text`, `value`, `url` | its value |
  | `visible`, `hidden`, `disabled` | its target's name |
  | `order` | each item |
  | `count` | under the existing count rule |
  | `hidden` without a target | none, and it credits nothing |

**Acceptance criteria**
1. **The first credit** (what exists today, now derived):
   - **(a)** if journey parts that the scenario cites hold the check's text, one of them gives its first cited ID that the scenario lists, as `scenario-rules.ts` does today. It is the first one in this order:
     1. the parts that the check's own actor performs;
     2. the chosen path's parts;
     3. the other parts.
   - **(b)** otherwise **one** listed criterion gives the credit. It is the shortest holding case among the criteria whose clause passes AC2's actor and page test, or else the shortest holding case overall;
   - **(c)** a check that matches nothing is refused, as today: every expected text still comes from document text (DEC-041 §1).
2. **Extra credit, never loss.**
   - A check also credits every other listed requirement whose own text holds it, but only when all of these hold:
     - the text has at least 3 words;
     - the clause holding it names the check's actor (ID or alias);
     - if that clause names addresses in backticks, one of them matches the check's page. Paths are compared whole, segment by segment, never as prefixes. A placeholder or a record number matches exactly one segment.
   - Any other match is logged once as "also matches SD-…" and credits nothing.
   - **Traced by hand on the Service Desk documents:**
     - SD-023's and SD-024's clauses name customer1 and admin1 and no address, so they are credited;
     - SD-005's first clause names worker1 and worker2, but only addresses such as `/worker/jobs` that don't match a worker's `/worker/jobs/<number>`, so it is not.
   - The rule that screen or document text alone credits nothing stays (`planner.ts`, "own sentence").
3. **The AI's quotes become hints.**
   - The quote fixes Q1, Q2 and Q3 are removed. Q4 logs an ignored hint.
   - A listed requirement that no check credits is removed with a visible warning:
     - `plan` prints it;
     - the plan stores it in `adjustments`;
     - `approve` prints "not credited: SD-…" before approving.
   - **Hints and warnings are logged once,** and don't count as changes in the repeat loop (`planner.ts`, the pass loop).
   - **The derived quotes are stored in the existing `expectedResults` format:** for each credited requirement, the clause of its own text, or of the journey part, that holds the check. They pass the render-time checks through the shared canonicaliser, and old plan files still parse.
   - **These rules stay:**
     - the role rule (`roleReasons`, now comparing folded text);
     - the count rule;
     - `notCovered`;
     - the run-marker and test-data rules.
   - **The S9 step rule's "first pass"** becomes an explicit flag, no longer inferred from the length of the adjustment log.
4. **Stored per check.**
   - Each expect step of an actor scenario stores its credited IDs in a new optional step field, `requirementIds`.
   - The scenario's `requirementIds` is their union, plus nothing else.
   - T4 renders them in step titles. T2 changes generated code only through the header, as in AC7.
5. **Coverage**, stored by `plan` in a new optional `coverage` field. It covers each listed requirement and each cited journey part, under these fixed rules:
   - **Clauses:** text is split into clauses at `.` and `;` outside double quotes.
   - **Items:** an item is a double-quoted text in a clause, skipping:
     - quotes inside an example: from "for example" to the closing parenthesis, or to the end of the clause when there is none. The rest of that clause still counts;
     - quotes holding a fixed record number (such as `REQ-0042`);
     - values that the scenario itself types.
   - **Each item's address** is the nearest backticked path before it in the same clause, if any.
   - **A check's page** is the path of its actor's last `goto` or `url` check. Otherwise it is "page unknown".
   - **Covered** means a check whose canonical text contains the item's canonical text, on a page whose path matches the item's address, where one is named. A check on an unknown page covers only items with no address.
   - **`approve` prints the scenario's uncovered items** before approving. Coverage never refuses a plan, because states such as "while Booked" can only be found heuristically.
6. **Pinned by fixtures.**
   - **Plan `b1d581`** is copied to `tests/fixtures/live-j02/approved/`. Its listed IDs are restored from its adjustment lines, as the test input.
   - **On every recorded live answer** (`tests/fixtures/live-j01/plans` ×5, `live-j02/plans` ×3, plus `11e24e` and `b1d581`), the credited IDs per check and the coverage items are pinned in golden files.
   - **In SCN-0005 and SCN-0010,** SD-024, SD-023, SD-009 and SD-010 are credited.
   - **Negative cases:**
     - "Job … has been accepted by worker9." is refused (worker9 is no actor, so no document text holds it);
     - worker2's denied text at J01 step 25, inside a J01-E path scenario, is credited to SD-018, not SD-005;
     - the "Notifications" heading credits nothing in SD-023;
     - a two-word text credits only its first credit;
     - "You do not have permission to open this page.", checked by worker2 on `/worker/jobs/<number>`, credits SD-018 but not SD-005 or SD-010.
   - **A requirement with a crediting check is never removed.**
   - **Each plan passes `generate`, `validate`'s pre-check and `approve`'s check** with its derived quotes.
   - The new tests fail on the old code.
7. **Existing behaviour:**
   - The 19 single-actor goldens stay byte-identical, and so does every other render, apart from the `// Requirements:` header of an actor scenario whose credited IDs changed (for example SCN-0005 gaining SD-024).
   - **The existing tests allowed to change** are those that pin quote adjustments, counts, requirement lists or the planner's instruction text, in `journey-quotes`, `journey-adjustments`, `multi-actor-rows`, `multi-actor`, `journey-plan`, `screen-text`, `plan-command`, `generate-command` and `tests/integration/pipeline/service-desk-pipeline.test.ts`. Each change is listed in the report, with its reason.
   - No other existing test changes.

**Out of scope:**
- the S1–S8 step rules;
- the single-actor planning path;
- step titles and check rendering (T4);
- new scenario fields other than `requirementIds` and `coverage`.

**Size:** about 250–350 lines changed in `src/` (an estimate; the quote-fix code removed offsets part of it).

**T2 done (2026-12-28):** the platform derives which requirements each check of a journey or actor scenario proves, stores them with each step, and shows what a plan leaves uncovered; a follow-up corrected one pin (the recorded SCN-0003 is refused at render time only for its needs-observation step, a rule older than T2, and renders once that step is observed); rules in `docs/TRACE_RULES.md`.

---

## T3: Journeys that need more

**Amended in T3 (2026-12-28):** the path rule is a `mainPath` flag that only `plan --paths` turns off, so direct callers keep checking stored main scenarios, and a path plan's not-covered list holds only its paths and the requirements they cite; the existing tests allowed to change also include the `plan` calls in `journey-quotes`, `plan-repair` and `journey-adjustments` that plan main scenarios with paths (a call that planned the main path with a path now plans two paths), the `validated()` helper of `journey-plan`, and the tests that compare stored tries or the repair round's answer, which now hold `saveAs` and `page` as null; each actor has at most one tab and one session; a step on a tab or session is titled `<actor> (<page>): …`, which T4's step numbers and IDs keep, and T4's step-title changes also cover T3's pipeline test; `docs/TRACE_RULES.md` D1, D2, D6 and R7.2 now cover `saveAs` and pages; the three proof scenarios are plain scenarios with actors; the size estimate is 300–450 lines.

**Goal:** a scenario can express the journeys behind the P17 bugs that no test could reach, and J03 can be explored:
- two records of one kind (J03: another customer's request);
- a stale second tab (J01-D);
- the client's "two sessions of one account".

**Acceptance criteria**
1. **A second saved value.** A `save` step may set an optional `saveAs` name, matching the name rule. Its effective name is `saveAs` or else the template's slot.
   - Two saves may not share an effective name.
   - `{{saved:<name>}}` resolves to the right value in the generator.
   - In the shared canonicaliser (T2), `{{saved:number2}}` corresponds to the requirement's `<number>`.
   - One instruction line tells the AI how to use it.
2. **A second page.** A step may set an optional `page`: `"tab"` (a new page in the actor's own context) or `"session"` (a new context that signs in again with the actor's own credentials).
   - The first step on each page is a `goto`.
   - Locators still come from that actor's own exploration. A second page of one account shows the same pages, so no new exploration is needed.
3. **Path plans plan only their paths.** `plan --paths` no longer re-plans the main path. A path's scenario still follows the journey up to the step where the path branches.
4. **J03 can be explored.** `explore --journey` gains `--max-turn-requests <n>` (1 to 60) and `--max-turn-tool-calls <n>` (1 to 200), which override the per-turn limits (`JOURNEY_LIMITS.turnAiRequests` and `turnToolCalls`). It is proven by a unit test with a fake AI. J03 stopped at 15 of 15 per-turn requests in P16.
5. **Proven with a fake AI against the local Service Desk V1:**
   - a J03-like scenario (customer1 submits; customer2 is denied that request), using two saved numbers and two customers;
   - a J01-D-like scenario (admin1 approves in one tab, then a stale "Approve" in a second tab shows "This action is not available for this request.");
   - a two-sessions scenario (customer1 submits in one session; a second session of customer1 lists the request).

   Each passes on V1 and fails on a fault planted in the test's own handler (the pipeline tests' existing method), at the right actor's step. `demo-apps/service-desk/` doesn't change.
6. **Existing behaviour:**
   - Both fields are optional, so old plans parse.
   - Code is emitted only when a step uses a field, so the 19 single-actor goldens and the current multi-actor renders don't change.
   - **The existing tests allowed to change:**
     - the planner instruction-text tests;
     - `tests/unit/planning/journey-plan.test.ts`'s tests of the main path plus paths;
     - the argument tests of `explore`.

     Each change is listed with its reason.

**Out of scope:**
- reusing an approved main path's steps;
- new exploration tools;
- other client features.

**Size:** about 250 lines in `src/`.

**T3 done (2027-01-01):** a save can store a second value under `saveAs`, a step can act on a second tab or a second signed-in session (`page`), `plan --paths` plans only the listed paths, and `explore --journey` takes per-turn limits; a pipeline test with a fake AI proves a two-numbers, a stale-tab and a two-sessions scenario on Service Desk V1, each passing on V1 and failing only at its own step on a planted fault. Committed unfinished, and finished by a follow-up (T3's correction round).

---

## T4: Every failed check counts

**Amended in T4 (2027-01-01):** the existing tests allowed to change also include `tests/unit/planning/second-values-and-pages.test.ts` and T3's pipeline test (T3's new files); a late change under `wait` is proven in `multi-actor-rows.test.ts` (with a switch in its handler) and the two faults in a release in `service-desk-pipeline.test.ts`; an expect step with no credited ID ends with ` (no requirement)`, as `approve`'s Check line does; `NEW FAILURE` is skipped when the baseline has no step data, follows the same requirement-change rule as `newly failing`, and a still-failing test shows `NEW FAILURE:` lines instead of a `REGRESSION:` line; `release report` also lists every failed step (`FAILED STEP:`); a test failing outside any step, as every single-actor test does, records no failed step; the size estimate is 300–450 lines.

**Goal:** no bug hides behind another failure in the same test, and no check passes on a near-miss text. Every failure can be traced to its check.

**Acceptance criteria**
1. **Soft checks, on the outermost assertion only.**
   - In actor scenarios, each expect step's outermost assertion is soft: `expect.soft(…)`, or `expect.soft(async …).toPass(…)` for a `wait` check.
   - The assertions inside a `toPass`, and every `readValue`, stay hard.
   - Actions, saves and waits stay hard, because the steps after them need them.
   - A test with several broken checks runs to its end and fails.
   - A late change under `wait` still passes; this was verified on Playwright 1.64.1 during review.
2. **Step titles you can trace.** In actor scenarios, each step title starts with its step number and each expect step's title ends with its requirement IDs from T2, for example `[37] admin1: expect text "Job {{saved:number}} has been accepted by worker1." (SD-021, SD-024)`. The test's `// Requirements:` header is the union of the steps' IDs. The number tells repeated titles apart; SCN-0005 checks "Assigned worker: worker1" twice.
3. **Every failed check recorded.**
   - The report parser collects every failed step with its error message: colour codes removed, trimmed to 300 characters, and credential values removed in all forms.
   - The run summary prints them all.
   - The release record gains an optional `failedSteps` list of `{ title, error }`. `failedStep` stays as the first, for older readers, and old records stay valid.
   - A record with only `failedStep` is read as a list of one.
4. **Compared check by check.**
   - `release report` lists each failed step with the IDs in its title.
   - A test that was already failing but has a failed step (by title, including its number) that the baseline didn't have is reported on a `NEW FAILURE:` line, and counts as a regression.
5. **Exact text.**
   - Literal text of 4 or more characters is matched at word boundaries in every new render, single-actor too. The pattern uses lookarounds, so edges next to punctuation still work.
   - Texts under 4 characters stay exact, and a text with "…" stays a fragment by design.
6. **Proven:**
   - "Total: 10" fails on a page showing "Total: 100", and "worker1" fails on "worker12";
   - a flash message that shares its element with a close "×" still passes;
   - a pipeline test with two planted faults in one journey records both failed checks in the release record and the report;
   - a `wait` check passes on a late change;
   - a release record without `failedSteps` still loads and compares.

**Existing behaviour:**
- Approved files are not re-rendered, so the 22 approved tests of the other projects and the 11 Service Desk ones keep running as they are.
- **The existing tests allowed to change**, each listed with its reason:
  - **the golden files:** the 13 single-actor goldens with a text check of 4 or more characters;
  - **rendered check code:** `multi-actor`, `generate-command`, `multi-actor-rows` and `actor-credentials`;
  - **step titles:** `tests/integration/pipeline/service-desk-pipeline.test.ts` and the other pipeline test;
  - **failed-step output:** `report-parser`, `release-report` and `output` tests, only where they pin it.

**Out of scope:**
- splitting journeys into several tests;
- screenshots per step;
- any change to how tests are matched across releases (by file and title).

**Size:** about 250 lines in `src/`.

**T4 done (2027-01-01):** in scenarios with actors a broken check no longer stops the test, each step title carries its number and each check its requirement IDs, the run, the release record and `release report` keep every failed step with its cleaned error, a still-failing test that breaks a new check is a `NEW FAILURE:` and a regression, and a literal text of 4 or more characters matches only at word boundaries in every new render.

---

## T5: Rehearsal on Service Desk V1 (you, live AI)

**Goal:** a fresh AI-planned Service Desk test set, planned with the new platform, as T7 will need it.

**What you do** (the guide comes when we reach T5):
1. Run `ai-check --live`.
2. Explore J03 with T3's per-turn options. Explore J01 and J02 again only if their records are gone.
3. **Plan:**
   - J01's main path and paths, including J01-D;
   - J02's main path and paths;
   - J03's main path;
   - plain plans for the criteria that the coverage shows no journey reaches.
4. Generate, validate (3 runs) and approve. Read the coverage and "not credited" lines before each approval.

**Pass rule:**
- J01, J02 and J03's main paths and J01-D are approved;
- every criterion SD-001 to SD-025 has at least one credited check in the approved set, or a recorded reason.

**Stop rule:**
- At most 2 explorations per journey.
- At most 2 plans per main path, and at most 2 per path or plain plan.
- The AI spending for T5 is capped at USD 1.50. The provider console's limit is the safety net.
- **When a stop rule is hit,** the attempt's plan file and log are kept and T6 takes them. Nothing is fixed inside T5.

**Recorded:** every plan file, every approval or rejection with its reason, the coverage lines, the cost, and every surprise. T6 writes the notes.

---

## T6: Fixes from the rehearsal, and readiness

**Goal:** fix only what kept T5 from its pass rule, then freeze the approved set and write down, from the checks themselves, what V3 can be expected to find.

**It runs as three steps in order, with a stop and a "Send me" after each.** It is one task, not sub-tasks: each step depends on the one before.

**Acceptance criteria**
1. **Step 1: the fixes, if T5 needs any** (one coding prompt):
   - each fixes a failure recorded in T5;
   - each is proven by a test that uses that recorded answer as a fixture, and fails on the old code;
   - the budget is 200 lines in `src/` in total. A bigger fix is out of scope, recorded, and moved to the next phase.

   If T5 met its pass rule, step 1 is skipped.
2. **Step 2: your re-plans and two clean runs.**
   - Re-plan only the journeys and criteria that missed T5's pass rule, at most one more plan each.
   - **Then run the whole approved set twice against V1** (no release needed). A check that fails in either run gets one re-plan, if it belongs to a Phase 10 scenario, and both runs are repeated. If it still fails, or it belongs to a Phase 9 test, the failure is recorded, and you decide before the freeze whether T7 runs. Nothing is retired by hand.
3. **Step 3: the readiness record**, written by one docs-only coding prompt:
   - **The frozen set** is everything in `tests/approved/` after step 2's two clean runs, including Phase 9's 11 tests. V3 runs them all, and each failure counts under section 4.
   - **`docs/demo/p10/READINESS.md`:**
     - for each criterion, its credited checks and its uncovered quoted items;
     - the frozen set's file hashes;
     - the expectation for V3, computed from which behaviours have checks, not from which requirements are listed.
   - **`docs/demo/P10_REHEARSAL_NOTES.md`:** T5 and T6, in the style of P16's notes, with every surprise and its cost.
4. **The gate before T7:**
   - T5's pass rule is met after the re-plans, or each criterion still missing is recorded with a reason, and you decide whether T7 runs;
   - step 2's two clean V1 runs passed. Soft checks expose every check to rule 4, so a check that fails on V1 must be found here, while re-plans are still possible. T7 repeats the two runs in its fresh copy, and a failure there counts against the platform.

---

## T7: Blind proof on Service Desk V3 (helpers, you, a scorer)

**Goal:** exit criterion 6, measured the way P17 measured criterion 6 of Phase 9, under the rules in section 4.

**V3 is built right after T1 by an independent helper** that never sees the Phase 10 code changes or the approved tests:
- **Bugs:** 8 to 10 bugs, from Service Desk V1 at the T1 commit, covering permissions, missing notifications, wrong status changes and wrong booking details. Each breaks exactly one documented criterion (SD-001 to SD-025), and none repeats a V2 bug or a bug switch.
- **Switches:** each bug has its own secret switch. All are on by default, and one can be run alone. Section 4 rule 4 uses them.
- **Unchanged:** the accounts, texts and addresses.
- **What comes with it:** a secret bug list that records the SHA-256 of the documents, and verification scripts that show each bug and show that nearby behaviour is unchanged.
- **What the helper reports to me:** only the file names, the number of bugs per kind and the SHA-256 values. I record the fingerprints without reading the package.
- **Storage:** you store it outside the repository. You don't open it, and you never name its folder in a Claude Code session, as in P17. I delete my copy once you have downloaded it, keeping only its fingerprints.

**Run** (as in P17):
1. A fresh clone at the frozen commit.
2. Release `p10-v1` against V1, run twice: every frozen test must pass in both runs.
3. Release `p10-v3`: run against V3, restart V3, run again.
4. `release report`.
5. The fingerprints of the report, the release record, V3 and the bug list.

**Then:**
- The bug list is opened, and the frozen set is run once with each bug alone (no AI), for rule 4. Each single-bug run is recorded in its own release (`p10-v3-bug01`, `p10-v3-bug02`, …), never in `p10-v3`, so the fingerprinted record doesn't change.
- An independent helper scores, under section 4, and I cross-check.
- V3, the bug list, the single-bug releases and the score are committed together.

---

## T8: Plain-language QA report

**Goal:** a report that a company's non-developer can read after every release.

**Acceptance criteria**
1. **`release report --qa`** writes `releases/<id>-qa.md`. With `--html`, it also writes a self-contained HTML copy in the run's artifacts folder, which isn't committed and may show failure screenshots.
2. **It contains:**
   - a one-sentence verdict;
   - **what was tested:** the project, release, address, actors, and the numbers of requirements, journeys and tests;
   - **results per requirement:** passed, failed, not covered, or not credited. It uses each check's requirement IDs where they exist, and the test's otherwise;
   - **each failure:** its actor, its step, the expected document text, what happened (the error, trimmed), and the paths of the screenshots Playwright took of the failed test's pages. In multi-actor tests there is one per page, taken when its context closes, not at the failed check;
   - the failures new since the previous release;
   - the coverage gaps, from the plans;
   - a trend over the last 5 releases;
   - the commands that reproduce it.
3. **It is deterministic,** with no AI. Credential values are removed, and screenshots never go into the Markdown.
4. **Proven on fixture records and plans** for a multi-actor project and a single-actor one, with golden files. It is used once on the V3 release from T7.
5. **README** gains a section with an example.

**Out of scope:**
- AI explanations;
- trend charts;
- sending the report anywhere.

**Size:** about 250 lines in `src/`.

---

## T9: Company setup and safety

**Goal:** a company can start its own project from a fork, run it in its CI, and trust that its documents' secrets stay out of the AI.

**Acceptance criteria**
1. **`init --project <id> --url <address> --actor <id>:<role> …`** builds on `createProject` (`src/projects/service.ts`), extended to the actor shape. It creates `project-data/<id>/` with:
   - a valid config;
   - its empty folders;
   - **printed `.env` lines** naming the credential variables, with no values, for you to add to the root `.env` (the only one the platform reads);
   - **unless `--no-workflow` is given, `.github/workflows/qa-<id>.yml`.** It runs that project's approved tests on a manual start, with an optional release ID (`run --release`), and then `release report --qa`. It also:
     - uses exactly the secrets its config names;
     - has a read-only token, and actions pinned to the commit hashes given in the prompt;
     - uploads only the QA `.md`, never HTML reports, traces or test output.

   A test runs `init` in a temporary folder. The config must load, and the workflow must pass the structural checks. Those checks may be moved into a shared helper used by `ci.yml`'s tests too. **A client's project stays outside Git (DEC-044):** its workflow is made with `--no-workflow` or never committed, and the guide says so.
2. **Dependencies and licence:** `@playwright/test`, `typescript` and `@types/node` move to `dependencies`, because the type check inside `generate` needs all three. `package.json` and `README.md` record the licence you chose (section 7).
3. **`docs/GETTING_STARTED.md`:**
   - for a company, from clone to first QA report, on Windows and Linux, with no decision numbers;
   - it says that plan files keep the model's rejected answers (`tries`), which may hold page text;
   - README links to it.
4. **No secrets from documents to the AI.** Before `plan`, `requirements propose` and `explore --requirement` send document text, every secret credential value is replaced, in all its forms, as `explore --journey` already does. A test shows that a secret planted in a document never reaches the fake AI.
5. **Hardened CI.**
   - In `ci.yml` and `release.yml`, actions are pinned to the commit hashes given in the prompt. I resolve them with `git ls-remote`, and each keeps a version comment.
   - Jobs with secrets don't run on `pull_request`: they run on pushes to the main branch and on manual runs.
   - The structural tests check both.
6. **The Windows flake.**
   - The leftover-process helper (`tests/integration/mcp/process-tree.ts`) builds the process tree with each process's creation time, keeping only children created after their parent. Its still-alive check also compares creation times.
   - A unit test shows that a reused process ID isn't counted.
   - **You then run `tests/integration/mcp/tool-gateway.test.ts` 10 times on Windows,** and the result is recorded. If it still fails, the failure is recorded as "not fixed".

**Out of scope:**
- an npm package or a separate data folder (Phase 11);
- the reset command;
- sign-in by saved session.

**Size:** about 300 lines in `src/` and `tests/`.

---

## T10: Phase 10 close review

As in P19:
- every exit criterion, with its evidence;
- every carried item settled (section 3);
- the full test run on Windows and in CI;
- the docs checked against the code;
- what the next phase starts with.

The review is written by me from independent helpers' findings, copied into the repository as a file, and recorded by one docs-only coding prompt.

---

## 3. Items carried into Phase 10

| Item (from `docs/PHASE_9_CLOSE_REVIEW.md`) | Where |
|---|---|
| Criterion 6, cause 1: the quote checks remove right requirements | T2 |
| Criterion 6, cause 2: one long test hides later failures | T4 |
| Criterion 6, cause 3: behaviour no approved test checks | T2 (coverage), T3 (J03, J01-D), T5 (plans) |
| A blind retest against a new secret version | T7 |
| J03 (two saved values; customer2's record) | T3, T5 |
| Unanchored text checks | T4 |
| Secrets in document text | T9 (all three paths, not only `plan`) |
| The Windows `tool-gateway` flake | T9 |
| `p17-v2` is the newest release | T6 (two clean V1 runs) and T7 (release `p10-v1` first) |
| The QA report; packaging | T8; T9 (the fork model) |
| D11, D22, D13b's language and time zones; the other client features | After Phase 10 (section 1) |
| The reset command; the Anthropic adapter | After Phase 10 (section 1) |
| A client rehearsal and D10 | After Phase 10 |
| B1's reworded text; the denied-outcome rule; changed-journey flags; the hidden-check reason; unnamed rows; plain plans' one repair round; fixed numbers in plain plans | After Phase 10. Each one is listed in T10's review |
| A16 (where a packaged install keeps its settings) | Phase 11 (DEC-052 settles the conflict between IMPLEMENTATION_PLAN and DEC-051) |

**New findings from the Phase 10 study:**

| Finding | Where |
|---|---|
| Coverage overstated by quotes that hold the check's text | T2 |
| New failures inside an already failing test are invisible | T4 |
| The S9 trigger depends on pass order | T2 |
| The role rule compares unfolded text | T2 |
| Actions pinned to tags, and secrets on pull-request runs | T9 |
| Plan files keep the model's rejected answers (`tries`), which may hold page text | T9 (the company guide says so) |

## 4. V3 scoring rules (fixed now, before V3 is built)

1. **Total.** N is the number of bugs in the list. The pass mark is 70% of N, rounded up.
2. **Found.** A bug is found when a check fails in **both** V3 runs, and both of these are true:
   - **Traced:** the requirement IDs in that check's step title include the bug's criterion. For a test without IDs per check, such as the 11 approved in Phase 9, the test's `// Requirements:` header is used;
   - **Caused by the bug:** the same check also fails in the run with only that bug switched on (rule 4), and passes on V1.
3. **Counting.** One failed check credits at most one bug. A bug caught by several checks counts once.

   This differs from P17, where one failing test credited at most one bug. Soft checks (T4) now record every failed check, and this rule is fixed before V3 exists.
4. **Explained failures, decided by runs, not by argument.**
   - After the bug list is opened, the frozen set is run once with each bug switched on alone, with no AI and no change to any test.
   - A failed check from the two V3 runs is explained only if it also fails in at least one single-bug run.
   - **Every failed check, in either V3 run, that no single-bug run reproduces counts against the platform,** including a flaky one. So does any failed check in the two `p10-v1` runs. **Any such failure means the criterion is not met,** whatever the percentage.
   - A failure that two bugs cause only together counts against the platform. That is strict on purpose.
   - **If the scorer and I disagree** about a failure, it counts against the platform.
5. **Missed.** A bug is missed when:
   - no check is credited to its criterion;
   - checks are credited, but none fails in its single-bug run;
   - a check fails in its single-bug run without being traced to the bug's criterion. This is "caught but not traced": it is reported separately, and still missed.
6. **No second chances.**
   - The frozen set is fixed in T6, by its hashes, before V3 is unsealed.
   - A run may be redone only if it was blocked: the app was unreachable, or a sign-in variable was missing.
   - After the bug list is opened, no test is changed or added.
   - A score below the pass mark is recorded as "not met", with its causes.
7. **Independence.**
   - The helper that builds V3 never sees the Phase 10 changes or the approved tests.
   - You don't open the package before T7's scoring, and its folder is never named in a Claude Code session.
   - I record the package's fingerprints without reading it, and delete my copy once you have yours.
   - An independent helper scores, and I cross-check.

## 5. How every task is run

**Task size:** T2 and T9 have more than the six criteria that `docs/REVIEW_RULES.md` suggests. That is a recorded deviation (DEC-052), forced by the limit of 10 tasks. Their prompts keep each criterion observable and name every existing test allowed to change.

**Coding tasks:**
- **The prompt** follows the Phase 9 form:
  - a Safety block;
  - "After this task";
  - "Why this task exists";
  - "Read first", naming functions with approximate line numbers;
  - "What you do", starting with "Check the start": commit, `git status` and fingerprints;
  - "Rules that keep existing behaviour", naming each existing test allowed to change;
  - Out of scope; a size budget; Checks; Report; "Don't commit".
- **Checks:**
  - the typecheck, the build, the unit tests and the integration tests (run serially);
  - an old-code check, showing that the new tests fail without the change.
- **The Phase 9 lessons apply:**
  - acceptance never depends on a live AI answer;
  - recorded answers are fixtures;
  - the existing tests allowed to change are named in advance.

**Live tasks:**
- a step-by-step guide that you run in PowerShell, with a "Send me" at each stop point;
- the pass rule and stop rule from this plan;
- a fix found during a live task is never made inside it. It goes to the next task already planned (T6, or the next phase).

**Every prompt and guide, before delivery:**
- an independent helper checks it against the code and this plan, and I apply or reject each finding;
- a search for unfilled placeholders (`HASH_`, `<…>`) comes back empty;
- any file copied verbatim carries its SHA-256, which the task checks.

**Delivery:**
- prompts and documents are downloadable `.md` files;
- you open each one in Notepad and copy it from there, never from the chat preview;
- documents are copied into the repository with `Copy-Item`, not pasted.

**After each task:**
- **I review the code, not only the report,** and re-run the tests.
- **One correction round at most,** listing only the failed criteria.
- **You commit with the given commands, and confirm CI.**
- **The task updates the docs:** an IMPLEMENTATION_PLAN entry with its known limitations and the test counts, and this plan's Status line and its done line.

## 6. Risks

- **Live planning is still the weak spot.**
  - T2 removes the quote bookkeeping that caused most of P16's rejections. T5's new coverage lines and paths are still untested against a live model.
  - **Mitigations:** the stop rules, and T6 as the planned place for fixes.
- **V3 may still fail.** The rules make "not met" a valid, recorded outcome, as in Phase 9. Its causes then start the next phase.
- **Over-crediting.** Crediting by text could credit a wrong requirement.
  - **Guards:** the 3-word minimum, the actor and page in the same clause, the bounded placeholder set, and pinned negative cases (such as SD-005 not credited by a worker's denied page).
  - The reviewer still reads the requirement list on each check at approval.
- **Cascading failures.** With soft checks, one bug can fail several later checks. Rule 4 decides by single-bug runs how they count, and a failure only two bugs cause together counts against the platform.
- **Zero tolerance meets soft checks.** Every check now runs, so one flaky check anywhere fails criterion 6. That's why T7 starts with two clean V1 runs.
- **Coverage is heuristic for states.** The coverage report finds quoted texts and named pages, but not "while Booked". It shows each item's sentence so the reviewer can see the state. A gap like BUG-10's can still slip through.
- **Golden churn.** T4 changes 13 golden files, on purpose and listed. No approved test file changes.
- **Time.** The client's month (about 2027-01-11) leaves no slack after T7. The cut order is in section 2.

## 7. Decisions for you (before T1)

1. **Approve the scope as is,** or swap one task:
   - (a) T9 for a client-features task (file upload and download, hover and tablet sizes, proven on a demo app);
   - (b) T8 for a client rehearsal, if the client's app and consent are available before 2027-01-11.
2. **Confirm the client's month** still ends about 2027-01-11, or give the new date.
3. **The AI budget for T5, T6 and T7:** up to USD 2.50 in total, from the current balance of about USD 4.70.
4. **The licence.** `package.json` says `"license": "UNLICENSED"` and `"private": true`. Before a company uses the platform, choose a licence (or a private agreement). T9 records your choice in `README.md` and `package.json`.
