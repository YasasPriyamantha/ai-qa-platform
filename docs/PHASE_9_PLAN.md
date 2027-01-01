# Phase 9 Plan: Client features (multi-actor journeys and the client's document format)

**Status:** Closed (2026-12-27), with exit criterion 6 not met; see [`docs/PHASE_9_CLOSE_REVIEW.md`](PHASE_9_CLOSE_REVIEW.md). Done: Demo task 1 (commit `a830a99`, 2026-12-20, for the demo on 2026-12-22), P2 (2026-12-23), P0 (DEC-051, approved 2026-12-23), P1 (2026-12-23), P3 (by my helpers, 2026-12-23; its customer2 account entered the repository with P4, and its documents entered the repository with P10), P4 (2026-12-24), P5 (2026-12-24), P6 (2026-12-24), P7+P8 (one task, 2026-12-24), P9 (2026-12-24), P10 (2026-12-24), P11 (2026-12-24), P12 (by you, 2026-12-24, at `618468c`), P13 (2026-12-24), P14 (2026-12-24), P15 (2026-12-24), P16 (2026-12-27; its coding-agent fixes: P16 fix (2026-12-26), P16 fix 2 (2026-12-26), P16 fix 3 (2026-12-26), P16 fix 4 (2026-12-27) and P16 fix 5 (2026-12-27)), P17 (2026-12-27; exit criterion 6 not met: 1 of 10 planted bugs found), P18 (optional; not run), P19 (2026-12-27).
**Follows:** `docs/PHASE_8_PLAN.md` (Phase 8 done, 2026-12-19) and the Phase 9 proposal agreed with the user on 2026-12-20.
**Rules:** `AGENTS.md` → *Scope discipline* and `docs/REVIEW_RULES.md` apply to every task: one task at a time, at most one correction round, and every prompt starts by reading the repository.
**Client data:** the client's documents and project never enter this repository, CI, a coding-agent prompt or test evidence (DEC-044). This plan describes their format only in general terms.

## 1. What this phase is and why

After Phase 8, the platform works end to end when each test uses one role. The client's application needs more:
- several people (actors) acting in turn in one journey, each signed in with their own account;
- a value one actor sees (for example a request number) used by the next actor to find the same record;
- checks of what each actor can and cannot see, including access denied;
- the client's own document format: screen requirements with author-assigned criterion IDs, and user journeys whose steps name the actor and cite those IDs.

The demo milestone (Demo task 1) showed this by hand: three hand-written multi-actor tests on the independent Service Desk demo website. Phase 9 makes the platform do it itself:
1. **Without AI first:** a hand-written multi-actor plan becomes a generated, validated, approved test.
2. **Then with AI:** one AI agent per actor explores its part of a journey, and the planner turns the journey into a multi-actor plan.

The release gate stays a fixed, repeatable test. AI agents explore and plan; they never decide a release (the multi-role assessment of 2026-12-11).

**Phase 9 is done when:**
1. **Import:** an automated test imports synthetic documents written in the client's format. A local run imports the client's real documents with every criterion accounted for: the criteria imported plus the criterion problems reported equal the criterion items found (in criteria lists, and ID'd list items outside them). Every journey heading found is stored with its problems, or reported as a duplicate. Only the counts are recorded; no content is committed. Each journey's actors are checked against the project's actors, and criterion IDs stay the same when criteria are edited or reordered.
2. **Any number of roles and actors:** a project can configure any number of roles and actors. Each actor has one role and its own account, so two actors can share a role (worker1 and worker2 share "worker"). A test with more than three roles proves it.
3. **Multi-actor journeys from the AI:** a journey with at least three separately signed-in actors, where the work passes between them and comes back to an actor who already acted (keeping that actor's browser), is planned by the AI from the journey document and the actors' agents' exploration, then generated, validated 3 of 3 times and approved. Its rejection path is approved too. Each actor has its own browser context; a value one actor sees is saved and used to find the same record later; each run marks the data it creates with a unique marker.
4. **What each actor sees:** notifications and status are checked separately, in each actor's own screens, with at least one access-denied check per role.
5. **Credential rule:** each actor's session and each actor's agent is offered only that actor's credential placeholders. A test shows that actor A's credential is refused in actor B's session, both during exploration and in generated tests. No AI ever receives a secret credential value.
6. **Independent proof:** on the Service Desk website (V1, and a V2 with secretly planted bugs), the platform's AI-planned tests find at least 70% of the distinct planted bugs, with no V2 failure that isn't a planted bug, every found bug traced to its requirement, and the result reproduced in a fresh copy. The bugs cover permissions, missing notifications, wrong status changes and wrong booking details.
7. **Safety net and CI:** a multi-actor twin of the whole-pipeline test (fake AI, local Service Desk) runs in CI, and every existing test still passes unchanged, including the T3 pipeline test and the 22 approved tests of the other projects. The release report names the actor whose step failed. CI runs the Service Desk project's approved tests with one set of secrets per account. The client's project runs only locally.
8. **Close review:** each item inherited from the Phase 8 close review is fixed, accepted with a reason, or moved to Phase 10 with a reason, and the docs match the code.

**Changes from the agreed proposal** (each is recorded in DEC-051):
- **The format description is written by my helpers, not the coding agent.** This keeps it more independent, and the coding agent never sees the client's documents.
- **No reset or seed command in Phase 9** (agreed 2026-12-20). The client's app can't be reset, and even after a reset, tests that run in parallel would get different record numbers. Instead, record numbers, counts and empty-list texts are checked only through saved values or the run marker (DEC-051 item 12). A reset command can come in Phase 10 to keep test data small.
- **New behaviour:** an actor's browser context is kept for the whole test. The Demo task 1 tests open a new context and sign in again for every step; the generated tests keep each actor's browser for the whole test, and an actor that signs out signs in again in it.
- **Client needs that Service Desk can't prove move to Phase 10** (see "Not in Phase 9").
- **Extra cut candidates** that are off the critical path were added to the cut order in section 2.

## 2. Tasks

Prompts are written when we reach each task, because earlier results change them. P0–P4 have full criteria below; the rest have their scope.

| # | Task | What you get | Who | Size |
|---|---|---|---|---|
| **P0** | DEC-051 design | One decision for actors, credentials, journeys, the new scenario fields and checks, the client format, test data and the phase order | me, then you approve | decision |
| **P1** | Record the plan and DEC-051 | This plan and DEC-051 in the repo; stale doc lines fixed | coding agent | docs only |
| — | *Demo, 2026-12-22* | *From the tag `demo-2026-12-22`* | *you* | — |
| **P2** | Phase 8 end-check fixes | `generate --replace` limited to undecided scenarios; `run` warns about a missing approved file; tests for the AI token limit and for `ci.yml` | coding agent | small |
| **P3** | Independent test material | Service Desk documents rewritten in the client's format; a format description with no client content; a secret V2 with planted bugs | my helpers, you store it | material |
| **P4** | Actors and roles in the config | Any number of roles and actors; usernames no longer treated as secrets; old configs still load | coding agent | medium |
| **P5** | Multi-actor scenarios: the core | Actors on steps, one browser context per actor kept for the test, saved values, the run marker, the actor checks in the planner | coding agent | large |
| **P6** | Rows, addresses and new checks | Acting on the row that contains a value; record IDs in addresses; hidden, disabled, field value, count and order checks; the Back button; reload-and-check-again | coding agent | medium |
| **P7** | Service Desk end to end, without AI (P7+P8, done as one task) | The whole-pipeline test with several actors: the rejection and approval journeys and the access rules generated, validated 3 of 3 and approved; the three bug switches fail at the right actor's step; Service Desk tests in CI and in the Release run workflow | coding agent | medium |
| **P8** | Multi-actor safety net and CI | See P7 | coding agent (+ you add secrets) | see P7 |
| **P9** | Requirement registry: B1 and cleanup | B1 reproduced with a test, then fixed or shown impossible; audit C items 4 and 6 | coding agent | medium |
| **P10** | Import: screen requirements | The client's screen-requirements format with stable author-assigned IDs; Service Desk switches to its new documents | coding agent | medium |
| **P11** | Import: user journeys | Journeys with actors, steps, expected results and cited IDs, checked against actors and requirements | coding agent | medium |
| **P12** | Local import of the client's documents | Counts only, in a private project outside the repo | you | 15 min |
| **P13** | Explore as one actor | Each exploration belongs to one actor and gets only that actor's placeholders | coding agent | medium |
| **P14** | Journey exploration | One agent, browser and conversation per actor, in journey order, kept when the actor comes back | coding agent | large |
| **P15** | Journey planning | The planner turns a journey and its agents' records into one scenario per path, with the actor rules | coding agent | large |
| **P16** | Live AI rehearsal on Service Desk V1 | Exit criterion 3 with real AI, plus notes (like T2) | you, with me | 1–2 h |
| **P17** | Score against the secret bug list | Exit criterion 6, recorded with V2 and its bug list | you, me, a helper | 1–2 h |
| **P18** | Client rehearsal (optional) | The same run on the client's app, locally only | you, with me | only if possible |
| **P19** | Phase 9 close review | Every exit criterion checked, inherited items closed, docs match | me, then you | review |

**Order and dependencies:**
- **After the demo:** P0 and P1 change no code. The demo took place on 2026-12-22 from commit a830a99; P2 runs after it.
- **P3** is done by my helpers while the coding agent does P2 and P4.
- **Multi-actor test writing first:** P4 → P5 → P6 → P7+P8 come before the import (P9 → P10 → P11), because they are the bigger risk and the core of the client's need. P10 and P11 need P3's documents.
- **The rest is one chain:** P13 needs P4; P14 needs P13 and P11; P15 needs P14 and P6; P16 needs P15; P17 needs P16.

**Rough timing** (the client's month ends about 2027-01-11):

| Dates | Tasks |
|---|---|
| 2026-12-23 to 12-24 | P2, P0, P1 |
| 2026-12-24 to 12-29 | P3 to P8 |
| 2026-12-30 to 2027-01-03 | P9 to P12 |
| 2027-01-04 to 01-09 | P13 to P17 |
| 2027-01-10 | P19 |

**If time runs short, cut in this order:**
1. P18.
2. In P15, kinds of journeys other than the two Service Desk ones.
3. Off the critical path: reload-and-check-again in P6 (Service Desk pages don't change by themselves), and listing changed journeys at release time (P11).
4. The cleanup part of P9. Its B1 test stays.

P17 stays, because exit criterion 6 depends on it. The chain from P13 to P17 has no slack, so a cut should be decided by 2027-01-03 at the latest.

**Not in Phase 9, on purpose** (P0 records each with a reason):
- **Client needs that Service Desk can't prove:** file upload (D11); file downloads; printing; another language (D13b); tablet window sizes; hover (D22); map pins; sums of several numbers; a person invited during the journey who then signs in; two sessions of one account; and a result that says the prepared data needed for a journey is missing. The user wants them later (2026-12-20), so they are planned for Phase 10, the handover phase.
  - About 7 of the client's 19 journeys need one of these.
  - Most of the others need checks that Phase 9 adds: items in a stated order, "at most N", and a number that matches another number on screen.
- **Steps that act on an email or SMS, or that make the app send one** (for example an invitation or emailing a report): never automated, because real messages could reach real people. Such steps are marked manual.
- **Free exploration by AI agents:** Phase 11, with the UI. Phase 10 is the handover phase (DEC-051 item 16).
- **The Internet's tests in CI:** accepted. It is a public site, so CI would need extra secrets and would get flaky runs, for a demo project.

---

## P0 — DEC-051 design

**Goal:** one decision, like DEC-049 for the browser boundary, so that P4 to P15 build one design.

**DEC-051 settles:**
1. **Roles and actors.**
   - Any number of roles (labels) and actors.
   - An actor is one account: one role, its own credential variables (DEC-048 prefix) and optional aliases (the names a journey uses for it). It gets one browser context per test and, from P13, one AI agent.
   - Sign-in pages stay project-wide, as now, unless P0 finds a role that needs its own.
   - Old configs with credentials on roles still load, each role becoming one actor with the same ID, so the 22 approved tests and their placeholders don't change.
2. **Credentials: secret and not secret.**
   - Each credential key is either secret (passwords, always) or not secret (usernames, by default).
   - A non-secret value may appear as plain text in requirements, plans, test code, evidence and AI prompts, because apps show usernames on screen. It is still typed only through its placeholder, on a sign-in page, in its own actor's context.
   - Secret values stay scrubbed everywhere, as now (DEC-041 §7).
   - Each actor's agent and session is offered only that actor's placeholders (exit criterion 5).
3. **The journey format.**
   - The client's style is the platform's journey format: numbered steps of the form "action → expected result [IDs]".
   - A step names its actor ("As <actor>, …") or takes the previous step's actor.
   - Alternative paths have their own IDs. There is no second, platform-only journey format.
4. **How a client criterion becomes a requirement record.**
   - The criterion sentence is its expected result.
   - The text of its screen section is stored once per screen and linked from each criterion, so editing it doesn't raise the version of every criterion. It counts as requirement text for quotes and typed values, but not as a case to cover. This amends DEC-041 §1.
   - Criterion IDs are author-assigned and required; a criterion without an ID is reported, and no ID is invented for it.
   - P0 also decides how typographic characters (curly quotes, dashes, "…") are compared (part of D13b).
5. **Journey text as requirement text.** For a scenario planned from a journey, the journey's step text counts as requirement text, for example a request title typed in step 1. P0 also decides how P7 gets such values before journeys are imported in P11: from the requirement text and the run marker.
6. **New scenario fields:**
   - the actors list, and an actor on every step;
   - saving a value read from the screen with a pattern;
   - using saved values in typed text, addresses and expected text. A placeholder in requirement text, such as `<number>`, matches a saved value;
   - a unique run marker inside typed text, with a project-set label (D2c, marker half);
   - acting on the row or list item that contains a saved value (D3a, D2a/D3b);
   - record IDs inside addresses, with address checks that compare the path (D5: what stays unfixed is accepted);
   - the browser Back button;
   - a longer time limit for multi-actor tests (D14a).

   New fields are optional, so existing plan files stay valid.
7. **Locators seen by the right actor.** A step's locator must have been observed in that actor's own exploration. A row or list item is located through the observed element inside it, plus the saved value it contains.
8. **New checks:**
   - hidden, disabled and field value;
   - count: an exact count only of rows that carry this run's marker or a saved value, and "at most N" anywhere;
   - items in a stated order.
9. **Waiting for another actor's change:** reload and check again, up to a time limit. This is a cut candidate.
10. **The app is the only channel between actors.**
    - A saved value may pick the right record among many.
    - An actor may use it in an address only after that actor has seen the value on its own screen, except to check that access is denied.
    - A saved value never lets one actor act for another.
11. **Notifications:** checked in each actor's own screens, separately from the status.
12. **Test data without a reset** (a change from the proposal):
    - Record numbers, counts and empty-list texts are checked only through saved values or the run marker. The planner refuses other uses (P15).
    - Data created by a test carries the run marker.
13. **The inherited "Check" items:** each built in a named task or accepted with a reason (section 3).
14. **Journeys at release time:**
    - Journeys are stored with a content version, and release records hold it as an optional field, so old records stay valid.
    - `release create` lists a changed journey as information, not as a gate. This is a cut candidate.
15. **Where the client-format Service Desk documents live:** recommended: they replace the current ones in `project-data/service-desk`, keeping the SD-001 to SD-025 IDs, so the registry and the release history carry on.
16. **The phase order:**
    - Phase 10, handover: a plain-language QA report, packaging for a company's own pipeline, the client features in "Not in Phase 9", a reset command and the Anthropic adapter.
    - Phase 11: the UI and the service layer, including the items T18 moved to "Phase 10" (group K, C2, C5, C7–C9, A16), and free exploration by AI agents.
    - This amends DEC-045.

**Acceptance criteria**
1. I write DEC-051 in the style of DEC-049. An independent reviewer checks it against this plan and the code, and I apply or reject each finding with a reason.
2. You approve it. P1 records it; until then, no task builds on it.

---

## P1 — Record the plan and DEC-051 (docs only)

**Goal:** the repository has this plan and DEC-051, and no stale lines about the phases.

**Acceptance criteria**
1. `docs/PHASE_9_PLAN.md` is this plan, with P0 marked done.
2. `docs/DECISIONS.md` has DEC-051 as approved in P0, and each decision in its Amends list has a one-line note pointing to it.
3. Stale lines fixed:
   - `AGENTS.md` names `docs/PHASE_9_PLAN.md` as the current phase.
   - Every line that says Phase 10 is the UI (`README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`) follows DEC-051's phase order.
   - In `docs/IMPLEMENTATION_PLAN.md`:
     - the two lines that say a green CI run is still to be confirmed (T9c and T18) say it was confirmed;
     - "Phase 9 step 4" and "step 6" become the P numbers;
     - the §14 Next line names the next task not yet done.
   - The README's "Project Structure" line for `demo-apps/` names both demo apps.
4. No change outside `docs/`, `AGENTS.md` and `README.md`.

---

## P2 — Phase 8 end-check fixes

**Goal:** close the gaps found in the Phase 8 end check (2026-12-19), before the multi-actor work changes the same commands.

**Acceptance criteria**
1. `generate --replace` rewrites candidate files only for scenarios that are not approved, rejected or retired. A test shows that an approved scenario's candidate file is unchanged.
2. Every `run` (with or without `--release`) prints a warning that names each approved scenario whose approved test file is missing. The run itself works as before.
3. Unit tests for the AI token limit: `countRunRequest`, and the exploration loop stopping with `budget_limit`.
4. A structural test for `.github/workflows/ci.yml`, like the one for `release.yml`: a read-only token, `persist-credentials: false` on every checkout, and no upload of HTML reports, traces or test output.
5. The new tests fail on the old code.
6. If `tests/integration/mcp/tool-gateway.test.ts` fails again on Windows (it failed once in Demo task 1, then passed), the task records the error text and fixes or explains it.

---

## P3 — Independent test material

**Goal:** test material written independently of the coding agent, so that the import and the bug score prove something.

**Done by my helpers, not the coding agent.** You get a zip, as for the demo website.

**Acceptance criteria**
1. **Service Desk documents in the client's format** (synthetic, committable):
   - A screen-requirements document and a journeys document with the same meaning as the current ones. They keep the SD-001 to SD-025 IDs (DEC-051 item 15).
   - They contain no checkpoints that are only true on a freshly started app: no fixed request numbers, unread counts or empty-list texts as expected results (DEC-051 item 12).
   - At least one journey has two actors with the same role (for example one does the work and the other must not see it).
2. **A format description with no client content:** the structure only (headings, how criteria and IDs are written, how journey steps, actors, expected results and cited IDs are written), plus a small made-up example in a different domain, with ID prefixes unlike the client's. Before it's delivered, I check it, privately, against a list of the client's terms. The coding agent works only from this and from item 1, never from the client's documents.
3. **A second customer account (decided 2026-12-20):** V1 gains customer2, with documents to match, so that permission bugs between customers can be planted and found. P4's actor list and P8's secrets grow from ten to twelve. No other extra accounts: in V1 a second admin or auditor would see and do exactly what the first one does, so it would test nothing new.
4. **V2 and the secret bug list:**
   - 8 to 10 distinct bugs across the four kinds in exit criterion 6, each breaking exactly one documented criterion, and none the same as the three committed bug switches.
   - The list records the SHA-256 of the documents it refers to.
   - It is written by a helper that reports to me only the file names, the number of bugs per kind and the list's SHA-256, so that I can't leak a bug into a coding-agent prompt.
5. **Storage:** V2 and the bug list go to a folder outside the repository that only you know about, and are never given to the coding agent before P17. The documents (item 1) and the format description (item 2) entered the repository in P10.

---

## P4 — Actors and roles in the config

**Goal:** a project can have any number of roles and actors (exit criterion 2), without changing any existing project's tests.

**Acceptance criteria**
1. **Config shape.** The config has `roles` (any number, each `roleId` and `name`) and `actors` (any number, each `actorId`, `name`, `roleId`, optional `aliases` and `credentials` with DEC-048 variable names and the secret / not secret marking of DEC-051 item 2).
2. **Old configs.** An old config with credentials on its roles loads as before, each role becoming one actor with the same ID. The release-demo, saucedemo and the-internet configs are unchanged, and their approved tests still pass.
   The SauceDemo config moved to the new shape in P4 (same IDs and variables), approved by the user, so its usernames are no longer secret.
3. **Service Desk.** `project-data/service-desk/project.config.json` has the roles customer, admin, worker and auditor, and the actors customer1, customer2 (from P3), admin1, worker1, worker2 and auditor1 (two actors share "customer" and two share "worker"). The existing variable names don't change. The hand-written tests still pass 3 times in a row.
4. **Many roles.** A unit test configures 6 roles and 8 actors.
5. **Every reader of roles switches to actors:**
   - credential placeholders use the actor ID;
   - `explore-command.ts`, `plan-command.ts`, `generate-command.ts`, `generator.ts`, `run-command.ts` (plain `run` and `run --release`, audit B5), `validate-command.ts` and `projects/service.ts` read actors;
   - the planner's role check accepts any actor with the requirement's role.
6. **Usernames.** Non-secret credential values are no longer refused by `generate` or scrubbed by the exploration gateway; secret ones still are. A test shows that a Service Desk scenario that selects worker1 and expects "Signed in as customer1" can be generated.
7. **D2d.** `requirements import` reports a requirement whose `Role:` is not a configured role.
8. **Docs.** README, `docs/AUTHENTICATION_AND_CREDENTIALS.md` and IMPLEMENTATION_PLAN describe actors and the secret marking.

---

## P5–P19 — Scope for later tasks

Each of these gets full criteria and a prompt when we reach it.

- **P5 Multi-actor scenarios: the core.**
  - **Schema and planner.** The planner's output schema and checks gain the fields of DEC-051 items 5 and 6 (except rows and addresses), plus the actor rules:
    - every step's actor exists;
    - a value is used only after it is saved;
    - a step's locator was observed by that actor (item 7);
    - actor B can never type actor A's placeholder, with a test (exit criterion 5, generated half).
  - **Generator.** The model is the Demo task 1 tests, and the 2026-12-11 two-role prototype if you share it. One browser context per actor, opened when the actor first acts and kept until the test ends. Each actor signs in in its own context; the DEC-049 guard covers every context; every step is a `test.step` named after its actor.
  - **Nothing changes for old scenarios.** The generator's output for the 19 scenarios behind the existing approved tests stays exactly the same, compared with copies the generator makes before P5.
- **P6 Rows, addresses and new checks.**
  - Acting on the row or list item that contains a saved value (D3a, D2a/D3b); record IDs in addresses, with path-only address checks (D5); the Back button.
  - Hidden, disabled, field value, count and order checks (D23, DEC-051 item 8).
  - Reload-and-check-again (a cut candidate).
- **P7 Service Desk end to end, without AI.** Done as one task with P8 (P7+P8, 2026-12-24).
  - Why one task: P5 and P6 already proved, in real browser runs, that the generator builds working multi-actor tests. What P7 had left was committing generated Service Desk tests and retiring the hand-written ones. That moves to P16, where tests planned by the real AI replace them, so no committed plan claims an exploration that never happened.
  - Uses the method of the T3 whole-pipeline test: a fake AI returns a fixed, hand-written plan, and a saved exploration record supplies the observed locators.
  - The rejection journey, the approval journey and the access rules (one access-denied check for each of the four roles) are generated, validated 3 of 3 and approved, inside the pipeline test only.
  - Moved to P16: retiring the hand-written demo tests, which closes their exception.
  - The three bug switches still fail at the right actor's step.
- **P8 Multi-actor safety net and CI.** Done as one task with P7 (P7+P8, 2026-12-24); the reason is under P7.
  - A multi-actor twin of the T3 pipeline test: fake AI, Service Desk started by the test, a fixed copy of the documents, and a bug switch as the regression. `release report` names the failing actor's step.
  - CI runs it, and runs the Service Desk project's approved tests with one secret per account variable. The Release run workflow starts the Service Desk app.
  - You add the `SERVICE_DESK_*` secrets on GitHub.
- **P9 Requirement registry: B1 and cleanup.**
  - First, a test that reproduces B1 (requirements accepted from an AI proposal show as missing after `propose` on a changed document). Then fix it, or keep the test to show it can't happen.
  - Audit C items 4 and 6: registry changes written in one place; update and retire branches that only tests use removed; `importRequirements` and `parseRequirementBody` split; the unread `ParseContext` fields removed.
- **P10 Import: screen requirements.**
  - A document format for screen requirements: criteria with author-assigned IDs inside screen sections, and each screen's text stored once (DEC-051 item 4).
  - It reports missing and duplicate IDs. IDs stay the same when criteria are reordered or reworded; rewording raises the content version.
  - Tested on P3's documents and format example.
  - The Service Desk project switches to its client-format documents, with `release create` and `release review` (tests whose meaning is unchanged are kept).
- **P11 Import: user journeys.**
  - A journeys document kind: journeys with actors, preconditions, numbered steps (actor, action, expected result, cited IDs) and alternative paths.
  - Actor names are checked against actors and aliases, and cited IDs against the registry; problems are reported.
  - Journey versions in release records are optional, and `release create` lists changed journeys (a cut candidate). Tested on P3's documents.
  - Release comparison of screen sections (DEC-051 item 4, moved from P10). It is not covered by the cut of journey versions (cut list item 3), so P19 must account for it.
- **P12 Local import of the client's documents (you).**
  - I give you a ready-made private config to fill in. In a private project folder outside the repository (allowed since T11), import both documents.
  - Import the screen-requirements document first: cited IDs are checked against the criteria already imported. Fill in the actors' `aliases` where the journeys use other names for the accounts (none were needed in P12; names of people who aren't supplied accounts stay reported as `j6`).
  - Record the counts only. Exit criterion 1.
    - Criteria: items found, imported, criterion problems and IDs found.
    - Journeys, as `requirements import` prints them: journeys found, stored and not stored, journeys with problems, problems by kind, steps, alternative paths and distinct cited IDs.
- **P13 Explore as one actor.**
  - An exploration belongs to one actor and is offered only that actor's placeholders. A test shows actor A's placeholder refused in actor B's session (exit criterion 5, exploration half).
  - The observation record names its actor. It gets a new version, and the planner still reads the old version, so the T3 fixtures keep working.
- **P14 Journey exploration.**
  - `explore` for a journey runs one agent per actor, in journey order. Each agent has its own AI conversation and its own browser, both kept when the actor comes back, and is given its part of the journey as its goal.
  - The platform sets the order and the limits per agent and per journey (D14b), cleans up each browser's temporary folder, and never acts as an actor.
  - Fake-AI tests only; live runs are P16.
- **P15 Journey planning.**
  - The planner takes a journey, its cited criteria and its agents' records, and returns one scenario per path (the main path and chosen alternative paths).
  - The existing checks apply, plus the actor rules, the journey-text rule (DEC-051 item 5) and the test-data rule (item 12).
  - Fake-AI tests.
- **P16 Live AI rehearsal on Service Desk V1 (you, with me).**
  - Explore and plan both journeys, plus single-actor scenarios from the screen criteria; generate, validate and approve.
  - Notes are recorded like T2's. Set a spending cap on the AI provider first.
  - Before P17, once the AI-planned Service Desk tests are approved, check that they include one access-denied check for each role and that each of the three bug switches makes them fail at the right actor's step.
  - Then move the four hand-written files (the three specs and `service-desk.ts`) from `tests/approved/` to `tests/retired/`, closing the Demo task 1 exception. You do this by hand, or as a short coding-agent step, and it is recorded in IMPLEMENTATION_PLAN.
  - P16 fix (coding agent, 2026-12-26): journey plans ask only for path scenarios; instruction fixes; one repair round.
  - P16 fix 2 (coding agent, 2026-12-26): in journey scenarios the platform supplies a missing quote from the citing journey part that holds the checked text, and drops an unchecked quote when its criterion keeps another; one journey line.
  - P16 fix 3 (coding agent, 2026-12-26): in journey scenarios the platform repairs small slips in quotes and steps itself and records them in `adjustments`; up to three repair rounds for journey plans; `--plan` without `plan-` or with `.json`; the live answers as test fixtures.
  - P16 fix 4 (coding agent, 2026-12-27): in journey plans a heading counts as seen when any record shows it; a standalone text check whose whole text is a heading's name becomes a heading check; a list-item scope with a saved value that the checked text doesn't hold is removed; one instruction line; a browser test runs the adjusted live J02 scenario.
  - P16 fix 5 (coding agent, 2026-12-27): the last correction round of P16: a missing quote is supplied from a listed criterion's own case text; a row's cell is checked inside its row (S9); a journey scenario that saves a value must type the run marker; a heading counts as seen in any record for actor scenarios in plain plans; fix 4's instruction line is limited to list items.
  - P16 done (2026-12-27): 11 AI-planned tests approved; one access-denied check per role (customer SCN-0011 and SCN-0017, admin SCN-0012, worker SCN-0005/0010/0013, auditor SCN-0002); each bug switch fails at the right actor's step; the four hand-written files moved to `tests/retired/`; notes in `docs/demo/P16_REHEARSAL_NOTES.md`; J03 deferred.
- **P17 Score against the secret bug list (you, me, a helper).**
  - In a fresh copy: first record a clean V1 release with the AI-planned approved tests, then a V2 release against V2, then `release report`. Only then is the bug list opened.
  - The V1 release holds only AI-planned approved tests; no hand-written test is in `tests/approved/`.
  - "Found" means the V2 report lists a failing test traced to that bug's criterion. A failing test that matches no bug counts against the platform.
  - The score, V2 and the bug list are committed together.
  - P17 done (2026-12-27): commit `6d3841b` tested in a fresh clone; releases `p17-v1` (V1: 11 passed) and `p17-v2` (V2: two runs, each 8 passed and 3 failed); 1 of 10 planted bugs found (BUG-01) against a pass mark of 7, so exit criterion 6 is not met; 0 failures count against the platform; 2 bugs caught but not traced (BUG-04, BUG-05); cost USD 0; V2, the bug list and the score are in `demo-apps/service-desk-v2/` and `docs/demo/p17/`; P19 decides what follows.
- **P18 Client rehearsal (optional).**
  - Only if the client's app can be run with test accounts, and only if the client agrees that their requirement text and screens may be sent to the AI provider. The same steps as P16, locally only.
  - Nothing from it is committed except counts and the lessons learned, without client content. It also checks the D10 assumption.
- **P19 Phase 9 close review.**
  - Like T18: every exit criterion with its evidence, every inherited item closed, a full run on Windows and in CI, docs checked against the code, and a decision on Phase 10's scope.
  - If P16 did not happen, decide whether the hand-written tests stay, with their exception, or are retired. (not needed: P16 happened)
  - P19 done (2026-12-27): the close review is in `docs/PHASE_9_CLOSE_REVIEW.md`; exit criteria 1 to 4 and 8 met, 5 partly met (a secret inside a document's text is not removed by `plan`), 7 met with recorded exceptions (16 of its 22 other-project tests checked), 6 not met; the user decided to close Phase 9; the docs that didn't match the code are fixed; DEC-051's Amends list is complete; the unit test that depended on the clone's folder name is fixed.

---

## 3. Items inherited from the Phase 8 close review

| Item | What it is | Task |
|---|---|---|
| B1 (`propose` part) | Accepted requirements may show as missing after `propose` on a changed document | P9: fixed when the requirement's source text is still in its document. An AI requirement whose text changed stays missing until a retire or replace command exists: moved to Phase 10 (handover), confirmed in P19; DEC-052 item 13 then moved it after Phase 10. Reason: Phase 9's client and Service Desk documents are imported with author-assigned IDs (P10, P11), so they never take the AI path. |
| C items 4 and 6 | Registry changes written twice; test-only branches; two long functions; unread `ParseContext` fields | P9: done (2026-12-24) |
| D2d | A requirement's `Role:` is not checked against the roles | P4; journey actors: done in P11 (2026-12-24) |
| D2a, D3b | One fixed account per role; no acting on a specific row | P4, P6 |
| D3a (reopened) | Rows, list items and messages can't be targets | P6 |
| D2c | A unique marker or a credential can't sit inside a longer value | Marker: P5. Credential: accepted (DEC-049: credentials are typed only whole, on sign-in pages) |
| D5 | URL checks compare the full address | P6: path-only checks with saved values. Query order and trailing slashes: accepted with a reason in DEC-051 |
| D14a | Playwright's 30-second limit per test | P5 |
| D23 | No hidden, disabled, field value or count checks | P6 |
| D14b | Exploration limits per command | P14: journeys get per-turn and per-journey limits and two overrides; AI requests and tokens stay in `config/ai-budget.json` (per command), which P16 raises; single `explore` keeps its fixed limits (accepted). |
| D13a | Requirement documents must use English headings | P0: accepted (the client's documents are in English) |
| D13b | Unicode, locale and time zone | P0: the comparison of typographic characters decided; done in P6 (generated checks) and P10 (import and quotes). Another language and time zones go to Phase 10 |
| D10 | Pop-ups and "Are you sure?" dialogs | P0: assumed not needed (the client's documents describe confirmations on the page itself); checked in P18 if it runs |
| D11, D22 | File upload; hover and similar | P0: Phase 10 |
| D1b, D18b, D20 | HTTP Basic sign-in; HTTPS on another port; app under a sub-path | P0: accepted (the client's documents need none of them) |
| Phase 8 end check | `generate --replace`, missing-file warning, token-limit and `ci.yml` tests | P2 |
| Phase 8 end check | Stale doc lines | P1 |
| Phase 8 end check | The Internet's tests in CI | Accepted (see "Not in Phase 9") |

## 4. Risks

- **Finding the right record across actors** is the hardest part. The Demo task 1 tests solve it by hand: the request number from the confirmation, then only rows that contain it. P5 and P6 must generate the same pattern.
- **AI-planned tests may check texts that are only true on a fresh app** (a fixed request number, an unread count). P3's documents leave such checkpoints out, and P15's test-data rule refuses them.
- **Waits between actors may be flaky.** Validation needs 3 passes out of 3, so any timing gap shows up as "unstable".
- **Test data grows** with every validation, CI run and exploration. Run markers and checks scoped to the run's own records handle it; nothing depends on clearing data.
- **AI cost:** one agent per actor multiplies AI calls. The budget file limits each command, not the phase, so set a spending cap on the provider's dashboard before P16.
- **Independence of the bug list:** V2 and the bug list stay out of the repository, documents, code comments and prompts until P17.
- **Time:** 19 entries (12 coding-agent tasks) in about three weeks, including the holidays. P13 to P17 is one chain with no slack. The cut order is above.
