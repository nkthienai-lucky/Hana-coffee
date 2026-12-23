import type { Order } from '../../shared/api';
import { money } from '../api';
import CancelSheet from './CancelSheet';
import Icon from './Icon';

/** Chờ quá 2 phút và quá 10 phút đổi màu, kèm số phút (SPEC-UX-01 §4). */
function age(minutes: number) {
  if (minutes >= 10) return { card: 'border-red-600', pill: 'bg-red-600 text-white' };
  if (minutes >= 2) return { card: 'border-amber-500', pill: 'bg-amber-300 text-ink' };
  return { card: 'border-transparent', pill: 'bg-gray-100 text-muted' };
}

export default function OrderCard({
  order,
  now,
  action,
  actionClass,
  cancelling,
  cancelError,
  disabled,
  onAdvance,
  onQuick,
  onCollect,
  onPrint,
  onAskCancel,
  onCancel,
  onCloseCancel,
}: {
  order: Order;
  now: number;
  action: string;
  actionClass: string;
  cancelling: boolean;
  cancelError: string | null;
  disabled: boolean;
  onAdvance: () => void;
  onQuick: (() => void) | undefined;
  onCollect: () => void;
  onPrint: () => void;
  onAskCancel: () => void;
  onCancel: (reason: string, adminCode?: string, again?: boolean) => void;
  onCloseCancel: () => void;
}) {
  const minutes = Math.max(0, Math.floor((now - order.createdAt) / 60_000));
  const tone = age(minutes);
  return (
    <article className={`shadow-card rounded-2xl border-2 bg-white p-3 ${tone.card}`}>
      <p className="flex items-center gap-1">
        <span className="text-[28px] leading-none font-extrabold tabular-nums">
          #{order.orderNo}
        </span>{' '}
        <span className="rounded-lg bg-brand-soft px-2 py-0.5 font-bold text-brand">
          {order.tableName ?? 'Mang đi'}
        </span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-sm font-semibold ${tone.pill}`}>
          {minutes >= 10
            ? `Trễ ${String(minutes)} phút`
            : minutes >= 2
              ? `${String(minutes)} phút`
              : 'Vừa xong'}
        </span>
      </p>
      {order.nickname && <p className="text-sm text-muted">{order.nickname}</p>}
      <ul className="my-2 space-y-2">
        {order.items.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand font-extrabold text-cream">
              {line.quantity}
            </span>{' '}
            <span className="min-w-0">
              <span className="block text-[17px] leading-7 font-bold">{line.name}</span>
              {line.options.length > 0 && (
                <span className="block text-sm text-muted">
                  {line.options.map((o) => o.name).join(', ')}
                </span>
              )}
              {line.note && (
                <em className="mt-1 block rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold not-italic">
                  Ghi chú: {line.note}
                </em>
              )}
            </span>
          </li>
        ))}
      </ul>
      {order.note && (
        <p className="mb-2 rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold">
          Ghi chú đơn: {order.note}
        </p>
      )}
      <div className="flex items-center gap-2 border-t pt-2">
        <span className="grow font-bold tabular-nums">
          {money(order.total)}
          {order.paymentStatus === 'PAID' && (
            <span className="ml-2 rounded-full bg-green-100 px-2 text-sm text-green-800">
              Đã trả
            </span>
          )}
        </span>
        <button
          className="grid size-12 place-items-center rounded-xl border bg-white"
          aria-label={`In phiếu pha chế đơn ${String(order.orderNo)}`}
          onClick={onPrint}
        >
          <Icon name="print" />
        </button>
        {order.status === 'PENDING' ? (
          <button
            className="min-h-12 rounded-xl border bg-white px-3 text-sm font-semibold whitespace-nowrap"
            aria-expanded={cancelling}
            onClick={onAskCancel}
          >
            Từ chối
          </button>
        ) : (
          <button
            className="grid size-12 place-items-center rounded-xl border bg-white text-xl font-bold"
            aria-label={`Hủy đơn ${String(order.orderNo)}`}
            aria-expanded={cancelling}
            onClick={onAskCancel}
          >
            ⋯
          </button>
        )}
      </div>
      {order.status !== 'PENDING' && order.paymentStatus === 'UNPAID' && order.total > 0 && (
        <button
          className="mt-2 min-h-12 w-full rounded-xl border-2 border-brand bg-white font-bold text-brand"
          onClick={onCollect}
        >
          Chưa trả · Thu
        </button>
      )}
      <div className="mt-2 flex gap-2">
        <button
          className={`min-h-14 grow rounded-xl text-lg font-extrabold text-white transition active:scale-[.97] disabled:opacity-60 ${actionClass}`}
          disabled={disabled}
          onClick={onAdvance}
        >
          {action}
        </button>
        {onQuick && (
          <button
            className="min-h-14 rounded-xl border-2 border-brand bg-white px-3 font-bold text-brand disabled:opacity-60"
            disabled={disabled}
            onClick={onQuick}
          >
            Pha xong
          </button>
        )}
      </div>
      {cancelling && (
        <CancelSheet
          title={`Hủy đơn #${String(order.orderNo)} · ${order.tableName ?? 'Mang đi'}`}
          needsAdmin={order.status === 'PREPARING' || order.status === 'READY'}
          canRedo={order.paymentStatus !== 'PAID'}
          error={cancelError}
          busy={disabled}
          onCancel={onCancel}
          onClose={onCloseCancel}
        />
      )}
    </article>
  );
}
