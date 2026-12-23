import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyReport, Order, Payment, ShiftSummary } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { runHourly } from '../../worker/cron';
import { transitionOrder } from '../../worker/domain/transition';
import type { Env } from '../../worker/env';
import { sign } from '../../worker/session';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_SEED: string };

let device = '';
let admin = '';

async function call(method: string, path: string, json?: unknown, cookie = admin, headers = {}) {
  const all = new Headers({ Origin: ORIGIN, Cookie: cookie, ...headers });
  if (method === 'POST' && path.endsWith('/orders'))
    all.set('Idempotency-Key', crypto.randomUUID());
  const worker = (exports as unknown as { default: Fetcher }).default;
  const response = await worker.fetch(`${ORIGIN}/api${path}`, {
    method,
    headers: all,
    ...(json === undefined ? {} : { body: JSON.stringify(json) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? '',
    text,
    body: (text.startsWith('{') ? JSON.parse(text) : {}) as {
      order?: Order;
      payment?: Payment;
      shifts?: ShiftSummary[];
      error?: { code: string };
    },
  };
}

const items = [{ itemId: 'itm_den', optionIds: [], quantity: 1 }];
const takeaway = async () =>
  (await call('POST', '/counter/orders', { serviceType: 'TAKEAWAY', items })).body.order as Order;
const paid = async (method = 'CASH') => {
  const order = await takeaway();
  const payment = (await call('POST', '/counter/payments', { orderIds: [order.id], method })).body
    .payment as Payment;
  await call('POST', `/counter/payments/${payment.id}/confirm`, {});
  return order;
};
const cancel = (order: Order, from = 'CONFIRMED', cookie = admin) =>
  call(
    'POST',
    `/counter/orders/${order.id}/transition`,
    { from, to: 'CANCELLED', reason: 'OTHER:khách đổi ý' },
    cookie,
  );
const one = <T>(sql: string) => testEnv.DB.prepare(sql).first<T>('n');

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  const statements = testEnv.TEST_SEED.replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const table of [
    'payment_orders',
    'payments',
    'order_events',
    'order_items',
    'orders',
    'table_sessions',
    'counters',
    'audit_log',
    'devices',
    'staff',
    'shifts',
    'report_deliveries',
    'zalo_link_codes',
  ]) {
    await testEnv.DB.prepare(`DELETE FROM ${table}`).run();
  }
  await testEnv.DB.prepare("DELETE FROM settings WHERE key IN ('bank', 'zalo_chat_ids')").run();
  await testEnv.DB.batch(statements.map((s) => testEnv.DB.prepare(s)));
  device = (await call('POST', '/dev/counter-login', { token: 'test-counter-token' }, '')).cookie;
  const id = await testEnv.DB.prepare('SELECT id FROM devices').first<string>('id');
  admin = `${device}; hc_admin=${await sign('test-session-secret', {
    kind: 'admin',
    deviceId: id ?? '',
    exp: Date.now() + 60_000,
  })}`;
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('hủy đơn và hoàn tiền', () => {
  it('TC-22: đơn đang pha chỉ admin hủy được; thiếu lý do bị từ chối', async () => {
    const order = await takeaway();
    await call('POST', `/counter/orders/${order.id}/transition`, {
      from: 'CONFIRMED',
      to: 'PREPARING',
    });
    expect((await cancel(order, 'PREPARING', device)).body.error?.code).toBe('HC-AUTH-104');
    const bare = await call('POST', `/counter/orders/${order.id}/transition`, {
      from: 'PREPARING',
      to: 'CANCELLED',
    });
    expect(bare.status).toBe(400);
    expect((await cancel(order, 'PREPARING')).status).toBe(200);
  });

  it('TC-22: khách chỉ hủy đơn của mình khi còn chờ', async () => {
    const guest = async () =>
      (await call('POST', '/guest/enter', { code: 'dev-table-1-9fK2mQ7x' }, '')).cookie;
    const mine = await guest();
    const order = (await call('POST', '/guest/orders', { items, expectedTotal: 20000 }, mine)).body
      .order as Order;
    const other = await call('POST', `/guest/orders/${order.id}/cancel`, undefined, await guest());
    expect(other.body.error?.code).toBe('HC-ORD-307');
    const done = await call('POST', `/guest/orders/${order.id}/cancel`, undefined, mine);
    expect(done.body.order?.status).toBe('CANCELLED');
    const again = await call('POST', `/guest/orders/${order.id}/cancel`, undefined, mine);
    expect(again.body.error?.code).toBe('HC-ORD-305');

    // Tiền vừa được thu ngay trước khi câu hủy chạy: đơn không bị hủy.
    const second = (await call('POST', '/guest/orders', { items, expectedTotal: 20000 }, mine)).body
      .order as Order;
    await testEnv.DB.prepare("UPDATE orders SET payment_status = 'PAID' WHERE id = ?")
      .bind(second.id)
      .run();
    await expect(
      transitionOrder(
        testEnv.DB,
        second.id,
        { from: 'PENDING', to: 'CANCELLED', reason: 'GUEST_CANCELLED' },
        { role: 'guest', id: 'guest' },
      ),
    ).rejects.toMatchObject({ code: 'HC-ORD-305' });
  });

  it('TC-23, TC-24, TC-35: hoàn tiền, báo cáo, CSV và ca khớp tính tay', async () => {
    const opened = await call('POST', '/counter/shifts/open', { openingCash: 100_000 });
    expect(opened.status).toBe(201);
    expect((await call('POST', '/counter/shifts/open', { openingCash: 1 })).body.error?.code).toBe(
      'HC-SHF-701',
    );
    await testEnv.DB.prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('bank', '{"bin":"970436","accountNumber":"0123456789","accountName":"H"}', 0)`,
    ).run();
    await paid('CASH');
    await paid('BANK_MANUAL');
    const refund = await paid('CASH');
    expect((await cancel(refund)).body.order?.paymentStatus).toBe('REFUND_DUE');
    expect((await call('POST', `/counter/orders/${refund.id}/refunded`)).status).toBe(200);
    const events = await one<number>(
      `SELECT count(*) AS n FROM order_events WHERE order_id = '${refund.id}'`,
    );
    expect(events).toBe(4); // tạo, trả tiền, hủy, hoàn

    const date = businessDate(Date.now());
    const report = (await call('GET', `/owner/reports/daily?date=${date}`))
      .body as unknown as DailyReport;
    expect(report).toMatchObject({
      cash: 40_000,
      bank: 20_000,
      refunded: 20_000,
      net: 40_000,
      orderCount: 2,
      cancelledCount: 1,
    });
    const csv = await call('GET', `/owner/reports/daily?date=${date}&format=csv`);
    expect(csv.text.split('\n')[0]).toContain('ngay,ma_don,cach_tra');
    expect(csv.text.split('\n').filter(Boolean)).toHaveLength(5);
    expect((await call('GET', '/owner/reports/daily', undefined, device)).status).toBe(403);

    expect((await call('POST', '/counter/shifts/close', { countedCash: 115_000 })).status).toBe(
      200,
    );
    expect((await call('POST', '/counter/shifts/close', { countedCash: 1 })).body.error?.code).toBe(
      'HC-SHF-702',
    );
    const shifts = (await call('GET', '/owner/shifts')).body.shifts;
    // 100.000 + 40.000 tiền mặt - 20.000 hoàn = 120.000; đếm 115.000.
    expect(shifts?.[0]).toMatchObject({ expectedCash: 120_000, difference: -5000 });
  });
});

describe('chốt ngày và Zalo', () => {
  const tomorrow = () => Date.now() + 24 * 60 * 60 * 1000;

  it('TC-45: món gọi nhiều chỉ tính đơn thật không hủy và đủ 5 ly', async () => {
    const order = async (itemId: string, quantity: number) =>
      (
        await call('POST', '/counter/orders', {
          serviceType: 'TAKEAWAY',
          items: [{ itemId, optionIds: [], quantity }],
        })
      ).body.order as Order;
    const bestsellers = async () =>
      (JSON.parse((await call('GET', '/menu')).text) as { bestsellers: string[] }).bestsellers;

    await order('itm_den', 4);
    await runHourly(testEnv);
    expect(await bestsellers()).toEqual([]);

    await order('itm_den', 1);
    await cancel(await order('itm_muoi', 9));
    await runHourly(testEnv);
    expect(await bestsellers()).toEqual(['itm_den']);
  });

  it('TC-25: xóa dữ liệu khách của ngày đã chốt, chạy lại không đổi doanh thu', async () => {
    const order = await paid();
    await testEnv.DB.prepare("UPDATE orders SET nickname = 'Na', note = 'x', guest_id = 'g'").run();
    await testEnv.DB.prepare("UPDATE order_items SET note = 'ít đá'").run();
    await runHourly(testEnv, tomorrow());
    await runHourly(testEnv, tomorrow());
    expect(
      await one<number>(
        `SELECT count(*) AS n FROM orders WHERE nickname IS NOT NULL OR note IS NOT NULL
         OR guest_id IS NOT NULL`,
      ),
    ).toBe(0);
    expect(await one<number>('SELECT count(*) AS n FROM order_items WHERE note IS NOT NULL')).toBe(
      0,
    );
    expect(await one<number>(`SELECT total AS n FROM orders WHERE id = '${order.id}'`)).toBe(20000);
  });

  it('TC-36: liên kết bằng mã một lần; báo cáo gửi đúng một tin, lỗi thì gửi lại', async () => {
    const zaloEnv = { ...testEnv, ZALO_BOT_TOKEN: 'test-bot' };
    await testEnv.DB.prepare('INSERT INTO zalo_link_codes (code_hash, expires_at) VALUES (?, ?)')
      .bind(
        [
          ...new Uint8Array(
            await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ABCD2345')),
          ),
        ]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(''),
        Date.now() + 60_000,
      )
      .run();
    const hook = (secret: string) =>
      call(
        'POST',
        '/webhooks/zalo',
        { message: { text: 'abcd2345', chat: { id: 'chat-1' } } },
        '',
        { 'X-Bot-Api-Secret-Token': secret, Origin: 'https://zalo.test' },
      );
    expect((await hook('sai')).status).toBe(403);
    expect((await hook('test-zalo-secret')).status).toBe(200);
    expect((await hook('test-zalo-secret')).status).toBe(200);
    expect(
      await testEnv.DB.prepare("SELECT value FROM settings WHERE key = 'zalo_chat_ids'").first(
        'value',
      ),
    ).toBe('["chat-1"]');

    await paid();
    const sent: string[] = [];
    let ok = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      sent.push(init?.body as string);
      return Promise.resolve(Response.json({ ok }));
    });
    await runHourly(zaloEnv, tomorrow());
    ok = true;
    // Lần chạy trước chết giữa chừng: chỗ giữ cũ được lấy lại.
    await testEnv.DB.prepare('UPDATE report_deliveries SET sent_at = -1').run();
    await runHourly(zaloEnv, tomorrow());
    await runHourly(zaloEnv, tomorrow());
    expect(sent).toHaveLength(2); // lần lỗi và một lần gửi được
    expect(sent[1]).toContain('Doanh thu: 20.000đ');
    expect((await call('GET', '/owner/reports/daily?date=2026-02-31')).status).toBe(400);
  });
});
