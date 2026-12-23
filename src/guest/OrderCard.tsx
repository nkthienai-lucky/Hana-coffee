import { useEffect, useState } from 'react';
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

const STEPS = ['Đã gửi', 'Đã nhận', 'Đang pha', 'Xong'] as const;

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
  disabled,
  onCancel,
  onRedo,
  onReorder,
}: {
  order: Order;
  justSent: boolean;
  disabled: boolean;
  onCancel: () => void;
  onRedo: () => void;
  onReorder: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const cups = order.items.reduce((sum, line) => sum + line.quantity, 0);
  const again = (
    <button
      className="min-h-11 rounded-full border border-brand px-4 text-sm font-semibold text-brand disabled:opacity-40"
      disabled={disabled}
      onClick={onReorder}
    >
      {cups === 1 ? 'Gọi thêm ly này' : 'Gọi lại đơn này'}
    </button>
  );
  const ready = order.status === 'READY';
  useEffect(() => {
    if (ready && 'vibrate' in navigator) navigator.vibrate([80, 60, 80]);
  }, [ready]);

  if (order.status === 'SERVED' || order.status === 'CANCELLED') {
    return (
      <section
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[20px] px-4 py-2 ${order.status === 'CANCELLED' ? 'bg-gray-100 text-muted' : 'shadow-card bg-white'}`}
        data-testid="my-order"
      >
        <span className="grow">
          <span className="block font-semibold">
            Đơn #{order.orderNo}: {TITLE[order.status]}
          </span>
          <span className="text-sm">{money(order.total)}</span>
        </span>
        {again}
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
      <div className="flex items-start justify-between gap-2">
        <p className={`font-display text-lg font-bold ${tone}`}>
          Đơn #{order.orderNo}: {TITLE[order.status]}
        </p>
        <span className="text-right">
          <span className="block font-extrabold">{money(order.total)}</span>
          <span
            className={`rounded-full px-2 text-xs font-semibold ${order.paymentStatus === 'PAID' ? 'bg-green-100 text-green-900' : 'bg-amber-100'}`}
          >
            {PAY[order.paymentStatus]}
          </span>
        </span>
      </div>
      <ol className="flex gap-1" aria-hidden="true">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1">
            <span
              className={`block h-1.5 rounded-full ${i <= now ? (ready ? 'bg-[#15803d]' : 'bg-brand') : 'bg-brand-soft'} ${i === now && !ready ? 'animate-pulse' : ''}`}
            />
            <span className={`text-xs ${i === now ? 'font-extrabold' : 'text-muted'}`}>
              {label}
            </span>
          </li>
        ))}
      </ol>
      <p
        role={live ? 'status' : undefined}
        className={`font-semibold ${ready ? 'text-lg text-[#15803d]' : 'text-sm'}`}
      >
        {live ? 'Đã gửi, chờ quán nhận' : SUBLINE[order.status]}
      </p>
      <button
        className="min-h-11 w-full rounded-[14px] border border-brand text-sm font-semibold text-brand"
        aria-label={`Chi tiết đơn #${String(order.orderNo)}`}
        aria-expanded={expanded}
        onClick={() => {
          setExpanded(!expanded);
        }}
      >
        {expanded ? 'Thu gọn ▴' : `Xem ${String(cups)} ly và mã nhận món ▾`}
      </button>
      {expanded && (
        <>
          <ul className="space-y-1 border-t pt-3 text-sm">
            {order.items.map((line, i) => (
              <li key={i}>
                {line.quantity}× {line.name}
                {line.options.length > 0 && ` (${line.options.map((o) => o.name).join(', ')})`}
                {line.note && <span className="block text-muted">{line.note}</span>}
              </li>
            ))}
          </ul>
          <details>
            <summary className="min-h-12 rounded-[14px] border border-brand py-3 text-center font-semibold text-brand">
              Mã nhận món
            </summary>
            <OrderQr orderId={order.id} />
          </details>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {again}
            {order.status === 'PENDING' && order.paymentStatus === 'UNPAID' && (
              <>
                <button
                  className="min-h-11 text-sm font-semibold text-brand underline"
                  disabled={disabled}
                  onClick={onRedo}
                >
                  Hủy & sửa lại
                </button>
                <button className="min-h-11 text-sm font-semibold text-red-700" onClick={onCancel}>
                  Hủy đơn
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
