import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Order } from '../../shared/api';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_SEED: string;
};
const worker = (exports as unknown as { default: Fetcher }).default;

async function call(path: string, cookie = '', json?: unknown, method = json ? 'POST' : 'GET') {
  const headers = new Headers({ Origin: ORIGIN, Cookie: cookie });
  if (method === 'POST') headers.set('Idempotency-Key', crypto.randomUUID());
  const response = await worker.fetch(`${ORIGIN}/api${path}`, {
    method,
    headers,
    ...(json === undefined ? {} : { body: JSON.stringify(json) }),
  });
  return {
    status: response.status,
    cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? '',
    body: await response.json<{ order?: Order; orders?: Order[]; error?: { code: string } }>(),
  };
}

const guest = async () => (await call('/guest/enter', '', { code: 'dev-table-1-9fK2mQ7x' })).cookie;
const counter = async () =>
  (await call('/dev/counter-login', '', { token: 'test-counter-token' })).cookie;
const line = { itemId: 'itm_den', optionIds: [] as string[], quantity: 1 };
const order = (cookie: string, items = [line], expectedTotal = 20000) =>
  call('/guest/orders', cookie, { items, expectedTotal });

async function listen(role: string, cookie: string) {
  const { webSocket } = await worker.fetch(`${ORIGIN}/api/ws?role=${role}`, {
    headers: { Origin: ORIGIN, Upgrade: 'websocket', Cookie: cookie },
  });
  if (!webSocket) throw new Error('không mở được WebSocket');
  const events: string[] = [];
  webSocket.addEventListener('message', (event) => events.push(String(event.data)));
  webSocket.accept();
  return events;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  for (const table of [
    'order_events',
    'order_items',
    'orders',
    'table_sessions',
    'counters',
    'audit_log',
    'devices',
  ]) {
    await testEnv.DB.prepare(`DELETE FROM ${table}`).run();
  }
  const statements = testEnv.TEST_SEED.replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  await testEnv.DB.batch(statements.map((s) => testEnv.DB.prepare(s)));
});

describe('cổng nghiệm thu M1', () => {
  it('TC-08: quá 20 dòng hoặc số lượng 21 bị từ chối', async () => {
    const cookie = await guest();
    const lines = Array.from({ length: 21 }, () => line);
    expect((await order(cookie, lines, 420_000)).body.error?.code).toBe('HC-ORD-302');
    const many = await order(cookie, [{ ...line, quantity: 21 }], 420_000);
    expect(many.body.error?.code).toBe('HC-ORD-302');
  });

  it('TC-08: đơn chờ thứ 4 và đơn thứ 11 trong 10 phút của bàn bị từ chối', async () => {
    const cookie = await guest();
    for (let i = 0; i < 3; i++) expect((await order(cookie)).status).toBe(201);
    // Giới hạn theo bàn, không theo máy: máy thứ hai cùng bàn cũng bị chặn.
    expect((await order(await guest())).body.error?.code).toBe('HC-ORD-306');
    const accept = () =>
      testEnv.DB.prepare("UPDATE orders SET status = 'CONFIRMED' WHERE status = 'PENDING'").run();
    for (let i = 3; i < 10; i++) {
      await accept();
      expect((await order(cookie)).status).toBe(201);
    }
    await accept();
    expect((await order(cookie)).body.error?.code).toBe('HC-ORD-306');
  });

  it('TC-11: máy khác cùng bàn không đọc, không hủy và không nhận tin về đơn', async () => {
    const [mine, other] = [await guest(), await guest()];
    const events = await listen('guest', other);
    const own = await listen('guest', mine);
    const placed = (await order(mine)).body.order as Order;
    await call(`/guest/orders/${placed.id}/cancel`, mine, undefined, 'POST');
    await settle();
    expect((await call('/guest/orders', other)).body.orders).toEqual([]);
    const cancel = await call(`/guest/orders/${placed.id}/cancel`, other, undefined, 'POST');
    expect(cancel.body.error?.code).toBe('HC-ORD-307');
    expect(own.length).toBeGreaterThan(0);
    expect(events).toEqual([]);
  });

  it('TC-30: tắt nhận đơn thì khách được báo ngay và không gửi được', async () => {
    const [cookie, staff] = [await guest(), await counter()];
    const events = await listen('guest', cookie);
    await call('/counter/accepting-orders', staff, { accepting: false }, 'PATCH');
    await settle();
    expect(events.join()).toContain('shop.changed');
    expect((await order(cookie)).body.error?.code).toBe('HC-ORD-301');
    events.length = 0;
    await call('/counter/accepting-orders', staff, { accepting: true }, 'PATCH');
    await settle();
    expect(events.join()).toContain('shop.changed');
    expect((await order(cookie)).status).toBe(201);
  });
});
