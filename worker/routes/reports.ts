import { Hono } from 'hono';
import { AppError } from '../../shared/errors';
import { closeShiftSchema, openShiftSchema } from '../../shared/schemas';
import { businessDate } from '../../shared/businessDate';
import { requireAdmin, requireOwner } from '../auth/access';
import { randomCode, sameText, sha256 } from '../auth/crypto';
import { body, type App } from '../http';
import { getSetting } from '../repo/menu';
import { dailyCsv, dailyReport } from '../repo/reports';
import * as shifts from '../repo/shifts';
import * as zalo from '../repo/zalo';
import { zaloCall } from '../zalo';

const LINK_TTL = 10 * 60_000;

/** Ca của máy quầy; gắn dưới `/counter`. Máy quầy không thấy số tiền phải có (BR-29). */
export const counterShifts = new Hono<App>();

counterShifts.get('/shifts/current', async (c) =>
  c.json({ shift: await shifts.currentShift(c.env.DB) }),
);

counterShifts.post('/shifts/open', async (c) => {
  const { openingCash } = await body(c, openShiftSchema);
  const actor = `device:${c.get('deviceId')}`;
  const now = Date.now();
  const id = await shifts.openShift(c.env.DB, openingCash, actor, now);
  if (!id) throw new AppError('HC-SHF-701');
  return c.json({ shift: { id, openedAt: now, closedAt: null } }, 201);
});

counterShifts.post('/shifts/close', async (c) => {
  const { countedCash } = await body(c, closeShiftSchema);
  const actor = `device:${c.get('deviceId')}`;
  const shift = await shifts.closeShift(c.env.DB, countedCash, actor, Date.now());
  if (!shift) throw new AppError('HC-SHF-702');
  return c.json({ shift });
});

export const ownerReports = new Hono<App>();

ownerReports.get('/reports/daily', async (c) => {
  await requireAdmin(c);
  const cutoff = await getSetting(c.env.DB, 'day_cutoff', '04:00');
  const date = c.req.query('date') ?? businessDate(Date.now(), cutoff);
  // Ngày không tồn tại (31/02) bị từ chối thay vì trôi sang tháng sau.
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) {
    throw new AppError('HC-SYS-903');
  }
  if (c.req.query('format') !== 'csv') return c.json(await dailyReport(c.env.DB, date));
  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="hana-${date}.csv"`);
  return c.body(await dailyCsv(c.env.DB, date));
});

ownerReports.get('/shifts', async (c) => {
  await requireAdmin(c);
  return c.json({ shifts: await shifts.listShifts(c.env.DB, Date.now()) });
});

// Liên kết Zalo chỉ dành cho phiên Google của admin (ADR-006).
ownerReports.post('/zalo/link-code', async (c) => {
  await requireOwner(c);
  if (!c.env.ZALO_WEBHOOK_SECRET) throw new AppError('HC-SYS-906');
  const registered = await zaloCall(c.env, 'setWebhook', {
    url: `${new URL(c.req.url).origin}/api/webhooks/zalo`,
    secret_token: c.env.ZALO_WEBHOOK_SECRET,
  });
  if (!registered) throw new AppError('HC-SYS-906');
  const code = randomCode();
  const expiresAt = Date.now() + LINK_TTL;
  await zalo.saveLinkCode(c.env.DB, await sha256(code), expiresAt);
  return c.json({ code, expiresAt }, 201);
});

ownerReports.get('/zalo/links', async (c) => {
  await requireOwner(c);
  return c.json({ links: await zalo.chatIds(c.env.DB) });
});

ownerReports.delete('/zalo/links/:chatId', async (c) => {
  await requireOwner(c);
  if (!(await zalo.unlinkChat(c.env.DB, c.req.param('chatId'), Date.now()))) {
    throw new AppError('HC-SYS-905');
  }
  return c.json({ ok: true });
});

export const webhooks = new Hono<App>();

webhooks.post('/zalo', async (c) => {
  const secret = c.env.ZALO_WEBHOOK_SECRET;
  const given = c.req.header('X-Bot-Api-Secret-Token') ?? '';
  if (!secret || !sameText(given, secret)) throw new AppError('HC-SYS-904');
  const update = await c.req
    .json<{ message?: { text?: string; chat?: { id?: string } } }>()
    .catch(() => null);
  const code = update?.message?.text?.trim().toUpperCase();
  const chatId = update?.message?.chat?.id;
  if (code && chatId && /^[2-9A-Z]{8}$/.test(code)) {
    if (await zalo.linkChat(c.env.DB, await sha256(code), chatId, Date.now())) {
      c.executionCtx.waitUntil(
        zaloCall(c.env, 'sendMessage', {
          chat_id: chatId,
          text: 'Đã liên kết. Hana Coffee sẽ gửi báo cáo sau giờ chốt ngày.',
        }),
      );
    }
  }
  return c.json({ ok: true });
});
