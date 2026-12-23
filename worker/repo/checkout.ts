/** SQL bàn, phiên và thu tiền. Mọi giá trị đều bind; điều kiện nằm ngay trong câu ghi. */
import type { Checkout, Payment, Slip, Shop } from '../../shared/api';
import type { BankAccount } from '../../shared/api';
import { buildVietQr } from '../../shared/vietqr';
import { getSetting } from './menu';
import { selectOrders } from './orders';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // SPEC-API-01 §4
const payCode = () =>
  'HC' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % 32]).join('');

interface PaymentRow {
  id: string;
  payCode: string;
  method: Payment['method'];
  amount: number;
  status: Payment['status'];
  orderIds: string;
}

export const getBank = (db: D1Database) => getSetting<BankAccount | null>(db, 'bank', null);

async function payments(db: D1Database, where: string, ...params: string[]): Promise<Payment[]> {
  const bank = await getBank(db);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.pay_code AS payCode, p.method, p.amount, p.status,
         (SELECT json_group_array(order_id) FROM payment_orders WHERE payment_id = p.id) AS orderIds
       FROM payments p WHERE ${where}`,
    )
    .bind(...params)
    .all<PaymentRow>();
  return results.map((p) => ({
    ...p,
    orderIds: JSON.parse(p.orderIds) as string[],
    vietQr:
      p.method === 'BANK_MANUAL' && bank
        ? buildVietQr({
            bin: bank.bin,
            account: bank.accountNumber,
            amount: p.amount,
            content: p.payCode,
          })
        : null,
  }));
}

export async function findPayment(db: D1Database, id: string): Promise<Payment | null> {
  const [payment] = await payments(db, 'p.id = ?', id);
  return payment ?? null;
}

/**
 * Tạo khoản chờ cho các đơn còn chưa trả và không nằm trong khoản khác. Điều kiện kiểm ngay
 * trong câu chèn nên hai máy bấm cùng lúc chỉ một khoản được tạo. Trả `null` khi không hợp lệ.
 */
export async function createPayment(
  db: D1Database,
  orderIds: string[],
  method: Payment['method'],
  now: number,
): Promise<string | null> {
  const ids = [...new Set(orderIds)];
  const id = `pay_${crypto.randomUUID()}`;
  const list = JSON.stringify(ids);
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO payments (id, pay_code, method, amount, created_at)
         SELECT ?1, ?2, ?3, sum(o.total), ?4 FROM orders o
         WHERE o.id IN (SELECT value FROM json_each(?5))
           AND o.status <> 'CANCELLED' AND o.payment_status = 'UNPAID' AND o.total > 0
           AND NOT EXISTS (SELECT 1 FROM payment_orders po JOIN payments p ON p.id = po.payment_id
             WHERE po.order_id = o.id AND p.status IN ('WAITING','PAID'))
         HAVING count(*) = ?6`,
      )
      .bind(id, payCode(), method, now, list, ids.length),
    db
      .prepare(
        `INSERT INTO payment_orders (payment_id, order_id)
         SELECT ?1, value FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM payments WHERE id = ?1)`,
      )
      .bind(id, list),
  ]);
  return inserted?.meta.changes ? id : null;
}

/** Xác nhận đã nhận tiền (BR-10): ghi máy, giờ và nhật ký trong một batch. */
export async function confirmPayment(
  db: D1Database,
  id: string,
  deviceId: string,
  note: string | null,
  now: number,
): Promise<boolean> {
  const inThisPayment = `id IN (SELECT order_id FROM payment_orders WHERE payment_id = ?1)
    AND payment_status = 'UNPAID'
    AND EXISTS (SELECT 1 FROM payments WHERE id = ?1 AND status = 'PAID')`;
  const [updated] = await db.batch([
    db
      .prepare(
        `UPDATE payments SET status = 'PAID', paid_at = ?2, confirmed_device = ?3, note = ?4
         WHERE id = ?1 AND status = 'WAITING'`,
      )
      .bind(id, now, deviceId, note),
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, created_at)
         SELECT id, 'PAYMENT', 'UNPAID', 'PAID', ?2, ?3 FROM orders WHERE ${inThisPayment}`,
      )
      .bind(id, `device:${deviceId}`, now),
    db
      .prepare(`UPDATE orders SET payment_status = 'PAID', updated_at = ?2 WHERE ${inThisPayment}`)
      .bind(id, now),
  ]);
  return Boolean(updated?.meta.changes);
}

export async function voidPayment(
  db: D1Database,
  id: string,
  actor: string,
  now: number,
): Promise<boolean> {
  const [updated] = await db.batch([
    db.prepare("UPDATE payments SET status = 'VOID' WHERE id = ? AND status = 'WAITING'").bind(id),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
         SELECT ?, 'VOID', 'payment', ?, ? WHERE changes() > 0`,
      )
      .bind(actor, id, now),
  ]);
  return Boolean(updated?.meta.changes);
}

/** Ghi nhận đã hoàn tiền ngoài app (BR-12). */
export async function markRefunded(
  db: D1Database,
  orderId: string,
  actor: string,
  now: number,
): Promise<boolean> {
  const [, updated] = await db.batch([
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, created_at)
         SELECT id, 'REFUND', 'REFUND_DUE', 'REFUNDED', ?2, ?3 FROM orders
         WHERE id = ?1 AND payment_status = 'REFUND_DUE'`,
      )
      .bind(orderId, actor, now),
    db
      .prepare(
        `UPDATE orders SET payment_status = 'REFUNDED', updated_at = ?2
         WHERE id = ?1 AND payment_status = 'REFUND_DUE'`,
      )
      .bind(orderId, now),
  ]);
  return Boolean(updated?.meta.changes);
}

export async function checkout(db: D1Database): Promise<Checkout> {
  const [tables, waiting, inSessions, takeaway] = await Promise.all([
    db
      .prepare(
        `SELECT t.id, t.name, s.id AS sessionId, s.opened_at AS openedAt FROM dining_tables t
         LEFT JOIN table_sessions s ON s.table_id = t.id AND s.closed_at IS NULL
         WHERE t.active = 1 OR s.id IS NOT NULL ORDER BY t.sort_order, t.name`,
      )
      .all<{ id: string; name: string; sessionId: string | null; openedAt: number | null }>(),
    payments(db, "p.status = 'WAITING' ORDER BY p.created_at"),
    selectOrders(db, 's.closed_at IS NULL AND s.id IS NOT NULL ORDER BY o.created_at'),
    selectOrders(
      db,
      // Đơn mang đi không có phiên bàn: còn nợ hoặc còn phải hoàn thì phải luôn thấy được.
      `o.service_type = 'TAKEAWAY' AND (o.payment_status = 'REFUND_DUE'
         OR (o.status <> 'CANCELLED' AND o.payment_status = 'UNPAID'))
       ORDER BY o.created_at`,
    ),
  ]);
  return {
    tables: tables.results.map((t) => ({
      id: t.id,
      name: t.name,
      session: t.sessionId ? { id: t.sessionId, openedAt: t.openedAt ?? 0 } : null,
      // Phiên mở của mỗi bàn là duy nhất (BR-24) nên ghép theo tên bàn qua phiên.
      orders: inSessions.filter((o) => o.tableId === t.id),
    })),
    takeaway,
    payments: waiting,
  };
}

/** BR-24: chỉ đóng khi mọi đơn đã xong hoặc hủy và không còn tiền chưa trả hay chờ hoàn. */
export async function closeSession(
  db: D1Database,
  sessionId: string,
  actor: string,
  now: number,
): Promise<boolean> {
  const [updated] = await db.batch([
    db
      .prepare(
        `UPDATE table_sessions SET closed_at = ?2 WHERE id = ?1 AND closed_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM orders WHERE session_id = ?1 AND (
           status NOT IN ('SERVED','CANCELLED')
           OR payment_status = 'REFUND_DUE'
           OR (status <> 'CANCELLED' AND payment_status = 'UNPAID' AND total > 0)))`,
      )
      .bind(sessionId, now),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
         SELECT ?, 'CLOSE', 'table_session', ?, ? WHERE changes() > 0`,
      )
      .bind(actor, sessionId, now),
  ]);
  return Boolean(updated?.meta.changes);
}

const NO_WAITING = `NOT EXISTS (SELECT 1 FROM orders o JOIN payment_orders po ON po.order_id = o.id
  JOIN payments p ON p.id = po.payment_id WHERE o.session_id = ?1 AND p.status = 'WAITING')`;

/**
 * BR-28: chuyển sang bàn trống, hoặc gộp vào phiên đang mở của bàn đích khi `merge`.
 * Cả hai bị từ chối khi phiên nguồn có khoản đang chờ.
 */
export async function moveSession(
  db: D1Database,
  sessionId: string,
  tableId: string,
  merge: boolean,
  actor: string,
  now: number,
): Promise<boolean> {
  const audit = db
    .prepare(
      `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
       SELECT ?, ?, 'table_session', ?, ?, ? WHERE changes() > 0`,
    )
    .bind(actor, merge ? 'MERGE' : 'MOVE', sessionId, JSON.stringify({ tableId }), now);
  const target = `SELECT id FROM table_sessions WHERE table_id = ?2 AND closed_at IS NULL`;
  if (!merge) {
    const [updated] = await db.batch([
      db
        .prepare(
          `UPDATE table_sessions SET table_id = ?2 WHERE id = ?1 AND closed_at IS NULL
           AND EXISTS (SELECT 1 FROM dining_tables WHERE id = ?2 AND active = 1)
           AND NOT EXISTS (${target}) AND ${NO_WAITING}`,
        )
        .bind(sessionId, tableId),
      audit,
    ]);
    return Boolean(updated?.meta.changes);
  }
  const results = await db.batch([
    db
      .prepare(
        `UPDATE orders SET session_id = (${target}), updated_at = ?3 WHERE session_id = ?1
         AND EXISTS (SELECT 1 FROM table_sessions WHERE id = ?1 AND closed_at IS NULL)
         AND EXISTS (${target} AND id <> ?1) AND ${NO_WAITING}`,
      )
      .bind(sessionId, tableId, now),
    db
      .prepare(
        `UPDATE table_sessions SET closed_at = ?3 WHERE id = ?1 AND closed_at IS NULL
         AND EXISTS (${target} AND id <> ?1)
         AND NOT EXISTS (SELECT 1 FROM orders WHERE session_id = ?1)`,
      )
      .bind(sessionId, tableId, now),
    audit,
  ]);
  return Boolean(results[1]?.meta.changes);
}

/** Số tài khoản nằm trong cài đặt; nhật ký chỉ ghi 4 số cuối. */
export async function saveBank(
  db: D1Database,
  bank: BankAccount | null,
  actor: string,
  now: number,
): Promise<void> {
  const detail = bank ? { bin: bank.bin, last4: bank.accountNumber.slice(-4) } : null;
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('bank', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`,
      )
      .bind(JSON.stringify(bank), now),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
         VALUES (?, 'UPDATE', 'setting', 'bank', ?, ?)`,
      )
      .bind(actor, JSON.stringify(detail), now),
  ]);
}

/** Giảm tay (BR-27): chỉ đơn chưa trả, không nằm trong khoản đang chờ; thay khuyến mãi đang áp. */
export async function discountOrder(
  db: D1Database,
  orderId: string,
  amount: number,
  reason: string,
  actor: string,
  now: number,
): Promise<boolean> {
  const allowed = `id = ?1 AND status <> 'CANCELLED' AND payment_status = 'UNPAID' AND ?2 <= subtotal
    AND NOT EXISTS (SELECT 1 FROM payment_orders po JOIN payments p ON p.id = po.payment_id
      WHERE po.order_id = ?1 AND p.status = 'WAITING')`;
  const [, , updated] = await db.batch([
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, reason, created_at)
         SELECT id, 'DISCOUNT', discount, ?2, ?3, ?4, ?5 FROM orders WHERE ${allowed}`,
      )
      .bind(orderId, amount, actor, reason, now),
    // BR-19: đơn thành 0đ đổi trạng thái tiền nên có thêm sự kiện PAYMENT.
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, created_at)
         SELECT id, 'PAYMENT', 'UNPAID', 'PAID', ?3, ?4 FROM orders
         WHERE ${allowed} AND subtotal = ?2`,
      )
      .bind(orderId, amount, actor, now),
    db
      .prepare(
        `UPDATE orders SET discount = ?2, total = subtotal - ?2, promotion_id = NULL,
           promotion_name = CASE WHEN ?2 > 0 THEN 'Giảm tay' END,
           payment_status = CASE WHEN subtotal = ?2 THEN 'PAID' ELSE payment_status END,
           updated_at = ?3
         WHERE ${allowed}`,
      )
      .bind(orderId, amount, now),
  ]);
  return Boolean(updated?.meta.changes);
}

/** Dữ liệu phiếu lấy từ đơn đã lưu, in lại không đổi số (BR-31). */
export async function slip(db: D1Database, kind: string, id: string): Promise<Slip | null> {
  const orders = await selectOrders(
    db,
    kind === 'sessions' ? "s.id = ? AND o.status <> 'CANCELLED' ORDER BY o.created_at" : 'o.id = ?',
    id,
  );
  const [first] = orders;
  if (!first) return null;
  const shop = await getSetting<Shop>(db, 'shop', { name: 'HANA Coffee' });
  return {
    shopName: shop.name,
    shopAddress: shop.address,
    shopPhone: shop.phone,
    title: first.tableName ?? 'Mang đi',
    orders,
  };
}
