# Service Desk Cross-Role Journeys

These journeys check that several people, each signed in with their own account, work together through one request. Every step starts with the actor who performs it, names the requirements it relies on (see `requirements.md`), and lists the checkpoint: the exact texts that actor must see. All quoted texts are defined in `requirements.md` and are used here unchanged.

## Rules for both journeys

- Start each journey with a freshly started application: no requests, no notifications, no history events, nobody signed in. Because of this, the journey's request is `REQ-0001`. If a journey is run without restarting the application, the request number, the lists and the notification counts differ from the checkpoints below, so the checkpoints no longer apply.
- Each actor signs in on `/login` by typing their username into `Username`, the account's password into `Password` and clicking `Sign in`. Passwords are never written in this document.
- Only one actor is signed in at a time in a browser. Each actor's last step ends with clicking `Sign out`, after which the page `/login` shows the message `You have been signed out.` (SD-004).
- worker1 and worker2 are two different actors with the same role, `worker`.

Test data:

| Item | J01 | J02 |
|------|-----|-----|
| Title | `Fix kitchen tap` | `Repair garden fence` |
| Description | `The kitchen tap drips all day.` | `Two fence panels are broken.` |
| Preferred date | `2027-01-10` | `2027-02-01` |
| Assigned worker | `worker1` | none |
| Rejection reason | none | `We do not cover your area.` |
| Booking date and time | `2027-01-15` at `10:00` | none |

## Journey J01: Approved and booked

1. **customer1** signs in.
   Requirements: SD-002, SD-003, SD-008.
   Checkpoint: the page is `/customer/requests` with the heading `My requests`; the header shows `Signed in as customer1`, `Home`, `Notifications (0)` and `Sign out`; the page shows `You have no requests.`

2. **customer1** clicks `New request`, types `Fix kitchen tap` into `Title`, `The kitchen tap drips all day.` into `Description` and `2027-01-10` into `Preferred date`, and clicks `Submit request`.
   Requirements: SD-007, SD-009.
   Checkpoint: the page is `/customer/requests` and shows the message `Request REQ-0001 has been submitted.`; the table has the columns `Number`, `Title` and `Status` and a row with `REQ-0001`, `Fix kitchen tap` and `Submitted`. Then customer1 clicks `Sign out` (SD-004).

3. **admin1** signs in.
   Requirements: SD-002, SD-003, SD-011.
   Checkpoint: the page is `/admin/requests` with the heading `All requests`; the header shows `Signed in as admin1` and `Notifications (0)`; the table has a row with `REQ-0001`, `Fix kitchen tap`, `customer1` and `Submitted`.

4. **admin1** clicks the link `REQ-0001`.
   Requirements: SD-007, SD-012, SD-013, SD-014.
   Checkpoint: the page is `/admin/requests/REQ-0001` with the heading `Request REQ-0001` and the lines `Title: Fix kitchen tap`, `Customer: customer1` and `Status: Submitted`; it shows the drop-down `Worker` with `Choose a worker` selected, the button `Approve`, the field `Reason` and the button `Reject`.

5. **admin1** selects `worker1` in `Worker` and clicks `Approve`.
   Requirements: SD-013, SD-020, SD-022.
   Checkpoint: the page is `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been approved and assigned to worker1.` and the lines `Status: Assigned` and `Assigned worker: worker1`. Then admin1 clicks `Sign out` (SD-004).

6. **worker1** signs in.
   Requirements: SD-002, SD-003, SD-016, SD-022.
   Checkpoint: the page is `/worker/jobs` with the heading `My jobs`; the header shows `Signed in as worker1` and `Notifications (1)`; the table has a row with `REQ-0001`, `Fix kitchen tap` and `Assigned`.

7. **worker1** clicks `Notifications (1)`.
   Requirements: SD-021, SD-022.
   Checkpoint: the page is `/notifications` with the heading `Notifications` and lists `New job REQ-0001 has been assigned to you.`; the header now shows `Notifications (0)`.

8. **worker1** clicks `Home` and then the link `REQ-0001`.
   Requirements: SD-003, SD-017.
   Checkpoint: the page is `/worker/jobs/REQ-0001` with the heading `Job REQ-0001` and the lines `Title: Fix kitchen tap`, `Description: The kitchen tap drips all day.`, `Preferred date: 2027-01-10` and `Status: Assigned`, and the button `Accept job`.

9. **worker1** clicks `Accept job`.
   Requirements: SD-007, SD-017, SD-020, SD-024.
   Checkpoint: the page is `/worker/jobs/REQ-0001` and shows the message `You have accepted job REQ-0001.` and the line `Status: Accepted`. Then worker1 clicks `Sign out` (SD-004).

10. **admin1** signs in.
    Requirements: SD-002, SD-003, SD-011, SD-024.
    Checkpoint: the page is `/admin/requests`; the header shows `Signed in as admin1` and `Notifications (1)`; the row for `REQ-0001` shows `Accepted`.

11. **admin1** clicks `Notifications (1)`.
    Requirements: SD-021, SD-024.
    Checkpoint: the page is `/notifications` and lists `Job REQ-0001 has been accepted by worker1.`; the header now shows `Notifications (0)`.

12. **admin1** clicks `Home` and then the link `REQ-0001`.
    Requirements: SD-007, SD-012, SD-015.
    Checkpoint: the page is `/admin/requests/REQ-0001` and shows the lines `Status: Accepted` and `Assigned worker: worker1`, the fields `Booking date` and `Booking time`, and the button `Book`.

13. **admin1** types `2027-01-15` into `Booking date` and `10:00` into `Booking time` and clicks `Book`.
    Requirements: SD-015, SD-020, SD-025.
    Checkpoint: the page is `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been booked for 2027-01-15 at 10:00.` and the lines `Status: Booked`, `Booked date: 2027-01-15` and `Booked time: 10:00`. Then admin1 clicks `Sign out` (SD-004).

14. **customer1** signs in.
    Requirements: SD-002, SD-003, SD-008, SD-022, SD-025.
    Checkpoint: the page is `/customer/requests`; the header shows `Signed in as customer1` and `Notifications (2)`; the row for `REQ-0001` shows `Booked`.

15. **customer1** clicks `Notifications (2)`.
    Requirements: SD-021, SD-022, SD-025.
    Checkpoint: the page is `/notifications` and lists, in this order (newest first), `Your request REQ-0001 has been booked for 2027-01-15 at 10:00.` and then `Your request REQ-0001 has been approved.`; the header now shows `Notifications (0)`.

16. **customer1** clicks `Home` and then the link `REQ-0001`.
    Requirements: SD-010.
    Checkpoint: the page is `/customer/requests/REQ-0001` with the heading `Request REQ-0001` and the lines `Title: Fix kitchen tap`, `Status: Booked`, `Booked date: 2027-01-15` and `Booked time: 10:00`. Then customer1 clicks `Sign out` (SD-004).

17. **worker2** signs in.
    Requirements: SD-002, SD-003, SD-016, SD-018, SD-022.
    Checkpoint: the page is `/worker/jobs` with the heading `My jobs`; the header shows `Signed in as worker2` and `Notifications (0)`; the page shows `You have no jobs.`

18. **worker2** opens `/worker/jobs/REQ-0001` by typing the address.
    Requirements: SD-018.
    Checkpoint: HTTP status 403; the page shows the heading `Access denied` and the text `You do not have permission to open this page.`

19. **worker2** opens `/notifications`.
    Requirements: SD-021, SD-022, SD-024, SD-025.
    Checkpoint: the page shows the heading `Notifications` and the message `You have no notifications.` Then worker2 clicks `Sign out` (SD-004).

20. **auditor1** signs in.
    Requirements: SD-002, SD-003, SD-019, SD-021.
    Checkpoint: the page is `/auditor/requests` with the heading `Request audit`; the header shows `Signed in as auditor1` and `Notifications (0)`; the table has the columns `Number`, `Title`, `Customer` and `Status` and a row with `REQ-0001`, `Fix kitchen tap`, `customer1` and `Booked`.

21. **auditor1** clicks the link `REQ-0001`.
    Requirements: SD-020.
    Checkpoint: the page is `/auditor/requests/REQ-0001` with the heading `Audit of REQ-0001` and the lines `Customer: customer1`, `Status: Booked`, `Assigned worker: worker1`, `Booked date: 2027-01-15` and `Booked time: 10:00`; under the heading `History` the events are listed in this order: `customer1 submitted the request.`, `admin1 approved the request and assigned it to worker1.`, `worker1 accepted the job.`, `admin1 booked the visit for 2027-01-15 at 10:00.`; the page shows no `Approve`, `Reject`, `Book` or `Accept job` button. Then auditor1 clicks `Sign out` (SD-004).

## Journey J02: Rejected

1. **customer1** signs in.
   Requirements: SD-002, SD-003, SD-008.
   Checkpoint: the page is `/customer/requests` with the heading `My requests`; the header shows `Signed in as customer1` and `Notifications (0)`; the page shows `You have no requests.`

2. **customer1** clicks `New request`, types `Repair garden fence` into `Title`, `Two fence panels are broken.` into `Description` and `2027-02-01` into `Preferred date`, and clicks `Submit request`.
   Requirements: SD-007, SD-009.
   Checkpoint: the page is `/customer/requests` and shows the message `Request REQ-0001 has been submitted.`; the table has a row with `REQ-0001`, `Repair garden fence` and `Submitted`. Then customer1 clicks `Sign out` (SD-004).

3. **admin1** signs in and clicks the link `REQ-0001`.
   Requirements: SD-002, SD-011, SD-012, SD-014.
   Checkpoint: the page is `/admin/requests/REQ-0001` with the heading `Request REQ-0001` and the lines `Title: Repair garden fence`, `Customer: customer1` and `Status: Submitted`; it shows the field `Reason` and the button `Reject`.

4. **admin1** leaves `Reason` empty and clicks `Reject`.
   Requirements: SD-014, SD-023.
   Checkpoint: the page stays at `/admin/requests/REQ-0001` and shows the message `Enter a reason for rejecting the request.` and the line `Status: Submitted`.

5. **admin1** types `We do not cover your area.` into `Reason` and clicks `Reject`.
   Requirements: SD-007, SD-014, SD-020, SD-023.
   Checkpoint: the page is `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been rejected.` and the line `Status: Rejected`. Then admin1 clicks `Sign out` (SD-004).

6. **customer1** signs in.
   Requirements: SD-002, SD-003, SD-008, SD-023.
   Checkpoint: the page is `/customer/requests`; the header shows `Signed in as customer1` and `Notifications (1)` (one notification only: the failed attempt in step 4 created none); the row for `REQ-0001` shows `Rejected`.

7. **customer1** clicks `Notifications (1)`.
   Requirements: SD-021, SD-023.
   Checkpoint: the page is `/notifications` and lists `Your request REQ-0001 has been rejected. Reason: We do not cover your area.`; the header now shows `Notifications (0)`.

8. **customer1** clicks `Home` and then the link `REQ-0001`.
   Requirements: SD-010.
   Checkpoint: the page is `/customer/requests/REQ-0001` with the heading `Request REQ-0001` and the lines `Title: Repair garden fence` and `Status: Rejected`. Then customer1 clicks `Sign out` (SD-004).

9. **worker1** signs in.
   Requirements: SD-002, SD-003, SD-016, SD-018, SD-023.
   Checkpoint: the page is `/worker/jobs` with the heading `My jobs`; the header shows `Signed in as worker1` and `Notifications (0)`; the page shows `You have no jobs.`

10. **worker1** opens `/worker/jobs/REQ-0001` by typing the address.
    Requirements: SD-018.
    Checkpoint: HTTP status 403; the page shows the heading `Access denied` and the text `You do not have permission to open this page.`

11. **worker1** opens `/notifications`.
    Requirements: SD-021, SD-023.
    Checkpoint: the page shows the heading `Notifications` and the message `You have no notifications.` Then worker1 clicks `Sign out` (SD-004).

12. **worker2** signs in.
    Requirements: SD-002, SD-003, SD-016, SD-018, SD-023.
    Checkpoint: the page is `/worker/jobs` with the heading `My jobs`; the header shows `Signed in as worker2` and `Notifications (0)`; the page shows `You have no jobs.`

13. **worker2** opens `/worker/jobs/REQ-0001` by typing the address.
    Requirements: SD-018.
    Checkpoint: HTTP status 403; the page shows the heading `Access denied` and the text `You do not have permission to open this page.`

14. **worker2** opens `/notifications`.
    Requirements: SD-021, SD-023.
    Checkpoint: the page shows the heading `Notifications` and the message `You have no notifications.` Then worker2 clicks `Sign out` (SD-004).

15. **auditor1** signs in and clicks the link `REQ-0001`.
    Requirements: SD-002, SD-019, SD-020.
    Checkpoint: the page is `/auditor/requests/REQ-0001` with the heading `Audit of REQ-0001` and the line `Status: Rejected`; under the heading `History` the events are listed in this order: `customer1 submitted the request.`, `admin1 rejected the request. Reason: We do not cover your area.` Then auditor1 clicks `Sign out` (SD-004).

## Actors and roles per step

The five actors are five different accounts. worker1 and worker2 are different actors who share the role `worker`.

| Actor | Role ID |
|-------|---------|
| customer1 | customer |
| admin1 | admin |
| worker1 | worker |
| worker2 | worker |
| auditor1 | auditor |

Journey J01:

| Step | Actor | Role ID |
|------|-------|---------|
| 1 | customer1 | customer |
| 2 | customer1 | customer |
| 3 | admin1 | admin |
| 4 | admin1 | admin |
| 5 | admin1 | admin |
| 6 | worker1 | worker |
| 7 | worker1 | worker |
| 8 | worker1 | worker |
| 9 | worker1 | worker |
| 10 | admin1 | admin |
| 11 | admin1 | admin |
| 12 | admin1 | admin |
| 13 | admin1 | admin |
| 14 | customer1 | customer |
| 15 | customer1 | customer |
| 16 | customer1 | customer |
| 17 | worker2 | worker |
| 18 | worker2 | worker |
| 19 | worker2 | worker |
| 20 | auditor1 | auditor |
| 21 | auditor1 | auditor |

Journey J02:

| Step | Actor | Role ID |
|------|-------|---------|
| 1 | customer1 | customer |
| 2 | customer1 | customer |
| 3 | admin1 | admin |
| 4 | admin1 | admin |
| 5 | admin1 | admin |
| 6 | customer1 | customer |
| 7 | customer1 | customer |
| 8 | customer1 | customer |
| 9 | worker1 | worker |
| 10 | worker1 | worker |
| 11 | worker1 | worker |
| 12 | worker2 | worker |
| 13 | worker2 | worker |
| 14 | worker2 | worker |
| 15 | auditor1 | auditor |
