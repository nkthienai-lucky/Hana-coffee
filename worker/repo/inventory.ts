import type { Inventory } from '../../shared/api';

export async function inventory(db: D1Database): Promise<Inventory> {
  const [ingredients, lines] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT id, name, unit, stock, low_threshold AS lowThreshold, active
       FROM ingredients ORDER BY name, id`,
    ),
    db.prepare(
      `SELECT owner_type AS ownerType, owner_id AS ownerId, ingredient_id AS ingredientId, quantity
       FROM recipe_lines`,
    ),
  ]);
  return {
    ingredients: (ingredients?.results ?? []).map((i) => ({ ...i, active: i['active'] === 1 })),
    recipes: lines?.results ?? [],
  } as Inventory;
}

const audit = (db: D1Database, actor: string, action: string, id: string, detail: unknown) =>
  db
    .prepare(
      `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
       SELECT ?, ?, 'ingredient', ?, ?, ? WHERE changes() > 0`,
    )
    .bind(actor, action, id, JSON.stringify(detail), Date.now());

export async function createIngredient(
  db: D1Database,
  fields: { name: string; unit: string; lowThreshold: number },
  actor: string,
) {
  const id = `ing_${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare('INSERT INTO ingredients (id, name, unit, low_threshold) VALUES (?, ?, ?, ?)')
      .bind(id, fields.name, fields.unit, fields.lowThreshold),
    audit(db, actor, 'CREATE', id, fields),
  ]);
  return id;
}

export async function updateIngredient(
  db: D1Database,
  id: string,
  fields: {
    name?: string | undefined;
    lowThreshold?: number | undefined;
    active?: boolean | undefined;
  },
  actor: string,
) {
  const [updated] = await db.batch([
    db
      .prepare(
        `UPDATE ingredients SET name = coalesce(?, name),
           low_threshold = coalesce(?, low_threshold), active = coalesce(?, active)
         WHERE id = ?`,
      )
      .bind(
        fields.name ?? null,
        fields.lowThreshold ?? null,
        fields.active === undefined ? null : Number(fields.active),
        id,
      ),
    audit(db, actor, 'UPDATE', id, fields),
  ]);
  return Boolean(updated?.meta.changes);
}

/** Nhập thêm, hoặc đặt lại theo số đếm được: chênh lệch tính trong chính câu ghi. */
export async function moveStock(
  db: D1Database,
  id: string,
  type: 'RECEIVE' | 'COUNT',
  quantity: number,
  actor: string,
) {
  const delta = type === 'RECEIVE' ? '?2' : '?2 - stock';
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO stock_moves (ingredient_id, delta, reason, actor, created_at)
         SELECT id, ${delta}, '${type}', ?3, ?4 FROM ingredients WHERE id = ?1`,
      )
      .bind(id, quantity, actor, Date.now()),
  ]);
  return Boolean(inserted?.meta.changes);
}

/** Thay toàn bộ định lượng của một món hoặc tùy chọn. */
export async function setRecipe(
  db: D1Database,
  ownerType: 'ITEM' | 'OPTION',
  ownerId: string,
  lines: { ingredientId: string; quantity: number }[],
  actor: string,
) {
  const table = ownerType === 'ITEM' ? 'items' : 'options';
  const owner = await db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(ownerId).first();
  if (!owner) return false;
  await db.batch([
    db
      .prepare('DELETE FROM recipe_lines WHERE owner_type = ? AND owner_id = ?')
      .bind(ownerType, ownerId),
    db
      .prepare(
        `INSERT INTO recipe_lines (owner_type, owner_id, ingredient_id, quantity)
         SELECT ?1, ?2, json_extract(value, '$.ingredientId'), json_extract(value, '$.quantity')
         FROM json_each(?3)`,
      )
      .bind(ownerType, ownerId, JSON.stringify(lines)),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
         VALUES (?, 'UPDATE', 'recipe', ?, ?, ?)`,
      )
      .bind(actor, ownerId, JSON.stringify(lines), Date.now()),
  ]);
  return true;
}

/** BR-33: trừ một lần khi đơn chuyển sang PREPARING; chạy trong cùng batch với câu đổi trạng thái. */
export const consumeForOrder = (db: D1Database, orderId: string, actor: string, now: number) =>
  db
    .prepare(
      `INSERT INTO stock_moves (ingredient_id, delta, reason, order_id, actor, created_at)
       SELECT r.ingredient_id, -sum(r.quantity * i.quantity), 'ORDER', ?1, ?2, ?3
       FROM order_items i JOIN recipe_lines r
         ON (r.owner_type = 'ITEM' AND r.owner_id = i.item_id)
         OR (r.owner_type = 'OPTION' AND r.owner_id IN
           (SELECT json_extract(value, '$.id') FROM json_each(i.options)))
       WHERE i.order_id = ?1
         AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'PREPARING')
         AND NOT EXISTS (SELECT 1 FROM stock_moves WHERE order_id = ?1)
       GROUP BY r.ingredient_id`,
    )
    .bind(orderId, actor, now);

export async function lowStock(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      'SELECT name FROM ingredients WHERE active = 1 AND stock <= low_threshold ORDER BY name',
    )
    .all<{ name: string }>();
  return results.map((r) => r.name);
}
