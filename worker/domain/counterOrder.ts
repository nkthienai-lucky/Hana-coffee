import { activePromotions } from '../repo/promotions';
import type { Order } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { AppError } from '../../shared/errors';
import { orderTotal, unitPrice } from '../../shared/price';
import type { CounterOrderInput } from '../../shared/schemas';
import { loadMenu } from '../repo/menu';
import { selectOrders } from '../repo/orders';
import { insertLines, priceLines, priceOrder } from './createOrder';

/** Trả đơn cũ khi cùng máy quầy gửi lại khóa; máy khác hoặc đơn của khách thì từ chối (BR-06). */
async function findByKey(db: D1Database, key: string, actor: string): Promise<Order | null> {
  const row = await db
    .prepare(
      `SELECT o.id, EXISTS (SELECT 1 FROM order_events e WHERE e.order_id = o.id
         AND e.actor = ?2 AND e.to_value = 'CONFIRMED') AS mine
       FROM orders o WHERE o.idempotency_key = ?1 AND o.source = 'COUNTER'`,
    )
    .bind(key, actor)
    .first<{ id: string; mine: number }>();
  if (!row) {
    const used = await db
      .prepare('SELECT 1 FROM orders WHERE idempotency_key = ?')
      .bind(key)
      .first();
    if (used) throw new AppError('HC-ORD-308');
    return null;
  }
  if (!row.mine) throw new AppError('HC-ORD-308');
  const [order] = await selectOrders(db, 'o.id = ?', row.id);
  return order ?? null;
}

/**
 * Đơn tại quầy: vào thẳng CONFIRMED (BR-05), không giới hạn BR-13 và không theo công tắc
 * nhận đơn QR (BR-23). Giá vẫn do server tính (BR-01).
 */
export async function createCounterOrder(
  db: D1Database,
  actor: string,
  key: string,
  input: CounterOrderInput,
  now = Date.now(),
): Promise<{ order: Order; created: boolean }> {
  const existing = await findByKey(db, key, actor);
  if (existing) return { order: existing, created: false };
  const tableId = input.tableId ?? null;
  if (tableId !== null) {
    const table = await db
      .prepare('SELECT 1 FROM dining_tables WHERE id = ? AND active = 1')
      .bind(tableId)
      .first();
    if (!table) throw new AppError('HC-SYS-905');
  }
  const { menu, dayCutoff } = await loadMenu(db);
  const lines = priceLines(menu, input).map((l) => ({
    ...l,
    lineId: `oit_${crypto.randomUUID()}`,
    unitPrice: unitPrice(l),
  }));
  const price = priceOrder(orderTotal(lines), await activePromotions(db), now, input.promoCode);
  const { total } = price;
  const date = businessDate(now, dayCutoff);
  const id = `ord_${crypto.randomUUID()}`;
  try {
    await db.batch([
      // BR-24: mang đi không có phiên bàn
      db
        .prepare(
          `INSERT OR IGNORE INTO table_sessions (id, table_id, opened_at)
           SELECT ?1, ?2, ?3 WHERE ?2 IS NOT NULL`,
        )
        .bind(`ses_${crypto.randomUUID()}`, tableId, now),
      db
        .prepare(
          `INSERT INTO counters (business_date, last_no) VALUES (?, 1)
           ON CONFLICT(business_date) DO UPDATE SET last_no = last_no + 1`,
        )
        .bind(date),
      db
        .prepare(
          `INSERT INTO orders (id, business_date, order_no, source, service_type, session_id,
             nickname, note, status, subtotal, total, idempotency_key, created_at, updated_at,
             discount, promotion_id, promotion_name, payment_status)
           VALUES (?1, ?2, (SELECT last_no FROM counters WHERE business_date = ?2), 'COUNTER', ?3,
             (SELECT id FROM table_sessions WHERE table_id = ?4 AND closed_at IS NULL),
             ?5, ?6, 'CONFIRMED', ?10, ?7, ?8, ?9, ?9, ?11, ?12, ?13, ?14)`,
        )
        .bind(
          id,
          date,
          input.serviceType,
          tableId,
          input.nickname ?? null,
          input.note ?? null,
          total,
          key,
          now,
          price.subtotal,
          price.discount,
          price.promotionId,
          price.promotionName,
          total === 0 ? 'PAID' : 'UNPAID',
        ),
      insertLines(db, id, lines),
      db
        .prepare(
          `INSERT INTO order_events (order_id, type, to_value, actor, created_at)
           VALUES (?, 'STATUS', 'CONFIRMED', ?, ?)`,
        )
        .bind(id, actor, now),
    ]);
  } catch (error) {
    const winner = await findByKey(db, key, actor);
    if (winner) return { order: winner, created: false };
    throw error;
  }
  const [order] = await selectOrders(db, 'o.id = ?', id);
  if (!order) throw new AppError('HC-SYS-901');
  return { order, created: true };
}
