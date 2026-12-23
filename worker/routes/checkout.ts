import { quoteCart } from '../domain/quote';
import { Hono, type Context } from 'hono';
import { AppError } from '../../shared/errors';
import {
  confirmSchema,
  counterOrderSchema,
  moveSchema,
  paymentSchema,
  discountSchema,
  quoteSchema,
} from '../../shared/schemas';
import { requireAdmin } from '../auth/access';
import { createCounterOrder } from '../domain/counterOrder';
import { body, type App } from '../http';
import { notify, notifyAll } from '../notify';
import * as repo from '../repo/checkout';

/** Đơn quầy, bàn và thu tiền. Gắn dưới `/counter` nên đã qua kiểm máy quầy. */
export const checkout = new Hono<App>();

const actor = (c: Context<App>) => `device:${c.get('deviceId')}`;

/** Báo máy quầy và máy khách của từng đơn bị đổi. */
async function changed(c: Context<App>, orderIds: string[]): Promise<void> {
  const { results } = await c.env.DB.prepare(
    'SELECT id, guest_id FROM orders WHERE id IN (SELECT value FROM json_each(?))',
  )
    .bind(JSON.stringify(orderIds))
    .all<{ id: string; guest_id: string | null }>();
  c.executionCtx.waitUntil(
    Promise.all(results.map((o) => notify(c.env, 'payment.changed', o.id, o.guest_id))),
  );
}

checkout.post('/orders', async (c) => {
  const key = c.req.header('Idempotency-Key');
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) throw new AppError('HC-SYS-903');
  const input = await body(c, counterOrderSchema, 'HC-ORD-302');
  const { order, created } = await createCounterOrder(c.env.DB, actor(c), key, input);
  if (created) c.executionCtx.waitUntil(notify(c.env, 'order.created', order.id, null));
  return c.json({ order }, created ? 201 : 200);
});

checkout.get('/tables', async (c) => c.json(await repo.checkout(c.env.DB)));

checkout.post('/payments', async (c) => {
  const { orderIds, method } = await body(c, paymentSchema);
  if (method === 'BANK_MANUAL' && !(await repo.getBank(c.env.DB))) {
    throw new AppError('HC-PAY-402');
  }
  const id = await repo.createPayment(c.env.DB, orderIds, method, Date.now());
  if (!id) throw new AppError('HC-PAY-401');
  await changed(c, orderIds);
  return c.json({ payment: await repo.findPayment(c.env.DB, id) }, 201);
});

checkout.post('/payments/:id/confirm', async (c) => {
  const { note } = await body(c, confirmSchema);
  const id = c.req.param('id');
  const done = await repo.confirmPayment(c.env.DB, id, c.get('deviceId'), note ?? null, Date.now());
  if (!done) throw new AppError('HC-PAY-405');
  const payment = await repo.findPayment(c.env.DB, id);
  await changed(c, payment?.orderIds ?? []);
  return c.json({ payment });
});

checkout.post('/payments/:id/void', async (c) => {
  const id = c.req.param('id');
  if (!(await repo.voidPayment(c.env.DB, id, actor(c), Date.now()))) {
    throw new AppError('HC-PAY-405');
  }
  const payment = await repo.findPayment(c.env.DB, id);
  await changed(c, payment?.orderIds ?? []);
  return c.json({ payment });
});

checkout.post('/orders/:id/refunded', async (c) => {
  const who = await requireAdmin(c);
  const id = c.req.param('id');
  if (!(await repo.markRefunded(c.env.DB, id, who, Date.now()))) {
    throw new AppError('HC-ORD-305');
  }
  await changed(c, [id]);
  return c.json({ ok: true });
});

checkout.post('/sessions/:id/close', async (c) => {
  if (!(await repo.closeSession(c.env.DB, c.req.param('id'), actor(c), Date.now()))) {
    throw new AppError('HC-TBL-202');
  }
  c.executionCtx.waitUntil(notifyAll(c.env, 'shop.changed'));
  return c.json({ ok: true });
});

checkout.post('/sessions/:id/move', async (c) => {
  const { tableId, merge } = await body(c, moveSchema);
  const done = await repo.moveSession(
    c.env.DB,
    c.req.param('id'),
    tableId,
    merge ?? false,
    actor(c),
    Date.now(),
  );
  if (!done) throw new AppError('HC-TBL-203');
  c.executionCtx.waitUntil(notifyAll(c.env, 'shop.changed'));
  return c.json({ ok: true });
});

checkout.post('/quote', async (c) =>
  c.json(await quoteCart(c.env.DB, await body(c, quoteSchema, 'HC-ORD-302'))),
);

checkout.post('/orders/:id/discount', async (c) => {
  const who = await requireAdmin(c);
  const id = c.req.param('id');
  const { amount, reason } = await body(c, discountSchema);
  if (!(await repo.discountOrder(c.env.DB, id, amount, reason, who, Date.now()))) {
    throw new AppError('HC-ORD-309');
  }
  await changed(c, [id]);
  return c.json({ ok: true });
});

checkout.get('/print/:kind{orders|sessions}/:id', async (c) => {
  const slip = await repo.slip(c.env.DB, c.req.param('kind'), c.req.param('id'));
  if (!slip) throw new AppError('HC-SYS-905');
  return c.json(slip);
});
