import type { Order } from '../../shared/api';
import { AppError } from '../../shared/errors';
import { isTransition, mayTransition, type OrderStatus } from '../../shared/order';
import { selectOrders } from '../repo/orders';

export async function transitionOrder(
  db: D1Database,
  orderId: string,
  change: { from: OrderStatus; to: OrderStatus; reason?: string | undefined },
  actor: { role: 'guest' | 'counter'; id: string },
  now = Date.now(),
): Promise<{ order: Order; guestId: string | null }> {
  const { from, to, reason } = change;
  if (!isTransition(from, to)) throw new AppError('HC-SYS-903');
  if (!mayTransition(from, to, actor.role)) throw new AppError('HC-AUTH-104');
  const cancelling = to === 'CANCELLED';
  if (cancelling && !reason) throw new AppError('HC-SYS-903'); // BR-09

  // BR-19: nhật ký không giữ chữ tự do
  const logged = reason?.startsWith('OTHER:') ? 'OTHER' : (reason ?? null);
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_value, to_value, actor, reason, created_at)
         SELECT id, ?, status, ?, ?, ?, ? FROM orders WHERE id = ? AND status = ?`,
      )
      .bind(cancelling ? 'CANCEL' : 'STATUS', to, actor.id, logged, now, orderId, from),
    db
      .prepare(
        `UPDATE orders SET status = ?, cancel_reason = ?, updated_at = ?
         WHERE id = ? AND status = ?`,
      )
      .bind(to, cancelling ? reason : null, now, orderId, from),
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
