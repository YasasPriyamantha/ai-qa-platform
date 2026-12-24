# Service Desk demo app

A small demo web application built from `project-data/service-desk/docs/screen-requirements.md` (SD-001 to SD-025) and
`project-data/service-desk/docs/journeys.md`, by helpers independent of the platform's code.
A customer asks for a service visit, an admin approves or rejects it, the assigned worker accepts the job, the admin
books a date and time, and the customer sees the booking. An auditor can read everything but change nothing.

- One file: `server.mjs`. Node.js 22, ES module, no dependencies.
- Plain server-rendered HTML. Forms post back to their own page. No client-side JavaScript.
- All data is in memory and starts empty on every start (only the six accounts below exist).
  Request numbers are `REQ-0001`, `REQ-0002`, ... and are never reused. Stopping the app loses all data and sign-ins.
- Each sign-in gets its own random, HttpOnly session cookie, so every browser context is fully independent.

## Run

```sh
npm run demo:service-desk                        # http://localhost:4320
node demo-apps/service-desk/server.mjs           # the same
```

Another port: set `PORT` first (PowerShell: `$env:PORT='4400'; npm run demo:service-desk`).

When ready it prints `Service Desk listening on http://localhost:4320`. It listens on the loopback addresses only.

## Use from code (tests)

Importing the module does not start a server:

```js
import { createServer } from 'node:http';
import { createServiceDeskHandler } from './demo-apps/service-desk/server.mjs';

const handler = createServiceDeskHandler();                          // documented behaviour
const buggy = createServiceDeskHandler({ bug: 'wrong-booking-time' }); // one demo bug
createServer(handler).listen(0);
```

Every call returns a request listener with its own fresh in-memory data. `options.bug` takes the same names as
`SERVICE_DESK_BUG` below (undefined = no bug); an unknown name throws.

## Demo accounts (local demo values only)

These passwords exist only for this local demo. They are deliberately not written in the documents.

| Username  | Role     | Password          | Home page            |
|-----------|----------|-------------------|----------------------|
| customer1 | customer | `cust1-pass-2026` | `/customer/requests` |
| customer2 | customer | `cust2-pass-2026` | `/customer/requests` |
| admin1    | admin    | `admin1-pass-2026`| `/admin/requests`    |
| worker1   | worker   | `work1-pass-2026` | `/worker/jobs`       |
| worker2   | worker   | `work2-pass-2026` | `/worker/jobs`       |
| auditor1  | auditor  | `aud1-pass-2026`  | `/auditor/requests`  |

The project `project-data/service-desk` reads them from `.env` (see `.env.example`), one pair per account:
`SERVICE_DESK_CUSTOMER_USERNAME` / `SERVICE_DESK_CUSTOMER_PASSWORD` (customer1), `SERVICE_DESK_CUSTOMER2_USERNAME` /
`SERVICE_DESK_CUSTOMER2_PASSWORD` (customer2), `SERVICE_DESK_ADMIN_USERNAME` / `SERVICE_DESK_ADMIN_PASSWORD` (admin1),
`SERVICE_DESK_WORKER1_USERNAME` / `SERVICE_DESK_WORKER1_PASSWORD` (worker1), `SERVICE_DESK_WORKER2_USERNAME` /
`SERVICE_DESK_WORKER2_PASSWORD` (worker2) and `SERVICE_DESK_AUDITOR_USERNAME` / `SERVICE_DESK_AUDITOR_PASSWORD` (auditor1).

## Demo bugs (practice only)

For practising a QA demo only. Start the server with `SERVICE_DESK_BUG` set to ONE of these names and it misbehaves
in exactly that one way. Without the variable it behaves exactly as documented. An unknown name stops the server
with an error. When a switch is active, the server prints a `WARNING: demo bug '<name>' is active ...` line at start.

| `SERVICE_DESK_BUG`           | What goes wrong                                                                 | Requirement broken |
|------------------------------|---------------------------------------------------------------------------------|--------------------|
| `no-worker-notification`     | Approving and assigning a request does NOT create the assigned worker's notification (the customer's is still created). | SD-022 |
| `rejected-visible-to-worker` | Every rejected request also appears in worker1's `My jobs` list (opening it still gives `Access denied`). | SD-016, SD-018 |
| `wrong-booking-time`         | The customer's request page shows the booked time one hour later than the admin entered (for example `11:00` instead of `10:00`). The notification text, the admin page and the auditor page stay correct. | SD-010 |

```sh
SERVICE_DESK_BUG=wrong-booking-time npm run demo:service-desk            # bash
$env:SERVICE_DESK_BUG='wrong-booking-time'; npm run demo:service-desk     # PowerShell
```

In PowerShell, clear it afterwards with `Remove-Item Env:SERVICE_DESK_BUG`, or open a new terminal.

## Tests

The platform's multi-actor tests for this app are in `project-data/service-desk/tests/approved/`, and its unit
test is `tests/unit/demo-apps/service-desk.test.ts`.
