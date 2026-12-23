import type { Menu, MenuItem, MenuOptionGroup } from '../../shared/api';

export async function getSetting<T>(db: D1Database, key: string, fallback: T): Promise<T> {
  const value = await db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .bind(key)
    .first<string>('value');
  return value === null ? fallback : (JSON.parse(value) as T);
}

export async function getMenu(db: D1Database): Promise<Menu> {
  return (await loadMenu(db)).menu;
}

type Row = Record<string, unknown>;

/**
 * Cả thực đơn trong một giá trị JSON: SQLite gom hàng, Worker chỉ phải xử lý một kết quả
 * nên tốn ít CPU hơn (ADR-008). Truy vấn con giữ thứ tự hiển thị.
 */
export const MENU_JSON = `json_object(
  'categories', (SELECT json_group_array(json_object('id', id, 'name', name)) FROM
    (SELECT id, name FROM categories WHERE active = 1 ORDER BY sort_order, id)),
  'items', (SELECT json_group_array(json_object('id', id, 'category_id', category_id,
      'name', name, 'description', description, 'image_path', image_path,
      'base_price', base_price, 'sold_out', sold_out)) FROM
    (SELECT * FROM items WHERE active = 1 ORDER BY sort_order, id)),
  'links', (SELECT json_group_array(json_object('item_id', item_id, 'group_id', group_id)) FROM
    (SELECT item_id, group_id FROM item_option_groups ORDER BY sort_order, group_id)),
  'groups', (SELECT json_group_array(json_object('id', id, 'name', name,
      'min_select', min_select, 'max_select', max_select)) FROM option_groups WHERE active = 1),
  'options', (SELECT json_group_array(json_object('id', id, 'group_id', group_id, 'name', name,
      'price_delta', price_delta, 'is_default', is_default, 'sold_out', sold_out)) FROM
    (SELECT * FROM options WHERE active = 1 ORDER BY sort_order, id)),
  'settings', (SELECT json_group_array(json_object('key', key, 'value', value)) FROM settings
    WHERE key IN ('shop', 'accepting_orders', 'day_cutoff', 'bestsellers')))`;

/** Thực đơn kèm cài đặt cần khi tạo đơn. */
export async function loadMenu(db: D1Database): Promise<{ menu: Menu; dayCutoff: string }> {
  const doc = await db.prepare(`SELECT ${MENU_JSON} AS doc`).first<string>('doc');
  return parseMenu(doc ?? '{}');
}

export function parseMenu(doc: string): { menu: Menu; dayCutoff: string } {
  const {
    categories = [],
    items = [],
    links = [],
    groups = [],
    options = [],
    settings = [],
  } = JSON.parse(doc) as Partial<
    Record<'categories' | 'items' | 'links' | 'groups' | 'options' | 'settings', Row[]>
  >;

  const stored = new Map(
    settings.map((s) => [s['key'] as string, JSON.parse(s['value'] as string) as unknown]),
  );

  const groupById = new Map<string, MenuOptionGroup>(
    groups.map((g) => [
      g['id'] as string,
      {
        id: g['id'] as string,
        name: g['name'] as string,
        minSelect: g['min_select'] as number,
        maxSelect: g['max_select'] as number,
        options: [],
      },
    ]),
  );
  for (const o of options) {
    groupById.get(o['group_id'] as string)?.options.push({
      id: o['id'] as string,
      name: o['name'] as string,
      priceDelta: o['price_delta'] as number,
      isDefault: o['is_default'] === 1,
      soldOut: o['sold_out'] === 1,
    });
  }
  const toItem = (i: Record<string, unknown>): MenuItem => ({
    id: i['id'] as string,
    name: i['name'] as string,
    description: i['description'] as string | null,
    imagePath: i['image_path'] as string | null,
    basePrice: i['base_price'] as number,
    soldOut: i['sold_out'] === 1,
    optionGroups: links
      .filter((l) => l['item_id'] === i['id'])
      .flatMap((l) => groupById.get(l['group_id'] as string) ?? []),
  });

  const menu: Menu = {
    shop: (stored.get('shop') as Menu['shop'] | undefined) ?? { name: 'HANA Coffee' },
    acceptingOrders: (stored.get('accepting_orders') as boolean | undefined) ?? false,
    bestsellers: (stored.get('bestsellers') as string[] | undefined) ?? [],
    categories: categories.map((c) => ({
      id: c['id'] as string,
      name: c['name'] as string,
      items: items.filter((i) => i['category_id'] === c['id']).map(toItem),
    })),
  };
  return { menu, dayCutoff: (stored.get('day_cutoff') as string | undefined) ?? '04:00' };
}

/** Tối đa 3 món bán từ `min` ly trở lên kể từ ngày `since`, không tính đơn hủy (BR-38). */
export async function saveBestsellers(
  db: D1Database,
  since: string,
  min: number,
  now: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       SELECT 'bestsellers', json_group_array(item_id), ?3 FROM
         (SELECT i.item_id FROM order_items i JOIN orders o ON o.id = i.order_id
          WHERE o.business_date >= ?1 AND o.status != 'CANCELLED'
          GROUP BY i.item_id HAVING sum(i.quantity) >= ?2
          ORDER BY sum(i.quantity) DESC, i.item_id LIMIT 3)
       WHERE true
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(since, min, now)
    .run();
}
