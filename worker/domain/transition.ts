import type { Order } from '../../shared/api';
import { AppError } from '../../shared/errors';
import { isTransition, mayTransition, type OrderStatus } from '../../shared/order';
import { consumeForOrder } from '../repo/inventory';
import { selectOrders } from '../repo/orders';

export async function transitionOrder(
  db: D1Database,
  orderId: string,
  change: { from: OrderStatus; to: OrderStatus; reason?: string | undefined },
  actor: { role: 'guest' | 'counter' | 'admin'; id: string },
  now = Date.now(),
): Promise<{ order: Order; guestId: string | null }> {
  const { from, to, reason } = change;
  if (!isTransition(from, to)) throw new AppError('HC-SYS-903');
  if (!mayTransition(from, to, actor.role)) throw new AppError('HC-AUTH-104');
  const cancelling = to === 'CANCELLED';
  if (cancelling && !reason) throw new AppError('HC-SYS-903'); // BR-09

  // BR-19: nhật ký không giữ chữ tự do
  const logged = reason?.startsWith('OTHER:') ? 'OTHER' : (reason ?? null);
  // BR-09: khách chỉ hủy đơn chưa trả; điều kiện nằm trong câu ghi để không đua với việc thu tiền.
  const unpaidOnly = actor.role === 'guest' ? " AND payment_status = 'UNPAID'" : '';
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, reason, created_at)
         SELECT id, ?, status, ?, ?, ?, ? FROM orders WHERE id = ? AND status = ?${unpaidOnly}`,
      )
      .bind(cancelling ? 'CANCEL' : 'STATUS', to, actor.id, logged, now, orderId, from),
    db
      .prepare(
        // BR-12: hủy đơn đã trả thì chờ hoàn
        `UPDATE orders SET status = ?1, cancel_reason = ?2, updated_at = ?3,
           payment_status = CASE WHEN ?1 = 'CANCELLED' AND payment_status = 'PAID' AND total > 0
             THEN 'REFUND_DUE' ELSE payment_status END
         WHERE id = ?4 AND status = ?5${unpaidOnly}`,
      )
      .bind(to, cancelling ? reason : null, now, orderId, from),
    // Phải đứng ngay sau câu UPDATE: chỉ trừ kho khi chính yêu cầu này đổi được trạng thái.
    ...(to === 'PREPARING' ? [consumeForOrder(db, orderId, actor.id, now)] : []),
    // Khoản đang chờ có đơn vừa hủy không còn đúng số tiền. Ghi nhật ký trước rồi mới bỏ.
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
         SELECT ?2, 'VOID', 'payment', p.id, ?3 FROM payments p
         JOIN payment_orders po ON po.payment_id = p.id
         WHERE po.order_id = ?1 AND p.status = 'WAITING'
           AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'CANCELLED')`,
      )
      .bind(orderId, actor.id, now),
    db
      .prepare(
        `UPDATE payments SET status = 'VOID' WHERE status = 'WAITING'
         AND id IN (SELECT payment_id FROM payment_orders WHERE order_id = ?1)
         AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'CANCELLED')`,
      )
      .bind(orderId),
  ]);
  const guest = await db
    .prepare('SELECT guest_id FROM orders WHERE id = ?')
    .bind(orderId)
    .first<{ guest_id: string | null }>();
  if (!guest) throw new AppError('HC-SYS-905');
  if (results[1]?.meta.changes === 0) throw new AppError('HC-ORD-305'); // BR-07
  const [order] = await selectOrders(db, 'o.id = ?', orderId);
  if (!order) throw new AppError('HC-SYS-905');
  return { order, guestId: guest.guest_id };
}
