# Rehearsal notes: Phase 9 task P16 (Service Desk V1, live AI, multi-actor)

**Dates:** 2026-12-26 and 2026-12-27 · **Run by:** Yasas (Windows, PowerShell) · **Model:** OpenAI `gpt-6-luna` · **Platform:** commits `1c27c9c` (P15) to `cded8ad` (P16 fix 5)
**Project:** `project-data/service-desk` against the local Service Desk V1 (http://localhost:4320), journeys J01 and J02 and the screen criteria SD-005 and SD-010. The AI account had USD 5.00 of credit, which capped spending.

## Result

**Exit criteria 3 and 4 are met with real AI.** Two caveats:

- P19 still has to confirm that a scenario the platform adjusted counts as AI-planned (P16 fix 5's Amends list);
- SCN-0001 and SCN-0002 lack the run marker (finding 12).

The figures:

- 11 AI-planned tests are approved; each passed 3 validation runs and a review first.
- Each of the three bug switches makes the right AI-planned test fail at the right actor's step.
- The final clean run passed all 16 tests.
- Cost: the account balance went from USD 5.00 to 4.70. That balance covers all use of the account, so P16 cost at most USD 0.30. The provider's figures may lag.

| Step | Command | Outcome |
|---|---|---|
| Safety check | `run` | 5 passed (the hand-written tests) |
| Explore J01 | `explore --journey J01` | 7 turns, actors customer1, admin1, worker1, worker2, auditor1. 100/300 tool calls, 3.8 min, 107/160 AI requests, tokens 1,069,361 in and 13,412 out. Run `jrn-20261226T064249Z-0e6161`. |
| Extra explores | `explore --actor auditor1`, `--actor worker2` | `exp-20261226T065219Z-62bcf9` (33 AI requests) and `exp-20261226T091304Z-3c80a4` (32), for pages the journey run didn't show |
| Plan J01 | 7 plans | Paths J01-C and J01-E became SCN-0001 and SCN-0002 (plan `27d5ed`). The main path became SCN-0005 (plan `11e24e`, after P16 fix 3). J01-B was not planned in the end. |
| Explore J02 | `explore --journey J02` | 6 turns, 77/200 tool calls, 3.0 min, 80/160 AI requests, tokens 537,470 in and 11,054 out. Run `jrn-20261227T023040Z-24da8d`. |
| Plan J02 | 6 plans | J02-A and J02-B became SCN-0007 and SCN-0008 (plan `9f6ec2`). The main path became SCN-0010 (plan `b1d581`, after P16 fix 5, kept from the AI's first answer, 1 request). |
| Plain plan | `plan --requirements SD-005,SD-010` with the five J02 records | 7 scenarios, 1 request. SCN-0011, 0012, 0013, 0015 and 0017 were approved. SCN-0014 and SCN-0016 were rejected for a fixed request number (REQ-0004). |
| Reject | `reject` | SCN-0003, 0004, 0006, 0009, 0014 and 0016 (never approved; replaced or not needed) |
| Run | `run` | 16 passed, both before and after the bug switches |

## What the approved tests check

- **SCN-0005 (J01 main):**
  - customer1 submits a request with the run marker;
  - admin1 approves and assigns it to worker1;
  - worker1 sees the new-job notification and accepts;
  - admin1 books the visit;
  - customer1 sees the booked date and time;
  - worker2 is refused the job page ("You do not have permission to open this page.") and has no notification for it;
  - auditor1 sees the request in the audit list, and its audit page with the "History" heading. The history events themselves are not checked.

  It comes back to an actor (admin1, customer1) and carries the saved request number from one actor to the next.

- **SCN-0010 (J02 main, the rejection path):**
  - admin1 rejects with a reason, after an attempt without one;
  - customer1 sees "Rejected" and the notification with the reason;
  - worker1 and worker2 see no row and no notification for the request, and get "Access denied" on its job page;
  - auditor1 sees the two history events in order.
- **SCN-0001 (J01-C) and SCN-0002 (J01-E):** invalid booking values; auditor1 gets "Access denied" on an admin request page.
- **SCN-0007 (J02-A) and SCN-0008 (J02-B):** a reason of only spaces is refused; an incomplete request form and an invalid preferred date are refused.
- **SCN-0011, 0012, 0013 and 0017:** "Access denied" for customer1 on `/admin/requests`, admin1 on `/worker/jobs`, worker1 on `/customer/requests`, and customer1 on `/customer/requests/REQ-9999`. That last number is the requirement's own example of a number that doesn't exist.
- **SCN-0015:** a signed-out visitor to `/admin/requests` is sent to the sign-in page.

Access denied, per role:

- customer: SCN-0011, SCN-0017;
- admin: SCN-0012;
- worker: SCN-0005, SCN-0010, SCN-0013;
- auditor: SCN-0002.

No password appears in any file under `project-data/service-desk`. This was checked by a search for each demo password, which printed no file.

## Bug switches

| Switch | AI-planned test that fails | At step |
|---|---|---|
| `no-worker-notification` | SCN-0005 | `worker1: expect text "New job {{saved:number}} has been assigned to you." in listitem containing "{{saved:number}}"` |
| `rejected-visible-to-worker` | SCN-0010 | `worker1: expect row containing "{{saved:number}}" hidden, opening the page again while waiting` |
| `wrong-booking-time` | SCN-0005 | `customer1: expect text "Booked time: 10:00"` |

No other AI-planned test failed. Under each switch, the matching hand-written test (J01, J02, J01) failed too. A clean run passed all 16 tests before and after the switches.

## Findings

1. **It took five correction rounds (P16 fix to fix 5) before a live journey plan reliably passed the platform's checks.** That broke REVIEW_RULES #10 (at most one correction round). Each live answer is a fresh scenario of about 100 steps, and the checks refuse any single slip. Each fix was proven on the recorded answers it was built from, and the next live answer then slipped somewhere new.

   A stop rule capped J02 at two plans after fix 5. Plan `ec3924` got no AI answer and is not counted. Of the two that ran, `a6b16d` kept nothing; `b1d581` was kept from the AI's first answer.
2. **Quote bookkeeping was the main friction.** Across the recorded refusals of all plans, about 4 in 5 "not in an expected-result quote" refusals were texts that a criterion the scenario listed already held. Fix 2 made the platform supply such quotes from journey text, and fix 5 from the listed criteria.
3. **Checks of data the tests create need the run marker and a row scope.** Without them, a check also matches earlier runs' rows (strict mode), from the second run on. The planner now refuses a journey scenario that saves a value without typing `{{run}}`, and keeps a row's cells inside that row.
4. **The AI sometimes leaves out a check the journey asks for.** In plan `a6b16d` it dropped worker1's "no row" check, which the `rejected-visible-to-worker` switch needs. The plan review caught it (that plan kept nothing, so it never reached approval). A repair round can't add a check the AI chose to leave out, so the human review before approval matters.
5. **A repair reason that can't be followed.** For a hidden check of a button that no record shows, the reason says "use a locator this actor saw, or check its text". A hidden check holds no text, so the AI returned only a question (plan `a6b16d`). This is for P19.
6. **The AI isn't sent unnamed rows and list items.** Only named elements of a snapshot reach the model, so it may say it saw no rows (plan `a6b16d`'s question). This is for P19.
7. **Text checks match anywhere on the page.** The generator renders a text check as an unanchored pattern, and strict mode then fails when the text occurs twice (a nav link, another run's row). The platform handles this with scoping, not anchoring. This is for P19.
8. **Plain plans can use a fixed number seen during exploration** (REQ-0004, SCN-0014 and SCN-0016). It was rejected at review.
9. **Coverage credit can be lost in the platform's adjustments.** SCN-0010's checks include texts of SD-009, SD-010 and SD-023, and the AI listed those IDs, but it quoted them with `{{saved:number}}` or `{{run}}`, which the requirement text doesn't hold. The platform dropped those quotes and then the requirements, so it reports them as not covered. This is for P19.
10. **Exploration is the main cost.** The J01 journey run used 107 AI requests and about 1.07 million input tokens. Planning used 1–3 requests per plan.
11. **J03 was not planned.** It needs a second saved value of one kind (a second customer's request number). Its journey exploration stopped at turn 1, at the per-turn AI request limit (15/15). The partial record `exp-20261227T043032Z-24b5fe` and admin1's extra record `exp-20261227T043228Z-8310b0` are not used.
12. **SCN-0001 and SCN-0002 type their title without the run marker** (DEC-051 item 12). Their row checks are scoped by the saved number. This is recorded for P19.
13. **The API key became invalid during the day.** OpenAI answered HTTP 401, so plan `ec3924` stopped with `CREDENTIALS_INVALID` and no input tokens. `ai-check --live` before a live session catches this with one small request.
14. **Operating notes:**
    - PowerShell variables are lost when a window is closed.
    - A test file was once pasted into PowerShell instead of the chat; nothing ran.
    - A commit once failed because `git add` was skipped.
    - Saving every command's output with `Tee-Object` kept a complete log.

## Conclusion

The multi-actor pipeline works end to end with live AI on Service Desk V1: journey exploration, planning, generating, validating, approving and running. Bug switches are caught at the right actor's step. The main risks for a client's larger journeys are the AI's variation between answers (findings 1 and 4) and the review effort it needs. P19 weighs the open items.
