import { useEffect } from 'react';
import type { Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { money } from '../api';
import OrderQr from './OrderQr';

export const TITLE: Record<OrderStatus, string> = {
  PENDING: 'Chờ nhận',
  CONFIRMED: 'Quán đã nhận',
  PREPARING: 'Đang pha',
  READY: 'Đã xong',
  SERVED: 'Đã phục vụ',
  CANCELLED: 'Đã hủy',
};

const SUBLINE: Partial<Record<OrderStatus, string>> = {
  PENDING: 'Quán sẽ nhận đơn ngay thôi',
  CONFIRMED: 'Quán đã nhận, sắp pha',
  PREPARING: 'Ly của bạn đang được pha',
  READY: 'Đồ uống xong rồi!',
};

const PAY: Record<Order['paymentStatus'], string> = {
  UNPAID: 'Chưa trả',
  PAID: 'Đã trả',
  REFUND_DUE: 'Chờ hoàn tiền',
  REFUNDED: 'Đã hoàn',
};

const STEPS = [
  ['Đã gửi', 'M4 12 20 4l-5 16-3-6z'],
  ['Đã nhận', 'M5 13l4 4L19 7'],
  ['Đang pha', 'M6 8h10v6a5 5 0 0 1-10 0zM16 9h2a2 2 0 0 1 0 5h-2M9 3v2M13 3v2'],
  ['Xong', 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z'],
] as const;

const STEP_OF: Record<OrderStatus, number> = {
  PENDING: 0,
  CONFIRMED: 1,
  PREPARING: 2,
  READY: 3,
  SERVED: 3,
  CANCELLED: -1,
};

export default function OrderCard({
  order,
  justSent,
  onCancel,
}: {
  order: Order;
  justSent: boolean;
  onCancel: () => void;
}) {
  const ready = order.status === 'READY';
  useEffect(() => {
    if (ready && 'vibrate' in navigator) navigator.vibrate([80, 60, 80]);
  }, [ready]);

  if (order.status === 'SERVED' || order.status === 'CANCELLED') {
    return (
      <section
        className={`flex min-h-14 items-center justify-between rounded-[20px] px-4 ${order.status === 'CANCELLED' ? 'bg-gray-100 text-muted' : 'shadow-card bg-white'}`}
        data-testid="my-order"
      >
        <span className="font-semibold">
          Đơn #{order.orderNo}: {TITLE[order.status]}
        </span>
        <span className="text-sm">{money(order.total)}</span>
      </section>
    );
  }

  const now = STEP_OF[order.status];
  const tone = ready ? 'text-[#15803d]' : 'text-brand';
  // Đơn vừa gửi: dòng này là thông báo duy nhất cho trình đọc màn hình.
  const live = justSent && order.status === 'PENDING';
  return (
    <section
      className={`shadow-card space-y-3 rounded-[20px] border-2 p-4 ${ready ? 'border-[#15803d] bg-green-50' : 'border-brand-soft bg-white'}`}
      data-testid="my-order"
    >
      <p className={`font-display text-xl font-bold ${tone}`}>
        Đơn #{order.orderNo}: {TITLE[order.status]}
      </p>
      <ol className="flex" aria-hidden="true">
        {STEPS.map(([label, path], i) => (
          <li key={label} className="relative flex flex-1 flex-col items-center gap-1">
            {i > 0 && (
              <span
                className={`absolute top-4 right-1/2 h-0.5 w-full ${i <= now ? (ready ? 'bg-[#15803d]' : 'bg-brand') : 'bg-brand-soft'}`}
              />
            )}
            <span
              className={`relative grid size-9 place-items-center rounded-full ${i <= now ? (ready ? 'bg-[#15803d] text-white' : 'bg-brand text-cream') : 'bg-brand-soft text-brand'} ${i === now && !ready ? 'animate-pulse' : ''} ${i === now && ready ? 'animate-bounce' : ''}`}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            </span>
            <span className={`text-xs ${i === now ? 'font-extrabold' : 'text-muted'}`}>
              {label}
            </span>
          </li>
        ))}
      </ol>
      <p
        role={live ? 'status' : undefined}
        className={`text-center font-semibold ${ready ? 'text-lg text-[#15803d]' : ''}`}
      >
        {live ? 'Đã gửi, chờ quán nhận' : SUBLINE[order.status]}
      </p>
      <ul className="space-y-1 border-t pt-3 text-sm">
        {order.items.map((line, i) => (
          <li key={i}>
            {line.quantity}× {line.name}
            {line.options.length > 0 && ` (${line.options.map((o) => o.name).join(', ')})`}
            {line.note && <span className="block text-muted">{line.note}</span>}
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between">
        <span className="text-lg font-extrabold">{money(order.total)}</span>
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${order.paymentStatus === 'PAID' ? 'bg-green-100 text-green-900' : 'bg-amber-100'}`}
        >
          {PAY[order.paymentStatus]}
        </span>
      </div>
      <details>
        <summary className="min-h-12 rounded-[14px] border border-brand py-3 text-center font-semibold text-brand">
          Mã nhận món
        </summary>
        <OrderQr orderId={order.id} />
      </details>
      {order.status === 'PENDING' && order.paymentStatus === 'UNPAID' && (
        <button className="min-h-11 w-full font-semibold text-red-700" onClick={onCancel}>
          Hủy đơn
        </button>
      )}
    </section>
  );
}
