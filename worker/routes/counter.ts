import { Hono } from 'hono';
import type { Board } from '../../shared/api';
import { transitionSchema } from '../../shared/schemas';
import { requireDevice } from '../auth/access';
import { transitionOrder } from '../domain/transition';
import { body, type App } from '../http';
import { notify } from '../notify';
import { getSetting } from '../repo/menu';
import { selectOrders } from '../repo/orders';

export const counter = new Hono<App>();

counter.use(async (c, next) => {
  const device = await requireDevice(c);
  c.set('deviceId', device.id);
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
    id: `device:${c.get('deviceId')}`,
  });
  c.executionCtx.waitUntil(notify(c.env, 'order.changed', order.id, guestId));
  return c.json({ order });
});
