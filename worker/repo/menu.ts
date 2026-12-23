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

export function menuStatements(db: D1Database): D1PreparedStatement[] {
  return [
    db.prepare('SELECT id, name FROM categories WHERE active = 1 ORDER BY sort_order, id'),
    db.prepare(
      `SELECT id, category_id, name, description, image_path, base_price, sold_out
       FROM items WHERE active = 1 ORDER BY sort_order, id`,
    ),
    db.prepare('SELECT item_id, group_id FROM item_option_groups ORDER BY sort_order, group_id'),
    db.prepare('SELECT id, name, min_select, max_select FROM option_groups'),
    db.prepare(
      `SELECT id, group_id, name, price_delta, is_default, sold_out
       FROM options ORDER BY sort_order, id`,
    ),
    db.prepare(
      `SELECT key, value FROM settings WHERE key IN ('shop', 'accepting_orders', 'day_cutoff')`,
    ),
  ];
}

/** Thực đơn kèm cài đặt cần khi tạo đơn, gói trong một lượt gọi D1. */
export async function loadMenu(db: D1Database): Promise<{ menu: Menu; dayCutoff: string }> {
  return parseMenu(await db.batch<Record<string, unknown>>(menuStatements(db)));
}

export function parseMenu(results: D1Result<Record<string, unknown>>[]): {
  menu: Menu;
  dayCutoff: string;
} {
  const [categories, items, links, groups, options, settings] = results;

  const stored = new Map(
    (settings?.results ?? []).map((s) => [
      s['key'] as string,
      JSON.parse(s['value'] as string) as unknown,
    ]),
  );

  const groupById = new Map<string, MenuOptionGroup>(
    (groups?.results ?? []).map((g) => [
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
  for (const o of options?.results ?? []) {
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
    optionGroups: (links?.results ?? [])
      .filter((l) => l['item_id'] === i['id'])
      .flatMap((l) => groupById.get(l['group_id'] as string) ?? []),
  });

  const menu: Menu = {
    shop: (stored.get('shop') as Menu['shop'] | undefined) ?? { name: 'Hana Coffee' },
    acceptingOrders: (stored.get('accepting_orders') as boolean | undefined) ?? false,
    categories: (categories?.results ?? []).map((c) => ({
      id: c['id'] as string,
      name: c['name'] as string,
      items: (items?.results ?? []).filter((i) => i['category_id'] === c['id']).map(toItem),
    })),
  };
  return { menu, dayCutoff: (stored.get('day_cutoff') as string | undefined) ?? '04:00' };
}
