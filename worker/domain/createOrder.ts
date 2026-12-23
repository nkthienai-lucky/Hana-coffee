import { PROMOTIONS_JSON } from '../repo/promotions';
import { bestDiscount, type Promotion } from '../../shared/promotion';
import type { Menu, MenuItem, Order, OrderLine } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { AppError } from '../../shared/errors';
import { orderable, orderTotal, unitPrice } from '../../shared/price';
import type { CreateOrderInput } from '../../shared/schemas';
import { MENU_JSON, parseMenu } from '../repo/menu';
import { selectOrders } from '../repo/orders';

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
      options.push({
        id: option.id,
        group: group.name,
        name: option.name,
        priceDelta: option.priceDelta,
      });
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

export function priceLines(menu: Menu, input: Pick<CreateOrderInput, 'items'>) {
  const items = new Map(menu.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const found = input.items.map((line) => {
    const item = items.get(line.itemId);
    if (!item) throw new AppError('HC-ORD-302');
    return { item, line };
  });
  const soldOut = found.filter((f) => !orderable(f.item)).map((f) => f.item.name);
  if (soldOut.length > 0) throw new AppError('HC-ORD-303', { itemNames: soldOut });
  return found.map((f) => priceLine(f.item, f.line));
}

/** Một câu lệnh cho mọi dòng món; chỉ ghi khi đơn đã được chèn. */
export function insertLines(
  db: D1Database,
  orderId: string,
  lines: readonly (Omit<OrderLine, 'options'> & {
    lineId: string;
    itemId: string;
    options: OrderLine['options'];
  })[],
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO order_items (id, order_id, item_id, name, options, unit_price, quantity, note)
       SELECT value->>'lineId', ?1, value->>'itemId', value->>'name', value->>'options',
         value->>'unitPrice', value->>'quantity', value->>'note'
       FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?1)`,
    )
    .bind(
      orderId,
      JSON.stringify(lines.map((l) => ({ ...l, options: JSON.stringify(l.options) }))),
    );
}

/** Tạm tính, mức giảm lớn nhất và tổng phải trả. */
export function priceOrder(
  subtotal: number,
  promotions: readonly Promotion[],
  now: number,
  code?: string,
) {
  const best = bestDiscount(promotions, subtotal, now, code);
  if (!best) throw new AppError('HC-PRM-601');
  return { ...best, subtotal, total: subtotal - best.discount };
}

interface InsertedRow {
  order_no: number;
  payment_status: Order['paymentStatus'];
  discount: number;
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
  // Một câu lệnh cho khóa lặp, bàn và thực đơn: mỗi câu lệnh D1 đều tốn CPU (ADR-008).
  const read = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM orders WHERE idempotency_key = ?1) AS used,
         (SELECT json_object('id', id, 'name', name) FROM dining_tables
          WHERE qr_code = ?2 AND active = 1) AS dining_table,
         ${MENU_JSON} AS menu,
         ${PROMOTIONS_JSON} AS promotions`,
    )
    .bind(key, guest.tableCode)
    .first<{ used: number; dining_table: string | null; menu: string; promotions: string }>();
  if (!read) throw new AppError('HC-SYS-901');
  if (read.used) {
    const existing = await findByKey(db, key, guest.guestId);
    if (existing) return { order: existing, created: false };
  }
  if (!read.dining_table) throw new AppError('HC-TBL-201');
  const table = JSON.parse(read.dining_table) as { id: string; name: string };
  const { menu, dayCutoff } = parseMenu(read.menu);
  if (!menu.acceptingOrders) throw new AppError('HC-ORD-301');

  const lines = priceLines(menu, input).map((l) => ({
    ...l,
    lineId: `oit_${crypto.randomUUID()}`,
    unitPrice: unitPrice(l),
  }));
  const price = priceOrder(
    orderTotal(lines),
    JSON.parse(read.promotions) as Promotion[],
    now,
    input.promoCode,
  );
  const { subtotal, total } = price;
  if (total !== input.expectedTotal) throw new AppError('HC-ORD-304', { total }); // BR-01

  const date = businessDate(now, dayCutoff);
  const id = `ord_${crypto.randomUUID()}`;
  const limits = [table.id, MAX_PENDING_PER_TABLE, now - 10 * 60_000, MAX_ORDERS_PER_10_MIN];

  // Ghi trong một batch. Điều kiện BR-13 được kiểm ngay trong batch nên gửi song song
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
           guest_id, nickname, note, subtotal, total, idempotency_key, created_at, updated_at,
           discount, promotion_id, promotion_name, payment_status)
         SELECT ?5, ?6, (SELECT last_no FROM counters WHERE business_date = ?6), 'QR', 'DINE_IN',
           (SELECT id FROM table_sessions WHERE table_id = ?1 AND closed_at IS NULL),
           ?7, ?8, ?9, ?13, ?10, ?11, ?12, ?12, ?14, ?15, ?16, ?17
         WHERE ${WITHIN_LIMITS}
         RETURNING order_no, payment_status, discount`,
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
        subtotal,
        price.discount,
        price.promotionId,
        price.promotionName,
        // BR-26: đơn 0đ coi như đã trả, không tạo khoản thanh toán
        total === 0 ? 'PAID' : 'UNPAID',
      ),
    insertLines(db, id, lines),
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, to_value, actor, created_at)
         SELECT id, 'STATUS', 'PENDING', 'guest', ?2 FROM orders WHERE id = ?1`,
      )
      .bind(id, now),
  ];

  let row: InsertedRow | undefined;
  try {
    const results = await db.batch<InsertedRow>(writes);
    row = results[2]?.results[0];
  } catch (error) {
    // Yêu cầu song song cùng khóa đã thắng: trả đơn của nó (BR-06).
    const winner = await findByKey(db, key, guest.guestId);
    if (winner) return { order: winner, created: false };
    throw error;
  }
  if (!row) {
    const winner = await findByKey(db, key, guest.guestId);
    if (winner) return { order: winner, created: false };
    throw new AppError('HC-ORD-306');
  }
  // Dựng phản hồi từ dữ liệu vừa ghi, không đọc lại.
  const order: Order = {
    id,
    orderNo: row.order_no,
    tableName: table.name,
    tableId: table.id,
    serviceType: 'DINE_IN',
    status: 'PENDING',
    paymentStatus: row.payment_status,
    subtotal,
    discount: row.discount,
    promotionName: price.promotionName,
    total,
    note: input.note ?? null,
    nickname: input.nickname ?? null,
    createdAt: now,
    updatedAt: now,
    items: lines.map((l) => ({
      itemId: l.itemId,
      name: l.name,
      options: l.options,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      note: l.note,
    })),
  };
  return { order, created: true };
}
