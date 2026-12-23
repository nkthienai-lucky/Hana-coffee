import type { DailyReport } from '../../shared/api';
import { businessDayStart } from '../../shared/businessDate';
import { getSetting } from './menu';

const DAY = 24 * 60 * 60 * 1000;

async function window(db: D1Database, date: string): Promise<[number, number]> {
  const start = businessDayStart(date, await getSetting(db, 'day_cutoff', '04:00'));
  return [start, start + DAY];
}

/** UC-09: thu theo `paid_at`, hoàn theo sự kiện REFUND, doanh thu = thu - hoàn. */
export async function dailyReport(db: D1Database, date: string): Promise<DailyReport> {
  const [from, to] = await window(db, date);
  const [money, refunds, counts, top] = await db.batch<Record<string, number | string>>([
    db
      .prepare(
        `SELECT coalesce(sum(CASE WHEN method = 'CASH' THEN amount END), 0) AS cash,
           coalesce(sum(CASE WHEN method <> 'CASH' THEN amount END), 0) AS bank
         FROM payments WHERE status = 'PAID' AND paid_at >= ? AND paid_at < ?`,
      )
      .bind(from, to),
    db
      .prepare(
        `SELECT coalesce(sum(o.total), 0) AS refunded FROM order_events e
         JOIN orders o ON o.id = e.order_id
         WHERE e.type = 'REFUND' AND e.created_at >= ? AND e.created_at < ?`,
      )
      .bind(from, to),
    db
      .prepare(
        `SELECT coalesce(sum(status <> 'CANCELLED'), 0) AS orderCount,
           coalesce(sum(status = 'CANCELLED'), 0) AS cancelledCount,
           (SELECT count(*) FROM payments WHERE status = 'REVIEW') AS reviewCount
         FROM orders WHERE business_date = ?`,
      )
      .bind(date),
    db
      .prepare(
        `SELECT i.name, sum(i.quantity) AS quantity, sum(i.quantity * i.unit_price) AS amount
         FROM order_items i JOIN orders o ON o.id = i.order_id
         WHERE o.business_date = ? AND o.status <> 'CANCELLED'
         GROUP BY i.name ORDER BY quantity DESC, amount DESC LIMIT 5`,
      )
      .bind(date),
  ]);
  const cash = Number(money?.results[0]?.['cash'] ?? 0);
  const bank = Number(money?.results[0]?.['bank'] ?? 0);
  const refunded = Number(refunds?.results[0]?.['refunded'] ?? 0);
  return {
    date,
    cash,
    bank,
    refunded,
    net: cash + bank - refunded,
    orderCount: Number(counts?.results[0]?.['orderCount'] ?? 0),
    cancelledCount: Number(counts?.results[0]?.['cancelledCount'] ?? 0),
    reviewCount: Number(counts?.results[0]?.['reviewCount'] ?? 0),
    topItems: (top?.results ?? []) as unknown as DailyReport['topItems'],
  };
}

/** Giờ Việt Nam, dạng đọc được trong Excel. */
const localTime = (ms: number) =>
  new Date(ms + 7 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

/** Mỗi đơn trong khoản đã thu và mỗi lần hoàn là một dòng; không có dữ liệu khách. */
export async function dailyCsv(db: D1Database, date: string): Promise<string> {
  const [from, to] = await window(db, date);
  const { results } = await db
    .prepare(
      `SELECT o.business_date AS d, o.order_no AS no, p.method, o.total, 'DA_THU' AS state,
         p.paid_at AS at
       FROM payments p JOIN payment_orders po ON po.payment_id = p.id
       JOIN orders o ON o.id = po.order_id
       WHERE p.status = 'PAID' AND p.paid_at >= ?1 AND p.paid_at < ?2
       UNION ALL
       SELECT o.business_date, o.order_no, '', -o.total, 'DA_HOAN', e.created_at
       FROM order_events e JOIN orders o ON o.id = e.order_id
       WHERE e.type = 'REFUND' AND e.created_at >= ?1 AND e.created_at < ?2
       ORDER BY at`,
    )
    .bind(from, to)
    .all<{ d: string; no: number; method: string; total: number; state: string; at: number }>();
  const rows = results.map((r) =>
    [r.d, r.no, r.method, r.total, r.state, localTime(r.at)].join(','),
  );
  return `\uFEFFngay,ma_don,cach_tra,so_tien,trang_thai,thoi_gian\n${rows.join('\n')}\n`;
}

/** BR-16: chốt ngày xóa dữ liệu khách của mọi ngày trước; chạy lại không đổi gì. */
export async function closeDays(db: D1Database, today: string, now: number): Promise<void> {
  await db.batch([
    db
      .prepare(
        `UPDATE order_items SET note = NULL WHERE note IS NOT NULL
         AND order_id IN (SELECT id FROM orders WHERE business_date < ?)`,
      )
      .bind(today),
    db
      .prepare(
        `UPDATE orders SET nickname = NULL, note = NULL, guest_id = NULL,
           cancel_reason = CASE WHEN cancel_reason LIKE 'OTHER:%' THEN 'OTHER' ELSE cancel_reason END
         WHERE business_date < ? AND (nickname IS NOT NULL OR note IS NOT NULL
           OR guest_id IS NOT NULL OR cancel_reason LIKE 'OTHER:%')`,
      )
      .bind(today),
    db.prepare('DELETE FROM webhook_events WHERE received_at < ?').bind(now - 180 * DAY),
  ]);
}
