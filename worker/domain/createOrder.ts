import type { Menu, MenuItem, Order, OrderLine } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { AppError } from '../../shared/errors';
import { orderTotal, unitPrice } from '../../shared/price';
import type { CreateOrderInput } from '../../shared/schemas';
import { menuStatements, parseMenu } from '../repo/menu';
import { orderStatements, selectOrders, toOrders } from '../repo/orders';

const MAX_PENDING_PER_TABLE = 3; // BR-13
const MAX_ORDERS_PER_10_MIN = 10; // BR-13

/** Điều kiện BR-13; tham số: ?1 bàn, ?2 số đơn chờ tối đa, ?3 mốc 10 phút, ?4 số đơn tối đa. */
const WITHIN_LIMITS = `(SELECT count(*) FROM table_sessions s JOIN orders o ON o.session_id = s.id
     WHERE s.table_id = ?1 AND o.status = 'PENDING') < ?2
  AND (SELECT count(*) FROM table_sessions s JOIN orders o ON o.session_id = s.id
     WHERE s.table_id = ?1 AND o.created_at > ?3) < ?4`;

function priceLine(item: MenuItem, line: CreateOrderInput['items'][number]) {
  const chosen = new Set(line.optionIds);
  if (chosen.size !== line.optionIds.length) throw new AppError('HC-ORD-302');
  const options: OrderLine['options'] = [];
  for (const group of item.optionGroups) {
    const picked = group.options.filter((o) => chosen.has(o.id));
    if (picked.length < group.minSelect || picked.length > group.maxSelect) {
      throw new AppError('HC-ORD-302');
    }
    for (const option of picked) {
      if (option.soldOut) {
        throw new AppError('HC-ORD-303', { itemNames: [`${item.name} (${option.name})`] });
      }
      options.push({ group: group.name, name: option.name, priceDelta: option.priceDelta });
      chosen.delete(option.id);
    }
  }
  if (chosen.size > 0) throw new AppError('HC-ORD-302');
  return {
    itemId: item.id,
    name: item.name,
    options,
    basePrice: item.basePrice,
    priceDeltas: options.map((o) => o.priceDelta),
    quantity: line.quantity,
    note: line.note ?? null,
  };
}

function priceLines(menu: Menu, input: CreateOrderInput) {
  const items = new Map(menu.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const found = input.items.map((line) => {
    const item = items.get(line.itemId);
    if (!item) throw new AppError('HC-ORD-302');
    return { item, line };
  });
  const soldOut = found.filter((f) => f.item.soldOut).map((f) => f.item.name);
  if (soldOut.length > 0) throw new AppError('HC-ORD-303', { itemNames: soldOut });
  return found.map((f) => priceLine(f.item, f.line));
}

async function findByKey(db: D1Database, key: string, guestId: string): Promise<Order | null> {
  const row = await db
    .prepare('SELECT id, guest_id FROM orders WHERE idempotency_key = ?')
    .bind(key)
    .first<{ id: string; guest_id: string | null }>();
  if (!row) return null;
  if (row.guest_id !== guestId) throw new AppError('HC-ORD-308'); // BR-06, BR-25
  const [order] = await selectOrders(db, 'o.id = ?', row.id);
  return order ?? null;
}

export async function createGuestOrder(
  db: D1Database,
  guest: { guestId: string; tableCode: string },
  key: string,
  input: CreateOrderInput,
  now = Date.now(),
): Promise<{ order: Order; created: boolean }> {
  // Một lượt đọc cho khóa lặp, bàn và thực đơn: mỗi lượt gọi D1 đều tốn CPU (ADR-008).
  const [previous, tables, ...menuResults] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT 1 FROM orders WHERE idempotency_key = ?').bind(key),
    db
      .prepare('SELECT id FROM dining_tables WHERE qr_code = ? AND active = 1')
      .bind(guest.tableCode),
    ...menuStatements(db),
  ]);
  if (previous?.results.length) {
    const existing = await findByKey(db, key, guest.guestId);
    if (existing) return { order: existing, created: false };
  }
  const tableId = tables?.results[0]?.['id'] as string | undefined;
  if (!tableId) throw new AppError('HC-TBL-201');
  const { menu, dayCutoff } = parseMenu(menuResults);
  if (!menu.acceptingOrders) throw new AppError('HC-ORD-301');

  const lines = priceLines(menu, input);
  const total = orderTotal(lines);
  if (total !== input.expectedTotal) throw new AppError('HC-ORD-304', { total }); // BR-01

  const date = businessDate(now, dayCutoff);
  const id = `ord_${crypto.randomUUID()}`;
  const limits = [tableId, MAX_PENDING_PER_TABLE, now - 10 * 60_000, MAX_ORDERS_PER_10_MIN];

  // Ghi và đọc lại trong một batch. Điều kiện BR-13 được kiểm ngay trong batch nên gửi song song
  // không lọt, và đơn bị chặn không tiêu số đơn hay mở phiên bàn.
  const writes = [
    // BR-24: chỉ mục duy nhất giữ tối đa một phiên mở mỗi bàn
    db
      .prepare(
        `INSERT OR IGNORE INTO table_sessions (id, table_id, opened_at)
         SELECT ?5, ?1, ?6 WHERE ${WITHIN_LIMITS}`,
      )
      .bind(...limits, `ses_${crypto.randomUUID()}`, now),
    db
      .prepare(
        `INSERT INTO counters (business_date, last_no) SELECT ?5, 1 WHERE ${WITHIN_LIMITS}
         ON CONFLICT(business_date) DO UPDATE SET last_no = last_no + 1`,
      )
      .bind(...limits, date),
    db
      .prepare(
        `INSERT INTO orders (id, business_date, order_no, source, service_type, session_id,
           guest_id, nickname, note, subtotal, total, idempotency_key, created_at, updated_at)
         SELECT ?5, ?6, (SELECT last_no FROM counters WHERE business_date = ?6), 'QR', 'DINE_IN',
           (SELECT id FROM table_sessions WHERE table_id = ?1 AND closed_at IS NULL),
           ?7, ?8, ?9, ?10, ?10, ?11, ?12, ?12
         WHERE ${WITHIN_LIMITS}`,
      )
      .bind(
        ...limits,
        id,
        date,
        guest.guestId,
        input.nickname ?? null,
        input.note ?? null,
        total,
        key,
        now,
      ),
    ...lines.map((l) =>
      db
        .prepare(
          `INSERT INTO order_items (id, order_id, item_id, name, options, unit_price, quantity, note)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
             WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?2)`,
        )
        .bind(
          `oit_${crypto.randomUUID()}`,
          id,
          l.itemId,
          l.name,
          JSON.stringify(l.options),
          unitPrice(l),
          l.quantity,
          l.note,
        ),
    ),
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, to_value, actor, created_at)
           SELECT id, 'STATUS', 'PENDING', 'guest', ?2 FROM orders WHERE id = ?1`,
      )
      .bind(id, now),
    ...orderStatements(db, 'o.id = ?', id),
  ];

  let order: Order | undefined;
  try {
    const results = await db.batch(writes);
    const [rows, items] = results.slice(-2);
    [order] = toOrders(rows, items);
  } catch (error) {
    // Yêu cầu song song cùng khóa đã thắng: trả đơn của nó (BR-06).
    const winner = await findByKey(db, key, guest.guestId);
    if (winner) return { order: winner, created: false };
    throw error;
  }
  if (!order) {
    const winner = await findByKey(db, key, guest.guestId);
    if (winner) return { order: winner, created: false };
    throw new AppError('HC-ORD-306');
  }
  return { order, created: true };
}
