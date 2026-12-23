import { getBank, saveBank } from '../repo/checkout';
import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { AppError } from '../../shared/errors';
import { activateSchema, adminCodeSchema, settingsSchema } from '../../shared/schemas';
import { requireAdmin, requireDevice, requireOwner, setDeviceCookie } from '../auth/access';
import { hmacHex, randomCode, randomToken, sameText, sha256 } from '../auth/crypto';
import { body, cookieOptions, type App } from '../http';
import * as repo from '../repo/auth';
import { sign } from '../session';

const CODE_TTL = 5 * 60_000;
const ADMIN_TTL = 5 * 60;
const LOCK_TIME = 15 * 60_000;

const adminCodeHmac = (secret: string, code: string) => hmacHex(secret, `admin-code:${code}`);

export const owner = new Hono<App>();

owner.get('/settings', async (c) => {
  await requireAdmin(c);
  return c.json({ bank: await getBank(c.env.DB) });
});

owner.patch('/settings', async (c) => {
  const actor = await requireAdmin(c);
  const { bank } = await body(c, settingsSchema);
  await saveBank(c.env.DB, bank, actor, Date.now());
  return c.json({ ok: true });
});

owner.get('/me', async (c) => {
  await requireOwner(c);
  return c.json({ ok: true });
});

owner.post('/devices/activation-codes', async (c) => {
  await requireOwner(c);
  const code = randomCode();
  const now = Date.now();
  await repo.saveActivationCode(c.env.DB, await sha256(code), now + CODE_TTL, now);
  return c.json({ code, expiresAt: now + CODE_TTL }, 201);
});

owner.get('/devices', async (c) => {
  await requireAdmin(c);
  return c.json({ devices: await repo.listDevices(c.env.DB) });
});

owner.post('/devices/:id/revoke', async (c) => {
  await requireAdmin(c);
  const id = c.req.param('id');
  if (!(await repo.revokeDevice(c.env.DB, id, Date.now()))) throw new AppError('HC-SYS-905');
  // Đóng kết nối đang mở; lỗi ở đây không làm quyền của máy sống lại.
  c.executionCtx.waitUntil(c.env.SHOP_HUB.get(c.env.SHOP_HUB.idFromName('shop')).kick(id));
  return c.json({ ok: true });
});

owner.put('/admin-code', async (c) => {
  await requireOwner(c);
  const { code } = await body(c, adminCodeSchema);
  await repo.setAdminCode(c.env.DB, await adminCodeHmac(c.env.PIN_PEPPER, code), Date.now());
  return c.json({ ok: true });
});

export const device = new Hono<App>();

device.post('/activate', async (c) => {
  const { code, label } = await body(c, activateSchema);
  const token = randomToken();
  const activated = await repo.activateDevice(
    c.env.DB,
    {
      id: `dev_${crypto.randomUUID()}`,
      label,
      tokenHash: await sha256(token),
      codeHash: await sha256(code.trim().toUpperCase()),
    },
    Date.now(),
  );
  if (!activated) throw new AppError('HC-AUTH-106');
  setDeviceCookie(c, token);
  deleteCookie(c, 'hc_owner', { path: '/' }); // máy quầy không giữ phiên Google (BR-20)
  return c.json({ ok: true }, 201);
});

export const admin = new Hono<App>();

admin.post('/elevate', async (c) => {
  const current = await requireDevice(c);
  const { code } = await body(c, adminCodeSchema);
  const now = Date.now();
  const attempt = await repo.takeAttempt(c.env.DB, now);
  if (!attempt) {
    const set = await repo.hasAdminCode(c.env.DB);
    throw new AppError(set ? 'HC-AUTH-103' : 'HC-AUTH-108');
  }
  if (!sameText(await adminCodeHmac(c.env.PIN_PEPPER, code), attempt.hmac)) {
    if (attempt.attempt < 5) throw new AppError('HC-AUTH-102');
    await repo.lockAdmin(c.env.DB, now + LOCK_TIME);
    throw new AppError('HC-AUTH-103');
  }
  await repo.clearAttempts(c.env.DB);
  const session = await sign(c.env.SESSION_SECRET, {
    kind: 'admin',
    deviceId: current.id,
    exp: now + ADMIN_TTL * 1000,
  });
  setCookie(c, 'hc_admin', session, cookieOptions(c, ADMIN_TTL));
  return c.json({ ok: true, expiresAt: now + ADMIN_TTL * 1000 });
});

admin.post('/lock', async (c) => {
  await requireDevice(c);
  deleteCookie(c, 'hc_admin', { path: '/' });
  return c.json({ ok: true });
});
