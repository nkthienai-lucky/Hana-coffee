/** SQL quản lý thực đơn. Tên bảng và cột chỉ lấy từ hằng trong file này; mọi giá trị đều bind. */
import type { AdminMenu, DiningTable } from '../../shared/api';

const RESOURCES = {
  categories: {
    table: 'categories',
    prefix: 'cat',
    entity: 'category',
    columns: { name: 'name', sortOrder: 'sort_order', active: 'active' },
  },
  items: {
    table: 'items',
    prefix: 'itm',
    entity: 'item',
    columns: {
      categoryId: 'category_id',
      name: 'name',
      description: 'description',
      imagePath: 'image_path',
      basePrice: 'base_price',
      sortOrder: 'sort_order',
      soldOut: 'sold_out',
      active: 'active',
    },
  },
  'option-groups': {
    table: 'option_groups',
    prefix: 'grp',
    entity: 'option_group',
    columns: { name: 'name', minSelect: 'min_select', maxSelect: 'max_select', active: 'active' },
  },
  options: {
    table: 'options',
    prefix: 'opt',
    entity: 'option',
    columns: {
      groupId: 'group_id',
      name: 'name',
      priceDelta: 'price_delta',
      isDefault: 'is_default',
      soldOut: 'sold_out',
      sortOrder: 'sort_order',
      active: 'active',
    },
  },
  promotions: {
    table: 'promotions',
    prefix: 'prm',
    entity: 'promotion',
    columns: {
      name: 'name',
      kind: 'kind',
      value: 'value',
      minTotal: 'min_total',
      code: 'code',
      startsAt: 'starts_at',
      endsAt: 'ends_at',
      daysMask: 'days_mask',
      fromMinute: 'from_minute',
      toMinute: 'to_minute',
      active: 'active',
    },
  },
  tables: {
    table: 'dining_tables',
    prefix: 'tbl',
    entity: 'table',
    columns: { name: 'name', sortOrder: 'sort_order', active: 'active' },
  },
} as const;

export type Resource = keyof typeof RESOURCES;
export type Fields = Record<string, string | number | boolean | string[] | null | undefined>;

function columnsOf(resource: Resource, fields: Fields) {
  const map: Record<string, string> = RESOURCES[resource].columns;
  return Object.entries(fields).flatMap(([field, value]) => {
    const column = map[field];
    if (!column || value === undefined || Array.isArray(value)) return [];
    return [{ column, value: typeof value === 'boolean' ? Number(value) : value }];
  });
}

/** Ghi nhật ký chỉ khi câu lệnh ngay trước có đổi dữ liệu (BR-19). */
function audit(
  db: D1Database,
  actor: string,
  action: string,
  entity: string,
  id: string,
  detail: unknown,
  now: number,
) {
  return db
    .prepare(
      `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
       SELECT ?, ?, ?, ?, ?, ? WHERE changes() > 0`,
    )
    .bind(actor, action, entity, id, JSON.stringify(detail), now);
}

const linkGroups = (db: D1Database, itemId: string, groupIds: string[]) =>
  db
    .prepare(
      `INSERT INTO item_option_groups (item_id, group_id, sort_order)
       SELECT ?1, value, key FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM items WHERE id = ?1)`,
    )
    .bind(itemId, JSON.stringify([...new Set(groupIds)]));

export async function create(
  db: D1Database,
  resource: Resource,
  fields: Fields,
  actor: string,
  now: number,
): Promise<string> {
  const { table, prefix, entity } = RESOURCES[resource];
  const id = `${prefix}_${crypto.randomUUID()}`;
  const set = columnsOf(resource, fields);
  const names = ['id', ...set.map((s) => s.column)];
  const statements = [
    db
      .prepare(
        `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      )
      .bind(id, ...set.map((s) => s.value)),
    audit(db, actor, 'CREATE', entity, id, fields, now),
  ];
  const groupIds = fields['groupIds'];
  if (Array.isArray(groupIds)) statements.push(linkGroups(db, id, groupIds));
  await db.batch(statements);
  return id;
}

/** Trả `false` khi không có đối tượng. */
export async function update(
  db: D1Database,
  resource: Resource,
  id: string,
  fields: Fields,
  actor: string,
  now: number,
): Promise<boolean> {
  const { table, entity } = RESOURCES[resource];
  const found = await db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(id).first();
  if (!found) return false;
  const set = columnsOf(resource, fields);
  const statements: D1PreparedStatement[] = [];
  if (set.length > 0) {
    statements.push(
      db
        .prepare(`UPDATE ${table} SET ${set.map((s) => `${s.column} = ?`).join(', ')} WHERE id = ?`)
        .bind(...set.map((s) => s.value), id),
      audit(db, actor, 'UPDATE', entity, id, fields, now),
    );
  }
  const groupIds = fields['groupIds'];
  if (Array.isArray(groupIds)) {
    statements.push(
      db.prepare('DELETE FROM item_option_groups WHERE item_id = ?').bind(id),
      linkGroups(db, id, groupIds),
    );
    if (set.length === 0) {
      statements.push(
        db
          .prepare(
            `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
             VALUES (?, 'UPDATE', ?, ?, ?, ?)`,
          )
          .bind(actor, entity, id, JSON.stringify(fields), now),
      );
    }
  }
  if (statements.length > 0) await db.batch(statements);
  return true;
}

export async function setAccepting(
  db: D1Database,
  accepting: boolean,
  actor: string,
  now: number,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('accepting_orders', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`,
      )
      .bind(JSON.stringify(accepting), now),
    audit(db, actor, 'UPDATE', 'setting', 'accepting_orders', { accepting }, now),
  ]);
}

export async function adminMenu(db: D1Database): Promise<AdminMenu> {
  const [categories, items, links, groups, options] = await db.batch<Record<string, unknown>>([
    db.prepare(
      'SELECT id, name, sort_order AS sortOrder, active FROM categories ORDER BY sort_order, id',
    ),
    db.prepare(
      `SELECT id, category_id AS categoryId, name, base_price AS basePrice,
         sort_order AS sortOrder, sold_out AS soldOut, active, image_path AS imagePath, description
       FROM items ORDER BY sort_order, id`,
    ),
    db.prepare('SELECT item_id, group_id FROM item_option_groups ORDER BY sort_order, group_id'),
    db.prepare(
      'SELECT id, name, min_select AS minSelect, max_select AS maxSelect, active FROM option_groups',
    ),
    db.prepare(
      `SELECT id, group_id AS groupId, name, price_delta AS priceDelta, sold_out AS soldOut, active
       FROM options ORDER BY sort_order, id`,
    ),
  ]);
  const flags = (row: Record<string, unknown>) => ({
    ...row,
    ...('active' in row ? { active: row['active'] === 1 } : {}),
    ...('soldOut' in row ? { soldOut: row['soldOut'] === 1 } : {}),
  });
  return {
    categories: (categories?.results ?? []).map(flags),
    items: (items?.results ?? []).map((item) => ({
      ...flags(item),
      groupIds: (links?.results ?? [])
        .filter((l) => l['item_id'] === item['id'])
        .map((l) => l['group_id']),
    })),
    optionGroups: (groups?.results ?? []).map(flags),
    options: (options?.results ?? []).map(flags),
  } as AdminMenu;
}

export async function listTables(db: D1Database): Promise<DiningTable[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name, qr_code AS qrCode, active, sort_order AS sortOrder
       FROM dining_tables ORDER BY sort_order, name`,
    )
    .all<Omit<DiningTable, 'active'> & { active: number }>();
  return results.map((t) => ({ ...t, active: t.active === 1 }));
}

/** Mã bàn không bao giờ vào nhật ký. */
export async function createTable(
  db: D1Database,
  fields: Fields,
  qrCode: string,
  actor: string,
  now: number,
): Promise<string> {
  const id = `tbl_${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO dining_tables (id, name, qr_code, active, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(id, fields['name'], qrCode, Number(fields['active'] ?? true), fields['sortOrder'] ?? 0),
    audit(db, actor, 'CREATE', 'table', id, fields, now),
  ]);
  return id;
}

/** BR-04: mã cũ hết hiệu lực ngay khi mã mới được ghi. */
export async function rotateTableCode(
  db: D1Database,
  id: string,
  qrCode: string,
  actor: string,
  now: number,
): Promise<boolean> {
  const [updated] = await db.batch([
    db.prepare('UPDATE dining_tables SET qr_code = ? WHERE id = ?').bind(qrCode, id),
    audit(db, actor, 'ROTATE_CODE', 'table', id, {}, now),
  ]);
  return (updated?.meta.changes ?? 0) > 0;
}

/** Tên, địa chỉ, số điện thoại in trên phiếu và hiện cho khách. */
export async function saveShop(db: D1Database, shop: object, actor: string, now: number) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('shop', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`,
      )
      .bind(JSON.stringify(shop), now),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, detail, created_at)
         VALUES (?, 'UPDATE', 'shop', ?, ?)`,
      )
      .bind(actor, JSON.stringify(shop), now),
  ]);
}
