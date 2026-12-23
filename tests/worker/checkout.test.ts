import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Checkout, Order, Payment } from '../../shared/api';
import { sign } from '../../worker/session';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_SEED: string;
};

type Body = Partial<Checkout> & {
  order?: Order;
  payment?: Payment;
  error?: { code: string };
};

let device = '';

async function call(
  method: string,
  path: string,
  json?: unknown,
  extra: { cookie?: string; key?: string } = {},
) {
  const headers = new Headers({ Origin: ORIGIN, Cookie: extra.cookie ?? device });
  if (method === 'POST' && path.endsWith('/orders')) {
    headers.set('Idempotency-Key', extra.key ?? crypto.randomUUID());
  }
  const worker = (exports as unknown as { default: Fetcher }).default;
  const response = await worker.fetch(`${ORIGIN}/api${path}`, {
    method,
    headers,
    ...(json === undefined ? {} : { body: JSON.stringify(json) }),
  });
  return {
    status: response.status,
    cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? '',
    body: await response.json<Body>(),
  };
}

const items = [{ itemId: 'itm_den', optionIds: [], quantity: 1 }];
const dineIn = async (tableId = 'tbl_1') =>
  (await call('POST', '/counter/orders', { serviceType: 'DINE_IN', tableId, items })).body
    .order as Order;
const serve = async (order: Order) => {
  for (const [from, to] of [
    ['CONFIRMED', 'PREPARING'],
    ['PREPARING', 'READY'],
    ['READY', 'SERVED'],
  ]) {
    await call('POST', `/counter/orders/${order.id}/transition`, { from, to });
  }
};
const state = async () => (await call('GET', '/counter/tables')).body as Checkout;
const session = async (tableId: string) =>
  (await state()).tables.find((t) => t.id === tableId)?.session?.id ?? '';
const pay = async (orders: Order[], method = 'CASH') =>
  call('POST', '/counter/payments', { orderIds: orders.map((o) => o.id), method });
const confirm = (id: string) => call('POST', `/counter/payments/${id}/confirm`, {});

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  const statements = testEnv.TEST_SEED.replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const table of [
    'payment_orders',
    'payments',
    'table_calls',
    'order_events',
    'order_items',
    'orders',
    'table_sessions',
    'counters',
    'audit_log',
    'promotions',
    'devices',
    'staff',
  ]) {
    await testEnv.DB.prepare(`DELETE FROM ${table}`).run();
  }
  await testEnv.DB.prepare("DELETE FROM settings WHERE key = 'bank'").run();
  await testEnv.DB.batch(statements.map((s) => testEnv.DB.prepare(s)));
  device = (await call('POST', '/dev/counter-login', { token: 'test-counter-token' }, {})).cookie;
});

describe('đơn tại quầy', () => {
  it('TC-14: đơn mang đi vào thẳng CONFIRMED, gửi lại cùng khóa trả đơn cũ', async () => {
    const key = crypto.randomUUID();
    const body = { serviceType: 'TAKEAWAY', items };
    const first = await call('POST', '/counter/orders', body, { key });
    expect(first.status).toBe(201);
    expect(first.body.order).toMatchObject({ status: 'CONFIRMED', tableName: null, total: 20000 });
    const again = await call('POST', '/counter/orders', body, { key });
    expect(again.status).toBe(200);
    expect(again.body.order?.id).toBe(first.body.order?.id);
    expect((await state()).takeaway).toHaveLength(1);
  });

  it('tại bàn thiếu bàn hoặc mang đi có bàn thì bị từ chối', async () => {
    for (const bad of [
      { serviceType: 'DINE_IN', items },
      { serviceType: 'TAKEAWAY', tableId: 'tbl_1', items },
    ]) {
      expect((await call('POST', '/counter/orders', bad)).status).toBe(400);
    }
  });

  it('TC-15: hai đơn đầu của bàn dùng chung một phiên', async () => {
    await Promise.all([dineIn(), dineIn()]);
    const open = await testEnv.DB.prepare('SELECT count(*) AS n FROM table_sessions').first('n');
    expect(open).toBe(1);
    expect((await state()).tables[0]?.orders).toHaveLength(2);
  });
});

describe('thu tiền và đóng bàn', () => {
  it('TC-16: còn nợ thì không đóng được, trả đủ thì đóng được', async () => {
    const order = await dineIn();
    await serve(order);
    const id = await session('tbl_1');
    expect((await call('POST', `/counter/sessions/${id}/close`)).body.error?.code).toBe(
      'HC-TBL-202',
    );
    const payment = (await pay([order])).body.payment as Payment;
    expect(payment).toMatchObject({ amount: 20000, status: 'WAITING', vietQr: null });
    expect((await confirm(payment.id)).body.payment?.status).toBe('PAID');
    expect((await call('POST', `/counter/sessions/${id}/close`)).status).toBe(200);
    expect(await session('tbl_1')).toBe('');
  });

  it('TC-17: trả tiền và trạng thái pha không ảnh hưởng nhau', async () => {
    const order = await dineIn();
    await call('POST', `/counter/orders/${order.id}/transition`, {
      from: 'CONFIRMED',
      to: 'PREPARING',
    });
    await confirm(((await pay([order])).body.payment as Payment).id);
    expect((await state()).tables[0]?.orders[0]).toMatchObject({
      status: 'PREPARING',
      paymentStatus: 'PAID',
    });
  });

  it('một đơn chỉ nằm trong một khoản; đổi cách trả thì tạo khoản mới', async () => {
    const order = await dineIn();
    const results = await Promise.all([pay([order]), pay([order])]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const first = results.find((r) => r.status === 201)?.body.payment as Payment;
    expect((await call('POST', `/counter/payments/${first.id}/void`)).status).toBe(200);
    expect((await confirm(first.id)).body.error?.code).toBe('HC-PAY-405');
    expect((await pay([order])).status).toBe(201);
  });

  it('chuyển khoản cần tài khoản ngân hàng, rồi sinh VietQR đúng số tiền', async () => {
    const order = await dineIn();
    expect((await pay([order], 'BANK_MANUAL')).body.error?.code).toBe('HC-PAY-402');
    await testEnv.DB.prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('bank', '{"bin":"970436","accountNumber":"0123456789","accountName":"HANA"}', 0)`,
    ).run();
    const payment = (await pay([order], 'BANK_MANUAL')).body.payment as Payment;
    expect(payment.vietQr).toContain('540520000');
    expect(payment.vietQr).toContain(payment.payCode);
  });

  it('hủy đơn đang chờ thu thì khoản bị bỏ; hủy đơn đã trả thì chờ hoàn', async () => {
    const [a, b] = [await dineIn(), await dineIn()];
    const waiting = (await pay([a])).body.payment as Payment;
    await call('POST', `/counter/orders/${a.id}/transition`, {
      from: 'CONFIRMED',
      to: 'CANCELLED',
      reason: 'OUT_OF_STOCK',
    });
    expect((await confirm(waiting.id)).status).toBe(409);
    await confirm(((await pay([b])).body.payment as Payment).id);
    const cancelled = await call('POST', `/counter/orders/${b.id}/transition`, {
      from: 'CONFIRMED',
      to: 'CANCELLED',
      reason: 'OUT_OF_STOCK',
    });
    expect(cancelled.body.order?.paymentStatus).toBe('REFUND_DUE');
    const close = await call('POST', `/counter/sessions/${await session('tbl_1')}/close`);
    expect(close.body.error?.code).toBe('HC-TBL-202');
    expect((await call('POST', `/counter/orders/${b.id}/refunded`)).body.error?.code).toBe(
      'HC-AUTH-104',
    );
  });
});

describe('hoàn tiền và khoản đã hủy', () => {
  it('đơn mang đi đã trả rồi hủy vẫn hiện để hoàn; bỏ khoản có nhật ký', async () => {
    const order = (await call('POST', '/counter/orders', { serviceType: 'TAKEAWAY', items })).body
      .order as Order;
    const first = (await pay([order])).body.payment as Payment;
    await call('POST', `/counter/payments/${first.id}/void`);
    expect((await confirm(first.id)).body.error?.code).toBe('HC-PAY-405');
    await confirm(((await pay([order])).body.payment as Payment).id);
    await call('POST', `/counter/orders/${order.id}/transition`, {
      from: 'CONFIRMED',
      to: 'CANCELLED',
      reason: 'OUT_OF_STOCK',
    });
    expect((await state()).takeaway).toMatchObject([{ paymentStatus: 'REFUND_DUE' }]);
    const voids = await testEnv.DB.prepare(
      "SELECT count(*) AS n FROM audit_log WHERE action = 'VOID'",
    ).first('n');
    expect(voids).toBe(1);
  });
});

describe('khuyến mãi, giảm tay, gọi nhân viên', () => {
  const promo = (value: number, code: string | null = null) =>
    testEnv.DB.prepare(
      `INSERT INTO promotions (id, name, kind, value, code) VALUES (?, 'KM', 'PERCENT', ?, ?)`,
    )
      .bind(crypto.randomUUID(), value, code)
      .run();
  const guest = async () =>
    (await call('POST', '/guest/enter', { code: 'dev-table-1-9fK2mQ7x' }, { cookie: '' })).cookie;

  it('TC-32: đơn lưu tiền giảm do server tính; báo giá và mã sai', async () => {
    await promo(10);
    const cookie = await guest();
    const quote = await call('POST', '/guest/quote', { items }, { cookie });
    expect(quote.body).toMatchObject({ subtotal: 20000, discount: 2000, total: 18000 });
    const order = await call('POST', '/guest/orders', { items, expectedTotal: 18000 }, { cookie });
    expect(order.body.order).toMatchObject({ discount: 2000, total: 18000, promotionName: 'KM' });
    const wrong = await call('POST', '/guest/quote', { items, promoCode: 'SAI' }, { cookie });
    expect(wrong.body.error?.code).toBe('HC-PRM-601');
  });

  it('giảm 100% thì đơn 0đ được coi là đã trả', async () => {
    await promo(100);
    const order = await dineIn();
    expect(order).toMatchObject({ total: 0, paymentStatus: 'PAID' });
  });

  it('TC-33: giảm tay cần mã admin và chỉ cho đơn chưa trả', async () => {
    const order = await dineIn();
    const discount = { amount: 5000, reason: 'REGULAR' };
    const denied = await call('POST', `/counter/orders/${order.id}/discount`, discount);
    expect(denied.body.error?.code).toBe('HC-AUTH-104');

    const id = await testEnv.DB.prepare('SELECT id FROM devices').first<string>('id');
    const admin = `${device}; hc_admin=${await sign('test-session-secret', {
      kind: 'admin',
      deviceId: id ?? '',
      exp: Date.now() + 60_000,
    })}`;
    const give = (amount: number) =>
      call(
        'POST',
        `/counter/orders/${order.id}/discount`,
        { amount, reason: 'REGULAR' },
        { cookie: admin },
      );
    expect((await give(50_000)).body.error?.code).toBe('HC-ORD-309');
    expect((await give(5000)).status).toBe(200);
    expect((await state()).tables[0]?.orders[0]).toMatchObject({ discount: 5000, total: 15000 });
    await confirm(((await pay([order])).body.payment as Payment).id);
    expect((await give(1000)).body.error?.code).toBe('HC-ORD-309');
    const events = await testEnv.DB.prepare(
      "SELECT count(*) AS n FROM order_events WHERE type = 'DISCOUNT'",
    ).first('n');
    expect(events).toBe(1);
  });

  it('TC-38: gọi 5 lần vẫn một yêu cầu đang chờ; quầy xử lý thì hết', async () => {
    const cookie = await guest();
    for (let i = 0; i < 5; i += 1) {
      expect((await call('POST', '/guest/calls', { kind: 'STAFF' }, { cookie })).status).toBe(200);
    }
    const board = async () =>
      (await call('GET', '/counter/board')).body as unknown as { calls: { id: string }[] };
    const calls = (await board()).calls;
    expect(calls).toHaveLength(1);
    await call('POST', `/counter/calls/${calls[0]?.id ?? ''}/done`);
    expect((await board()).calls).toHaveLength(0);
  });
});

describe('chuyển và gộp bàn', () => {
  it('TC-34: chuyển sang bàn trống, gộp khi đồng ý, từ chối khi có khoản chờ', async () => {
    const first = await dineIn('tbl_1');
    const source = await session('tbl_1');
    expect(
      (await call('POST', `/counter/sessions/${source}/move`, { tableId: 'tbl_2' })).status,
    ).toBe(200);
    expect(await session('tbl_2')).toBe(source);

    await dineIn('tbl_3');
    const other = await session('tbl_3');
    const refused = await call('POST', `/counter/sessions/${source}/move`, { tableId: 'tbl_3' });
    expect(refused.body.error?.code).toBe('HC-TBL-203');

    const payment = (await pay([first])).body.payment as Payment;
    const merge = { tableId: 'tbl_3', merge: true };
    expect((await call('POST', `/counter/sessions/${source}/move`, merge)).status).toBe(409);
    await call('POST', `/counter/payments/${payment.id}/void`);
    expect((await call('POST', `/counter/sessions/${source}/move`, merge)).status).toBe(200);
    const tables = (await state()).tables;
    expect(tables.find((t) => t.id === 'tbl_2')?.session).toBeNull();
    expect(tables.find((t) => t.id === 'tbl_3')).toMatchObject({ session: { id: other } });
    expect(tables.find((t) => t.id === 'tbl_3')?.orders).toHaveLength(2);
  });
});
