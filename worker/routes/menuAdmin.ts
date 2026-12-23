import { Hono, type Context } from 'hono';
import { getCookie } from 'hono/cookie';
import type { z } from 'zod';
import { AppError } from '../../shared/errors';
import { categorySchema, itemSchema, optionGroupSchema, optionSchema } from '../../shared/schemas';
import { DEVICE_COOKIE, requireAdmin } from '../auth/access';
import { body, type App } from '../http';
import { notifyAll } from '../notify';
import * as repo from '../repo/menuAdmin';

const SCHEMAS = {
  categories: categorySchema,
  items: itemSchema,
  'option-groups': optionGroupSchema,
  options: optionSchema,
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

const actor = (c: Context<App>) => (getCookie(c, DEVICE_COOKIE) ? 'admin@device' : 'admin');

export const menuAdmin = new Hono<App>();

menuAdmin.get('/menu', async (c) => {
  await requireAdmin(c);
  return c.json(await repo.adminMenu(c.env.DB));
});

for (const [resource, schema] of Object.entries(SCHEMAS) as [repo.Resource, z.ZodObject][]) {
  menuAdmin.post(`/${resource}`, async (c) => {
    await requireAdmin(c);
    const fields = toFields(await body(c, schema));
    const id = await write(() => repo.create(c.env.DB, resource, fields, actor(c), Date.now()));
    c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
    return c.json({ id }, 201);
  });

  menuAdmin.patch(`/${resource}/:id`, async (c) => {
    await requireAdmin(c);
    const fields = toFields(await body(c, schema.partial()));
    const id = c.req.param('id');
    const found = await write(() =>
      repo.update(c.env.DB, resource, id, fields, actor(c), Date.now()),
    );
    if (!found) throw new AppError('HC-SYS-905');
    c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
    return c.json({ ok: true });
  });
}
