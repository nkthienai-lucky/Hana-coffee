import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://hana.test';
const testEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };

async function call(path: string, init: { method?: string; cookie?: string; json?: unknown } = {}) {
  const headers = new Headers({ Origin: ORIGIN });
  if (init.cookie) headers.set('Cookie', init.cookie);
  const worker = (exports as unknown as { default: Fetcher }).default;
  const response = await worker.fetch(`${ORIGIN}/api${path}`, {
    method: init.method ?? (init.json === undefined ? 'GET' : 'POST'),
    headers,
    redirect: 'manual',
    ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
  });
  const cookies = new Map(
    response.headers.getSetCookie().map((line) => {
      const [pair = ''] = line.split(';');
      return [pair.slice(0, pair.indexOf('=')), pair] as const;
    }),
  );
  const isJson = response.headers.get('Content-Type')?.includes('json') ?? false;
  return {
    status: response.status,
    location: response.headers.get('Location') ?? '',
    cookies,
    body: isJson
      ? await response.json<{
          error?: { code: string };
          code?: string;
          devices?: { id: string }[];
        }>()
      : {},
  };
}

const idToken = (claims: Record<string, unknown>) =>
  `x.${btoa(JSON.stringify(claims)).replaceAll('=', '')}.y`;

/** Đi hết vòng Google với phản hồi giả của máy chủ token. */
async function googleLogin(claims: Record<string, unknown> = {}) {
  const start = await call('/auth/google/start');
  const state = new URL(start.location).searchParams.get('state') ?? '';
  const token = idToken({
    iss: 'https://accounts.google.com',
    aud: 'test-client',
    exp: Math.floor(Date.now() / 1000) + 600,
    sub: 'sub-1',
    email: 'chu@example.com',
    email_verified: true,
    ...claims,
  });
  // Phản hồi phải được tạo trong request đang chạy của Worker.
  vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() =>
    Promise.resolve(Response.json({ id_token: token })),
  );
  return call(`/auth/google/callback?code=abc&state=${state}`, {
    cookie: start.cookies.get('hc_oauth') ?? '',
  });
}

const ownerCookie = async () => (await googleLogin()).cookies.get('hc_owner') ?? '';

async function activationCode(owner: string) {
  const res = await call('/owner/devices/activation-codes', { method: 'POST', cookie: owner });
  return res.body.code ?? '';
}

async function activatedDevice(owner: string) {
  const code = await activationCode(owner);
  const res = await call('/device/activate', { json: { code, label: 'Quầy' } });
  return res.cookies.get('hc_device') ?? '';
}

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  for (const table of ['audit_log', 'device_activation_codes', 'devices', 'staff']) {
    await testEnv.DB.prepare(`DELETE FROM ${table}`).run();
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('đăng nhập admin', () => {
  it('TC-31: tài khoản ngoài danh sách không được cấp hc_owner', async () => {
    for (const claims of [
      { email: 'la@example.com' },
      { email_verified: false },
      { aud: 'other' },
      { exp: 1 },
    ]) {
      const res = await googleLogin(claims);
      expect(res.location).toBe('/chu?loi=HC-AUTH-104');
      expect(res.cookies.has('hc_owner')).toBe(false);
    }
  });

  it('chưa đặt mã admin thì báo đúng lỗi, không báo bị khóa', async () => {
    const device = await activatedDevice(await ownerCookie());
    const res = await call('/admin/elevate', { cookie: device, json: { code: '123456' } });
    expect(res.body.error?.code).toBe('HC-AUTH-108');
  });

  it('state sai không đổi mã lấy token', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const res = await call('/auth/google/callback?code=abc&state=sai');
    expect(res.location).toBe('/chu?loi=HC-AUTH-101');
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('máy quầy', () => {
  it('TC-39: mã kích hoạt dùng một lần; máy quầy không nhận quyền từ phiên Google', async () => {
    const owner = await ownerCookie();
    const code = await activationCode(owner);
    const json = { code: code.toLowerCase(), label: 'Quầy' };
    const results = await Promise.all([
      call('/device/activate', { json }),
      call('/device/activate', { json }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 410]);
    const device = results.find((r) => r.status === 201)?.cookies.get('hc_device') ?? '';
    expect((await call('/counter/board', { cookie: device })).status).toBe(200);

    const both = `${device}; ${owner}`;
    expect((await call('/owner/devices', { cookie: both })).body.error?.code).toBe('HC-AUTH-104');
    const create = await call('/owner/devices/activation-codes', { method: 'POST', cookie: both });
    expect(create.body.error?.code).toBe('HC-AUTH-104');
  });

  it('TC-21: thu hồi máy có hiệu lực ngay', async () => {
    const owner = await ownerCookie();
    const device = await activatedDevice(owner);
    const list = await call('/owner/devices', { cookie: owner });
    const id = list.body.devices?.[0]?.id ?? '';
    expect(
      (await call(`/owner/devices/${id}/revoke`, { method: 'POST', cookie: owner })).status,
    ).toBe(200);
    expect((await call('/counter/board', { cookie: device })).body.error?.code).toBe('HC-AUTH-105');
  });

  it('TC-21: thu hồi thì kết nối đang mở nhận tín hiệu rồi bị đóng 4401', async () => {
    const owner = await ownerCookie();
    const device = await activatedDevice(owner);
    const worker = (exports as unknown as { default: Fetcher }).default;
    const { webSocket } = await worker.fetch(`${ORIGIN}/api/ws?role=counter`, {
      headers: { Origin: ORIGIN, Upgrade: 'websocket', Cookie: device },
    });
    if (!webSocket) throw new Error('không mở được WebSocket');
    const events: string[] = [];
    const closed = new Promise<number>((resolve) => {
      webSocket.addEventListener('message', () => events.push('message'));
      webSocket.addEventListener('close', (event) => {
        resolve(event.code);
      });
    });
    webSocket.accept();
    const id = (await call('/owner/devices', { cookie: owner })).body.devices?.[0]?.id ?? '';
    await call(`/owner/devices/${id}/revoke`, { method: 'POST', cookie: owner });
    expect(await closed).toBe(4401);
    expect(events).toEqual(['message']); // máy tải lại ngay, không đợi đóng xong kết nối
  });

  it('TC-20, TC-21: sai mã 5 lần thì khóa, kể cả gửi song song; quyền gắn với máy', async () => {
    const owner = await ownerCookie();
    await call('/owner/admin-code', { method: 'PUT', cookie: owner, json: { code: '123456' } });
    const device = await activatedDevice(owner);
    const other = await activatedDevice(owner);
    const elevate = (code: string, cookie = device) =>
      call('/admin/elevate', { cookie, json: { code } });

    expect((await elevate('123456', '')).body.error?.code).toBe('HC-AUTH-101');
    expect((await call('/owner/devices', { cookie: device })).body.error?.code).toBe('HC-AUTH-104');
    const admin = (await elevate('123456')).cookies.get('hc_admin') ?? '';
    expect((await call('/owner/devices', { cookie: `${device}; ${admin}` })).status).toBe(200);
    expect((await call('/owner/devices', { cookie: `${other}; ${admin}` })).status).toBe(403);

    vi.useFakeTimers({ now: Date.now() + 5 * 60_000 + 1000, toFake: ['Date'] });
    expect((await call('/owner/devices', { cookie: `${device}; ${admin}` })).status).toBe(403);
    vi.useRealTimers();

    const wrong = await Promise.all(Array.from({ length: 12 }, () => elevate('000000')));
    expect(wrong.filter((r) => r.body.error?.code === 'HC-AUTH-102')).toHaveLength(4);
    expect(wrong.filter((r) => r.body.error?.code === 'HC-AUTH-103')).toHaveLength(8);
    expect((await elevate('123456')).body.error?.code).toBe('HC-AUTH-103');
  });
});

describe('sao lưu', () => {
  it('TC-44: chỉ phiên Google của chủ quán tải được, không có bảng bí mật', async () => {
    const owner = await ownerCookie();
    const device = await activatedDevice(owner);
    await call('/owner/admin-code', { method: 'PUT', cookie: owner, json: { code: '123456' } });
    expect((await call('/owner/export/orders', { cookie: device })).status).toBe(403);
    for (const table of ['staff', 'devices', 'zalo_link_codes', 'sqlite_master']) {
      expect((await call(`/owner/export/${table}`, { cookie: owner })).status).toBe(404);
    }
    const insert = testEnv.DB.prepare(
      'INSERT INTO audit_log (actor, action, entity, created_at) VALUES (?, ?, ?, ?)',
    );
    await testEnv.DB.batch(Array.from({ length: 501 }, () => insert.bind('a', 'X', 'x', 0)));
    const page = async (table: string, after: number) =>
      (await call(`/owner/export/${table}?after=${String(after)}`, { cookie: owner }))
        .body as unknown as { rows: unknown[]; next: number | null };
    const first = await page('audit_log', 0);
    const second = await page('audit_log', first.next ?? 0);
    expect(first.rows).toHaveLength(500);
    await testEnv.DB.prepare(
      "INSERT OR IGNORE INTO dining_tables (id, name, qr_code) VALUES ('t1', 'B1', 'bi-mat')",
    ).run();
    expect(JSON.stringify((await page('dining_tables', 0)).rows)).not.toContain('bi-mat');
    expect(second.next).toBeNull();
    expect(first.rows.length + second.rows.length).toBeGreaterThanOrEqual(501);
    // Bảng WITHOUT ROWID đi đường đọc khác.
    await testEnv.DB.batch(
      [
        "INSERT OR IGNORE INTO categories (id, name) VALUES ('c1', 'Trà')",
        "INSERT OR IGNORE INTO items (id, category_id, name, base_price) VALUES ('i1', 'c1', 'A', 1)",
        "INSERT OR IGNORE INTO option_groups (id, name) VALUES ('g1', 'Size')",
        "INSERT OR IGNORE INTO item_option_groups (item_id, group_id) VALUES ('i1', 'g1')",
      ].map((sql) => testEnv.DB.prepare(sql)),
    );
    expect((await page('item_option_groups', 0)).rows).toHaveLength(1);
  });
});
