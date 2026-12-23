import type { ShiftSummary } from '../../shared/api';

/** BR-29: mỗi lúc tối đa một ca mở, do chỉ mục duy nhất giữ. */
export async function openShift(db: D1Database, openingCash: number, actor: string, now: number) {
  const id = `shf_${crypto.randomUUID()}`;
  const [inserted] = await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO shifts (id, opened_at, opening_cash) VALUES (?, ?, ?)')
      .bind(id, now, openingCash),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
         SELECT ?, 'OPEN', 'shift', ?, ?, ? WHERE changes() > 0`,
      )
      .bind(actor, id, JSON.stringify({ openingCash }), now),
  ]);
  return inserted?.meta.changes ? id : null;
}

export async function closeShift(db: D1Database, countedCash: number, actor: string, now: number) {
  const open = await db
    .prepare('SELECT id, opened_at AS openedAt FROM shifts WHERE closed_at IS NULL')
    .first<{ id: string; openedAt: number }>();
  if (!open) return null;
  const [updated] = await db.batch([
    db
      .prepare(
        'UPDATE shifts SET closed_at = ?, counted_cash = ? WHERE id = ? AND closed_at IS NULL',
      )
      .bind(now, countedCash, open.id),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, detail, created_at)
         SELECT ?, 'CLOSE', 'shift', ?, ?, ? WHERE changes() > 0`,
      )
      .bind(actor, open.id, JSON.stringify({ countedCash }), now),
  ]);
  return updated?.meta.changes ? { id: open.id, openedAt: open.openedAt, closedAt: now } : null;
}

export async function currentShift(db: D1Database) {
  return db
    .prepare(
      `SELECT id, opened_at AS openedAt, opening_cash AS openingCash
       FROM shifts WHERE closed_at IS NULL`,
    )
    .first<{ id: string; openedAt: number; openingCash: number }>();
}

/** Tiền phải có = đầu ca + thu tiền mặt - hoàn tiền mặt trong ca. */
export async function listShifts(db: D1Database, now: number): Promise<ShiftSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.opened_at AS openedAt, s.closed_at AS closedAt,
         s.opening_cash AS openingCash, s.counted_cash AS countedCash,
         s.opening_cash
         + coalesce((SELECT sum(p.amount) FROM payments p WHERE p.method = 'CASH'
             AND p.status = 'PAID' AND p.paid_at >= s.opened_at
             AND p.paid_at < coalesce(s.closed_at, ?1)), 0)
         - coalesce((SELECT sum(o.total) FROM order_events e JOIN orders o ON o.id = e.order_id
             WHERE e.type = 'REFUND' AND e.created_at >= s.opened_at
             AND e.created_at < coalesce(s.closed_at, ?1)
             AND EXISTS (SELECT 1 FROM payment_orders po JOIN payments p ON p.id = po.payment_id
               WHERE po.order_id = o.id AND p.method = 'CASH' AND p.status = 'PAID')), 0)
         AS expectedCash
       FROM shifts s ORDER BY s.opened_at DESC LIMIT 30`,
    )
    .bind(now)
    .all<Omit<ShiftSummary, 'difference'>>();
  return results.map((s) => ({
    ...s,
    difference: s.countedCash === null ? null : s.countedCash - s.expectedCash,
  }));
}
