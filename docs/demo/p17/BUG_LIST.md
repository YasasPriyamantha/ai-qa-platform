# Service Desk V2 — planted bug list (SECRET)

Keep this file away from the person or agent that tests V2. V2 is `v2/server.mjs` (port 4320, same six accounts,
same texts and addresses as V1). All bugs are always on; there is no switch. The three V1 practice switches
(`no-worker-notification`, `rejected-visible-to-worker`, `wrong-booking-time`) are not in V2, and none of the
bugs below repeats their behaviour.

## Fingerprints of the inputs (SHA-256)

| File | SHA-256 |
|---|---|
| `/home/claude/p3/docs/screen-requirements.md` | `1cb447b80fd62fc38b37511d6b404fed9d8c169904a212a2e329854366527b27` |
| `/home/claude/p3/docs/journeys.md` | `7813bf9486eb38c9340b59827af045d76ecf2d23d34b77c09cb99c02d0d21832` |
| `/home/claude/p3/app/server.mjs` (V1) | `72b3c3586eabe39a93be304685618ff33b34872755d6a7012ae15ba1b8c08d9d` |

## Summary

| Bug | Kind | Criterion broken | Journey step that shows it |
|---|---|---|---|
| BUG-01 | permissions | SD-005 | J01-E |
| BUG-02 | permissions | SD-010 | J03 step 5 (and step 9) |
| BUG-03 | permissions | SD-018 | J01 step 25 |
| BUG-04 | missing notifications | SD-023 | J02 step 9 |
| BUG-05 | missing notifications | SD-024 | J01 step 16 |
| BUG-06 | wrong status changes | SD-007 | J01-D |
| BUG-07 | wrong status changes | SD-020 | J01 step 29 |
| BUG-08 | wrong booking details | SD-017 | not walked by a journey step; SD-017 "while the status is Booked" clause |
| BUG-09 | wrong booking details | SD-025 | J01 step 21 |
| BUG-10 | wrong booking details | SD-012 | not walked by a journey step; SD-012 "Assigned worker while Booked" clause |

Counts: permissions 3, missing notifications 2, wrong status changes 2, wrong booking details 3 (10 bugs).

## Bugs

### BUG-01 — permissions — breaks SD-005
- **V1:** auditor1 opening any address in the admin area (`/admin/requests`, `/admin/requests/<number>`) gets HTTP 403 "Access denied".
- **V2:** for GET (opening a page), auditor1 is let into the admin area: `/admin/requests` shows "All requests" and `/admin/requests/<number>` shows the admin request page (with its forms when the status allows). Posting a form to the admin area is still refused with 403, so nothing can be changed.
- **Observe:** sign in as auditor1, type `/admin/requests/<number>` (J01-E) or `/admin/requests` → HTTP 200 with the admin page instead of 403 "Access denied".

### BUG-02 — permissions — breaks SD-010
- **V1:** customer2 opening `/customer/requests/<number>` of a request submitted by customer1 gets HTTP 403 "Access denied".
- **V2:** any customer can open the page of ANY existing request of any customer and sees all its details (title, description, preferred date, status, booking). The "My requests" list is still correct (only own requests), and a number that does not exist still gives 403.
- **Observe:** customer1 submits a request; sign in as customer2 and type `/customer/requests/<that number>` (J03 step 5) → HTTP 200 "Request <number>" with customer1's details.

### BUG-03 — permissions — breaks SD-018
- **V1:** a worker opening `/worker/jobs/<number>` of a job assigned to the other worker gets HTTP 403 "Access denied".
- **V2:** for GET, a worker can open the job page of any request in status Assigned, Accepted or Booked, whoever it is assigned to (Submitted, Rejected and non-existent numbers still give 403; "My jobs" still lists only own jobs; posting "Accept job" for the other worker's job is still 403).
- **Observe:** after admin1 assigns a request to worker1, sign in as worker2 and type `/worker/jobs/<number>` (J01 step 25) → HTTP 200 "Job <number>" instead of 403.

### BUG-04 — missing notifications — breaks SD-023
- **V1:** rejecting a request notifies its customer: "Your request <number> has been rejected. Reason: <reason>".
- **V2:** rejecting creates no notification at all. The status, confirmation message and history event are correct.
- **Observe:** admin1 rejects customer1's request with "We do not cover your area."; sign in as customer1, open `/notifications` (J02 step 9) → the rejection notification is missing and the header count did not rise.

### BUG-05 — missing notifications (wrong receiver) — breaks SD-024
- **V1:** when worker1 accepts a job, the admin who approved it (admin1) receives "Job <number> has been accepted by worker1."
- **V2:** that notification goes to the customer who owns the request instead; admin1 receives nothing.
- **Observe:** after worker1 accepts, sign in as admin1 and open `/notifications` (J01 step 16) → no "Job <number> has been accepted by worker1."; customer1's `/notifications` lists it instead.

### BUG-06 — wrong status changes — breaks SD-007
- **V1:** an "Approve" form posted again after the request is already "Assigned" (stale second tab) changes nothing and shows "This action is not available for this request."
- **V2:** the stale "Approve" post is accepted while the status is "Assigned": it re-approves and REASSIGNS the request to the worker chosen in that form (redirect with the approval confirmation, new history event, new notifications). The Approve/Reject forms are still hidden on the page while Assigned; only a posted form gets through.
- **Observe:** as admin1, open the "Submitted" request's page in two tabs, approve with worker1 in the first, then in the second tab choose worker2 (or worker1) and click "Approve" (J01-D) → the confirmation "Request <number> has been approved and assigned to worker2." appears and "Assigned worker: worker2" is shown, instead of "This action is not available for this request."

### BUG-07 — wrong status changes (history) — breaks SD-020
- **V1:** accepting a job records the history event "<worker> accepted the job."
- **V2:** accepting a job records no history event (status still changes to "Accepted" and the notification is still sent).
- **Observe:** take a request to "Booked"; sign in as auditor1 and open `/auditor/requests/<number>` (J01 step 29) → History lists three events; "worker1 accepted the job." is missing.

### BUG-08 — wrong booking details — breaks SD-017
- **V1:** on the worker's job page of a "Booked" request: "Booked date: <booked date>" (e.g. "Booked date: 2027-01-15").
- **V2:** the worker's job page shows the customer's PREFERRED date in the "Booked date" line (e.g. "Booked date: 2027-01-10"). "Booked time" is correct; customer, admin and auditor pages show the right date.
- **Observe:** take a request (preferred date 2027-01-10) to "Booked" for 2027-01-15 10:00; sign in as worker1 and open `/worker/jobs/<number>` → "Booked date: 2027-01-10".

### BUG-09 — wrong booking details — breaks SD-025
- **V1:** booking notifies the customer "Your request <number> has been booked for <booked date> at <time>."
- **V2:** the notification uses the request's PREFERRED date instead of the booked date, e.g. "Your request REQ-0009 has been booked for 2027-01-10 at 10:00." The admin's confirmation message, history and all pages show the right date.
- **Observe:** after admin1 books for 2027-01-15 at 10:00, sign in as customer1 and open `/notifications` (J01 step 21) → the date in the booking notification is 2027-01-10.

### BUG-10 — wrong booking details (worker) — breaks SD-012
- **V1:** the admin request page of a "Booked" request shows "Assigned worker: <the assigned worker>" (e.g. worker1).
- **V2:** once the request is "Booked", the admin request page shows the OTHER worker in "Assigned worker" (worker1 ↔ worker2). While Assigned or Accepted it is correct, and the auditor page shows the right worker.
- **Observe:** take a request assigned to worker1 to "Booked"; sign in as admin1 and open (or stay on) `/admin/requests/<number>` → "Assigned worker: worker2".

## Verification

Files in `verification/` (the scripts are stored with a `.txt` suffix so they are not run by accident):
- `check.mjs.txt` — one HTTP check per bug (C01 = BUG-01 … C10 = BUG-10) plus a sign-in check for all six accounts.
  `v1-checks.json` (V1 on port 4330): all ten checks `documented: true`, all six sign-ins ok.
  `v2-checks.json` (V2 on port 4320): all ten checks `documented: false` with the observed V2 behaviour, all six sign-ins ok.
- `controls.mjs.txt` — eleven checks of nearby behaviour that must NOT change (list isolation, 403 on posts, other
  notifications, auditor gets none, etc.): `v1-controls.json` and `v2-controls.json` both all `true`.
- `browser.mjs.txt` — Playwright (Chromium) sign-in through the form for all six accounts on V2:
  `v2-browser-signin.json` (each lands on its home page with the right heading and header).
- `v1.log`, `v2.log` — server start-up output of the two runs.
