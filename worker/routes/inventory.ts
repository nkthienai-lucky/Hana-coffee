import { Hono } from 'hono';
import { AppError } from '../../shared/errors';
import {
  ingredientPatchSchema,
  ingredientSchema,
  recipeSchema,
  stockMoveSchema,
} from '../../shared/schemas';
import { requireAdmin } from '../auth/access';
import { body, type App } from '../http';
import { notifyAll } from '../notify';
import * as repo from '../repo/inventory';

/** Kho nguyên liệu (FR-18), gắn dưới `/owner`, cần quyền admin. */
export const inventoryRoutes = new Hono<App>();

inventoryRoutes.get('/inventory', async (c) => {
  await requireAdmin(c);
  return c.json(await repo.inventory(c.env.DB));
});

inventoryRoutes.post('/ingredients', async (c) => {
  const actor = await requireAdmin(c);
  const fields = await body(c, ingredientSchema);
  return c.json({ id: await repo.createIngredient(c.env.DB, fields, actor) }, 201);
});

inventoryRoutes.patch('/ingredients/:id', async (c) => {
  const actor = await requireAdmin(c);
  const fields = await body(c, ingredientPatchSchema);
  if (!(await repo.updateIngredient(c.env.DB, c.req.param('id'), fields, actor))) {
    throw new AppError('HC-SYS-905');
  }
  c.executionCtx.waitUntil(notifyAll(c.env, 'shop.changed'));
  return c.json({ ok: true });
});

inventoryRoutes.post('/ingredients/:id/moves', async (c) => {
  const actor = await requireAdmin(c);
  const { type, quantity } = await body(c, stockMoveSchema);
  if (!(await repo.moveStock(c.env.DB, c.req.param('id'), type, quantity, actor))) {
    throw new AppError('HC-SYS-905');
  }
  c.executionCtx.waitUntil(notifyAll(c.env, 'shop.changed'));
  return c.json({ ok: true });
});

inventoryRoutes.put('/recipes/:type/:id', async (c) => {
  const actor = await requireAdmin(c);
  const { lines } = await body(c, recipeSchema);
  const type = c.req.param('type');
  if (type !== 'items' && type !== 'options') throw new AppError('HC-SYS-905');
  const found = await repo
    .setRecipe(c.env.DB, type === 'items' ? 'ITEM' : 'OPTION', c.req.param('id'), lines, actor)
    .catch((error: unknown) => {
      // Nguyên liệu không tồn tại hoặc bị lặp.
      if (error instanceof Error && error.message.includes('constraint')) {
        throw new AppError('HC-SYS-903');
      }
      throw error;
    });
  if (!found) throw new AppError('HC-SYS-905');
  return c.json({ ok: true });
});
