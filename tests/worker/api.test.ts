import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Menu, Order } from '../../shared/api';
import { sign } from '../../worker/session';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_SEED: string;
};

async function call(
  path: string,
  init: { cookie?: string; key?: string; json?: unknown; origin?: string } = {},
) {
  const headers = new Headers({ Origin: init.origin ?? ORIGIN });
  if (init.cookie) headers.set('Cookie', init.cookie);
  if (init.key) headers.set('Idempotency-Key', init.key);
  const request = new Request(`${ORIGIN}/api${path}`, {
    method: init.json === undefined ? 'GET' : 'POST',
    headers,
    ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
  });
  const worker = (exports as unknown as { default: Fetcher }).default;
  const response = await worker.fetch(request);
  return {
    status: response.status,
    cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? '',
    body: await response.json<{ order?: Order; error?: { code: string } }>(),
  };
}

const guestCookie = async (table = 'dev-table-1-9fK2mQ7x') =>
  (await call('/guest/enter', { json: { code: table } })).cookie;
const counterCookie = async () =>
  (await call('/dev/counter-login', { json: { token: 'test-counter-token' } })).cookie;

const cart = {
  items: [{ itemId: 'itm_tradao', optionIds: ['opt_size_l'], quantity: 1 }],
  expectedTotal: 42000,
};
const count = async (sql: string) => (await testEnv.DB.prepare(sql).first<number>('n')) ?? 0;

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  const statements = testEnv.TEST_SEED.replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const table of [
    'order_events',
    'order_items',
    'orders',
    'table_sessions',
    'counters',
    'audit_log',
    'device_activation_codes',
    'devices',
    'staff',
  ]) {
    await testEnv.DB.prepare(`DELETE FROM ${table}`).run();
  }
  await testEnv.DB.batch(statements.map((s) => testEnv.DB.prepare(s)));
});

describe('gọi món', () => {
  it('TC-01: từ chối trường giá, báo tổng mới khi expectedTotal sai', async () => {
    const cookie = await guestCookie();
    const priced = await call('/guest/orders', {
      cookie,
      key: crypto.randomUUID(),
      json: { ...cart, total: 1 },
    });
    expect(priced.body.error?.code).toBe('HC-ORD-302');
    const cheap = await call('/guest/orders', {
      cookie,
      key: crypto.randomUUID(),
      json: { ...cart, expectedTotal: 1 },
    });
    expect(cheap.body.error?.code).toBe('HC-ORD-304');
    expect(await count('SELECT count(*) AS n FROM orders')).toBe(0);
  });

  it('TC-06: 5 yêu cầu đồng thời cùng khóa chỉ tạo một đơn', async () => {
    const cookie = await guestCookie();
    const key = crypto.randomUUID();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => call('/guest/orders', { cookie, key, json: cart })),
    );
    expect(new Set(results.map((r) => r.body.order?.id)).size).toBe(1);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await count('SELECT count(*) AS n FROM orders')).toBe(1);
    expect(await count('SELECT count(*) AS n FROM order_items')).toBe(1);

    const other = await call('/guest/orders', { cookie: await guestCookie(), key, json: cart });
    expect(other.body.error?.code).toBe('HC-ORD-308');
  });

  it('phản hồi tạo đơn khớp với đơn đọc lại từ D1', async () => {
    const cookie = await guestCookie();
    const created = await call('/guest/orders', {
      cookie,
      key: crypto.randomUUID(),
      json: {
        items: [
          { ...cart.items[0], quantity: 2, note: 'ít đá' },
          { itemId: 'itm_den', optionIds: [], quantity: 1 },
        ],
        note: 'mang ra sau',
        nickname: 'An',
        expectedTotal: 104000,
      },
    });
    expect(created.status).toBe(201);
    const stored = (await call('/guest/orders', { cookie })).body as unknown as { orders: Order[] };
    expect(stored.orders[0]).toEqual(created.body.order);
  });

  it('TC-12: hai lần Nhận cùng lúc chỉ một lần thành công', async () => {
    const created = await call('/guest/orders', {
      cookie: await guestCookie(),
      key: crypto.randomUUID(),
      json: cart,
    });
    const cookie = await counterCookie();
    const path = `/counter/orders/${created.body.order?.id ?? ''}/transition`;
    const json = { from: 'PENDING', to: 'CONFIRMED' };
    const results = await Promise.all([call(path, { cookie, json }), call(path, { cookie, json })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)?.body.error?.code).toBe('HC-ORD-305');
    expect(await count("SELECT count(*) AS n FROM order_events WHERE to_value = 'CONFIRMED'")).toBe(
      1,
    );
  });

  it('TC-13: 50 đơn đồng thời không trùng số', async () => {
    // Mỗi bàn tối đa 3 đơn chờ (BR-13) nên cần đủ bàn.
    await testEnv.DB.batch(
      Array.from({ length: 50 }, (_, i) =>
        testEnv.DB.prepare('INSERT OR IGNORE INTO dining_tables VALUES (?, ?, ?, 1, 9)').bind(
          `t${i}`,
          `T${i}`,
          `load-code-${i}`,
        ),
      ),
    );
    const cookies = await Promise.all(
      Array.from({ length: 50 }, (_, i) => guestCookie(`load-code-${i}`)),
    );
    const results = await Promise.all(
      cookies.map((cookie) =>
        call('/guest/orders', { cookie, key: crypto.randomUUID(), json: cart }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(new Set(results.map((r) => r.body.order?.orderNo)).size).toBe(50);
  });

  it('BR-13: 15 đơn gửi song song cũng chỉ 3 đơn chờ', async () => {
    const cookie = await guestCookie();
    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        call('/guest/orders', { cookie, key: crypto.randomUUID(), json: cart }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.body.error?.code === 'HC-ORD-306')).toHaveLength(12);
    expect(await count('SELECT count(*) AS n FROM order_items')).toBe(3);
  });

  it('đơn bị chặn không tiêu số đơn, không mở phiên bàn (#17)', async () => {
    const cookie = await guestCookie();
    const send = () => call('/guest/orders', { cookie, key: crypto.randomUUID(), json: cart });
    for (let i = 0; i < 3; i += 1) await send();
    await testEnv.DB.prepare('UPDATE table_sessions SET closed_at = ?').bind(Date.now()).run();
    expect((await send()).body.error?.code).toBe('HC-ORD-306'); // 3 đơn cũ vẫn chờ
    const orders = await count('SELECT count(*) AS n FROM orders');
    expect(await count('SELECT last_no AS n FROM counters')).toBe(orders);
    expect(await count('SELECT count(*) AS n FROM table_sessions WHERE closed_at IS NULL')).toBe(0);
  });

  it('chặn đơn chờ thứ 4, nguồn lạ và quầy chưa đăng nhập', async () => {
    const cookie = await guestCookie();
    for (let i = 0; i < 3; i += 1) {
      await call('/guest/orders', { cookie, key: crypto.randomUUID(), json: cart });
    }
    const fourth = await call('/guest/orders', { cookie, key: crypto.randomUUID(), json: cart });
    expect(fourth.body.error?.code).toBe('HC-ORD-306');
    const foreign = await call('/guest/enter', {
      json: { code: 'x' },
      origin: 'https://evil.test',
    });
    expect(foreign.body.error?.code).toBe('HC-SYS-904');
    expect((await call('/counter/board')).body.error?.code).toBe('HC-AUTH-101');
    expect((await call('/counter/board', { cookie })).status).toBe(401);
  });
});

describe('danh sách đơn', () => {
  it('quầy xếp cũ trước, khách xếp mới trước, mỗi đơn đúng dòng món của nó', async () => {
    const cookie = await guestCookie();
    for (const [quantity, expectedTotal] of [
      [1, 42000],
      [2, 84000],
    ]) {
      await call('/guest/orders', {
        cookie,
        key: crypto.randomUUID(),
        json: { items: [{ ...cart.items[0], quantity }], expectedTotal },
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const quantities = async (path: string, session: string) => {
      const { body } = await call(path, { cookie: session });
      return (body as unknown as { orders: Order[] }).orders.map((o) =>
        o.items.map((i) => i.quantity),
      );
    };
    expect(await quantities('/counter/board', await counterCookie())).toEqual([[1], [2]]);
    expect(await quantities('/guest/orders', cookie)).toEqual([[2], [1]]);
  });
});

describe('quản lý thực đơn', () => {
  const patch = async (path: string, cookie: string, json: unknown) => {
    const worker = (exports as unknown as { default: Fetcher }).default;
    const response = await worker.fetch(`${ORIGIN}/api${path}`, {
      method: 'PATCH',
      headers: { Origin: ORIGIN, Cookie: cookie },
      body: JSON.stringify(json),
    });
    return response.status;
  };
  const adminCookie = async () => {
    await testEnv.DB.prepare(
      "INSERT OR IGNORE INTO staff (id, display_name, created_at) VALUES ('stf_owner', 'Chủ', 0)",
    ).run();
    await testEnv.DB.prepare('DELETE FROM devices').run();
    const device = await counterCookie();
    const id = await testEnv.DB.prepare('SELECT id FROM devices').first<string>('id');
    const session = await sign('test-session-secret', {
      kind: 'admin',
      deviceId: id ?? '',
      exp: Date.now() + 60_000,
    });
    return `${device}; hc_admin=${session}`;
  };

  it('TC-03: đổi giá và tên món không đổi đơn đã đặt', async () => {
    const guest = await guestCookie();
    await call('/guest/orders', { cookie: guest, key: crypto.randomUUID(), json: cart });
    const admin = await adminCookie();
    expect(await patch('/owner/items/itm_tradao', admin, { name: 'Đổi', basePrice: 99000 })).toBe(
      200,
    );
    const stored = (await call('/guest/orders', { cookie: guest })).body as unknown as {
      orders: Order[];
    };
    expect(stored.orders[0]?.items[0]).toMatchObject({ name: 'Trà đào cam sả', unitPrice: 42000 });
    expect(await count("SELECT count(*) AS n FROM audit_log WHERE entity = 'item'")).toBe(1);
  });

  it('cần quyền admin; dữ liệu sai bị từ chối và không ghi nhật ký', async () => {
    const device = await counterCookie();
    expect(await patch('/owner/items/itm_tradao', device, { basePrice: 1 })).toBe(403);
    const admin = await adminCookie();
    expect(await patch('/owner/items/itm_tradao', admin, { basePrice: -1 })).toBe(400);
    expect(await patch('/owner/items/itm_tradao', admin, { categoryId: 'khong-co' })).toBe(400);
    expect(await patch('/owner/items/khong-co', admin, { basePrice: 1 })).toBe(404);
    expect(await patch('/owner/option-groups/grp_top', admin, { minSelect: 3 })).toBe(400);
    expect(await count('SELECT count(*) AS n FROM audit_log')).toBe(0);
  });

  it('gắn nhóm tùy chọn, ẩn món và tạm hết tùy chọn', async () => {
    const admin = await adminCookie();
    expect(await patch('/owner/items/itm_den', admin, { groupIds: ['grp_size', 'grp_top'] })).toBe(
      200,
    );
    expect(await patch('/owner/items/itm_sua', admin, { active: false })).toBe(200);
    expect(await patch('/counter/options/opt_size_l/sold-out', admin, { soldOut: true })).toBe(200);
    const menu = (await call('/menu')).body as unknown as Menu;
    const items = menu.categories.flatMap((c) => c.items);
    expect(items.find((i) => i.id === 'itm_sua')).toBeUndefined();
    const black = items.find((i) => i.id === 'itm_den');
    expect(black?.optionGroups.map((g) => g.id)).toEqual(['grp_size', 'grp_top']);
    expect(black?.optionGroups[0]?.options.find((o) => o.id === 'opt_size_l')?.soldOut).toBe(true);
    await patch('/counter/options/opt_size_l/sold-out', admin, { soldOut: false });

    // #43: ẩn tùy chọn hoặc cả nhóm thì khách không còn thấy.
    const groups = async () =>
      ((await call('/menu')).body as unknown as Menu).categories
        .flatMap((c) => c.items)
        .find((i) => i.id === 'itm_den')?.optionGroups;
    expect(await patch('/owner/options/opt_size_l', admin, { active: false })).toBe(200);
    expect((await groups())?.[0]?.options.map((o) => o.id)).not.toContain('opt_size_l');
    const groupId = (await groups())?.[0]?.id ?? '';
    expect(await patch(`/owner/option-groups/${groupId}`, admin, { active: false })).toBe(200);
    expect((await groups())?.map((g) => g.id)).not.toContain(groupId);
    await patch('/owner/items/itm_sua', admin, { active: true });
  });
});

describe('bàn và mã QR', () => {
  const send = async (method: string, path: string, cookie: string, json?: unknown) => {
    const worker = (exports as unknown as { default: Fetcher }).default;
    const response = await worker.fetch(`${ORIGIN}/api${path}`, {
      method,
      headers: { Origin: ORIGIN, Cookie: cookie },
      ...(json === undefined ? {} : { body: JSON.stringify(json) }),
    });
    return { status: response.status, body: await response.json<Record<string, unknown>>() };
  };
  const admin = async () => {
    await testEnv.DB.prepare('DELETE FROM devices').run();
    const device = await counterCookie();
    const id = await testEnv.DB.prepare('SELECT id FROM devices').first<string>('id');
    const session = await sign('test-session-secret', {
      kind: 'admin',
      deviceId: id ?? '',
      exp: Date.now() + 60_000,
    });
    return `${device}; hc_admin=${session}`;
  };
  const codeOf = async (id: string) =>
    (await testEnv.DB.prepare('SELECT qr_code FROM dining_tables WHERE id = ?')
      .bind(id)
      .first<string>('qr_code')) ?? '';

  it('TC-04: đổi mã thì mã cũ và phiên khách đã mở không đặt được đơn', async () => {
    const cookie = await admin();
    const created = await send('POST', '/owner/tables', cookie, { name: 'Bàn sân' });
    expect(created.status).toBe(201);
    const id = created.body['id'] as string;
    const code = await codeOf(id);
    expect(code).toMatch(/^[2-9A-Z]{16}$/);

    const entered = await call('/guest/enter', { json: { code } });
    const guest = entered.cookie;
    expect(entered.status).toBe(200);

    expect((await send('POST', `/owner/tables/${id}/rotate-code`, cookie)).status).toBe(200);
    expect(await codeOf(id)).not.toBe(code);
    const order = await call('/guest/orders', {
      cookie: guest,
      key: crypto.randomUUID(),
      json: cart,
    });
    expect(order.body).toMatchObject({ error: { code: 'HC-TBL-201' } });
    // BR-04: mã bàn không nằm trong nhật ký
    const audit = await testEnv.DB.prepare('SELECT detail FROM audit_log').all();
    expect(JSON.stringify(audit.results)).not.toContain(await codeOf(id));
  });

  it('đổi mã bàn không tồn tại trả 404 và không ghi nhật ký', async () => {
    const cookie = await admin();
    expect((await send('POST', '/owner/tables/khong-co/rotate-code', cookie)).status).toBe(404);
    expect(await count("SELECT count(*) AS n FROM audit_log WHERE entity_id = 'khong-co'")).toBe(0);
  });

  it('cần quyền admin; ẩn bàn thì mã hết dùng được', async () => {
    expect((await send('GET', '/owner/tables', await counterCookie())).status).toBe(403);
    const cookie = await admin();
    const created = await send('POST', '/owner/tables', cookie, { name: 'Bàn ẩn' });
    const id = created.body['id'] as string;
    await send('PATCH', `/owner/tables/${id}`, cookie, { active: false });
    expect((await call('/guest/enter', { json: { code: await codeOf(id) } })).status).not.toBe(200);
  });
});
