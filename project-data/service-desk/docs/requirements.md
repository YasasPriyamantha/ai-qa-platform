# Service Desk Requirements

Service Desk is a small web application for a home-services company. A customer asks for a service visit, an admin reviews the request, a worker accepts the job, the admin books a date and time, and the customer sees the booking. An auditor can read every request and its history but cannot change anything.

The numbered requirements SD-001 to SD-025 below are the specification. The overview sections before SD-001 summarise them and add general rules that apply to every page; they do not contradict any requirement.

## Accounts and roles

The application has exactly six fixed accounts. No other accounts exist and no account can be created, changed or deleted. Each account signs in with the account's password, which is supplied separately from this document. Two accounts share the role `worker`: worker1 and worker2 are different people with the same role.

| Username | Role ID | Home page after sign-in |
|----------|---------|-------------------------|
| customer1 | customer | `/customer/requests` |
| customer2 | customer | `/customer/requests` |
| admin1 | admin | `/admin/requests` |
| worker1 | worker | `/worker/jobs` |
| worker2 | worker | `/worker/jobs` |
| auditor1 | auditor | `/auditor/requests` |

## Pages and addresses

`<number>` in an address is a request number such as `REQ-0001`.

| Address | Who may open it | Main heading |
|---------|-----------------|--------------|
| `/login` | signed-out visitors (signed-in users are sent to their home page) | `Sign in to Service Desk` |
| `/` | everyone (redirect only: signed-out visitors go to `/login`, signed-in users go to their home page) | none |
| `/customer/requests` | role customer | `My requests` |
| `/customer/requests/new` | role customer | `New request` |
| `/customer/requests/<number>` | role customer, own requests only | `Request <number>` |
| `/admin/requests` | role admin | `All requests` |
| `/admin/requests/<number>` | role admin | `Request <number>` |
| `/worker/jobs` | role worker | `My jobs` |
| `/worker/jobs/<number>` | role worker, jobs assigned to that worker only | `Job <number>` |
| `/auditor/requests` | role auditor | `Request audit` |
| `/auditor/requests/<number>` | role auditor | `Audit of <number>` |
| `/notifications` | every signed-in user | `Notifications` |
| `/logout` | signed-in users, form post only (the Sign out button) | none |

## How texts are written

- Text in backticks is the exact visible text: same letters, capital letters, spaces and punctuation. All texts use plain ASCII characters only (no curly quotes, no apostrophes).
- Inside a quoted text, a word in angle brackets is a placeholder that is replaced by a value: `<number>` is a request number such as `REQ-0001`; `<username>`, `<customer>`, `<admin>` and `<worker>` are account usernames; `<title>`, `<description>` and `<reason>` are typed values after leading and trailing spaces are removed; `<date>` is a date in the format YYYY-MM-DD; `<time>` is a time in the format HH:MM; `<count>` is a whole number written in digits without leading zeros; `<status>` is one of the five statuses in SD-007. Every placeholder is followed in the requirement by at least one complete example.

## General rules

1. Pages are plain server-rendered HTML. No client-side scripting is needed or used for any behaviour in this document.
2. Every form uses the POST method and posts to the address of the page it is on. The only exception is the `Sign out` form, which posts to `/logout`.
3. Forms use no browser-side validation: no `required`, `pattern`, `min`, `max` or `maxlength` attributes, and the date and time fields are text fields (`type="text"`). Every validation message comes from the server.
4. Every field has a visible label connected to the field, whose text is exactly the label named in the requirement. Every button is a button element whose text is exactly the button name in the requirement. Every link's text is exactly the link name in the requirement.
5. After a successful form post, the server answers with a redirect (HTTP 303) to the page named in the requirement. The confirmation message named in the requirement is shown on that page directly after the redirect and is not shown when the page is opened again later.
6. When a form post fails a check on the typed or selected values, or the status check of SD-007, the server shows the same page again at the same address with HTTP status 200, shows every error message that applies, keeps the values typed into the text fields (never the password), and changes nothing.
7. Leading and trailing spaces are removed from every typed value except `Username` and `Password` before the value is checked and saved. A value that is empty after this counts as empty. Username and password are compared exactly as typed; usernames are case-sensitive.
8. Values typed by users are shown as plain text (HTML special characters are escaped). Line breaks typed in a multi-line field are shown as single spaces.
9. Each page has one main heading (`h1`) with the text given in the table above. The HTML title of each page is the same text as its main heading. The heading `History` on the auditor's request page is an `h2`.
10. On request pages, each detail line is its own paragraph with the exact form `Label: value`, for example `Status: Submitted`.
11. Lists of requests are HTML tables whose header cells are exactly the column names in the requirement. Rows are in ascending order of request number. The cell in the `Number` column contains a link whose text is the request number and which opens that request's page for the signed-in user's role.
12. Confirmation messages and error messages are shown as plain text on the page. The application uses no pop-ups and no browser dialogs.
13. A date is valid when it has the exact form YYYY-MM-DD (four-digit year, two-digit month 01 to 12, two-digit day) and is a real calendar date, leap years included (`2028-02-29` is valid, `2027-02-29` and `2027-02-30` are not). A time is valid when it has the exact form HH:MM with a two-digit hour 00 to 23 and two-digit minutes 00 to 59 (`09:30` is valid, `9:30`, `10.00` and `24:00` are not). Dates are never compared with today's date. Dates and times are stored and shown exactly as typed.
14. All data is kept in memory. When the application starts, there are no requests, no notifications and no history events; only the six accounts exist, nobody is signed in, and the next request number is `REQ-0001`. Stopping the application loses all data and all sign-ins.
15. HTTP status codes: 200 for every page shown normally (including a form shown again with error messages); 302 when a page opened with GET is redirected; 303 after a form post that succeeds or that redirects to `/login`; 403 for the `Access denied` page; 404 for the `Page not found` page.

## SD-001: Show the sign-in page

Status: Active
Priority: High

### Description

A signed-out visitor signs in on the page `/login`. The sign-in page has a username field, a password field and a sign-in button. Opening `/` while signed out leads to the sign-in page. The sign-in page does not show the page header of SD-003.

### Expected result

The page `/login` shows the heading `Sign in to Service Desk`, a text field labelled `Username`, a password field labelled `Password` and a button `Sign in`. Opening `/` while signed out goes to `/login`, which shows the heading `Sign in to Service Desk`.


## SD-002: Sign in and open the role's home page

Status: Active
Priority: Critical

### Description

Each of the six fixed accounts signs in on `/login` with its username and the account's password. After signing in, the application opens the home page of the account's role. The accounts are customer1 (role customer), customer2 (role customer), admin1 (role admin), worker1 (role worker), worker2 (role worker) and auditor1 (role auditor). A signed-in user who opens `/` or `/login` is sent to the home page of their role.

### Expected result

When the user types the account's username into `Username`, types the account's password into `Password` and clicks `Sign in`:

- customer1 is taken to `/customer/requests`, which shows the heading `My requests`.
- customer2 is taken to `/customer/requests`, which shows the heading `My requests`.
- admin1 is taken to `/admin/requests`, which shows the heading `All requests`.
- worker1 is taken to `/worker/jobs`, which shows the heading `My jobs`.
- worker2 is taken to `/worker/jobs`, which shows the heading `My jobs`.
- auditor1 is taken to `/auditor/requests`, which shows the heading `Request audit`.

While customer1 is signed in, opening `/` or `/login` goes to `/customer/requests`; the same applies to every account and its own home page.

### Negative cases

- Wrong password: when `customer1` is typed into `Username`, `wrong-password` is typed into `Password` and `Sign in` is clicked, nobody is signed in, the page stays at `/login` and the message `Invalid username or password.` is shown.
- Unknown username: when `nobody` is typed into `Username`, any text is typed into `Password` and `Sign in` is clicked, nobody is signed in, the page stays at `/login` and the message `Invalid username or password.` is shown.
- Username with different capital letters: when `Customer1` is typed into `Username` with customer1's password and `Sign in` is clicked, nobody is signed in, the page stays at `/login` and the message `Invalid username or password.` is shown.
- Empty username or empty password: when either field is left empty and `Sign in` is clicked, nobody is signed in, the page stays at `/login` and the message `Invalid username or password.` is shown.


## SD-003: Show the header on every signed-in page

Status: Active
Priority: High

### Description

Every page shown to a signed-in user, including the `Access denied` page of SD-005 and the `Page not found` page of SD-006, starts with a header. The header names the signed-in user, links to the user's home page and notifications, shows how many notifications are unread, and offers signing out.

### Expected result

The header shows:

- the text `Signed in as <username>` with the signed-in account's username, for example `Signed in as customer1` or `Signed in as worker2`;
- a link `Home`, which opens the home page of the signed-in user's role;
- a link whose whole text is `Notifications (<count>)`, where `<count>` is the number of the signed-in user's unread notifications, for example `Notifications (0)` when none are unread and `Notifications (2)` when two are unread; the link opens `/notifications`;
- a button `Sign out`.

Example: directly after the application starts, customer1 signs in; the page `/customer/requests` shows `Signed in as customer1`, the link `Home`, the link `Notifications (0)` and the button `Sign out`.


## SD-004: Sign out

Status: Active
Priority: High

### Description

A signed-in user ends their session with the `Sign out` button in the header. The button posts to `/logout`.

### Expected result

When a signed-in user clicks `Sign out`, the application goes to `/login`, which shows the heading `Sign in to Service Desk` and the message `You have been signed out.` After customer1 signs out, opening `/customer/requests` in the same browser goes to `/login`.


## SD-005: Protect each role's pages

Status: Active
Priority: Critical

### Description

Each role has its own area of addresses: `/customer` and `/customer/...` belong to role customer; `/admin` and `/admin/...` to role admin; `/worker` and `/worker/...` to role worker; `/auditor` and `/auditor/...` to role auditor. `/notifications` is open to every signed-in user. The rules apply both to opening a page and to posting a form. The application checks in this order: first, a visitor who is not signed in is sent to `/login`; second, a signed-in user whose role does not own the address gets the `Access denied` page, even when the address does not exist; third, the page's own requirement decides (for example SD-006, SD-010 and SD-018).

### Expected result

A signed-in user opens the pages of their own role normally. When a signed-in user opens a page, or posts a form, at an address in another role's area, the application answers with HTTP status 403 at the same address (no redirect), changes nothing, and shows the header of SD-003, the heading `Access denied` and the text `You do not have permission to open this page.` Examples: customer1 opening `/admin/requests`; admin1 opening `/worker/jobs`; worker1 opening `/customer/requests`; auditor1 opening `/admin/requests/REQ-0001`; worker2 opening `/auditor/requests`.

### Negative cases

- Visitor not signed in opens any address other than `/login`: the application redirects to `/login`, which shows the heading `Sign in to Service Desk`; for example opening `/admin/requests`, `/worker/jobs/REQ-0001`, `/notifications` or `/no-such-page` while signed out ends at `/login`.
- Visitor not signed in posts a form to any address other than `/login`: nothing changes and the application redirects to `/login`.
- Auditor posts a form to an admin address, for example to `/admin/requests/REQ-0001`: nothing changes and the application shows the heading `Access denied` and the text `You do not have permission to open this page.` with HTTP status 403.


## SD-006: Show a not-found page for unknown addresses

Status: Active
Priority: Low

### Description

A signed-in user who opens an address that this document does not define, inside their own role's area or outside every role's area, gets a not-found page. Opening `/logout` as a page, instead of posting the `Sign out` form, also gets the not-found page. In an address, a request number is `REQ-` followed by one or more digits; any other text in that place (for example `abc`) makes the address undefined. The not-found page is also shown on the admin's and the auditor's request pages for a request number that does not exist. A customer or worker who opens a request number they are not allowed to see, including one that does not exist, gets the `Access denied` page instead (SD-010, SD-018).

### Expected result

The application answers with HTTP status 404 at the same address and shows the header of SD-003, the heading `Page not found` and the text `The page you asked for does not exist.` Examples: admin1 opening `/admin/requests/REQ-9999` when no request `REQ-9999` exists; customer1 opening `/no-such-page`; customer1 opening `/customer/requests/abc`.


## SD-007: Move requests only through the defined statuses

Status: Active
Priority: Critical

### Description

A request always has exactly one of these five statuses: `Submitted`, `Rejected`, `Assigned`, `Accepted`, `Booked`. A new request has status `Submitted`. The only allowed changes are:

- `Submitted` to `Rejected`, when an admin rejects the request (SD-014);
- `Submitted` to `Assigned`, when an admin approves the request and assigns a worker (SD-013);
- `Assigned` to `Accepted`, when the assigned worker accepts the job (SD-017);
- `Accepted` to `Booked`, when an admin books the visit date and time (SD-015).

`Rejected` and `Booked` are final. Requests cannot be edited, cancelled, deleted or reassigned to another worker.

### Expected result

A newly submitted request shows the status `Submitted`. On the admin's request page, the `Approve` and `Reject` buttons are shown only while the status is `Submitted`, and the `Book` button is shown only while the status is `Accepted`. On the worker's job page, the `Accept job` button is shown only while the status is `Assigned`. Statuses are always shown with exactly these texts: `Submitted`, `Rejected`, `Assigned`, `Accepted`, `Booked`.

### Negative cases

- Action form posted after the status no longer allows the action (for example the `Approve` form of REQ-0001 sent again from a second browser tab after REQ-0001 was approved): nothing changes, no notification or history event is created, and the same page is shown again with the message `This action is not available for this request.`


## SD-008: List the customer's own requests

Status: Active
Priority: High
Role: customer

### Description

The customer's home page lists the requests that the signed-in customer has submitted, with their current status, and links to the form for a new request. A customer sees only their own requests, never those of another customer.

### Expected result

The page `/customer/requests` shows the heading `My requests` and a link `New request`, which opens `/customer/requests/new`. When the signed-in customer has requests, a table with the column headers `Number`, `Title` and `Status` shows one row for each of that customer's requests; the request number in each row is a link to `/customer/requests/<number>`. When the customer has no requests, the page shows the message `You have no requests.` Example: directly after the application starts, customer1 opens `/customer/requests` and sees `You have no requests.`

### Negative cases

- A request submitted by another customer account: it is never listed on this page.


## SD-009: Submit a new service request

Status: Active
Priority: Critical
Role: customer

### Description

A signed-in customer asks for a service visit by filling in the New request form: a title, a description and a preferred date in the format YYYY-MM-DD are all required. A valid submission creates a request with status `Submitted`, owned by the signed-in customer, and gives it the next request number. Request numbers are `REQ-` followed by a sequence number written with at least four digits, padded with leading zeros (`REQ-0001`, `REQ-0002`, ..., `REQ-9999`, then `REQ-10000`). The first request after the application starts is `REQ-0001`; each new request, from any customer, gets the next number. A submission that fails a check does not use up a number. Numbers are never reused.

### Expected result

The page `/customer/requests/new` shows the heading `New request`, a text field labelled `Title`, a multi-line text field labelled `Description`, a text field labelled `Preferred date` and a button `Submit request`. When customer1, as the first request after the application starts, types `Fix kitchen tap` into `Title`, `The kitchen tap drips all day.` into `Description` and `2027-01-10` into `Preferred date` and clicks `Submit request`, the application goes to `/customer/requests` and shows the message `Request REQ-0001 has been submitted.`, and the table shows a row with `REQ-0001`, `Fix kitchen tap` and `Submitted`. The next valid submission shows `Request REQ-0002 has been submitted.` In general the message is `Request <number> has been submitted.` with the new request number.

### Negative cases

- Empty title: no request is created, the page stays at `/customer/requests/new` and the message `Enter a title.` is shown.
- Title made only of spaces: no request is created, the page stays at `/customer/requests/new` and the message `Enter a title.` is shown.
- Empty description: no request is created, the page stays at `/customer/requests/new` and the message `Enter a description.` is shown.
- Empty preferred date: no request is created, the page stays at `/customer/requests/new` and the message `Enter the preferred date as YYYY-MM-DD.` is shown.
- Preferred date `15/01/2027` in the wrong format: no request is created, the page stays at `/customer/requests/new` and the message `Enter the preferred date as YYYY-MM-DD.` is shown.
- Preferred date `2027-02-30`, which is not a real calendar date: no request is created, the page stays at `/customer/requests/new` and the message `Enter the preferred date as YYYY-MM-DD.` is shown.
- All three fields empty: no request is created, the page stays at `/customer/requests/new` and the messages `Enter a title.`, `Enter a description.` and `Enter the preferred date as YYYY-MM-DD.` are all shown.


## SD-010: Show request details to the customer

Status: Active
Priority: High
Role: customer

### Description

A signed-in customer opens one of their own requests from `My requests` to see its details and current status. Once the request is booked, the page also shows the booked date and time. The customer's request page has no action buttons.

### Expected result

When customer1 clicks the link `REQ-0001` on `/customer/requests`, the application opens `/customer/requests/REQ-0001`, which shows the heading `Request REQ-0001` and the lines `Title: Fix kitchen tap`, `Description: The kitchen tap drips all day.`, `Preferred date: 2027-01-10` and `Status: Submitted`. When the request has status `Booked`, the page also shows the lines `Booked date: <date>` and `Booked time: <time>` with the booked values, for example `Booked date: 2027-01-15` and `Booked time: 10:00`. In general the heading is `Request <number>` and the lines are `Title: <title>`, `Description: <description>`, `Preferred date: <date>` and `Status: <status>`.

### Negative cases

- Customer opens the page of a request number that belongs to another customer or does not exist, for example `/customer/requests/REQ-9999`: the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`


## SD-011: List all requests for the admin

Status: Active
Priority: High
Role: admin

### Description

The admin's home page lists every request of every customer, in every status, so that the admin can open and handle them.

### Expected result

The page `/admin/requests` shows the heading `All requests`. When requests exist, a table with the column headers `Number`, `Title`, `Customer` and `Status` shows one row for each request; the request number in each row is a link to `/admin/requests/<number>`. When no requests exist, the page shows the message `There are no requests.` Example: after customer1 submits `Fix kitchen tap` as REQ-0001, admin1 sees a row with `REQ-0001`, `Fix kitchen tap`, `customer1` and `Submitted`.


## SD-012: Show request details to the admin

Status: Active
Priority: High
Role: admin

### Description

The admin opens a request to see its details and to take the action that its current status allows: approve or reject a `Submitted` request, or book an `Accepted` request.

### Expected result

When admin1 clicks the link `REQ-0001` on `/admin/requests`, the application opens `/admin/requests/REQ-0001`, which shows the heading `Request REQ-0001` and the lines `Title: Fix kitchen tap`, `Description: The kitchen tap drips all day.`, `Preferred date: 2027-01-10`, `Customer: customer1` and `Status: Submitted`. While the status is `Assigned`, `Accepted` or `Booked`, the page also shows the line `Assigned worker: <worker>`, for example `Assigned worker: worker1`. While the status is `Booked`, the page also shows the lines `Booked date: <date>` and `Booked time: <time>`, for example `Booked date: 2027-01-15` and `Booked time: 10:00`. In general the heading is `Request <number>` and the lines are `Title: <title>`, `Description: <description>`, `Preferred date: <date>`, `Customer: <customer>` and `Status: <status>`. While the status is `Submitted`, the page shows the approve form of SD-013 and the reject form of SD-014; while the status is `Accepted`, it shows the booking form of SD-015; while the status is `Assigned`, `Rejected` or `Booked`, it shows no form.

### Negative cases

- Admin opens a request number that does not exist, for example `/admin/requests/REQ-9999`: the application answers with HTTP status 404 and shows the heading `Page not found` and the text `The page you asked for does not exist.`


## SD-013: Approve a request and assign a worker

Status: Active
Priority: Critical
Role: admin

### Description

For a request with status `Submitted`, the admin approves the request and must choose the worker who will do the job. The drop-down lists every account with role worker, in alphabetical order of username: worker1 and worker2. Approving sets the status to `Assigned` and records the chosen worker as the assigned worker.

### Expected result

On `/admin/requests/REQ-0001` with status `Submitted`, the page shows a drop-down labelled `Worker` with the options `Choose a worker`, `worker1` and `worker2`, with `Choose a worker` selected at first, and a button `Approve`. When admin1 selects `worker1` and clicks `Approve`, the application goes to `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been approved and assigned to worker1.` and the lines `Status: Assigned` and `Assigned worker: worker1`; the `Approve` and `Reject` buttons are no longer shown. In general the message is `Request <number> has been approved and assigned to <worker>.` The approval creates the notifications of SD-022 and the history event of SD-020.

### Negative cases

- `Approve` clicked while `Choose a worker` is selected: nothing changes, no notification is created, the page stays at `/admin/requests/REQ-0001`, the message `Choose a worker to assign.` is shown and the line `Status: Submitted` is still shown.


## SD-014: Reject a request with a reason

Status: Active
Priority: Critical
Role: admin

### Description

For a request with status `Submitted`, the admin rejects the request and must give a reason. Rejecting sets the status to `Rejected`, which is final. The reason is sent to the customer in the notification of SD-023 and recorded in the history of SD-020.

### Expected result

On `/admin/requests/REQ-0001` with status `Submitted`, the page shows a multi-line text field labelled `Reason` and a button `Reject`. When admin1 types `We do not cover your area.` into `Reason` and clicks `Reject`, the application goes to `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been rejected.` and the line `Status: Rejected`; the `Approve` and `Reject` buttons are no longer shown. In general the message is `Request <number> has been rejected.`

### Negative cases

- Empty reason: nothing changes, no notification is created, the page stays at `/admin/requests/REQ-0001`, the message `Enter a reason for rejecting the request.` is shown and the line `Status: Submitted` is still shown.
- Reason made only of spaces: nothing changes, no notification is created, the page stays at `/admin/requests/REQ-0001`, the message `Enter a reason for rejecting the request.` is shown and the line `Status: Submitted` is still shown.


## SD-015: Book the visit date and time

Status: Active
Priority: Critical
Role: admin

### Description

After the assigned worker has accepted the job (status `Accepted`), the admin books the visit by entering a date in the format YYYY-MM-DD and a time in the format HH:MM; both are required. Booking sets the status to `Booked`, which is final, and stores the booked date and time.

### Expected result

On `/admin/requests/REQ-0001` with status `Accepted`, the page shows a text field labelled `Booking date`, a text field labelled `Booking time` and a button `Book`. When admin1 types `2027-01-15` into `Booking date` and `10:00` into `Booking time` and clicks `Book`, the application goes to `/admin/requests/REQ-0001` and shows the message `Request REQ-0001 has been booked for 2027-01-15 at 10:00.` and the lines `Status: Booked`, `Booked date: 2027-01-15` and `Booked time: 10:00`; the `Book` button is no longer shown. In general the message is `Request <number> has been booked for <date> at <time>.` The booking creates the notification of SD-025 and the history event of SD-020.

### Negative cases

- Empty booking date: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking date as YYYY-MM-DD.` is shown and the line `Status: Accepted` is still shown.
- Booking date `15/01/2027` in the wrong format: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking date as YYYY-MM-DD.` is shown and the line `Status: Accepted` is still shown.
- Booking date `2027-02-30`, which is not a real calendar date: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking date as YYYY-MM-DD.` is shown and the line `Status: Accepted` is still shown.
- Empty booking time: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking time as HH:MM.` is shown and the line `Status: Accepted` is still shown.
- Booking time `10.00` in the wrong format: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking time as HH:MM.` is shown and the line `Status: Accepted` is still shown.
- Booking time `25:00` with an hour above 23: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the message `Enter the booking time as HH:MM.` is shown and the line `Status: Accepted` is still shown.
- Both fields empty: nothing is booked, the page stays at `/admin/requests/REQ-0001`, the messages `Enter the booking date as YYYY-MM-DD.` and `Enter the booking time as HH:MM.` are both shown and the line `Status: Accepted` is still shown.


## SD-016: List the worker's assigned jobs

Status: Active
Priority: High
Role: worker

### Description

The worker's home page lists the jobs assigned to the signed-in worker: every request whose assigned worker is that worker, in status `Assigned`, `Accepted` or `Booked`. It lists nothing else (see SD-018).

### Expected result

The page `/worker/jobs` shows the heading `My jobs`. When the signed-in worker has jobs, a table with the column headers `Number`, `Title` and `Status` shows one row for each of that worker's jobs; the request number in each row is a link to `/worker/jobs/<number>`. When the worker has no jobs, the page shows the message `You have no jobs.` Example: after admin1 assigns REQ-0001 (`Fix kitchen tap`) to worker1, worker1 sees a row with `REQ-0001`, `Fix kitchen tap` and `Assigned`.


## SD-017: Accept an assigned job

Status: Active
Priority: Critical
Role: worker

### Description

The assigned worker opens a job with status `Assigned` and accepts it. Accepting sets the status to `Accepted`. The worker's job page shows the job's details and, once the job is booked, the booked date and time.

### Expected result

When worker1 clicks the link `REQ-0001` on `/worker/jobs`, the application opens `/worker/jobs/REQ-0001`, which shows the heading `Job REQ-0001`, the lines `Title: Fix kitchen tap`, `Description: The kitchen tap drips all day.`, `Preferred date: 2027-01-10` and `Status: Assigned`, and a button `Accept job`. When worker1 clicks `Accept job`, the application goes to `/worker/jobs/REQ-0001` and shows the message `You have accepted job REQ-0001.` and the line `Status: Accepted`; the `Accept job` button is no longer shown. While the status is `Booked`, the page also shows the lines `Booked date: <date>` and `Booked time: <time>`, for example `Booked date: 2027-01-15` and `Booked time: 10:00`. In general the heading is `Job <number>` and the message is `You have accepted job <number>.` Accepting creates the notification of SD-024 and the history event of SD-020.


## SD-018: Keep other requests hidden from a worker

Status: Active
Priority: Critical
Role: worker

### Description

A worker sees only the requests assigned to them. A worker never sees a request that is not assigned (status `Submitted`), a request that was rejected (status `Rejected`), or a request assigned to the other worker: such requests are not listed in `My jobs`, cannot be opened by typing the job's address, cannot be accepted, and create no notification for that worker.

### Expected result

When admin1 has assigned REQ-0001 to worker2 and worker1 has no jobs, worker1's page `/worker/jobs` shows the message `You have no jobs.`, and when worker1 opens `/worker/jobs/REQ-0001`, the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`

### Negative cases

- Worker opens the job page of a request with status `Submitted`: the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`
- Worker opens the job page of a request with status `Rejected`: the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`
- Worker opens the job page of a request assigned to the other worker: the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`
- Worker opens the job page of a request number that does not exist, for example `/worker/jobs/REQ-9999`: the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`
- Worker posts the accept form for a job assigned to the other worker: nothing changes, no notification is created, and the application answers with HTTP status 403 and shows the heading `Access denied` and the text `You do not have permission to open this page.`


## SD-019: List all requests for the auditor

Status: Active
Priority: High
Role: auditor

### Description

The auditor's home page is a read-only list of every request of every customer, in every status. The auditor cannot change anything: auditor pages have no forms and no buttons other than `Sign out` in the header.

### Expected result

The page `/auditor/requests` shows the heading `Request audit`. When requests exist, a table with the column headers `Number`, `Title`, `Customer` and `Status` shows one row for each request; the request number in each row is a link to `/auditor/requests/<number>`. When no requests exist, the page shows the message `There are no requests.` Example: after customer1 submits `Fix kitchen tap` as REQ-0001, auditor1 sees a row with `REQ-0001`, `Fix kitchen tap`, `customer1` and `Submitted`. The page shows no `Approve`, `Reject`, `Book` or `Accept job` button.


## SD-020: Show the request history to the auditor

Status: Active
Priority: High
Role: auditor

### Description

For each request, the auditor sees its details and the history of events: who did what, in the order it happened. Exactly one event is recorded for each successful action: submitting, approving with assignment, rejecting with reason, accepting and booking. Failed attempts (a form shown again with an error message, the message of SD-007, an `Access denied` page) record no event. The page is read-only.

### Expected result

When auditor1 clicks the link `REQ-0001` on `/auditor/requests`, the application opens `/auditor/requests/REQ-0001`, which shows the heading `Audit of REQ-0001`, the same detail lines as the admin's request page of SD-012 (for example `Customer: customer1` and `Status: Submitted`), then the heading `History` followed by a numbered list of the request's events, oldest first. The event texts are:

- after submitting: `<customer> submitted the request.`, for example `customer1 submitted the request.`
- after approving: `<admin> approved the request and assigned it to <worker>.`, for example `admin1 approved the request and assigned it to worker1.`
- after rejecting: `<admin> rejected the request. Reason: <reason>`, for example `admin1 rejected the request. Reason: We do not cover your area.`
- after accepting: `<worker> accepted the job.`, for example `worker1 accepted the job.`
- after booking: `<admin> booked the visit for <date> at <time>.`, for example `admin1 booked the visit for 2027-01-15 at 10:00.`

Example: for a booked request REQ-0001, the history lists, in this order, `customer1 submitted the request.`, `admin1 approved the request and assigned it to worker1.`, `worker1 accepted the job.` and `admin1 booked the visit for 2027-01-15 at 10:00.` In general the heading is `Audit of <number>`. The page shows no `Approve`, `Reject`, `Book` or `Accept job` button.

### Negative cases

- Auditor opens a request number that does not exist, for example `/auditor/requests/REQ-9999`: the application answers with HTTP status 404 and shows the heading `Page not found` and the text `The page you asked for does not exist.`


## SD-021: Show notifications and the unread count

Status: Active
Priority: High

### Description

Every account has its own in-app notifications. Notifications are created only by the four actions of SD-022 to SD-025; no other action creates a notification (for example submitting a request, signing in, or any failed attempt). auditor1 never receives a notification. A notification is unread until its owner opens the Notifications page.

### Expected result

The page `/notifications` shows the heading `Notifications` and a list of the signed-in user's notifications, newest first; each list item shows exactly the notification's text. When the user has no notifications, the page shows the message `You have no notifications.` Opening `/notifications` marks all of the signed-in user's notifications as read before the page is shown, so the header on that page shows `Notifications (0)`; the count rises again only when a new notification arrives. Example: worker1 with one unread notification sees the link `Notifications (1)` on `/worker/jobs`; after worker1 opens `/notifications`, the header shows `Notifications (0)`.

### Negative cases

- Notifications that belong to another account: they are never listed on this page and never counted in the header.


## SD-022: Notify the customer and the assigned worker of an approval

Status: Active
Priority: High

### Description

When an admin approves a request and assigns a worker (SD-013), exactly two notifications are created: one for the customer who owns the request and one for the assigned worker. Nobody else receives a notification for this action: not the other worker, not the admin, not the auditor.

### Expected result

When admin1 approves REQ-0001 of customer1 and assigns worker1:

- customer1 receives `Your request REQ-0001 has been approved.` In general: `Your request <number> has been approved.`
- worker1 receives `New job REQ-0001 has been assigned to you.` In general: `New job <number> has been assigned to you.`

The unread count of customer1 and of worker1 each rises by one; for example worker1, who had no notifications, then sees `Notifications (1)`. worker2, who had no notifications, still sees `Notifications (0)`, and worker2's page `/notifications` shows `You have no notifications.`

### Negative cases

- Approval attempt with `Choose a worker` selected: no notification is created for anyone.


## SD-023: Notify the customer of a rejection

Status: Active
Priority: High
Role: customer

### Description

When an admin rejects a request (SD-014), exactly one notification is created, for the customer who owns the request. It includes the request number and the reason exactly as the admin typed it (after leading and trailing spaces are removed). Nobody else receives a notification for this action: no worker, not the admin, not the auditor.

### Expected result

When admin1 rejects REQ-0001 of customer1 with the reason `We do not cover your area.`, customer1 receives `Your request REQ-0001 has been rejected. Reason: We do not cover your area.` In general: `Your request <number> has been rejected. Reason: <reason>` customer1's unread count rises by one, for example from `Notifications (0)` to `Notifications (1)`. worker1 and worker2, who had no notifications, still see `Notifications (0)`.

### Negative cases

- Rejection attempt with an empty reason: no notification is created for anyone.


## SD-024: Notify the admin when a worker accepts a job

Status: Active
Priority: High
Role: admin

### Description

When the assigned worker accepts a job (SD-017), exactly one notification is created, for the admin who approved the request. It includes the request number and the worker's username. Nobody else receives a notification for this action: not the customer, not the other worker, not the auditor.

### Expected result

When worker1 accepts REQ-0001, which admin1 approved, admin1 receives `Job REQ-0001 has been accepted by worker1.` In general: `Job <number> has been accepted by <worker>.` admin1's unread count rises by one, for example from `Notifications (0)` to `Notifications (1)`.


## SD-025: Notify the customer of a booking

Status: Active
Priority: High
Role: customer

### Description

When an admin books the visit (SD-015), exactly one notification is created, for the customer who owns the request. It includes the request number, the booked date and the booked time. Nobody else receives a notification for this action: not the assigned worker, not the other worker, not the admin, not the auditor.

### Expected result

When admin1 books REQ-0001 of customer1 for `2027-01-15` at `10:00`, customer1 receives `Your request REQ-0001 has been booked for 2027-01-15 at 10:00.` In general: `Your request <number> has been booked for <date> at <time>.` On customer1's page `/notifications`, this notification is listed above the earlier notification `Your request REQ-0001 has been approved.`
