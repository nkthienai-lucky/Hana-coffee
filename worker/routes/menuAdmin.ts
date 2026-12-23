import { allPromotions } from '../repo/promotions';
import { Hono } from 'hono';
import type { z } from 'zod';
import { AppError } from '../../shared/errors';
import {
  categorySchema,
  itemSchema,
  optionGroupSchema,
  optionSchema,
  tableSchema,
  shopSchema,
  promotionSchema,
} from '../../shared/schemas';
import { requireAdmin } from '../auth/access';
import { randomCode } from '../auth/crypto';
import { body, type App } from '../http';
import { notifyAll } from '../notify';
import * as repo from '../repo/menuAdmin';

const SCHEMAS = {
  categories: categorySchema,
  items: itemSchema,
  'option-groups': optionGroupSchema,
  options: optionSchema,
  promotions: promotionSchema,
} as const;

/** Sai khóa ngoại hoặc ràng buộc (ví dụ nhóm không tồn tại, max < min) là lỗi của yêu cầu. */
async function write<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof Error && error.message.includes('constraint')) {
      throw new AppError('HC-SYS-903');
    }
    throw error;
  }
}

/** Zod đã kiểm kiểu từng trường theo schema ở trên. */
const toFields = (value: unknown) => value as repo.Fields;

export const menuAdmin = new Hono<App>();

// BR-04: 16 ký tự từ bảng 31 chữ, khoảng 79 bit, không chứa số bàn.
const tableCode = () => randomCode(16);

menuAdmin.put('/shop', async (c) => {
  const actor = await requireAdmin(c);
  await repo.saveShop(c.env.DB, await body(c, shopSchema), actor, Date.now());
  c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
  return c.json({ ok: true });
});

menuAdmin.get('/tables', async (c) => {
  await requireAdmin(c);
  return c.json({ tables: await repo.listTables(c.env.DB) });
});

menuAdmin.post('/tables', async (c) => {
  const actor = await requireAdmin(c);
  const fields = toFields(await body(c, tableSchema));
  const id = await repo.createTable(c.env.DB, fields, tableCode(), actor, Date.now());
  return c.json({ id }, 201);
});

menuAdmin.patch('/tables/:id', async (c) => {
  const actor = await requireAdmin(c);
  const fields = toFields(await body(c, tableSchema.partial()));
  const found = await repo.update(c.env.DB, 'tables', c.req.param('id'), fields, actor, Date.now());
  if (!found) throw new AppError('HC-SYS-905');
  return c.json({ ok: true });
});

menuAdmin.post('/tables/:id/rotate-code', async (c) => {
  const actor = await requireAdmin(c);
  const found = await repo.rotateTableCode(
    c.env.DB,
    c.req.param('id'),
    tableCode(),
    actor,
    Date.now(),
  );
  if (!found) throw new AppError('HC-SYS-905');
  return c.json({ ok: true });
});

menuAdmin.get('/promotions', async (c) => {
  await requireAdmin(c);
  return c.json({ promotions: await allPromotions(c.env.DB) });
});

menuAdmin.get('/menu', async (c) => {
  await requireAdmin(c);
  return c.json(await repo.adminMenu(c.env.DB));
});

for (const [resource, schema] of Object.entries(SCHEMAS) as [keyof typeof SCHEMAS, z.ZodObject][]) {
  menuAdmin.post(`/${resource}`, async (c) => {
    const actor = await requireAdmin(c);
    const fields = toFields(await body(c, schema));
    const id = await write(() => repo.create(c.env.DB, resource, fields, actor, Date.now()));
    c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
    return c.json({ id }, 201);
  });

  menuAdmin.patch(`/${resource}/:id`, async (c) => {
    const actor = await requireAdmin(c);
    const fields = toFields(await body(c, schema.partial()));
    const id = c.req.param('id');
    const found = await write(() => repo.update(c.env.DB, resource, id, fields, actor, Date.now()));
    if (!found) throw new AppError('HC-SYS-905');
    c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
    return c.json({ ok: true });
  });
}
