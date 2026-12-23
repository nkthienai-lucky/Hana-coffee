import { lowStock } from '../repo/inventory';
import { counterShifts } from './reports';
import { finishCall, openCalls } from '../repo/calls';
import { Hono } from 'hono';
import type { Board } from '../../shared/api';
import { AppError } from '../../shared/errors';
import { acceptingSchema, soldOutSchema, transitionSchema } from '../../shared/schemas';
import { requireDevice, requireAdmin } from '../auth/access';
import { transitionOrder } from '../domain/transition';
import { body, type App } from '../http';
import { notify, notifyAll } from '../notify';
import { checkout } from './checkout';
import { getSetting } from '../repo/menu';
import { setAccepting, update } from '../repo/menuAdmin';
import { selectOrders } from '../repo/orders';

export const counter = new Hono<App>();

counter.use(async (c, next) => {
  const device = await requireDevice(c);
  c.set('deviceId', device.id);
  await next();
});

counter.route('/', checkout);
counter.route('/', counterShifts);

counter.get('/board', async (c) => {
  const orders = await selectOrders(
    c.env.DB,
    "o.status IN ('PENDING','CONFIRMED','PREPARING','READY') ORDER BY o.created_at",
  );
  const board: Board = {
    acceptingOrders: await getSetting(c.env.DB, 'accepting_orders', false),
    calls: await openCalls(c.env.DB),
    orders,
    lowStock: await lowStock(c.env.DB),
  };
  return c.json(board);
});

counter.post('/calls/:id/done', async (c) => {
  await finishCall(c.env.DB, c.req.param('id'), Date.now());
  c.executionCtx.waitUntil(notify(c.env, 'call.changed', '', null));
  return c.json({ ok: true });
});

counter.post('/orders/:id/transition', async (c) => {
  const change = await body(c, transitionSchema);
  // BR-09: từ PREPARING trở đi chỉ admin được hủy.
  const needsAdmin = change.to === 'CANCELLED' && ['PREPARING', 'READY'].includes(change.from);
  if (needsAdmin) await requireAdmin(c);
  const { order, guestId } = await transitionOrder(c.env.DB, c.req.param('id'), change, {
    role: needsAdmin ? 'admin' : 'counter',
    id: `device:${c.get('deviceId')}`,
  });
  c.executionCtx.waitUntil(notify(c.env, 'order.changed', order.id, guestId));
  return c.json({ order });
});

for (const resource of ['items', 'options'] as const) {
  counter.patch(`/${resource}/:id/sold-out`, async (c) => {
    const { soldOut } = await body(c, soldOutSchema);
    const found = await update(
      c.env.DB,
      resource,
      c.req.param('id'),
      { soldOut },
      `device:${c.get('deviceId')}`,
      Date.now(),
    );
    if (!found) throw new AppError('HC-SYS-905');
    c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
    return c.json({ ok: true });
  });
}

counter.patch('/accepting-orders', async (c) => {
  const { accepting } = await body(c, acceptingSchema);
  await setAccepting(c.env.DB, accepting, `device:${c.get('deviceId')}`, Date.now());
  c.executionCtx.waitUntil(notifyAll(c.env, 'shop.changed'));
  return c.json({ ok: true });
});
