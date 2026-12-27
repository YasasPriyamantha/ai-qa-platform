// Service Desk demo website, version 2.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const DEFAULT_PORT = 4320;
const MAX_BODY_BYTES = 64 * 1024;
const COOKIE_NAME = 'sd_session';

const ACCOUNTS = Object.freeze({
  customer1: { role: 'customer', password: 'cust1-pass-2026' },
  customer2: { role: 'customer', password: 'cust2-pass-2026' },
  admin1: { role: 'admin', password: 'admin1-pass-2026' },
  worker1: { role: 'worker', password: 'work1-pass-2026' },
  worker2: { role: 'worker', password: 'work2-pass-2026' },
  auditor1: { role: 'auditor', password: 'aud1-pass-2026' },
});
const HOME = Object.freeze({
  customer: '/customer/requests',
  admin: '/admin/requests',
  worker: '/worker/jobs',
  auditor: '/auditor/requests',
});
const ROLE_AREAS = Object.keys(HOME);
const WORKERS = Object.keys(ACCOUNTS)
  .filter((u) => ACCOUNTS[u].role === 'worker')
  .sort();
const ACTIVE = ['Assigned', 'Accepted', 'Booked'];

const NUMBER_PATTERN = /^REQ-\d+$/;
const ACTION_NOT_AVAILABLE = 'This action is not available for this request.';

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const show = (value) => escapeHtml(String(value).replace(/\r\n|\r|\n/g, ' '));

const formatNumber = (seq) => `REQ-${String(seq).padStart(4, '0')}`;

function isValidDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth;
}

const isValidTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

const sessionCookie = (id) => `${COOKIE_NAME}=${id}; Path=/; HttpOnly; SameSite=Lax`;
const expiredSessionCookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;

function readForm(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.setEncoding('utf-8');
    req.on('data', (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      if (!tooLarge) resolve(new URLSearchParams(body));
    });
    req.on('error', reject);
  });
}

const STYLE = `
body { font-family: system-ui, sans-serif; margin: 0; color: #1b1b1b; background: #f6f7f9; }
header { display: flex; gap: 1rem; align-items: center; padding: .6rem 1rem; background: #23395d; color: #fff; }
header a { color: #fff; }
header p, header form { margin: 0; }
main { max-width: 52rem; margin: 1.5rem auto; padding: 1.5rem; background: #fff; border: 1px solid #d8dce3; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; border-bottom: 1px solid #d8dce3; padding: .4rem .6rem; }
.confirmation { padding: .5rem .8rem; background: #e3f4e8; border-left: 4px solid #2e7d4f; }
.error { padding: .5rem .8rem; background: #fdeaea; border-left: 4px solid #b3261e; }
form.action { margin-top: 1.2rem; padding-top: 1rem; border-top: 1px solid #d8dce3; }
.field { margin-bottom: .7rem; }
.field label { display: block; font-weight: 600; margin-bottom: .2rem; }
textarea { width: 100%; max-width: 30rem; }
`;

function page({ title, user, unread, body }) {
  const header = user
    ? `<header>
  <p>Signed in as ${escapeHtml(user.username)}</p>
  <nav><a href="${HOME[user.role]}">Home</a> <a href="/notifications">Notifications (${unread})</a></nav>
  <form method="post" action="/logout"><button type="submit">Sign out</button></form>
</header>
`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="data:,">
<style>${STYLE}</style>
</head>
<body>
${header}<main>
<h1>${escapeHtml(title)}</h1>
${body}
</main>
</body>
</html>
`;
}

const confirmationHtml = (text) => (text ? `<p class="confirmation" role="status">${escapeHtml(text)}</p>\n` : '');
const errorsHtml = (errors) => errors.map((e) => `<p class="error">${escapeHtml(e)}</p>\n`).join('');
const line = (label, value) => `<p>${escapeHtml(label)}: ${show(value)}</p>\n`;

function tableHtml(columns, rows) {
  const head = columns.map((c) => `<th scope="col">${escapeHtml(c)}</th>`).join('');
  const body = rows.map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('\n');
  return `<table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${body}\n</tbody>\n</table>\n`;
}

const numberLink = (base, number) => `<a href="${base}/${escapeHtml(number)}">${escapeHtml(number)}</a>`;

/**
 * Create a Service Desk request listener with its own fresh in-memory data.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void}
 */
export function createServiceDeskHandler() {
  const sessions = new Map();
  const requests = [];
  const requestsByNumber = new Map();
  let nextSeq = 1;
  const notifications = new Map(Object.keys(ACCOUNTS).map((u) => [u, []]));

  const notify = (username, text) => notifications.get(username).push({ text, read: false });
  const unreadCount = (username) => notifications.get(username).filter((n) => !n.read).length;

  const send = (res, status, html, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(html);
  };
  const redirect = (res, status, location, headers = {}) => {
    res.writeHead(status, { Location: location, 'Cache-Control': 'no-store', ...headers });
    res.end();
  };
  const render = (res, user, title, body, status = 200) =>
    send(res, status, page({ title, user, unread: user ? unreadCount(user.username) : 0, body }));

  const accessDenied = (res, user) =>
    render(res, user, 'Access denied', '<p>You do not have permission to open this page.</p>\n', 403);
  const notFound = (res, user) =>
    render(res, user, 'Page not found', '<p>The page you asked for does not exist.</p>\n', 404);

  const canCustomerSee = (user, r) => r !== undefined && ACCOUNTS[r.customer]?.role === user.role;
  const isOpenJob = (r) => r !== undefined && r.worker !== null && ACTIVE.includes(r.status);
  const canWorkerSee = (user, r) => isOpenJob(r) && r.worker === user.username;

  const addHistory = (r, text) => r.history.push(text);

  function loginPage(res, { message = null, errors = [], username = '' } = {}) {
    const body = `${confirmationHtml(message)}${errorsHtml(errors)}<form method="post" action="/login">
<div class="field"><label for="username">Username</label><input type="text" id="username" name="username" value="${escapeHtml(username)}" autocomplete="username"></div>
<div class="field"><label for="password">Password</label><input type="password" id="password" name="password" autocomplete="current-password"></div>
<div><button type="submit">Sign in</button></div>
</form>
`;
    render(res, null, 'Sign in to Service Desk', body);
  }

  function handleLogin(res, form, oldSessionId) {
    const username = form.get('username') ?? '';
    const password = form.get('password') ?? '';
    const account = Object.hasOwn(ACCOUNTS, username) ? ACCOUNTS[username] : undefined;
    if (!username || !password || !account || account.password !== password) {
      return loginPage(res, { errors: ['Invalid username or password.'], username });
    }
    if (oldSessionId) sessions.delete(oldSessionId);
    const id = randomBytes(32).toString('base64url');
    sessions.set(id, { username, flash: null });
    redirect(res, 303, HOME[account.role], { 'Set-Cookie': sessionCookie(id) });
  }

  function customerList(res, user, message) {
    const own = requests.filter((r) => r.customer === user.username);
    const list = own.length
      ? tableHtml(
          ['Number', 'Title', 'Status'],
          own.map((r) => [numberLink('/customer/requests', r.number), show(r.title), escapeHtml(r.status)]),
        )
      : '<p>You have no requests.</p>\n';
    render(res, user, 'My requests', `${confirmationHtml(message)}<p><a href="/customer/requests/new">New request</a></p>\n${list}`);
  }

  function customerNewForm(res, user, { errors = [], values = {} } = {}) {
    const body = `${errorsHtml(errors)}<form method="post" action="/customer/requests/new">
<div class="field"><label for="title">Title</label><input type="text" id="title" name="title" value="${escapeHtml(values.title ?? '')}"></div>
<div class="field"><label for="description">Description</label><textarea id="description" name="description" rows="4" cols="40">
${escapeHtml(values.description ?? '')}</textarea></div>
<div class="field"><label for="preferred_date">Preferred date</label><input type="text" id="preferred_date" name="preferred_date" value="${escapeHtml(values.preferredDate ?? '')}"></div>
<div><button type="submit">Submit request</button></div>
</form>
`;
    render(res, user, 'New request', body);
  }

  function customerSubmit(res, user, session, form) {
    const raw = {
      title: form.get('title') ?? '',
      description: form.get('description') ?? '',
      preferredDate: form.get('preferred_date') ?? '',
    };
    const title = raw.title.trim();
    const description = raw.description.trim();
    const preferredDate = raw.preferredDate.trim();
    const errors = [];
    if (!title) errors.push('Enter a title.');
    if (!description) errors.push('Enter a description.');
    if (!isValidDate(preferredDate)) errors.push('Enter the preferred date as YYYY-MM-DD.');
    if (errors.length) return customerNewForm(res, user, { errors, values: raw });

    const number = formatNumber(nextSeq++);
    const r = {
      number,
      title,
      description,
      preferredDate,
      customer: user.username,
      status: 'Submitted',
      worker: null,
      approvedBy: null,
      bookedDate: null,
      bookedTime: null,
      history: [],
    };
    requests.push(r);
    requestsByNumber.set(number, r);
    addHistory(r, `${user.username} submitted the request.`);
    session.flash = { path: '/customer/requests', text: `Request ${number} has been submitted.` };
    redirect(res, 303, '/customer/requests');
  }

  function customerDetail(res, user, r) {
    let body = `${line('Title', r.title)}${line('Description', r.description)}${line('Preferred date', r.preferredDate)}${line('Status', r.status)}`;
    if (r.status === 'Booked') {
      body += `${line('Booked date', r.bookedDate)}${line('Booked time', r.bookedTime)}`;
    }
    render(res, user, `Request ${r.number}`, body);
  }

  function adminList(res, user) {
    const list = requests.length
      ? tableHtml(
          ['Number', 'Title', 'Customer', 'Status'],
          requests.map((r) => [
            numberLink('/admin/requests', r.number),
            show(r.title),
            escapeHtml(r.customer),
            escapeHtml(r.status),
          ]),
        )
      : '<p>There are no requests.</p>\n';
    render(res, user, 'All requests', list);
  }

  function adminDetailLines(r) {
    let html = `${line('Title', r.title)}${line('Description', r.description)}${line('Preferred date', r.preferredDate)}${line('Customer', r.customer)}${line('Status', r.status)}`;
    if (ACTIVE.includes(r.status)) html += line('Assigned worker', r.worker);
    if (r.status === 'Booked') html += `${line('Booked date', r.bookedDate)}${line('Booked time', r.bookedTime)}`;
    return html;
  }

  function adminDetail(res, user, r, { message = null, errors = [], values = {} } = {}) {
    const action = `/admin/requests/${escapeHtml(r.number)}`;
    const view = r.status === 'Booked' ? { ...r, worker: WORKERS.find((w) => w !== r.worker) } : r;
    let forms = '';
    if (r.status === 'Submitted') {
      const options = [`<option value=""${values.worker ? '' : ' selected'}>Choose a worker</option>`]
        .concat(WORKERS.map((w) => `<option value="${w}"${values.worker === w ? ' selected' : ''}>${w}</option>`))
        .join('');
      forms += `<form class="action" method="post" action="${action}">
<input type="hidden" name="action" value="approve">
<div class="field"><label for="worker">Worker</label><select id="worker" name="worker">${options}</select></div>
<div><button type="submit">Approve</button></div>
</form>
<form class="action" method="post" action="${action}">
<input type="hidden" name="action" value="reject">
<div class="field"><label for="reason">Reason</label><textarea id="reason" name="reason" rows="3" cols="40">
${escapeHtml(values.reason ?? '')}</textarea></div>
<div><button type="submit">Reject</button></div>
</form>
`;
    } else if (r.status === 'Accepted') {
      forms += `<form class="action" method="post" action="${action}">
<input type="hidden" name="action" value="book">
<div class="field"><label for="booking_date">Booking date</label><input type="text" id="booking_date" name="booking_date" value="${escapeHtml(values.bookingDate ?? '')}"></div>
<div class="field"><label for="booking_time">Booking time</label><input type="text" id="booking_time" name="booking_time" value="${escapeHtml(values.bookingTime ?? '')}"></div>
<div><button type="submit">Book</button></div>
</form>
`;
    }
    render(res, user, `Request ${r.number}`, `${confirmationHtml(message)}${errorsHtml(errors)}${adminDetailLines(view)}${forms}`);
  }

  function adminAction(res, user, session, r, form) {
    const action = form.get('action') ?? '';
    const path = `/admin/requests/${r.number}`;
    const allowed = { approve: ['Submitted', 'Assigned'], reject: ['Submitted'], book: ['Accepted'] };
    if (!Object.hasOwn(allowed, action) || !allowed[action].includes(r.status)) {
      return adminDetail(res, user, r, { errors: [ACTION_NOT_AVAILABLE] });
    }

    if (action === 'approve') {
      const worker = form.get('worker') ?? '';
      if (!WORKERS.includes(worker)) {
        return adminDetail(res, user, r, { errors: ['Choose a worker to assign.'] });
      }
      r.status = 'Assigned';
      r.worker = worker;
      r.approvedBy = user.username;
      addHistory(r, `${user.username} approved the request and assigned it to ${worker}.`);
      notify(r.customer, `Your request ${r.number} has been approved.`);
      notify(worker, `New job ${r.number} has been assigned to you.`);
      session.flash = { path, text: `Request ${r.number} has been approved and assigned to ${worker}.` };
      return redirect(res, 303, path);
    }

    if (action === 'reject') {
      const rawReason = form.get('reason') ?? '';
      const reason = rawReason.trim();
      if (!reason) {
        return adminDetail(res, user, r, { errors: ['Enter a reason for rejecting the request.'], values: { reason: rawReason } });
      }
      r.status = 'Rejected';
      addHistory(r, `${user.username} rejected the request. Reason: ${reason}`);
      session.flash = { path, text: `Request ${r.number} has been rejected.` };
      return redirect(res, 303, path);
    }

    const rawDate = form.get('booking_date') ?? '';
    const rawTime = form.get('booking_time') ?? '';
    const date = rawDate.trim();
    const time = rawTime.trim();
    const errors = [];
    if (!isValidDate(date)) errors.push('Enter the booking date as YYYY-MM-DD.');
    if (!isValidTime(time)) errors.push('Enter the booking time as HH:MM.');
    if (errors.length) {
      return adminDetail(res, user, r, { errors, values: { bookingDate: rawDate, bookingTime: rawTime } });
    }
    r.status = 'Booked';
    r.bookedDate = date;
    r.bookedTime = time;
    addHistory(r, `${user.username} booked the visit for ${date} at ${time}.`);
    notify(r.customer, `Your request ${r.number} has been booked for ${r.preferredDate} at ${time}.`);
    session.flash = { path, text: `Request ${r.number} has been booked for ${date} at ${time}.` };
    return redirect(res, 303, path);
  }

  function workerList(res, user) {
    const jobs = requests.filter((r) => canWorkerSee(user, r));
    const list = jobs.length
      ? tableHtml(
          ['Number', 'Title', 'Status'],
          jobs.map((r) => [numberLink('/worker/jobs', r.number), show(r.title), escapeHtml(r.status)]),
        )
      : '<p>You have no jobs.</p>\n';
    render(res, user, 'My jobs', list);
  }

  function workerDetail(res, user, r, { message = null, errors = [] } = {}) {
    let body = `${confirmationHtml(message)}${errorsHtml(errors)}${line('Title', r.title)}${line('Description', r.description)}${line('Preferred date', r.preferredDate)}${line('Status', r.status)}`;
    if (r.status === 'Booked') body += `${line('Booked date', r.preferredDate)}${line('Booked time', r.bookedTime)}`;
    if (r.status === 'Assigned') {
      body += `<form class="action" method="post" action="/worker/jobs/${escapeHtml(r.number)}">
<input type="hidden" name="action" value="accept">
<div><button type="submit">Accept job</button></div>
</form>
`;
    }
    render(res, user, `Job ${r.number}`, body);
  }

  function workerAccept(res, user, session, r, form) {
    if ((form.get('action') ?? '') !== 'accept' || r.status !== 'Assigned') {
      return workerDetail(res, user, r, { errors: [ACTION_NOT_AVAILABLE] });
    }
    r.status = 'Accepted';
    notify(r.customer, `Job ${r.number} has been accepted by ${user.username}.`);
    const path = `/worker/jobs/${r.number}`;
    session.flash = { path, text: `You have accepted job ${r.number}.` };
    redirect(res, 303, path);
  }

  function auditorList(res, user) {
    const list = requests.length
      ? tableHtml(
          ['Number', 'Title', 'Customer', 'Status'],
          requests.map((r) => [
            numberLink('/auditor/requests', r.number),
            show(r.title),
            escapeHtml(r.customer),
            escapeHtml(r.status),
          ]),
        )
      : '<p>There are no requests.</p>\n';
    render(res, user, 'Request audit', list);
  }

  function auditorDetail(res, user, r) {
    const events = r.history.map((e) => `<li>${show(e)}</li>`).join('\n');
    render(res, user, `Audit of ${r.number}`, `${adminDetailLines(r)}<h2>History</h2>\n<ol>\n${events}\n</ol>\n`);
  }

  function notificationsPage(res, user, markRead) {
    const own = notifications.get(user.username);
    if (markRead) for (const n of own) n.read = true;
    const body = own.length
      ? `<ul>\n${[...own].reverse().map((n) => `<li>${show(n.text)}</li>`).join('\n')}\n</ul>\n`
      : '<p>You have no notifications.</p>\n';
    render(res, user, 'Notifications', body);
  }

  async function handle(req, res) {
    const method = req.method ?? 'GET';
    const isGet = method === 'GET' || method === 'HEAD';
    const sideEffects = method !== 'HEAD';
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;

    let form = new URLSearchParams();
    if (method === 'POST') {
      try {
        form = await readForm(req);
      } catch {
        res.writeHead(413, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end('Request body too large');
        req.destroy();
        return;
      }
    }

    const sessionId = readCookie(req, COOKIE_NAME);
    const session = sessionId ? sessions.get(sessionId) : undefined;
    const user = session?.username ? { username: session.username, role: ACCOUNTS[session.username].role } : null;

    let message = null;
    const extraHeaders = {};
    if (isGet && sideEffects && session?.flash) {
      if (session.flash.path === path) message = session.flash.text;
      session.flash = null;
      if (!session.username) {
        sessions.delete(sessionId);
        extraHeaders['Set-Cookie'] = expiredSessionCookie;
      }
    }

    if (path === '/login') {
      if (user) return redirect(res, isGet ? 302 : 303, HOME[user.role]);
      if (method === 'POST') return handleLogin(res, form, sessionId);
      if (isGet) {
        if (extraHeaders['Set-Cookie']) res.setHeader('Set-Cookie', extraHeaders['Set-Cookie']);
        return loginPage(res, { message });
      }
      return redirect(res, 303, '/login');
    }

    if (!user) {
      if (extraHeaders['Set-Cookie']) res.setHeader('Set-Cookie', extraHeaders['Set-Cookie']);
      return redirect(res, isGet ? 302 : 303, '/login');
    }

    if (path === '/') return isGet ? redirect(res, 302, HOME[user.role]) : notFound(res, user);

    if (path === '/logout') {
      if (method !== 'POST') return notFound(res, user);
      sessions.delete(sessionId);
      const id = randomBytes(32).toString('base64url');
      sessions.set(id, { username: null, flash: { path: '/login', text: 'You have been signed out.' } });
      return redirect(res, 303, '/login', { 'Set-Cookie': sessionCookie(id) });
    }

    if (path === '/notifications') return isGet ? notificationsPage(res, user, sideEffects) : notFound(res, user);

    const area = ROLE_AREAS.find((a) => path === `/${a}` || path.startsWith(`/${a}/`));
    if (area === undefined) return notFound(res, user);
    const canView = isGet && user.role === 'auditor' && area === 'admin';
    if (area !== user.role && !canView) return accessDenied(res, user);

    const parts = path.split('/').slice(1);
    const listSegment = { customer: 'requests', admin: 'requests', worker: 'jobs', auditor: 'requests' }[area];
    if (parts[1] !== listSegment || parts.length > 3) return notFound(res, user);

    if (parts.length === 2) {
      if (!isGet) return notFound(res, user);
      if (area === 'customer') return customerList(res, user, message);
      if (area === 'admin') return adminList(res, user);
      if (area === 'worker') return workerList(res, user);
      return auditorList(res, user);
    }

    const key = parts[2];
    if (area === 'customer' && key === 'new') {
      if (isGet) return customerNewForm(res, user);
      if (method === 'POST') return customerSubmit(res, user, session, form);
      return notFound(res, user);
    }
    if (!NUMBER_PATTERN.test(key)) return notFound(res, user);
    const r = requestsByNumber.get(key);

    if (area === 'customer') {
      if (!canCustomerSee(user, r)) return accessDenied(res, user);
      return isGet ? customerDetail(res, user, r) : notFound(res, user);
    }
    if (area === 'worker') {
      if (!(isGet ? isOpenJob(r) : canWorkerSee(user, r))) return accessDenied(res, user);
      if (isGet) return workerDetail(res, user, r, { message });
      if (method === 'POST') return workerAccept(res, user, session, r, form);
      return notFound(res, user);
    }
    if (r === undefined) return notFound(res, user);
    if (area === 'admin') {
      if (isGet) return adminDetail(res, user, r, { message });
      if (method === 'POST') return adminAction(res, user, session, r, form);
      return notFound(res, user);
    }
    return isGet ? auditorDetail(res, user, r) : notFound(res, user);
  }

  return (req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal server error');
      } else {
        res.end();
      }
    });
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`Invalid PORT '${process.env.PORT}'.`);
    process.exit(1);
  }
  const handler = createServiceDeskHandler();
  createServer(handler)
    .on('error', (err) => {
      console.error(`Cannot listen on port ${port}: ${err.message}`);
      process.exit(1);
    })
    .listen(port, '127.0.0.1', () => {
      console.log(`Service Desk listening on http://localhost:${port}`);
    });
  createServer(handler)
    .on('error', (err) => console.warn(`IPv6 loopback not available (${err.code}); using IPv4 only.`))
    .listen(port, '::1');
}
