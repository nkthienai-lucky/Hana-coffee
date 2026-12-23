import type { Order, OrderLine } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';

interface OrderRow {
  id: string;
  order_no: number;
  table_name: string | null;
  service_type: Order['serviceType'];
  status: OrderStatus;
  payment_status: Order['paymentStatus'];
  subtotal: number;
  discount: number;
  total: number;
  note: string | null;
  nickname: string | null;
  created_at: number;
  updated_at: number;
}
interface LineRow {
  order_id: string;
  name: string;
  options: string;
  unit_price: number;
  quantity: number;
  note: string | null;
}

/** `where` là hằng trong code, không bao giờ ghép từ dữ liệu người dùng. */
export async function selectOrders(
  db: D1Database,
  where: string,
  ...params: (string | number)[]
): Promise<Order[]> {
  const orders = await db
    .prepare(
      `SELECT o.id, o.order_no, t.name AS table_name, o.service_type, o.status, o.payment_status,
              o.subtotal, o.discount, o.total, o.note, o.nickname, o.created_at, o.updated_at
       FROM orders o
       LEFT JOIN table_sessions s ON s.id = o.session_id
       LEFT JOIN dining_tables t ON t.id = s.table_id
       WHERE ${where}`,
    )
    .bind(...params)
    .all<OrderRow>();
  if (orders.results.length === 0) return [];
  const lines = await db
    .prepare(
      `SELECT order_id, name, options, unit_price, quantity, note FROM order_items
       WHERE order_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(orders.results.map((o) => o.id)))
    .all<LineRow>();
  const byOrder = new Map<string, OrderLine[]>();
  for (const l of lines.results) {
    const list = byOrder.get(l.order_id) ?? [];
    list.push({
      name: l.name,
      options: JSON.parse(l.options) as OrderLine['options'],
      unitPrice: l.unit_price,
      quantity: l.quantity,
      note: l.note,
    });
    byOrder.set(l.order_id, list);
  }
  return orders.results.map((o) => ({
    id: o.id,
    orderNo: o.order_no,
    tableName: o.table_name,
    serviceType: o.service_type,
    status: o.status,
    paymentStatus: o.payment_status,
    subtotal: o.subtotal,
    discount: o.discount,
    total: o.total,
    note: o.note,
    nickname: o.nickname,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    items: byOrder.get(o.id) ?? [],
  }));
}
