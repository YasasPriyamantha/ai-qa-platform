/**
 * Pre-flight reachability check (Task R4 carry-over a): any HTTP response is reachable; no response is not.
 */

import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { createServer as createNetServer, type AddressInfo, type Socket } from 'node:net';
import { checkTargetReachable } from '../../../src/test-execution/index.js';

const listen = async (status: number) => {
  const server = createServer((_req, res) => { res.writeHead(status); res.end('down for maintenance'); });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` };
};
const close = (server: ReturnType<typeof createServer>) => new Promise((resolve) => server.close(resolve));

describe('checkTargetReachable', () => {
  it('counts any HTTP response from a running local server as reachable, even an error status', async () => {
    const { server, url } = await listen(503);
    try {
      expect(await checkTargetReachable(url)).toBeNull();
    } finally {
      await close(server);
    }
  });

  it('reports a closed local port (connection refused) as not reachable', async () => {
    const { server, url } = await listen(200);
    await close(server);
    expect(await checkTargetReachable(url)).toBe(`Target ${url} is not reachable; start the application and try again`);
  });

  it('opens a new connection for every check, so a server that refuses new connections is not reachable (audit B8)', async () => {
    // Answers every request on a socket and keeps the socket open.
    const sockets = new Set<Socket>();
    const server = createNetServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
      socket.on('data', () => socket.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: keep-alive\r\n\r\nok'));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    let closed: Promise<unknown> | null = null;
    try {
      expect(await checkTargetReachable(url)).toBeNull();
      // New connections are refused from here on; net.Server.close() keeps the sockets already open.
      closed = new Promise((resolve) => server.close(resolve));
      await new Promise((r) => setTimeout(r, 100));
      expect(await checkTargetReachable(url)).toBe(`Target ${url} is not reachable; start the application and try again`);
    } finally {
      for (const socket of sockets) socket.destroy();
      await (closed ?? new Promise((resolve) => server.close(resolve)));
    }
  }, 15_000);
});
