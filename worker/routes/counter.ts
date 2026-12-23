import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Board } from '../../shared/api';
import { AppError } from '../../shared/errors';
import { transitionSchema } from '../../shared/schemas';
import { transitionOrder } from '../domain/transition';
import { body, type App } from '../http';
import { notify } from '../notify';
import { getSetting } from '../repo/menu';
import { selectOrders } from '../repo/orders';
import { verify } from '../session';

export const counter = new Hono<App>();

counter.use(async (c, next) => {
  const device = await verify(c.env.SESSION_SECRET, getCookie(c, 'hc_device'), 'device');
  if (!device) throw new AppError('HC-AUTH-101');
  await next();
});

counter.get('/board', async (c) => {
  const orders = await selectOrders(
    c.env.DB,
    "o.status IN ('PENDING','CONFIRMED','PREPARING','READY') ORDER BY o.created_at",
  );
  const board: Board = {
    acceptingOrders: await getSetting(c.env.DB, 'accepting_orders', false),
    calls: [], // FR-13 thuộc M1
    orders,
  };
  return c.json(board);
});

counter.post('/orders/:id/transition', async (c) => {
  const change = await body(c, transitionSchema);
  const { order, guestId } = await transitionOrder(c.env.DB, c.req.param('id'), change, {
    role: 'counter',
    id: 'system', // M0 chưa có máy quầy thật (SPEC-P0-M0 §2)
  });
  c.executionCtx.waitUntil(notify(c.env, 'order.changed', order.id, guestId));
  return c.json({ order });
});
