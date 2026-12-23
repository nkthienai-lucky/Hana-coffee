export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'SERVED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Actor = 'guest' | 'counter' | 'admin';

const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: [],
  CANCELLED: [],
};

export function isTransition(from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[from].includes(to);
}

/** BR-09: ai được làm chuyển trạng thái này. Khách chỉ hủy khi còn PENDING. */
export function mayTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  if (!isTransition(from, to)) return false;
  if (actor === 'admin') return true;
  if (actor === 'guest') return from === 'PENDING' && to === 'CANCELLED';
  return to !== 'CANCELLED' || from === 'PENDING' || from === 'CONFIRMED';
}
