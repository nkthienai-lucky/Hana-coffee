import { transitionOrder } from '../domain/transition';
import { createCall } from '../repo/calls';
import { quoteCart } from '../domain/quote';
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { AppError } from '../../shared/errors';
import { createOrderSchema, enterSchema, callSchema, quoteSchema } from '../../shared/schemas';
import { createGuestOrder } from '../domain/createOrder';
import { body, cookieOptions, type App } from '../http';
import { notify } from '../notify';
import { selectOrders } from '../repo/orders';
import { sign, verify } from '../session';

const SIX_HOURS = 6 * 60 * 60;

export const guest = new Hono<App>();

guest.post('/enter', async (c) => {
  const { code } = await body(c, enterSchema);
  const table = await c.env.DB.prepare(
    'SELECT id, name FROM dining_tables WHERE qr_code = ? AND active = 1',
  )
    .bind(code)
    .first<{ id: string; name: string }>();
  if (!table) throw new AppError('HC-TBL-201');
  // Giữ mã khách khi quét lại để vẫn thấy đơn cũ.
  const previous = await verify(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'), 'guest');
  const token = await sign(c.env.SESSION_SECRET, {
    kind: 'guest',
    guestId: previous?.guestId ?? `gst_${crypto.randomUUID()}`,
    tableCode: code,
    exp: Date.now() + SIX_HOURS * 1000,
  });
  setCookie(c, 'hc_guest', token, cookieOptions(c, SIX_HOURS));
  return c.json({ table });
});

async function session(secret: string, token: string | undefined) {
  const current = await verify(secret, token, 'guest');
  if (!current) throw new AppError('HC-AUTH-107');
  return current;
}

/** Khách chỉ hủy được đơn của mình khi còn chờ và chưa trả tiền (BR-09, BR-25). */
guest.post('/orders/:id/cancel', async (c) => {
  const { guestId } = await session(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'));
  const id = c.req.param('id');
  const own = await c.env.DB.prepare(
    'SELECT payment_status AS paid FROM orders WHERE id = ? AND guest_id = ?',
  )
    .bind(id, guestId)
    .first<{ paid: string }>();
  if (!own) throw new AppError('HC-ORD-307');
  if (own.paid !== 'UNPAID') throw new AppError('HC-ORD-305');
  const { order } = await transitionOrder(
    c.env.DB,
    id,
    { from: 'PENDING', to: 'CANCELLED', reason: 'GUEST_CANCELLED' },
    { role: 'guest', id: 'guest' },
  );
  c.executionCtx.waitUntil(notify(c.env, 'order.changed', order.id, guestId));
  return c.json({ order });
});

guest.get('/orders', async (c) => {
  const { guestId } = await session(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'));
  const orders = await selectOrders(
    c.env.DB,
    'o.guest_id = ? AND o.created_at > ? ORDER BY o.created_at DESC LIMIT 20',
    guestId,
    Date.now() - 24 * 60 * 60 * 1000,
  );
  return c.json({ orders });
});

guest.post('/quote', async (c) => {
  await session(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'));
  return c.json(await quoteCart(c.env.DB, await body(c, quoteSchema, 'HC-ORD-302')));
});

/** Gọi nhân viên, xin tính tiền; mỗi bàn một yêu cầu đang chờ cho mỗi loại (BR-32). */
guest.post('/calls', async (c) => {
  const current = await session(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'));
  const { kind } = await body(c, callSchema);
  const created = await createCall(c.env.DB, current.tableCode, kind, Date.now());
  if (created === null) throw new AppError('HC-TBL-201');
  // Bấm lại không phát thêm tin, để không tốn lượt đọc của quầy.
  if (created) c.executionCtx.waitUntil(notify(c.env, 'call.changed', '', null));
  return c.json({ ok: true });
});

guest.post('/orders', async (c) => {
  const current = await session(c.env.SESSION_SECRET, getCookie(c, 'hc_guest'));
  const key = c.req.header('Idempotency-Key');
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) throw new AppError('HC-SYS-903');
  const input = await body(c, createOrderSchema, 'HC-ORD-302');
  const { order, created } = await createGuestOrder(c.env.DB, current, key, input);
  if (created) c.executionCtx.waitUntil(notify(c.env, 'order.created', order.id, current.guestId));
  return c.json({ order }, created ? 201 : 200);
});
