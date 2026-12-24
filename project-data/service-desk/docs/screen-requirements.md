# Service Desk — Screen Requirements

**Document type:** Business requirements, written per screen
**Audience:** Testers who use the website through a browser only
**Companion document:** `journeys.md` (journeys that walk through several screens and cite the IDs below)
**Version:** 2.0 — December 2026

---

## 1. Introduction

### 1.1 What Service Desk is

Service Desk is a small web application for a home-services company. A customer asks for a service visit, an admin reviews the request, a worker accepts the job, the admin books a date and time, and the customer sees the booking. An auditor can read every request and its history but cannot change anything.

The numbered acceptance criteria SD-001 to SD-025 in the screen sections below are the specification. The sections before the screens summarise them and add general rules that apply to every page; they never contradict a criterion.

### 1.2 Roles in scope

| Role ID | Accounts | Summary of rights |
|---|---|---|
| **customer** | customer1, customer2 | Submits requests for a service visit and follows **their own** requests. A customer never sees or opens a request of another customer. |
| **admin** | admin1 | Sees every request. Approves a submitted request and assigns a worker, rejects it with a reason, or books the visit once the worker has accepted. |
| **worker** | worker1, worker2 | Sees only the jobs assigned to them and accepts an assigned job. Never sees a job of the other worker. |
| **auditor** | auditor1 | Reads every request and its history. Changes nothing. |

The application has exactly six fixed accounts. No other accounts exist, and no account can be created, changed or deleted. Two accounts share the role customer (customer1 and customer2 are different people), and two share the role worker (worker1 and worker2 are different people).

### 1.3 Test environment

- **Entry point:** `/login` on the address where the application runs (by default `http://localhost:4320`).
- **Accounts** (each password is supplied separately and is not part of this document):

| Username | Role ID | Home page after sign-in | Main heading of the home page |
|---|---|---|---|
| customer1 | customer | `/customer/requests` | "My requests" |
| customer2 | customer | `/customer/requests` | "My requests" |
| admin1 | admin | `/admin/requests` | "All requests" |
| worker1 | worker | `/worker/jobs` | "My jobs" |
| worker2 | worker | `/worker/jobs` | "My jobs" |
| auditor1 | auditor | `/auditor/requests` | "Request audit" |

- **Data already in the application:** do not assume a freshly started application. Other requests, notifications and history events may already exist, so lists may contain other rows, unread counts may be above zero and request numbers depend on what was created before. Identify a request by the request number shown in the confirmation message after it was submitted.
- **Test data** to type (use these values; they are valid unless marked otherwise):

| Item | Value |
|---|---|
| Title | "Fix kitchen tap" |
| Description | "The kitchen tap drips all day." |
| Preferred date | "2027-01-10" |
| Second title, description and preferred date | "Repair garden fence", "Two fence panels are broken.", "2027-02-01" |
| Third title, description and preferred date | "Replace hallway light", "The hallway light flickers.", "2027-03-05" |
| Fourth title, description and preferred date | "Clean blocked gutter", "Leaves block the front gutter.", "2027-03-12" |
| Rejection reason | "We do not cover your area." |
| Booking date and booking time | "2027-01-15" and "10:00" |
| Wrong password (invalid) | "wrong-password" |
| Unknown username (invalid) | "nobody" |
| Username with different capital letters (invalid) | "Customer1" |
| Date in the wrong format (invalid) | "15/01/2027" |
| Date that is not a real calendar date (invalid) | "2027-02-30" |
| Time in the wrong format (invalid) | "10.00" |
| Time with an hour above 23 (invalid) | "25:00" |
| Request number that does not exist | `REQ-9999` (as long as fewer than 9999 requests were created) |

### 1.4 Conventions used in this document

- **Exact texts.** Text in double quotes is the exact visible text: same letters, capital letters, spaces and punctuation. All texts use plain ASCII characters only (no curly quotes, no apostrophes). Addresses are written in backticks, for example `/customer/requests`.
- **Placeholders.** Inside a quoted text or an address, a word in angle brackets is replaced by a value: `<number>` is a request number such as REQ-0042; `<username>`, `<customer>`, `<admin>` and `<worker>` are account usernames; `<title>`, `<description>` and `<reason>` are typed values after leading and trailing spaces are removed; `<date>` is a date in the format YYYY-MM-DD; `<time>` is a time in the format HH:MM; `<count>` is a whole number written in digits without leading zeros; `<status>` is one of the five statuses of section 1.5. Each placeholder comes with at least one complete example.
- **Request numbers** shown on screen are `REQ-` followed by a sequence number written with at least four digits, padded with leading zeros (for example REQ-0007, REQ-0123, REQ-9999, then REQ-10000).
- Each screen section has: Purpose, Who, Address, What is on it, Rules, and **numbered acceptance criteria** (for example `SD-008`). The criteria are the testable requirements; journeys cite them by number. The numbers come from the earlier one-requirement-per-section version of this document and are kept unchanged, which is why the cross-screen status rule SD-007 sits in Appendix A.
- "Empty state" means what a page shows when there is nothing to list.

### 1.5 Shared vocabulary and general rules

**Request status** (a request always has exactly one):

| Status | Meaning |
|---|---|
| Submitted | The customer has submitted the request; an admin has not handled it yet. Every new request starts here. |
| Rejected | An admin rejected the request with a reason. Final. |
| Assigned | An admin approved the request and assigned a worker. |
| Accepted | The assigned worker accepted the job. |
| Booked | An admin booked the visit date and time. Final. |

**General rules** (apply to every page):

1. Pages are plain server-rendered HTML. No client-side scripting is needed or used for any behaviour in this document.
2. Every form uses the POST method and posts to the address of the page it is on. The only exception is the "Sign out" form, which posts to `/logout`.
3. Forms use no browser-side validation: no `required`, `pattern`, `min`, `max` or `maxlength` attributes, and the date and time fields are text fields (`type="text"`). Every validation message comes from the server.
4. Every field has a visible label connected to the field, whose text is exactly the label named in this document. Every button is a button element whose text is exactly the button name in this document. Every link's text is exactly the link name in this document.
5. After a successful form post, the server answers with a redirect (HTTP 303) to the page named in the criterion. The confirmation message named in the criterion is shown on that page directly after the redirect and is not shown when the page is opened again later.
6. When a form post fails a check on the typed or selected values, or the status check of SD-007, the server shows the same page again at the same address with HTTP status 200, shows every error message that applies, keeps the values typed into the text fields (never the password), and changes nothing.
7. Leading and trailing spaces are removed from every typed value except "Username" and "Password" before the value is checked and saved. A value that is empty after this counts as empty. Username and password are compared exactly as typed; usernames are case-sensitive.
8. Values typed by users are shown as plain text (HTML special characters are escaped). Line breaks typed in a multi-line field are shown as single spaces.
9. Each page has one main heading (`h1`) with the text given in its screen section. The HTML title of each page is the same text as its main heading. The heading "History" on the auditor's request page is an `h2`.
10. On request pages, each detail line is its own paragraph with the exact form `Label: value`, for example "Status: Submitted".
11. Lists of requests are HTML tables whose header cells are exactly the column names in the screen section. Rows are in ascending order of request number. The cell in the "Number" column contains a link whose text is the request number and which opens that request's page for the signed-in user's role.
12. Confirmation messages and error messages are shown as plain text on the page. The application uses no pop-ups and no browser dialogs.
13. A date is valid when it has the exact form YYYY-MM-DD (four-digit year, two-digit month 01 to 12, two-digit day) and is a real calendar date, leap years included ("2028-02-29" is valid, "2027-02-29" and "2027-02-30" are not). A time is valid when it has the exact form HH:MM with a two-digit hour 00 to 23 and two-digit minutes 00 to 59 ("09:30" is valid, "9:30", "10.00" and "24:00" are not). Dates are never compared with today's date. Dates and times are stored and shown exactly as typed.
14. All data is kept in memory. When the application starts there are no requests, no notifications and no history events, only the six accounts exist and nobody is signed in. Stopping the application loses all data and all sign-ins. Tests never rely on a fresh start (see section 1.3).
15. HTTP status codes: 200 for every page shown normally (including a form shown again with error messages); 302 when a page opened with GET is redirected; 303 after a form post that succeeds or that redirects to `/login`; 403 for the "Access denied" page; 404 for the "Page not found" page.

---

## 2. Screen map

| # | Screen | Address | Reached from | customer | admin | worker | auditor |
|---|---|---|---|---|---|---|---|
| S1 | Sign-in page | `/login` (and `/` while signed out) | Entry point | ✓ | ✓ | ✓ | ✓ |
| S2 | Page header and signing out | Every signed-in page; "Sign out" posts to `/logout` | Every signed-in page | ✓ | ✓ | ✓ | ✓ |
| S3 | Access denied and Page not found pages | Any address the user may not open, or that does not exist | Typed addresses | ✓ | ✓ | ✓ | ✓ |
| S4 | My requests | `/customer/requests` | Sign-in, header "Home" | ✓ | ✗ | ✗ | ✗ |
| S5 | New request | `/customer/requests/new` | "New request" link | ✓ | ✗ | ✗ | ✗ |
| S6 | Customer request page | `/customer/requests/<number>` | A row of My requests | ✓ own only | ✗ | ✗ | ✗ |
| S7 | All requests | `/admin/requests` | Sign-in, header "Home" | ✗ | ✓ | ✗ | ✗ |
| S8 | Admin request page | `/admin/requests/<number>` | A row of All requests | ✗ | ✓ | ✗ | ✗ |
| S9 | My jobs | `/worker/jobs` | Sign-in, header "Home" | ✗ | ✗ | ✓ | ✗ |
| S10 | Job page | `/worker/jobs/<number>` | A row of My jobs | ✗ | ✗ | ✓ own jobs only | ✗ |
| S11 | Request audit | `/auditor/requests` | Sign-in, header "Home" | ✗ | ✗ | ✗ | ✓ |
| S12 | Audit of a request | `/auditor/requests/<number>` | A row of Request audit | ✗ | ✗ | ✗ | ✓ |
| S13 | Notifications | `/notifications` | Header "Notifications (<count>)" | ✓ | ✓ | ✓ | ✓ |

---

## S1. Sign-in page

**Purpose:** Let a signed-out visitor sign in and land on the home page of their role.
**Who:** Signed-out visitors. A signed-in user who opens `/login` or `/` is sent to the home page of their role.
**Address:** `/login`. Opening `/` while signed out leads here.

**What is on it:** Heading "Sign in to Service Desk", a text field labelled "Username", a password field labelled "Password" and a button "Sign in". The page header of S2 is not shown on this page.

**Rules:**
- Each of the six fixed accounts signs in with its username and the account's password and is then taken to the home page of its role (see the accounts table in section 1.3).
- A wrong password, an unknown username, a username typed with different capital letters, or an empty username or password signs nobody in; the page stays at `/login` and shows "Invalid username or password."
- Directly after signing out, this page also shows "You have been signed out." (S2).

**Acceptance criteria:**
- **SD-001** The page `/login` shows the heading "Sign in to Service Desk", a text field labelled "Username", a password field labelled "Password" and a button "Sign in", and no page header; opening `/` while signed out goes to `/login`, which shows the heading "Sign in to Service Desk".
- **SD-002** Typing an account's username into "Username" and its password into "Password" and clicking "Sign in" opens the home page of its role: customer1 and customer2 are taken to `/customer/requests` with the heading "My requests", admin1 to `/admin/requests` with the heading "All requests", worker1 and worker2 to `/worker/jobs` with the heading "My jobs", and auditor1 to `/auditor/requests` with the heading "Request audit"; while signed in, opening `/` or `/login` goes to the account's own home page (for customer1, `/customer/requests`); signing in with a wrong password ("wrong-password" for customer1), an unknown username ("nobody" with any password), a username with different capital letters ("Customer1" with customer1's password), or with the username or the password left empty signs nobody in, keeps the page at `/login` and shows "Invalid username or password."

---

## S2. Page header and signing out (on every signed-in page)

**Purpose:** Show who is signed in, lead back home and to the notifications, and let the user sign out.
**Who:** Every signed-in user, on every page shown to them, including the "Access denied" and "Page not found" pages of S3.
**Address:** Every signed-in page. The "Sign out" button posts to `/logout`.

**What is on it:**
- The text "Signed in as <username>" with the signed-in account's username, for example "Signed in as customer1" or "Signed in as worker2".
- A link "Home", which opens the home page of the signed-in user's role.
- A link whose whole text is "Notifications (<count>)", where `<count>` is the number of the signed-in user's unread notifications, for example "Notifications (3)" when three are unread; the link opens `/notifications`.
- A button "Sign out".

**Rules:**
- Clicking "Sign out" ends the session and goes to `/login`, which shows the heading "Sign in to Service Desk" and the message "You have been signed out."
- After signing out, the pages of the signed-out account can no longer be opened in that browser; opening one goes to `/login`.

**Acceptance criteria:**
- **SD-003** Every page shown to a signed-in user, including the "Access denied" and "Page not found" pages, starts with a header that shows "Signed in as <username>" with that user's username (for example "Signed in as customer2"), a link "Home" that opens the home page of the user's role, a link whose whole text is "Notifications (<count>)" with `<count>` equal to the user's number of unread notifications and which opens `/notifications`, and a button "Sign out".
- **SD-004** Clicking "Sign out" goes to `/login`, which shows the heading "Sign in to Service Desk" and the message "You have been signed out."; after customer1 signs out, opening `/customer/requests` in the same browser goes to `/login`.

---

## S3. Access denied and Page not found pages

**Purpose:** Keep each role inside its own pages, and answer clearly when an address does not exist.
**Who:** Signed-in users who open, or post a form to, an address they may not use or that does not exist. Signed-out visitors are sent to `/login` instead.
**Address:** The address that was opened (there is no redirect).

**What is on it:**
- "Access denied" page: the header of S2, the heading "Access denied" and the text "You do not have permission to open this page." HTTP status 403.
- "Page not found" page: the header of S2, the heading "Page not found" and the text "The page you asked for does not exist." HTTP status 404.

**Rules:**
- **Role areas.** `/customer` and `/customer/...` belong to role customer; `/admin` and `/admin/...` to role admin; `/worker` and `/worker/...` to role worker; `/auditor` and `/auditor/...` to role auditor. `/notifications` is open to every signed-in user. The rules apply both to opening a page and to posting a form.
- **Order of checks.** First, a visitor who is not signed in is sent to `/login`. Second, a signed-in user whose role does not own the address gets the "Access denied" page, even when the address does not exist. Third, the page's own criterion decides (for example SD-006, SD-010 and SD-018).
- **Undefined addresses.** An address that this document does not define, inside the user's own role area or outside every role area, is undefined. Opening `/logout` as a page, instead of posting the "Sign out" form, is also undefined. In an address, a request number is `REQ-` followed by one or more digits; any other text in that place (for example `abc`) makes the address undefined.
- **Request numbers that do not exist.** On the admin's and the auditor's request pages, a request number that does not exist gives "Page not found". A customer or a worker who opens a request number they are not allowed to see, including one that does not exist, gets "Access denied" instead (SD-010, SD-018).

**Acceptance criteria:**
- **SD-005** A signed-in user opens the pages of their own role normally, and opening a page or posting a form at an address in another role's area, even an address that does not exist, answers with HTTP status 403 at the same address (no redirect), changes nothing and shows the header, the heading "Access denied" and the text "You do not have permission to open this page." (for example customer1 or customer2 opening `/admin/requests`, admin1 opening `/worker/jobs`, worker1 opening `/customer/requests`, auditor1 opening `/admin/requests/<number>`, worker2 opening `/auditor/requests`); a visitor who is not signed in and opens any address other than `/login` (for example `/admin/requests`, `/worker/jobs/<number>`, `/notifications` or `/no-such-page`) is redirected to `/login`, which shows the heading "Sign in to Service Desk"; a visitor who is not signed in and posts a form to any address other than `/login` changes nothing and is redirected to `/login`; an auditor who posts a form to an admin address (for example `/admin/requests/<number>`) changes nothing and gets the heading "Access denied" and the text "You do not have permission to open this page." with HTTP status 403.
- **SD-006** A signed-in user who opens an undefined address gets HTTP status 404 at the same address with the header, the heading "Page not found" and the text "The page you asked for does not exist." (for example customer1 opening `/no-such-page`, customer1 opening `/customer/requests/abc`, any signed-in user opening `/logout` as a page, and admin1 opening `/admin/requests/REQ-9999` when no request REQ-9999 exists).

---

## S4. My requests (customer home page)

**Purpose:** Show the signed-in customer the requests they have submitted, with their current status.
**Who:** Role customer (customer1, customer2).
**Address:** `/customer/requests`.

**What is on it:** Heading "My requests"; a link "New request", which opens `/customer/requests/new`; and, when the signed-in customer has requests, a table with the column headers "Number", "Title" and "Status" with one row for each of that customer's requests. The request number in each row is a link to `/customer/requests/<number>`.

**Rules:**
- Only the signed-in customer's own requests are listed. A request submitted by another customer is never listed, whatever its status: customer1 never sees customer2's requests here, and customer2 never sees customer1's.
- After a successful submission (S5), this page shows the confirmation message "Request <number> has been submitted." once.

**Empty state:** "You have no requests." (shown only to a customer who has never submitted a request).

**Acceptance criteria:**
- **SD-008** The page `/customer/requests` shows the heading "My requests" and a link "New request" that opens `/customer/requests/new`, and lists every request of the signed-in customer, and no other, in a table with the column headers "Number", "Title" and "Status" (each request number a link to `/customer/requests/<number>`), or the empty-state message of this screen when the customer has no requests; a request submitted by another customer account (for example a request of customer1 while customer2 is signed in) is never listed on this page.

---

## S5. New request

**Purpose:** Let a customer ask for a service visit.
**Who:** Role customer.
**Address:** `/customer/requests/new`.

**What is on it:** Heading "New request", a text field labelled "Title", a multi-line text field labelled "Description", a text field labelled "Preferred date" and a button "Submit request".

**Rules:**
- All three fields are required. The preferred date must be a valid date in the format YYYY-MM-DD (general rule 13).
- A valid submission creates a request with status "Submitted", owned by the signed-in customer, gives it the next request number, goes to `/customer/requests` and shows "Request <number> has been submitted." with the new number, for example "Request REQ-0042 has been submitted."
- **Request numbers.** Each new request, from any customer, gets the next number in one shared sequence, which starts at 1 each time the application starts. A submission that fails a check does not use up a number. Numbers are never reused.
- **Validation messages** (every message that applies is shown; no request is created and the page stays at `/customer/requests/new`):

| Field | Refused when | Message |
|---|---|---|
| Title | empty, or made only of spaces | "Enter a title." |
| Description | empty | "Enter a description." |
| Preferred date | empty, in the wrong format (for example "15/01/2027"), or not a real calendar date (for example "2027-02-30") | "Enter the preferred date as YYYY-MM-DD." |

**Acceptance criteria:**
- **SD-009** Typing a title, a description and a valid preferred date (for example "Fix kitchen tap", "The kitchen tap drips all day." and "2027-01-10") and clicking "Submit request" creates a request with status "Submitted" owned by the signed-in customer, goes to `/customer/requests`, shows "Request <number> has been submitted." with the new request number, and the table shows a row with that number, "Fix kitchen tap" and "Submitted"; the next valid submission gets a different, higher number; a submission with an empty title or a title made only of spaces shows "Enter a title.", one with an empty description shows "Enter a description.", and one with an empty preferred date, a date in the wrong format ("15/01/2027") or a date that is not a real calendar date ("2027-02-30") shows "Enter the preferred date as YYYY-MM-DD."; with all three fields empty all three messages are shown; in each of these cases no request is created and the page stays at `/customer/requests/new`.

---

## S6. Customer request page

**Purpose:** Show a customer the details and current status of one of their own requests.
**Who:** Role customer, for **their own** requests only.
**Address:** `/customer/requests/<number>`, opened from a row of My requests.

**What is on it:** Heading "Request <number>" and the lines "Title: <title>", "Description: <description>", "Preferred date: <date>" and "Status: <status>", for example "Request REQ-0042", "Title: Fix kitchen tap", "Description: The kitchen tap drips all day.", "Preferred date: 2027-01-10" and "Status: Submitted". When the request has status "Booked", the page also shows "Booked date: <date>" and "Booked time: <time>", for example "Booked date: 2027-01-15" and "Booked time: 10:00". The page has no action buttons and no form.

**Rules:**
- A customer can open only requests they submitted themselves. The address of another customer's request, or of a request number that does not exist, gives the "Access denied" page (S3) with HTTP status 403, never the request's details.

**Acceptance criteria:**
- **SD-010** Clicking a request number on `/customer/requests` opens `/customer/requests/<number>` with the heading "Request <number>" and the lines "Title: <title>", "Description: <description>", "Preferred date: <date>" and "Status: <status>" for that request (for example "Title: Fix kitchen tap", "Description: The kitchen tap drips all day.", "Preferred date: 2027-01-10" and "Status: Submitted"), plus "Booked date: <date>" and "Booked time: <time>" once it is booked (for example "Booked date: 2027-01-15" and "Booked time: 10:00"), and no action buttons; a customer who opens the page of a request number that belongs to another customer (for example customer2 opening the address of a request submitted by customer1) or that does not exist (for example `/customer/requests/REQ-9999`) gets HTTP status 403 with the heading "Access denied" and the text "You do not have permission to open this page."

---

## S7. All requests (admin home page)

**Purpose:** Let the admin see and open every request.
**Who:** Role admin.
**Address:** `/admin/requests`.

**What is on it:** Heading "All requests" and, when requests exist, a table with the column headers "Number", "Title", "Customer" and "Status" with one row for each request of every customer in every status. The request number in each row is a link to `/admin/requests/<number>`.

**Empty state:** "There are no requests." (shown only when no request exists at all).

**Acceptance criteria:**
- **SD-011** The page `/admin/requests` shows the heading "All requests" and lists every request of every customer, in every status, in a table with the column headers "Number", "Title", "Customer" and "Status" (each request number a link to `/admin/requests/<number>`), or the empty-state message of this screen when no request exists; for example after customer1 submits "Fix kitchen tap", admin1 sees a row with its request number, "Fix kitchen tap", "customer1" and "Submitted".

---

## S8. Admin request page

**Purpose:** Let the admin see one request and take the action its status allows: approve or reject a "Submitted" request, or book an "Accepted" one.
**Who:** Role admin.
**Address:** `/admin/requests/<number>`, opened from a row of All requests.

**What is on it:**
- Heading "Request <number>" and the lines "Title: <title>", "Description: <description>", "Preferred date: <date>", "Customer: <customer>" and "Status: <status>", for example "Customer: customer1" and "Status: Submitted".
- While the status is "Assigned", "Accepted" or "Booked": the line "Assigned worker: <worker>", for example "Assigned worker: worker1".
- While the status is "Booked": the lines "Booked date: <date>" and "Booked time: <time>", for example "Booked date: 2027-01-15" and "Booked time: 10:00".
- While the status is "Submitted": the **approve form** (a drop-down labelled "Worker" with the options "Choose a worker", "worker1" and "worker2", "Choose a worker" selected at first, and a button "Approve") and the **reject form** (a multi-line text field labelled "Reason" and a button "Reject").
- While the status is "Accepted": the **booking form** (a text field labelled "Booking date", a text field labelled "Booking time" and a button "Book").
- While the status is "Assigned", "Rejected" or "Booked": no form.

**Rules:**
- The "Worker" drop-down lists every account with role worker, in alphabetical order of username.
- Approving sets the status to "Assigned" and records the chosen worker as the assigned worker. It creates the notifications of SD-022 and the history event of SD-020.
- Rejecting requires a reason and sets the status to "Rejected", which is final. The reason goes into the customer's notification (SD-023) and the history (SD-020).
- Booking requires a valid date (YYYY-MM-DD) and a valid time (HH:MM), sets the status to "Booked", which is final, and stores the booked date and time. It creates the notification of SD-025 and the history event of SD-020.
- Confirmation messages, shown on this page after the redirect: "Request <number> has been approved and assigned to <worker>.", "Request <number> has been rejected." and "Request <number> has been booked for <date> at <time>.", for example "Request REQ-0042 has been booked for 2027-01-15 at 10:00."
- **Validation messages** (nothing changes, no notification or history event is created, the page stays at `/admin/requests/<number>` and the status line still shows the old status):

| Form | Refused when | Message |
|---|---|---|
| Approve | "Choose a worker" is selected | "Choose a worker to assign." |
| Reject | the reason is empty or made only of spaces | "Enter a reason for rejecting the request." |
| Book | the booking date is empty, in the wrong format ("15/01/2027") or not a real calendar date ("2027-02-30") | "Enter the booking date as YYYY-MM-DD." |
| Book | the booking time is empty, in the wrong format ("10.00") or has an hour above 23 ("25:00") | "Enter the booking time as HH:MM." |

**Acceptance criteria:**
- **SD-012** Clicking a request number on `/admin/requests` opens `/admin/requests/<number>` with the heading "Request <number>" and the lines "Title: <title>", "Description: <description>", "Preferred date: <date>", "Customer: <customer>" and "Status: <status>" (for example "Title: Fix kitchen tap", "Description: The kitchen tap drips all day.", "Preferred date: 2027-01-10", "Customer: customer1" and "Status: Submitted"), plus "Assigned worker: <worker>" while the status is "Assigned", "Accepted" or "Booked", plus "Booked date: <date>" and "Booked time: <time>" while it is "Booked"; the page shows the approve and reject forms only while the status is "Submitted", the booking form only while it is "Accepted", and no form while it is "Assigned", "Rejected" or "Booked"; opening a request number that does not exist (for example `/admin/requests/REQ-9999`) gives HTTP status 404 with the heading "Page not found" and the text "The page you asked for does not exist."
- **SD-013** On the page of a "Submitted" request, the drop-down "Worker" offers "Choose a worker", "worker1" and "worker2" with "Choose a worker" selected at first, next to a button "Approve"; selecting "worker1" and clicking "Approve" stays on `/admin/requests/<number>` and shows "Request <number> has been approved and assigned to worker1." with the lines "Status: Assigned" and "Assigned worker: worker1", and the "Approve" and "Reject" buttons are no longer shown; clicking "Approve" while "Choose a worker" is selected changes nothing, creates no notification, keeps the page at `/admin/requests/<number>`, shows "Choose a worker to assign." and still shows "Status: Submitted".
- **SD-014** On the page of a "Submitted" request, a multi-line field "Reason" and a button "Reject" are shown; typing "We do not cover your area." into "Reason" and clicking "Reject" stays on `/admin/requests/<number>` and shows "Request <number> has been rejected." with the line "Status: Rejected", and the "Approve" and "Reject" buttons are no longer shown; clicking "Reject" with the reason empty or made only of spaces changes nothing, creates no notification, keeps the page at `/admin/requests/<number>`, shows "Enter a reason for rejecting the request." and still shows "Status: Submitted".
- **SD-015** On the page of an "Accepted" request, the fields "Booking date" and "Booking time" and a button "Book" are shown; typing "2027-01-15" and "10:00" and clicking "Book" stays on `/admin/requests/<number>` and shows "Request <number> has been booked for 2027-01-15 at 10:00." with the lines "Status: Booked", "Booked date: 2027-01-15" and "Booked time: 10:00", and the "Book" button is no longer shown; a booking date that is empty, "15/01/2027" or "2027-02-30" shows "Enter the booking date as YYYY-MM-DD.", a booking time that is empty, "10.00" or "25:00" shows "Enter the booking time as HH:MM.", and with both fields empty both messages are shown; in each of these cases nothing is booked, the page stays at `/admin/requests/<number>` and still shows "Status: Accepted".

---

## S9. My jobs (worker home page)

**Purpose:** Show the signed-in worker the jobs assigned to them.
**Who:** Role worker (worker1, worker2).
**Address:** `/worker/jobs`.

**What is on it:** Heading "My jobs" and, when the signed-in worker has jobs, a table with the column headers "Number", "Title" and "Status" with one row for each of that worker's jobs. The request number in each row is a link to `/worker/jobs/<number>`.

**Rules:**
- A worker's jobs are the requests whose assigned worker is that worker, in status "Assigned", "Accepted" or "Booked". Nothing else is listed (see SD-018).

**Empty state:** "You have no jobs." (shown only to a worker who has never been assigned a job).

**Acceptance criteria:**
- **SD-016** The page `/worker/jobs` shows the heading "My jobs" and lists every request assigned to the signed-in worker in status "Assigned", "Accepted" or "Booked", and nothing else, in a table with the column headers "Number", "Title" and "Status" (each request number a link to `/worker/jobs/<number>`), or the empty-state message of this screen when the worker has no jobs; for example after admin1 assigns "Fix kitchen tap" to worker1, worker1 sees a row with its request number, "Fix kitchen tap" and "Assigned".

---

## S10. Job page

**Purpose:** Let the assigned worker see a job and accept it.
**Who:** Role worker, for jobs assigned to that worker only.
**Address:** `/worker/jobs/<number>`, opened from a row of My jobs.

**What is on it:** Heading "Job <number>" and the lines "Title: <title>", "Description: <description>", "Preferred date: <date>" and "Status: <status>". While the status is "Assigned", a button "Accept job". While the status is "Booked", the lines "Booked date: <date>" and "Booked time: <time>", for example "Booked date: 2027-01-15" and "Booked time: 10:00".

**Rules:**
- Accepting sets the status to "Accepted", shows "You have accepted job <number>." (for example "You have accepted job REQ-0042."), and creates the notification of SD-024 and the history event of SD-020.
- A worker sees only the requests assigned to them. A request that is not assigned (status "Submitted"), a request that was rejected (status "Rejected"), or a request assigned to the other worker is not listed in My jobs, cannot be opened by typing the job's address, cannot be accepted, and creates no notification for that worker. Opening such a job page, or a job page of a request number that does not exist, gives "Access denied" (S3).

**Acceptance criteria:**
- **SD-017** Clicking a request number on `/worker/jobs` opens `/worker/jobs/<number>` with the heading "Job <number>", the lines "Title: <title>", "Description: <description>", "Preferred date: <date>" and "Status: Assigned" (for example "Title: Fix kitchen tap", "Description: The kitchen tap drips all day." and "Preferred date: 2027-01-10") and a button "Accept job"; clicking "Accept job" stays on `/worker/jobs/<number>` and shows "You have accepted job <number>." with the line "Status: Accepted", and the "Accept job" button is no longer shown; while the status is "Booked" the page also shows "Booked date: <date>" and "Booked time: <time>" (for example "Booked date: 2027-01-15" and "Booked time: 10:00").
- **SD-018** When admin1 has assigned a request to worker2, worker1's `/worker/jobs` does not list that request, and worker1 opening `/worker/jobs/<number>` for it gets HTTP status 403 with the heading "Access denied" and the text "You do not have permission to open this page."; a worker who opens the job page of a request with status "Submitted", of a request with status "Rejected", of a request assigned to the other worker, or of a request number that does not exist (for example `/worker/jobs/REQ-9999`) gets the same HTTP status 403 "Access denied" page; a worker who posts the accept form for a job assigned to the other worker changes nothing, creates no notification and gets HTTP status 403 with the heading "Access denied" and the text "You do not have permission to open this page."

---

## S11. Request audit (auditor home page)

**Purpose:** Give the auditor a read-only list of every request.
**Who:** Role auditor.
**Address:** `/auditor/requests`.

**What is on it:** Heading "Request audit" and, when requests exist, a table with the column headers "Number", "Title", "Customer" and "Status" with one row for each request of every customer in every status. The request number in each row is a link to `/auditor/requests/<number>`.

**Rules:**
- The auditor cannot change anything: auditor pages have no forms and no buttons other than "Sign out" in the header.

**Empty state:** "There are no requests." (shown only when no request exists at all).

**Acceptance criteria:**
- **SD-019** The page `/auditor/requests` shows the heading "Request audit" and lists every request of every customer, in every status, in a table with the column headers "Number", "Title", "Customer" and "Status" (each request number a link to `/auditor/requests/<number>`), or the empty-state message of this screen when no request exists, and shows no "Approve", "Reject", "Book" or "Accept job" button and no form; for example after customer1 submits "Fix kitchen tap", auditor1 sees a row with its request number, "Fix kitchen tap", "customer1" and "Submitted".

---

## S12. Audit of a request

**Purpose:** Show the auditor one request's details and its history: who did what, in the order it happened.
**Who:** Role auditor.
**Address:** `/auditor/requests/<number>`, opened from a row of Request audit.

**What is on it:** Heading "Audit of <number>", the same detail lines as the admin request page of S8 (for example "Customer: customer1" and "Status: Submitted"), then the heading "History" (`h2`) followed by a numbered list of the request's events, oldest first. No forms and no action buttons.

**Rules:**
- Exactly one event is recorded for each successful action: submitting, approving with assignment, rejecting with reason, accepting and booking. Failed attempts (a form shown again with an error message, the message of SD-007, an "Access denied" page) record no event.
- Event texts:

| After | Event text | Example |
|---|---|---|
| submitting | "<customer> submitted the request." | "customer1 submitted the request." |
| approving | "<admin> approved the request and assigned it to <worker>." | "admin1 approved the request and assigned it to worker1." |
| rejecting | "<admin> rejected the request. Reason: <reason>" | "admin1 rejected the request. Reason: We do not cover your area." |
| accepting | "<worker> accepted the job." | "worker1 accepted the job." |
| booking | "<admin> booked the visit for <date> at <time>." | "admin1 booked the visit for 2027-01-15 at 10:00." |

**Acceptance criteria:**
- **SD-020** Clicking a request number on `/auditor/requests` opens `/auditor/requests/<number>` with the heading "Audit of <number>", the same detail lines as the admin request page, then the heading "History" and a numbered list with exactly one event per successful action, oldest first, using the event texts of this screen (for a booked request of customer1 assigned to worker1: "customer1 submitted the request.", "admin1 approved the request and assigned it to worker1.", "worker1 accepted the job." and "admin1 booked the visit for 2027-01-15 at 10:00.", in this order), and no "Approve", "Reject", "Book" or "Accept job" button; failed attempts add no event; opening a request number that does not exist (for example `/auditor/requests/REQ-9999`) gives HTTP status 404 with the heading "Page not found" and the text "The page you asked for does not exist."

---

## S13. Notifications

**Purpose:** Show each account its own in-app notifications.
**Who:** Every signed-in user. auditor1 never receives a notification.
**Address:** `/notifications`, opened with the header link "Notifications (<count>)".

**What is on it:** Heading "Notifications" and a list of the signed-in user's notifications, newest first; each list item shows exactly the notification's text.

**Rules:**
- Every account has its own notifications. Notifications of another account are never listed and never counted in the header.
- Notifications are created only by the four actions below; no other action creates one (for example submitting a request, signing in, or any failed attempt).
- A notification is unread until its owner opens this page. Opening the page marks all of the signed-in user's notifications as read before the page is shown; the count rises again only when a new notification arrives.
- Notification texts and who receives them:

| Action | Receiver (nobody else) | Text |
|---|---|---|
| Approve and assign (SD-013) | the customer who owns the request | "Your request <number> has been approved." |
| Approve and assign (SD-013) | the assigned worker | "New job <number> has been assigned to you." |
| Reject (SD-014) | the customer who owns the request | "Your request <number> has been rejected. Reason: <reason>" |
| Accept job (SD-017) | the admin who approved the request | "Job <number> has been accepted by <worker>." |
| Book (SD-015) | the customer who owns the request | "Your request <number> has been booked for <date> at <time>." |

**Empty state:** "You have no notifications." (shown only to a user who has never received a notification).

**Acceptance criteria:**
- **SD-021** The page `/notifications` shows the heading "Notifications" and lists the signed-in user's notifications, and no other account's, newest first, each item exactly the notification's text, or the empty-state message of this screen when the user has none; opening the page marks all of the user's notifications as read before it is shown, so the header on this page shows "Notifications (0)", and the count rises again only when a new notification arrives; notifications are created only by the four actions of SD-022 to SD-025 (never by submitting a request, signing in or a failed attempt), auditor1 never receives one, and another account's notifications are never listed here or counted in the header.
- **SD-022** When admin1 approves a request of customer1 and assigns worker1, exactly two notifications are created: customer1 receives "Your request <number> has been approved." and worker1 receives "New job <number> has been assigned to you." (for example "New job REQ-0042 has been assigned to you."), and the number in "Notifications (<count>)" of customer1 and of worker1 each rises by one; nobody else receives a notification for this action (not the other worker, not the other customer, not the admin, not the auditor), so worker2's count does not change and worker2's notifications page does not list "New job <number> has been assigned to you." for that request; an approval attempt with "Choose a worker" selected creates no notification for anyone.
- **SD-023** When admin1 rejects a request of customer1 with the reason "We do not cover your area.", exactly one notification is created: customer1 receives "Your request <number> has been rejected. Reason: We do not cover your area." (the reason exactly as typed, after leading and trailing spaces are removed), and customer1's count in "Notifications (<count>)" rises by one; nobody else receives a notification for this action (no worker, not the other customer, not the admin, not the auditor), so the counts of worker1 and worker2 do not change; a rejection attempt with an empty reason creates no notification for anyone.
- **SD-024** When worker1 accepts a job that admin1 approved, exactly one notification is created: admin1 receives "Job <number> has been accepted by worker1." (in general "Job <number> has been accepted by <worker>."), and admin1's count in "Notifications (<count>)" rises by one; nobody else receives a notification for this action (not the customer, not the other worker, not the auditor).
- **SD-025** When admin1 books a request of customer1 for "2027-01-15" at "10:00", exactly one notification is created: customer1 receives "Your request <number> has been booked for 2027-01-15 at 10:00." (in general "Your request <number> has been booked for <date> at <time>."), and on customer1's page `/notifications` it is listed above the earlier notification "Your request <number> has been approved." of the same request; nobody else receives a notification for this action (not the assigned worker, not the other worker, not the other customer, not the admin, not the auditor).

---

## Appendix A — Cross-screen rules

- **SD-007** A request always has exactly one of the statuses "Submitted", "Rejected", "Assigned", "Accepted" and "Booked", shown with exactly these texts; a new request has status "Submitted", and the only allowed changes are "Submitted" to "Rejected" (admin rejects, SD-014), "Submitted" to "Assigned" (admin approves and assigns a worker, SD-013), "Assigned" to "Accepted" (the assigned worker accepts, SD-017) and "Accepted" to "Booked" (admin books, SD-015); "Rejected" and "Booked" are final, and requests cannot be edited, cancelled, deleted or reassigned to another worker; on the admin request page the "Approve" and "Reject" buttons are shown only while the status is "Submitted" and the "Book" button only while it is "Accepted", and on the job page the "Accept job" button is shown only while the status is "Assigned"; an action form posted after the status no longer allows the action (for example the "Approve" form of a request sent again from a second browser tab after the request was approved) changes nothing, creates no notification or history event, and shows the same page again with the message "This action is not available for this request."
