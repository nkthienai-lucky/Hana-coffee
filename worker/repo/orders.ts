import type { Order, OrderLine } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';

interface OrderRow {
  id: string;
  order_no: number;
  table_name: string | null;
  table_id: string | null;
  service_type: Order['serviceType'];
  status: OrderStatus;
  payment_status: Order['paymentStatus'];
  subtotal: number;
  discount: number;
  promotion_name: string | null;
  total: number;
  note: string | null;
  nickname: string | null;
  created_at: number;
  updated_at: number;
}
interface LineRow {
  order_id: string;
  item_id: string;
  name: string;
  options: string;
  unit_price: number;
  quantity: number;
  note: string | null;
}

/**
 * Hai câu lệnh đọc đơn và dòng món; ghép bằng `toOrders`.
 * `where` là hằng trong code, không bao giờ ghép từ dữ liệu người dùng.
 */
function orderStatements(db: D1Database, where: string, ...params: (string | number)[]) {
  const from = `FROM orders o
       LEFT JOIN table_sessions s ON s.id = o.session_id
       LEFT JOIN dining_tables t ON t.id = s.table_id
       WHERE ${where}`;
  return [
    db
      .prepare(
        `SELECT o.id, o.order_no, t.name AS table_name, t.id AS table_id, o.service_type, o.status, o.payment_status,
              o.subtotal, o.discount, o.promotion_name, o.total, o.note, o.nickname, o.created_at, o.updated_at
       ${from}`,
      )
      .bind(...params),
    db
      .prepare(
        `SELECT order_id, item_id, name, options, unit_price, quantity, note FROM order_items
       WHERE order_id IN (SELECT o.id ${from})`,
      )
      .bind(...params),
  ];
}

export async function selectOrders(
  db: D1Database,
  where: string,
  ...params: (string | number)[]
): Promise<Order[]> {
  // Một batch cho cả đơn và dòng món: ít lượt gọi D1 hơn, và hai kết quả cùng một thời điểm.
  const [orders, lines] = await db.batch(orderStatements(db, where, ...params));
  return toOrders(orders, lines);
}

function toOrders(orders?: D1Result, lines?: D1Result): Order[] {
  const rows = (orders?.results ?? []) as OrderRow[];
  const byOrder = new Map<string, OrderLine[]>();
  for (const l of (lines?.results ?? []) as LineRow[]) {
    const list = byOrder.get(l.order_id) ?? [];
    list.push({
      itemId: l.item_id,
      name: l.name,
      options: JSON.parse(l.options) as OrderLine['options'],
      unitPrice: l.unit_price,
      quantity: l.quantity,
      note: l.note,
    });
    byOrder.set(l.order_id, list);
  }
  return rows.map((o) => ({
    id: o.id,
    orderNo: o.order_no,
    tableName: o.table_name,
    tableId: o.table_id,
    serviceType: o.service_type,
    status: o.status,
    paymentStatus: o.payment_status,
    subtotal: o.subtotal,
    discount: o.discount,
    promotionName: o.promotion_name,
    total: o.total,
    note: o.note,
    nickname: o.nickname,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    items: byOrder.get(o.id) ?? [],
  }));
}
