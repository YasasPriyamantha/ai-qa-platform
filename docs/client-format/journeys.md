# Service Desk — User Journeys

**Document type:** End-to-end journeys across several accounts
**Audience:** Testers who use the website through a browser only
**Companion document:** `screen-requirements.md` — every ID in square brackets (for example [SD-013]) is an acceptance criterion defined there.
**Version:** 2.0 — December 2026

---

## 1. How to use this document

Each journey follows one or two requests from start to finish while several people, each signed in with their own account, work in turn. For each journey you will find its actors, what must be true before starting, numbered steps, the expected outcome, and alternative or negative paths. The IDs in brackets after a step name the acceptance criteria that the step checks, so a failure can be traced to a screen rule.

**Environment:** `/login` on the address where the application runs (by default `http://localhost:4320`). Passwords are supplied separately and are never written in this document or in test evidence.

**Accounts referred to below:**

| Name | Role | Notes |
|---|---|---|
| **customer1** | customer | Submits requests. |
| **customer2** | customer | A second customer; must never see customer1's requests, and the reverse. |
| **admin1** | admin | Approves, rejects and books. |
| **worker1** | worker | Receives and accepts jobs. |
| **worker2** | worker | A second worker; must never see worker1's jobs, and the reverse. |
| **auditor1** | auditor | Reads every request and its history; changes nothing. |

**How each actor signs in:** open `/login`, type the username into "Username" and the account's password into "Password", and click "Sign in". Only one actor is signed in at a time in a browser; an actor's turn ends with "Sign out".

**Data already in the application:** the application is not restarted before a journey. Other requests and notifications may already exist, so a list may contain other rows and an unread count may be above zero. Never expect a fixed request number or a fixed count: a journey refers to "the request number from step N", which is the number shown in that step's confirmation message. Notification checks look for the notification text with that request number.

**Side effects:** every journey creates requests, and some approve, reject or book them. Requests cannot be deleted; note what you created.

**Journey index**

| ID | Journey | Actors |
|---|---|---|
| J01 | A request is approved, accepted and booked | customer1, admin1, worker1, worker2, auditor1 |
| J02 | A request is rejected | customer1, admin1, worker1, worker2, auditor1 |
| J03 | Two customers keep their requests apart | customer1, customer2, admin1 |

---

## J01 — A request is approved, accepted and booked

**Actors:** customer1 (asks), admin1 (approves and books), worker1 (accepts), worker2 and auditor1 (check what they may see)
**Goal:** One request goes through every step to "Booked", and every person sees exactly what concerns them.
**Preconditions:** Signed out. The six accounts can sign in.

**Steps and expected results:**
1. As customer1, open `/login`. → The heading "Sign in to Service Desk", the fields "Username" and "Password" and the button "Sign in" are shown, with no page header. [SD-001]
2. Sign in. → `/customer/requests` opens with the heading "My requests" and the link "New request"; the header shows "Signed in as customer1", "Home", "Notifications (<count>)" and "Sign out". [SD-002, SD-003, SD-008]
3. Click "New request", type "Fix kitchen tap" into "Title", "The kitchen tap drips all day." into "Description" and "2027-01-10" into "Preferred date", and click "Submit request". → `/customer/requests` shows "Request <number> has been submitted."; the table with the columns "Number", "Title" and "Status" has a row with that request number, "Fix kitchen tap" and "Submitted". [SD-007, SD-009, SD-008]
4. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
5. As admin1, sign in. → `/admin/requests` opens with the heading "All requests" and the header shows "Signed in as admin1"; the table has a row with the request number from step 3, "Fix kitchen tap", "customer1" and "Submitted". [SD-002, SD-003, SD-011]
6. Click the request number from step 3. → `/admin/requests/<number>` shows the heading "Request <number>" and the lines "Title: Fix kitchen tap", "Customer: customer1" and "Status: Submitted", the drop-down "Worker" with "Choose a worker" selected, the button "Approve", the field "Reason" and the button "Reject". [SD-007, SD-012, SD-013, SD-014]
7. Select "worker1" in "Worker" and click "Approve". → The page shows "Request <number> has been approved and assigned to worker1." and the lines "Status: Assigned" and "Assigned worker: worker1"; "Approve" and "Reject" are no longer shown. [SD-013, SD-020, SD-022]
8. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
9. As worker1, sign in. → `/worker/jobs` opens with the heading "My jobs" and the header shows "Signed in as worker1"; the table has a row with the request number from step 3, "Fix kitchen tap" and "Assigned". [SD-002, SD-003, SD-016]
10. Click the "Notifications (<count>)" link. → `/notifications` shows the heading "Notifications" and lists "New job <number> has been assigned to you." with the request number from step 3; the header on this page shows "Notifications (0)". [SD-021, SD-022]
11. Click "Home".
12. Click the request number from step 3. → `/worker/jobs/<number>` shows the heading "Job <number>", the lines "Title: Fix kitchen tap", "Description: The kitchen tap drips all day.", "Preferred date: 2027-01-10" and "Status: Assigned", and the button "Accept job". [SD-017]
13. Click "Accept job". → The page shows "You have accepted job <number>." and the line "Status: Accepted"; "Accept job" is no longer shown. [SD-007, SD-017, SD-020, SD-024]
14. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
15. As admin1, sign in. → `/admin/requests` opens; the row for the request number from step 3 shows "Accepted". [SD-002, SD-011]
16. Click the "Notifications (<count>)" link. → `/notifications` lists "Job <number> has been accepted by worker1." with the request number from step 3. [SD-021, SD-024]
17. Click "Home" and then the request number from step 3. → The request page shows "Status: Accepted" and "Assigned worker: worker1", the fields "Booking date" and "Booking time" and the button "Book". [SD-007, SD-012, SD-015]
18. Type "2027-01-15" into "Booking date" and "10:00" into "Booking time", and click "Book". → The page shows "Request <number> has been booked for 2027-01-15 at 10:00." and the lines "Status: Booked", "Booked date: 2027-01-15" and "Booked time: 10:00"; "Book" is no longer shown. [SD-015, SD-020, SD-025]
19. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
20. As customer1, sign in. → On "My requests" the row for the request number from step 3 shows "Booked". [SD-002, SD-008]
21. Click the "Notifications (<count>)" link. → `/notifications` lists "Your request <number> has been booked for 2027-01-15 at 10:00." above "Your request <number> has been approved.", both with the request number from step 3. [SD-021, SD-022, SD-025]
22. Click "Home" and then the request number from step 3. → `/customer/requests/<number>` shows the heading "Request <number>" and the lines "Title: Fix kitchen tap", "Status: Booked", "Booked date: 2027-01-15" and "Booked time: 10:00", and no action button. [SD-010]
23. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
24. As worker2, sign in. → `/worker/jobs` opens with the heading "My jobs" and the header shows "Signed in as worker2"; no row has the request number from step 3. [SD-002, SD-016, SD-018]
25. Open `/worker/jobs/<number>` with the request number from step 3 by typing the address. → HTTP status 403; the heading "Access denied" and the text "You do not have permission to open this page." are shown. [SD-018]
26. Open `/notifications`. → The heading "Notifications" is shown and no listed notification contains the request number from step 3. [SD-021, SD-022, SD-024, SD-025]
27. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
28. As auditor1, sign in. → `/auditor/requests` opens with the heading "Request audit"; the table with the columns "Number", "Title", "Customer" and "Status" has a row with the request number from step 3, "Fix kitchen tap", "customer1" and "Booked". [SD-002, SD-003, SD-019]
29. Click the request number from step 3. → `/auditor/requests/<number>` shows the heading "Audit of <number>" and the lines "Customer: customer1", "Status: Booked", "Assigned worker: worker1", "Booked date: 2027-01-15" and "Booked time: 10:00"; under the heading "History" the events are, in this order: "customer1 submitted the request.", "admin1 approved the request and assigned it to worker1.", "worker1 accepted the job.", "admin1 booked the visit for 2027-01-15 at 10:00."; no "Approve", "Reject", "Book" or "Accept job" button is shown. [SD-020]
30. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]

**Expected outcome:** The request ends as "Booked"; customer1, admin1 and worker1 each received exactly the notifications meant for them, worker2 saw nothing of it, and auditor1 saw the whole history without being able to change anything. [SD-007, SD-021]

**Alternative / negative paths:**
- **J01-A Wrong password:** at step 2, typing "wrong-password" into "Password" keeps the page at `/login` with "Invalid username or password." and nobody signed in. [SD-002]
- **J01-B No worker chosen:** at step 7, clicking "Approve" with "Choose a worker" selected shows "Choose a worker to assign.", the line "Status: Submitted" stays, and worker1 receives no notification for this request. [SD-013, SD-022]
- **J01-C Invalid booking:** at step 18, "15/01/2027" as the booking date shows "Enter the booking date as YYYY-MM-DD."; "10.00" as the booking time shows "Enter the booking time as HH:MM."; both empty show both messages; "Status: Accepted" stays. [SD-015]
- **J01-D Action sent twice:** after step 7, sending the "Approve" form again from a second browser tab that still shows the old page shows "This action is not available for this request." and changes nothing. [SD-007]
- **J01-E Another role's page:** as auditor1, opening `/admin/requests/<number>` with the request number from step 3 gives HTTP status 403 with "Access denied" and "You do not have permission to open this page.", and nothing changes. [SD-005]

---

## J02 — A request is rejected

**Actors:** customer1 (asks), admin1 (rejects), worker1, worker2 and auditor1 (check what they may see)
**Goal:** A rejected request stops at "Rejected", only its customer is told why, and no worker ever sees it.
**Preconditions:** Signed out.

**Steps and expected results:**
1. As customer1, sign in. → `/customer/requests` opens with the heading "My requests"; the header shows "Signed in as customer1". [SD-002, SD-003, SD-008]
2. Click "New request", type "Repair garden fence" into "Title", "Two fence panels are broken." into "Description" and "2027-02-01" into "Preferred date", and click "Submit request". → `/customer/requests` shows "Request <number> has been submitted."; the table has a row with that request number, "Repair garden fence" and "Submitted". [SD-007, SD-009]
3. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
4. As admin1, sign in and click the request number from step 2. → `/admin/requests/<number>` shows the heading "Request <number>" and the lines "Title: Repair garden fence", "Customer: customer1" and "Status: Submitted", the field "Reason" and the button "Reject". [SD-002, SD-011, SD-012, SD-014]
5. Leave "Reason" empty and click "Reject". → The page stays at `/admin/requests/<number>` and shows "Enter a reason for rejecting the request." and the line "Status: Submitted". [SD-014, SD-023]
6. Type "We do not cover your area." into "Reason" and click "Reject". → The page shows "Request <number> has been rejected." and the line "Status: Rejected"; "Approve" and "Reject" are no longer shown. [SD-007, SD-014, SD-020, SD-023]
7. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
8. As customer1, sign in. → On "My requests" the row for the request number from step 2 shows "Rejected". [SD-002, SD-008]
9. Click the "Notifications (<count>)" link. → `/notifications` lists "Your request <number> has been rejected. Reason: We do not cover your area." with the request number from step 2, exactly once (the failed attempt in step 5 created none). [SD-021, SD-023]
10. Click "Home" and then the request number from step 2. → `/customer/requests/<number>` shows the heading "Request <number>" and the lines "Title: Repair garden fence" and "Status: Rejected". [SD-010]
11. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
12. As worker1, sign in. → `/worker/jobs` opens with the heading "My jobs"; no row has the request number from step 2. [SD-002, SD-016, SD-018]
13. Open `/worker/jobs/<number>` with the request number from step 2 by typing the address. → HTTP status 403 with "Access denied" and "You do not have permission to open this page." [SD-018]
14. Open `/notifications`. → No listed notification contains the request number from step 2. [SD-021, SD-023]
15. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
16. As worker2, sign in. → `/worker/jobs` opens with the heading "My jobs"; no row has the request number from step 2. [SD-002, SD-016, SD-018]
17. Open `/worker/jobs/<number>` with the request number from step 2 by typing the address. → HTTP status 403 with "Access denied" and "You do not have permission to open this page." [SD-018]
18. Open `/notifications`. → No listed notification contains the request number from step 2. [SD-021, SD-023]
19. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
20. As auditor1, sign in and click the request number from step 2. → `/auditor/requests/<number>` shows the heading "Audit of <number>" and the line "Status: Rejected"; under "History" the events are, in this order: "customer1 submitted the request.", "admin1 rejected the request. Reason: We do not cover your area." [SD-002, SD-019, SD-020]
21. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]

**Expected outcome:** The request is "Rejected" and stays so; only customer1 was notified, with the reason; neither worker can list or open it; the history shows exactly the two successful actions. [SD-007, SD-020]

**Alternative / negative paths:**
- **J02-A Reason made only of spaces:** at step 6, a reason of three spaces shows "Enter a reason for rejecting the request." and "Status: Submitted" stays. [SD-014]
- **J02-B Incomplete form:** at step 2, clicking "Submit request" with all three fields empty stays at `/customer/requests/new` and shows "Enter a title.", "Enter a description." and "Enter the preferred date as YYYY-MM-DD."; "2027-02-30" as the preferred date shows "Enter the preferred date as YYYY-MM-DD." No request is created. [SD-009]

---

## J03 — Two customers keep their requests apart

**Actors:** customer1, customer2 (both role customer), admin1
**Goal:** Two people with the same role each see only their own requests; the admin sees both.
**Preconditions:** Signed out.

**Steps and expected results:**
1. As customer1, sign in. → `/customer/requests` opens with the heading "My requests"; the header shows "Signed in as customer1". [SD-002, SD-003]
2. Click "New request", type "Replace hallway light" into "Title", "The hallway light flickers." into "Description" and "2027-03-05" into "Preferred date", and click "Submit request". → `/customer/requests` shows "Request <number> has been submitted."; the table has a row with that request number, "Replace hallway light" and "Submitted". [SD-009, SD-008]
3. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
4. As customer2, sign in. → `/customer/requests` opens with the heading "My requests"; the header shows "Signed in as customer2"; no row has the request number from step 2 or the title "Replace hallway light". [SD-002, SD-003, SD-008]
5. Open `/customer/requests/<number>` with the request number from step 2 by typing the address. → HTTP status 403; the heading "Access denied" and the text "You do not have permission to open this page." are shown, and none of the request's details. [SD-010]
6. Click "Home", then "New request", type "Clean blocked gutter" into "Title", "Leaves block the front gutter." into "Description" and "2027-03-12" into "Preferred date", and click "Submit request". → `/customer/requests` shows "Request <number> has been submitted." with a request number different from (and higher than) the one from step 2; the table has a row with the new number, "Clean blocked gutter" and "Submitted", and still no row with the request number from step 2. [SD-009, SD-008]
7. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
8. As customer1, sign in. → "My requests" has a row with the request number from step 2, "Replace hallway light" and "Submitted", and no row with the request number from step 6 or the title "Clean blocked gutter". [SD-002, SD-008]
9. Open `/customer/requests/<number>` with the request number from step 6 by typing the address. → HTTP status 403 with "Access denied" and "You do not have permission to open this page." [SD-010]
10. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]
11. As admin1, sign in. → "All requests" has a row with the request number from step 2, "Replace hallway light", "customer1" and "Submitted", and a row with the request number from step 6, "Clean blocked gutter", "customer2" and "Submitted". [SD-002, SD-011]
12. Click "Sign out". → `/login` shows "You have been signed out." [SD-004]

**Expected outcome:** Each customer lists and opens only their own request; typing the address of the other customer's request gives "Access denied"; the admin sees both requests with the right customer. [SD-008, SD-010, SD-011]

**Alternative / negative paths:**
- **J03-A Unknown request number:** as customer2, opening `/customer/requests/REQ-9999` (a number that does not exist) gives HTTP status 403 with "Access denied", not "Page not found". [SD-010, SD-006]
- **J03-B Notifications stay with their owner:** after step 11, as admin1 approve the request from step 2 and assign "worker1"; then as customer2, the page `/notifications` lists no notification with the request number from step 2, while customer1's lists "Your request <number> has been approved." with that number. [SD-013, SD-021, SD-022]

---

## Appendix — Traceability: criteria covered by journeys

| Screen | Criterion IDs | Journeys |
|---|---|---|
| S1 Sign-in page | SD-001, SD-002 | J01, J02, J03 |
| S2 Page header and signing out | SD-003, SD-004 | J01, J02, J03 |
| S3 Access denied and Page not found | SD-005, SD-006 | J01 (J01-E), J03 (J03-A) |
| S4 My requests | SD-008 | J01, J02, J03 |
| S5 New request | SD-009 | J01, J02, J03 |
| S6 Customer request page | SD-010 | J01, J02, J03 |
| S7 All requests | SD-011 | J01, J02, J03 |
| S8 Admin request page | SD-012…015 | J01, J02, J03 (J03-B) |
| S9 My jobs | SD-016 | J01, J02 |
| S10 Job page | SD-017, SD-018 | J01, J02 |
| S11 Request audit | SD-019 | J01, J02 |
| S12 Audit of a request | SD-020 | J01, J02 |
| S13 Notifications | SD-021…025 | J01, J02, J03 (J03-B) |
| Appendix A | SD-007 | J01, J02 |

Criteria not fully walked by any journey step should be tested directly from the screen document: **SD-006** (only its "Access denied" counterpart is walked in J03-A; the "Page not found" cases are not).
