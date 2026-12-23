import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Inventory, Menu, Order } from '../../shared/api';
import { sign } from '../../worker/session';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_SEED: string;
};
let device = '';
let admin = '';

async function call<T = Record<string, unknown>>(
  method: string,
  path: string,
  json?: unknown,
  cookie = admin,
) {
  const headers = new Headers({ Origin: ORIGIN, Cookie: cookie });
  if (path === '/counter/orders') headers.set('Idempotency-Key', crypto.randomUUID());
  const worker = (exports as unknown as { default: Fetcher }).default;
  const response = await worker.fetch(`${ORIGIN}/api${path}`, {
    method,
    headers,
    ...(json === undefined ? {} : { body: JSON.stringify(json) }),
  });
  return {
    status: response.status,
    cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? '',
    body: await response.json<T>(),
  };
}

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  for (const table of [
    'item_images',
    'stock_moves',
    'recipe_lines',
    'ingredients',
    'order_events',
    'order_items',
    'orders',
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
  device = (await call('POST', '/dev/counter-login', { token: 'test-counter-token' }, '')).cookie;
  const id = await testEnv.DB.prepare('SELECT id FROM devices').first<string>('id');
  admin = `${device}; hc_admin=${await sign('test-session-secret', {
    kind: 'admin',
    deviceId: id ?? '',
    exp: Date.now() + 60_000,
  })}`;
});

const ingredient = async (name: string, lowThreshold = 0) =>
  (await call<{ id: string }>('POST', '/owner/ingredients', { name, unit: 'g', lowThreshold })).body
    .id;
const move = (id: string, type: string, quantity: number) =>
  call('POST', `/owner/ingredients/${id}/moves`, { type, quantity });
const stock = async () =>
  Object.fromEntries(
    (await call<Inventory>('GET', '/owner/inventory')).body.ingredients.map((i) => [
      i.name,
      i.stock,
    ]),
  );

describe('kho nguyên liệu', () => {
  it('TC-40: bắt đầu pha trừ kho đúng một lần theo món và tùy chọn; hủy sau đó không cộng lại', async () => {
    const tea = await ingredient('Trà', 100);
    const pearl = await ingredient('Trân châu');
    await move(tea, 'RECEIVE', 500);
    await move(pearl, 'RECEIVE', 300);
    await call('PUT', '/owner/recipes/items/itm_tradao', {
      lines: [{ ingredientId: tea, quantity: 10 }],
    });
    await call('PUT', '/owner/recipes/options/opt_tranchau', {
      lines: [{ ingredientId: pearl, quantity: 50 }],
    });
    const order = (
      await call<{ order: Order }>('POST', '/counter/orders', {
        serviceType: 'TAKEAWAY',
        items: [{ itemId: 'itm_tradao', optionIds: ['opt_size_m', 'opt_tranchau'], quantity: 3 }],
      })
    ).body.order;
    expect(await stock()).toEqual({ Trà: 500, 'Trân châu': 300 });
    const go = (from: string, to: string, reason?: string) =>
      call('POST', `/counter/orders/${order.id}/transition`, { from, to, reason });
    expect((await go('CONFIRMED', 'PREPARING')).status).toBe(200);
    expect((await go('CONFIRMED', 'PREPARING')).status).toBe(409);
    expect(await stock()).toEqual({ Trà: 470, 'Trân châu': 150 });
    expect((await go('PREPARING', 'CANCELLED', 'OUT_OF_STOCK')).status).toBe(200);
    expect(await stock()).toEqual({ Trà: 470, 'Trân châu': 150 });
  });

  it('TC-41: đếm lại đặt đúng số tồn; hết kho vẫn bán; cảnh báo ở quầy; cần quyền admin', async () => {
    const tea = await ingredient('Trà', 100);
    await move(tea, 'RECEIVE', 500);
    await move(tea, 'COUNT', 5);
    expect(await stock()).toEqual({ Trà: 5 });
    expect((await call<Board>('GET', '/counter/board', undefined, device)).body.lowStock).toEqual([
      'Trà',
    ]);
    await call('PUT', '/owner/recipes/items/itm_den', {
      lines: [{ ingredientId: tea, quantity: 20 }],
    });
    const { order } = (
      await call<{ order: Order }>('POST', '/counter/orders', {
        serviceType: 'TAKEAWAY',
        items: [{ itemId: 'itm_den', optionIds: [], quantity: 1 }],
      })
    ).body;
    const started = await call('POST', `/counter/orders/${order.id}/transition`, {
      from: 'CONFIRMED',
      to: 'PREPARING',
    });
    expect(started.status).toBe(200);
    expect(await stock()).toEqual({ Trà: -15 });

    // Đơn pha khi chưa có định lượng: bấm lại từ máy cũ sau khi thêm định lượng không trừ gì.
    const late = (
      await call<{ order: Order }>('POST', '/counter/orders', {
        serviceType: 'TAKEAWAY',
        items: [{ itemId: 'itm_sua', optionIds: [], quantity: 1 }],
      })
    ).body.order;
    const start = () =>
      call('POST', `/counter/orders/${late.id}/transition`, {
        from: 'CONFIRMED',
        to: 'PREPARING',
      });
    await start();
    await call('PUT', '/owner/recipes/items/itm_sua', {
      lines: [{ ingredientId: tea, quantity: 5 }],
    });
    expect((await start()).status).toBe(409);
    expect(await stock()).toEqual({ Trà: -15 });
    await call('PUT', '/owner/recipes/items/itm_sua', { lines: [] });
    expect((await call('GET', '/owner/inventory', undefined, device)).status).toBe(403);
    const bad = await call('PUT', '/owner/recipes/items/itm_den', {
      lines: [{ ingredientId: 'khong-co', quantity: 1 }],
    });
    expect(bad.status).toBe(400);
    expect((await call<Inventory>('GET', '/owner/inventory')).body.recipes).toHaveLength(1);
  });
});

describe('thông tin quán', () => {
  it('admin sửa, khách thấy; máy quầy không có mã thì bị từ chối', async () => {
    const shop = { name: 'HANA Coffee', address: '248 Đường Liên Thôn', phone: '0900000000' };
    expect((await call('PUT', '/owner/shop', shop, device)).status).toBe(403);
    expect((await call('PUT', '/owner/shop', { name: '' })).status).toBe(400);
    expect((await call('PUT', '/owner/shop', shop)).status).toBe(200);
    expect((await call<{ shop: unknown }>('GET', '/menu')).body.shop).toEqual(shop);
  });
});

describe('ảnh món', () => {
  it('TC-43: chỉ admin tải được ảnh thật; khách xem rồi mất khi gỡ', async () => {
    const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5));
    const path = '/owner/items/itm_den/image';
    expect((await call('PUT', path, { data: jpeg }, device)).status).toBe(403);
    expect((await call('PUT', path, { data: btoa('<svg onload=x>') })).status).toBe(400);
    expect((await call('PUT', path, { data: '/9j/A' })).status).toBe(400);
    expect((await call('PUT', '/owner/items/khong-co/image', { data: jpeg })).status).toBe(404);
    expect((await call('PUT', path, { data: jpeg })).status).toBe(200);
    const image = async () => {
      const menu = (await call<Menu>('GET', '/menu')).body;
      return menu.categories.flatMap((c) => c.items).find((i) => i.id === 'itm_den')?.imagePath;
    };
    const url = (await image()) ?? '';
    const worker = (exports as unknown as { default: Fetcher }).default;
    const served = await worker.fetch(`${ORIGIN}${url}`);
    expect(served.headers.get('Content-Type')).toBe('image/jpeg');
    expect(new Uint8Array(await served.arrayBuffer())).toHaveLength(9);
    await call('DELETE', path);
    expect(await image()).toBeNull();
    expect((await worker.fetch(`${ORIGIN}${url}`)).status).toBe(404);
  });
});
