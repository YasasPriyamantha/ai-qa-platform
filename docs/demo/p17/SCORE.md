# P17: Score against the secret bug list

- **Date:** 2026-12-27.
- **Tested commit:** `6d3841b`, in a fresh clone (`git status` clean, `npm ci`, `npm run build`).
- **Cost:** USD 0, because P17 makes no AI calls; release runs only.

## Result

- **Found: 1 of 10. Pass mark: 7** (70% of 10, rounded up). **Exit criterion 6 is not met.**
- **Failures counted against the platform: 0.** Both V2 runs failed the same 3 tests at the same steps, and each failure comes from a planted bug.
- **Caught but not traced: 2** (BUG-04, BUG-05).
- **Every found bug traced to its requirement: yes** (BUG-01 → SD-005).
- **Rule 6 below applies:** no test was changed or added after the list was opened, and P19 decides what follows.

## Scoring rules

These rules were fixed in the P17 guide before the bug list was opened. They are copied here word for word.

1. **Total.** N is the number of bugs in the list. The pass mark is at least 70% of N, rounded up: 8 bugs → 6, 9 → 7, 10 → 7.
2. **Found.** A bug is found when a test fails in **both** V2 runs, and both of these are true:
   - **Traced:** the test's scenario lists the bug's requirement in its `requirementIds`, which are in the approved test file's `// Requirements:` header;
   - **Caused by the bug:** the failed step checks the behaviour that bug breaks.
3. **Counting.** One failing test credits at most one bug. A bug caught by several tests counts once.
4. **Counts against the platform:** every V2 failure, in either run, that no planted bug explains. That includes a flaky failure. **Any such failure means exit criterion 6 is not met,** whatever the percentage.
5. **Missed.** A bug is missed when:
   - no approved test covers its requirement. Known now: SD-006, SD-023 and SD-024 have no approved test that lists them;
   - its check comes after an earlier failed step in the same test (a test stops at its first failure);
   - its test fails but doesn't list the bug's requirement. This is caught but not traced: it is reported separately, isn't counted against the platform, and the bug still counts as missed.
6. **No second chances.**
   - A run may be redone only if it was **blocked** (the app was unreachable, or a login variable was missing). It is never redone because of its results.
   - After the bug list is opened, no test is changed or added.
   - A score below the pass mark is recorded as "not met", and P19 decides what follows.

## Evidence

| What | Value |
|---|---|
| Approved tests | The same 11 AI-planned tests in both releases: SCN-0001, 0002, 0005, 0007, 0008, 0010, 0011, 0012, 0013, 0015 and 0017. No hand-written test is in `tests/approved/`; those moved to `tests/retired/` in P16 |
| V1 release | `p17-v1`: run `2026-12-27T15-52-48-454Z`, 11 passed; report: no baseline, 11 new, PASS (0 regressions) |
| V2 release | `p17-v2`: run 1 `2026-12-27T15-59-44-523Z`; V2 restarted; run 2 `2026-12-27T16-00-53-267Z`. Each run: 8 passed, 3 failed. Report: baseline `p17-v1` run `2026-12-27T15-52-48-454Z`, 8 still passing, 3 newly failing, FAIL (3 regressions) |
| `p17-v2-report.md` SHA-256 | `4202de25ad718157a58a63f5ffab25019aaba3dbda8f5b6efc368bc2b4396487` |
| `p17-v2.json` SHA-256 | `844453bf44120e7bb3c5ec224698bc150f799c30af4167a9bbe3ff6867b33c64` |
| `BUG_LIST.md` SHA-256 | `712c20be438413e0259fe8a438820970f9eb527e8a2ddcbaecb9c3e8299091ba`. It matches the sealed package, whose hashes were recorded at 2026-12-27T15:34:28Z, before the V2 runs |
| V2 `server.mjs` SHA-256 | `b26c03fd4206aa148861f9883382a6df844307b90ccb166063a1a5b709ab1880`. It matches the sealed package |
| Documents | `screen-requirements.md` and `journeys.md` match the hashes in the bug list. The list's V1 hash differs from `demo-apps/service-desk/server.mjs` only in the line 1 comment (`requirements.md` became `screen-requirements.md`) |

The bug list is [`BUG_LIST.md`](BUG_LIST.md). V2 is [`demo-apps/service-desk-v2/server.mjs`](../../../demo-apps/service-desk-v2/server.mjs).

## Per bug

| Bug | Kind | Requirement | Test and step | Verdict |
|---|---|---|---|---|
| BUG-01 | permissions | SD-005 | SCN-0002 `auditor1: expect text "Access denied"`, after `goto /admin/requests/{{saved:number}}` | **Found.** V2 lets the auditor open admin pages. SCN-0002 lists SD-005 |
| BUG-02 | permissions | SD-010 | none | Missed: not exercised. SCN-0017 opens `REQ-9999`, which doesn't exist and is still refused. The cross-customer scenario SCN-0016 was rejected in P16 |
| BUG-03 | permissions | SD-018 | SCN-0005 `worker2: goto /worker/jobs/{{saved:number}}`, then `expect text "You do not have permission…"` | Missed: masked by SCN-0005's earlier failure (BUG-05) |
| BUG-04 | missing notifications | SD-023 | SCN-0010 `customer1: expect text "Your request … has been rejected. Reason: We do not cover your area." …` | Missed: **caught but not traced**. The test fails here in both runs, but SCN-0010 doesn't list SD-023. The AI listed it; the platform removed it (cause 1 below), and the check's Expected line credits SD-021 |
| BUG-05 | missing notifications | SD-024 | SCN-0005 `admin1: expect text "Job {{saved:number}} has been accepted by worker1." …` | Missed: **caught but not traced**. The test fails here in both runs, but SCN-0005 doesn't list SD-024. The AI listed it; the platform removed it (cause 1 below), and the check's Expected line credits SD-021 |
| BUG-06 | wrong status changes | SD-007 | none | Missed: not exercised. No approved test posts a stale "Approve" (J01-D) |
| BUG-07 | wrong status changes | SD-020 | SCN-0005 auditor steps | Missed: masked, and it would pass anyway. The auditor steps check the "Request audit" list row, "Audit of …" and the "History" heading, but not the events, although the Expected line lists them |
| BUG-08 | wrong booking details | SD-017 | none | Missed: not exercised. The assigned worker opens the job page only before it is booked; worker2 opens it after booking, but only to expect a denial |
| BUG-09 | wrong booking details | SD-025 | SCN-0005 `customer1: expect listitem … order "Your request … has been booked for 2027-01-15 at 10:00." …` | Missed: masked by SCN-0005's earlier failure |
| BUG-10 | wrong booking details | SD-012 | none | Missed: not exercised. "Assigned worker" is checked only while the request is Assigned or Accepted; V2 swaps it once the request is Booked |

**What caused the three failures** (the same in both runs):
- **SCN-0002 → BUG-01:** the auditor's GET is let into the admin area.
- **SCN-0005 → BUG-05:** the "Job … accepted" notification goes to the customer, not admin1.
- **SCN-0010 → BUG-04:** rejecting creates no notification.

**Side effects of the same planted lines** (not separate differences):
- a customer's POST to another customer's request now returns 404 instead of 403;
- an auditor's GET of a missing admin address now returns 404 instead of 403.

## Why the score is low (for P19)

1. **The platform removed the right requirements.**
   - The AI listed SD-024 for SCN-0005 and SD-023 for SCN-0010. The platform's journey adjustments then dropped both quotes, and then removed the IDs because they had no quote left.
   - **SD-024** (plan `11e24e`): the quote "Job <number> has been accepted by <worker>." was dropped as "no step checks it". In fact SCN-0005's step checks that text, with worker1 in place of `<worker>`.
   - **SD-023** (plan `b1d581`): the quote held `{{saved:number}}`, and it was dropped as "not text of a requirement of this scenario". P16 already recorded this one.
   - Both checks now credit SD-021, the notifications page. With the two requirements kept, the score would have been 3 of 10.
2. **One long test.**
   - SCN-0005 stops at its first failure, which hides its later checks for BUG-03 and BUG-09.
   - Even if the test didn't stop, one failing test credits at most one bug (rule 3). These two bugs could count only if the journey were split into separate tests.
   - With cause 1 fixed and that split, the score would probably have been 5 of 10. This is estimated from the test code and V2, not observed.
3. **Untested behaviour.** Five bugs sit in behaviour that no approved test checks, even where the requirement is listed:
   - another customer's request (BUG-02);
   - a stale "Approve" (BUG-06);
   - J01's "worker1 accepted the job." history event (BUG-07): SCN-0005's Expected line lists the events, but its steps check only the "History" heading;
   - the worker's page once booked (BUG-08);
   - "Assigned worker" once booked (BUG-10).
4. **The P17 guide's expectation was too optimistic.** It said "the best possible result is 7 of 10", but it counted only requirements that no test lists.
