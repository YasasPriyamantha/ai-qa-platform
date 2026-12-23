/**
 * Phase 9 Demo task 1: the Service Desk demo server signs in its accounts, protects role areas and notifies the
 * assigned worker (unless the no-worker-notification demo bug is on).
 */

import { describe, it, expect, afterAll } from 'vitest';
import { createServer, type Server, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const serverModuleUrl = pathToFileURL(join(process.cwd(), 'demo-apps', 'service-desk', 'server.mjs')).href;

type HandlerFactory = (options?: { bug?: string }) => RequestListener;

const servers: Server[] = [];

afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
});

/** A fresh server (its own in-memory data) on a free port, with small form helpers. */
async function startApp(options?: { bug?: string }) {
  const { createServiceDeskHandler } = (await import(serverModuleUrl)) as { createServiceDeskHandler: HandlerFactory };
  const server = createServer(createServiceDeskHandler(options));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const post = (path: string, form: Record<string, string>, cookie = '') =>
    fetch(base + path, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      body: new URLSearchParams(form).toString(),
    });
  const get = (path: string, cookie: string) => fetch(base + path, { redirect: 'manual', headers: { cookie } });
  const signIn = async (username: string, password: string) => {
    const res = await post('/login', { username, password });
    expect(res.status).toBe(303);
    return { cookie: (res.headers.get('set-cookie') ?? '').split(';')[0], location: res.headers.get('location') };
  };

  /** customer1 submits, admin1 approves and assigns worker1; returns worker1's notifications page. */
  const approveAndAssign = async () => {
    const customer = await signIn('customer1', 'cust1-pass-2026');
    const submitted = await post('/customer/requests/new', { title: 'Fix kitchen tap', description: 'The kitchen tap drips all day.', preferred_date: '2027-01-10' }, customer.cookie);
    expect(submitted.status).toBe(303);
    const number = /Request (REQ-\d+) has been submitted\./.exec(await (await get('/customer/requests', customer.cookie)).text())?.[1];
    expect(number).toMatch(/^REQ-\d{4,}$/);

    const admin = await signIn('admin1', 'admin1-pass-2026');
    expect((await post(`/admin/requests/${number}`, { action: 'approve', worker: 'worker1' }, admin.cookie)).status).toBe(303);

    const worker = await signIn('worker1', 'work1-pass-2026');
    return { number: number!, notifications: await (await get('/notifications', worker.cookie)).text() };
  };

  return { base, post, get, signIn, approveAndAssign };
}

describe('Service Desk demo server', () => {
  it('shows the sign-in page at /login', async () => {
    const { base } = await startApp();
    const res = await fetch(base + '/login');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<h1>Sign in to Service Desk</h1>');
  });

  it('refuses wrong credentials with the message', async () => {
    const { post } = await startApp();
    const res = await post('/login', { username: 'customer1', password: 'wrong-password' });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Invalid username or password.');
  });

  it('signs customer1 in to My requests, and denies customer1 the admin area', async () => {
    const { get, signIn } = await startApp();
    const { cookie, location } = await signIn('customer1', 'cust1-pass-2026');
    expect(location).toBe('/customer/requests');
    expect(await (await get('/customer/requests', cookie)).text()).toContain('<h1>My requests</h1>');

    const denied = await get('/admin/requests', cookie);
    expect(denied.status).toBe(403);
    expect(await denied.text()).toContain('<h1>Access denied</h1>');
  });

  it('notifies worker1 of the assigned job when no bug is on', async () => {
    const { approveAndAssign } = await startApp();
    const { number, notifications } = await approveAndAssign();
    expect(notifications).toContain(`<li>New job ${number} has been assigned to you.</li>`);
  });

  it('denies customer2 the request of customer1', async () => {
    const { get, signIn, approveAndAssign } = await startApp();
    const { number } = await approveAndAssign();
    const { cookie } = await signIn('customer2', 'cust2-pass-2026');
    const denied = await get(`/customer/requests/${number}`, cookie);
    expect(denied.status).toBe(403);
    expect(await denied.text()).toContain('<h1>Access denied</h1>');
  });

  it('creates no worker notification with the no-worker-notification bug', async () => {
    const { approveAndAssign } = await startApp({ bug: 'no-worker-notification' });
    const { number, notifications } = await approveAndAssign();
    expect(notifications).not.toContain(`New job ${number} has been assigned to you.`);
    expect(notifications).toContain('You have no notifications.');
  });
});
