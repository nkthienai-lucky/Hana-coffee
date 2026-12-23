import qrcode from 'qrcode-generator';
import { parseMoney } from '../../shared/price';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Board, Checkout, Order, Payment } from '../../shared/api';
import { api, errorText, money } from '../api';
import Sheet from '../Sheet';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, field } from '../ui';
import ShiftBar from './ShiftBar';
import PrintSlip, { type PrintRequest } from './PrintSlip';

type Table = Checkout['tables'][number];
export const TAKEAWAY = 'takeaway';

const due = (orders: Order[]) =>
  orders
    .filter((o) => o.status !== 'CANCELLED' && o.paymentStatus === 'UNPAID')
    .reduce((sum, o) => sum + o.total, 0);

const owed = (orders: Order[]) =>
  orders.filter((o) => o.paymentStatus === 'REFUND_DUE').reduce((sum, o) => sum + o.total, 0);

function tableState(table: Table): string {
  if (!table.session) return 'Trống';
  if (owed(table.orders)) return `Cần hoàn ${money(owed(table.orders))}`;
  return due(table.orders) ? money(due(table.orders)) : 'Đã trả';
}

const PAY_LABEL: Record<Order['paymentStatus'], string> = {
  UNPAID: 'Chưa trả',
  PAID: 'Đã trả',
  REFUND_DUE: 'Cần hoàn tiền',
  REFUNDED: 'Đã hoàn',
};

function qrImage(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(6, 12);
}

/** Bàn, thu tiền và đóng bàn (FR-07, FR-08, FR-22). */
export default function CheckoutPanel({
  active,
  version,
  calls,
  selected,
  pickedOrder,
  focus,
  onSelect,
  onAddItems,
}: {
  active: boolean;
  version: number;
  calls: Board['calls'];
  /** Id bàn, `TAKEAWAY`, hoặc tên bàn khi mở từ lời gọi. */
  selected: string | null;
  /** Đơn mang đi được tick sẵn khi mở từ thẻ đơn. */
  pickedOrder: string | undefined;
  /** Đổi mỗi lần được mở từ nơi khác. */
  focus: number;
  onSelect: (id: string) => void;
  onAddItems: (tableId: string) => void;
}) {
  const [data, setData] = useState<Checkout | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [print, setPrint] = useState<PrintRequest | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const load = useCallback(() => {
    api<Checkout>('/counter/tables').then(setData, (error: unknown) => {
      setMessage(errorText(error));
    });
  }, []);
  useEffect(load, [load, version, active]);

  const run = async (path: string, json?: unknown) => {
    setBusy(true);
    setMessage(null);
    try {
      await api(`/counter/${path}`, { method: 'POST', json });
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      load();
      setBusy(false);
    }
  };

  const refund = async (order: Order) => {
    setMessage(null);
    setBusy(true);
    try {
      await api('/admin/elevate', { json: { code } });
    } catch (error) {
      setMessage(errorText(error));
      setBusy(false);
      return;
    }
    setCode('');
    await run(`orders/${order.id}/refunded`);
    await api('/admin/lock', { method: 'POST' }).catch(() => undefined);
  };

  // Rời màn rồi quay lại thì bỏ các ô đã tick, để không thu gộp nhầm hai khách mang đi.
  const [visit, setVisit] = useState({ active, n: 0 });
  if (visit.active !== active) setVisit({ active, n: visit.n + (active ? 1 : 0) });

  if (!data) return <p>{message ?? 'Đang tải…'}</p>;
  const table = data.tables.find((t) => t.id === selected || t.name === selected) ?? null;
  const orders = selected === TAKEAWAY ? data.takeaway : (table?.orders ?? []);

  const seated = (openedAt: number) => Math.max(0, Math.floor((now - openedAt) / 60_000));
  const tile = (t: Table) => {
    if (!t.session) return 'border-dashed border-line bg-white';
    if (owed(t.orders)) return 'border-red-700 bg-red-100 text-red-900';
    if (due(t.orders)) return 'border-transparent bg-hero text-cream';
    return 'border-transparent bg-green-700 text-white';
  };
  const pick = (id: string) => {
    onSelect(id);
    setMessage(null);
  };

  return (
    <section
      className="grid gap-3 md:h-full md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:grid-rows-[auto_minmax(0,1fr)]"
      aria-label="Bàn và thu tiền"
    >
      <div className="md:col-span-2">{active && <ShiftBar />}</div>
      <ul className="grid min-h-0 grid-cols-3 content-start gap-2 overflow-y-auto p-1">
        {data.tables.map((t) => (
          <li key={t.id}>
            <button
              className={`flex min-h-30 w-full flex-col items-center justify-center rounded-3xl border-2 p-2 ${tile(t)} ${table?.id === t.id ? 'ring-4 ring-amber-400' : ''}`}
              onClick={() => {
                pick(t.id);
              }}
            >
              <span className="font-display text-2xl font-bold">{t.name}</span>
              <span className="text-sm font-extrabold">{tableState(t)}</span>
              {t.session && (
                <span className="text-xs opacity-80">{seated(t.session.openedAt)} phút</span>
              )}
              {calls.some((c) => c.tableName === t.name) && (
                <span className="mt-1 rounded-full bg-amber-300 px-2 text-xs font-bold text-ink">
                  Đang gọi
                </span>
              )}
            </button>
          </li>
        ))}
        <li className="col-span-3">
          <button
            className={`shadow-card flex min-h-14 w-full items-center justify-between rounded-2xl bg-white px-4 font-semibold ${selected === TAKEAWAY ? 'ring-4 ring-amber-400' : ''}`}
            onClick={() => {
              pick(TAKEAWAY);
            }}
          >
            <span>Mang đi cần xử lý</span>
            <span>{data.takeaway.length}</span>
          </button>
        </li>
      </ul>

      <div className="min-h-0 space-y-3 overflow-y-auto">
        {message && (
          <p role="alert" className="rounded-2xl bg-red-100 p-3 font-semibold text-red-900">
            {message}
          </p>
        )}
        {selected === null && <EmptyState>Chọn một bàn để xem phiếu tính tiền.</EmptyState>}
        {selected !== null && (
          <Bill
            key={`bill-${selected}-${String(focus)}-${String(visit.n)}`}
            title={table?.name ?? 'Mang đi cần xử lý'}
            minutes={table?.session ? seated(table.session.openedAt) : null}
            orders={orders}
            payments={data.payments.filter((p) =>
              p.orderIds.some((id) => orders.some((o) => o.id === id)),
            )}
            busy={busy}
            run={run}
            takeaway={selected === TAKEAWAY}
            pickedOrder={pickedOrder}
          />
        )}
        {table && (
          <button
            className={`${btnSecondary} w-full border-2 border-brand text-brand`}
            onClick={() => {
              onAddItems(table.id);
            }}
          >
            + Thêm món cho {table.name}
          </button>
        )}
        {(orders.length > 0 || table?.session) && (
          <div className="flex flex-wrap items-start gap-2">
            {orders.length > 0 &&
              (table?.session ? (
                <button
                  className={btnSecondary}
                  onClick={() => {
                    setPrint({ path: `sessions/${table.session?.id ?? ''}`, kind: 'bill' });
                  }}
                >
                  In phiếu tạm tính
                </button>
              ) : (
                orders.map((o) => (
                  <button
                    key={o.id}
                    className={btnSecondary}
                    onClick={() => {
                      setPrint({ path: `orders/${o.id}`, kind: 'bill' });
                    }}
                  >
                    In phiếu đơn #{o.orderNo}
                  </button>
                ))
              ))}
            <Discount key={`discount-${selected ?? ''}`} orders={orders} onDone={load} />
            {table?.session && <TableActions table={table} tables={data.tables} run={run} />}
          </div>
        )}
        {print && (
          <PrintSlip
            request={print}
            onClose={() => {
              setPrint(null);
            }}
          />
        )}
        {owed(orders) > 0 && (
          <div className="space-y-2 rounded-2xl border-2 border-red-700 bg-white p-4">
            <p className="font-semibold">
              Hoàn tiền cho khách ngoài app, rồi nhập mã admin và ghi từng đơn.
            </p>
            <input
              className={field}
              aria-label="Mã admin để ghi đã hoàn"
              placeholder="Mã admin"
              type="password"
              inputMode="numeric"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
              }}
            />
            {orders
              .filter((o) => o.paymentStatus === 'REFUND_DUE')
              .map((o) => (
                <button
                  key={o.id}
                  className={`${btnDanger} w-full`}
                  disabled={busy || !/^\d{6}$/.test(code)}
                  onClick={() => void refund(o)}
                >
                  Đã hoàn {money(o.total)} cho đơn #{o.orderNo}
                </button>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Bill({
  title,
  minutes,
  orders,
  payments,
  busy,
  run,
  takeaway,
  pickedOrder,
}: {
  title: string;
  minutes: number | null;
  orders: Order[];
  payments: Payment[];
  busy: boolean;
  run: (path: string, json?: unknown) => Promise<void>;
  takeaway: boolean;
  pickedOrder: string | undefined;
}) {
  // Bàn: thu cả bàn. Mang đi: mỗi đơn một khách, nên chỉ thu đơn được tick.
  const [ticks, setTicks] = useState<Record<string, boolean>>(
    pickedOrder ? { [pickedOrder]: true } : {},
  );
  const ticked = (id: string) => ticks[id] ?? !takeaway;
  const first = payments[0]?.id;
  const paying = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first) paying.current?.scrollIntoView({ block: 'nearest' });
  }, [first]);
  const waiting = new Set(payments.flatMap((p) => p.orderIds));
  const payable = orders.filter(
    (o) =>
      o.status !== 'CANCELLED' && o.paymentStatus === 'UNPAID' && o.total > 0 && !waiting.has(o.id),
  );
  const chosen = payable.filter((o) => ticked(o.id));
  const total = chosen.reduce((sum, o) => sum + o.total, 0);
  const pay = (method: Payment['method']) =>
    void run('payments', { orderIds: chosen.map((o) => o.id), method });

  return (
    <div className="shadow-card space-y-3 rounded-3xl bg-white p-5">
      <h2 className="font-display flex items-baseline justify-between text-2xl font-bold text-brand">
        {title}
        {minutes !== null && (
          <span className="font-sans text-sm font-semibold text-muted">Ngồi {minutes} phút</span>
        )}
      </h2>
      <p className="text-sm">Phiếu tạm tính — không phải hóa đơn</p>
      {orders.length === 0 && <p>Chưa có đơn.</p>}
      {orders.map((order) => (
        <label key={order.id} className="flex min-h-12 gap-3 border-t pt-2">
          {payable.includes(order) && (
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-brand"
              checked={ticked(order.id)}
              onChange={(e) => {
                setTicks({ ...ticks, [order.id]: e.target.checked });
              }}
            />
          )}
          <span className="grow">
            <span className="font-semibold">Đơn #{order.orderNo}</span>
            {order.status === 'CANCELLED' ? ' · Đã hủy' : ` · ${PAY_LABEL[order.paymentStatus]}`}
            {order.items.map((line, i) => (
              <span key={i} className="block">
                {line.quantity} {line.name} {line.options.map((o) => o.name).join(', ')} ·{' '}
                {money(line.unitPrice * line.quantity)}
              </span>
            ))}
          </span>
          <span className="text-right">
            {order.discount > 0 && (
              <span className="block text-sm">
                {order.promotionName} −{money(order.discount)}
              </span>
            )}
            {money(order.total)}
          </span>
        </label>
      ))}

      {payable.length > 0 && chosen.length === 0 && (
        <p className="rounded-2xl bg-amber-100 p-3 font-semibold">Chọn đơn khách đang trả.</p>
      )}
      {chosen.length > 0 && (
        <div className="sticky bottom-0 space-y-2 border-t bg-white py-2">
          <p className="flex items-baseline justify-between text-lg font-semibold">
            Cần thu{' '}
            <span className="text-4xl font-extrabold text-brand tabular-nums">{money(total)}</span>
          </p>
          <div className="flex gap-2">
            <button
              className={`${btnPrimary} min-h-16 grow text-xl`}
              disabled={busy}
              onClick={() => {
                pay('CASH');
              }}
            >
              Tiền mặt
            </button>
            <button
              className="min-h-16 grow rounded-2xl border-2 border-brand text-xl font-extrabold text-brand disabled:opacity-50"
              disabled={busy}
              onClick={() => {
                pay('BANK_MANUAL');
              }}
            >
              Chuyển khoản
            </button>
          </div>
        </div>
      )}

      {payments.map((payment) => (
        <div
          key={payment.id}
          ref={payment.id === first ? paying : undefined}
          className="space-y-3 rounded-2xl border-2 border-brand p-4"
        >
          <p className="text-lg font-extrabold">
            {payment.method === 'CASH' ? 'Thu tiền mặt' : `Chuyển khoản · ${payment.payCode}`}
          </p>
          {payment.vietQr && (
            <div className="flex flex-wrap items-center gap-3">
              <img className="size-60" src={qrImage(payment.vietQr)} alt="Mã VietQR" />
              <p className="min-w-40 flex-1 text-sm">
                Chỉ bấm khi app ngân hàng của quán báo tiền vào. Ảnh của khách không phải bằng
                chứng.
              </p>
            </div>
          )}
          {payment.method === 'CASH' && <Change amount={payment.amount} />}
          <div className="flex gap-2">
            <button
              className={`${btnPrimary} min-h-16 grow text-xl`}
              disabled={busy}
              onClick={() => void run(`payments/${payment.id}/confirm`, {})}
            >
              Đã nhận {money(payment.amount)}
            </button>
            <button
              className={btnSecondary}
              disabled={busy}
              onClick={() => void run(`payments/${payment.id}/void`)}
            >
              Đổi cách trả
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Tính tiền thối để nhân viên khỏi nhẩm; không gửi lên server. */
function Change({ amount }: { amount: number }) {
  const [given, setGiven] = useState<number | null>(null);
  const notes = [50_000, 100_000, 200_000, 500_000].filter((n) => n > amount);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Khách đưa">
        {[amount, ...notes].map((value) => (
          <button
            key={value}
            className={`min-h-12 rounded-full border px-4 font-semibold ${given === value ? 'bg-brand text-cream' : 'bg-white'}`}
            aria-pressed={given === value}
            onClick={() => {
              setGiven(value);
            }}
          >
            {value === amount ? 'Đưa đủ' : money(value)}
          </button>
        ))}
      </div>
      {given !== null && (
        <p className="text-2xl font-extrabold">Thối lại: {money(given - amount)}</p>
      )}
    </div>
  );
}

function TableActions({
  table,
  tables,
  run,
}: {
  table: Table;
  tables: Table[];
  run: (path: string, json?: unknown) => Promise<void>;
}) {
  const session = table.session?.id ?? '';
  // Cùng điều kiện với server (BR-24), để nói trước vì sao chưa đóng được.
  const live = table.orders.filter((o) => o.status !== 'CANCELLED');
  const blockers = [
    live.some((o) => o.status !== 'SERVED') && 'còn món chưa giao',
    live.some((o) => o.paymentStatus === 'UNPAID' && o.total > 0) && 'còn đơn chưa trả',
    table.orders.some((o) => o.paymentStatus === 'REFUND_DUE') && 'còn tiền chờ hoàn',
  ].filter(Boolean);
  return (
    <div className="contents">
      <select
        className="min-h-12 rounded-2xl border bg-white px-3 font-semibold"
        aria-label="Chuyển hoặc gộp bàn"
        value=""
        onChange={(e) => {
          const target = tables.find((t) => t.id === e.target.value);
          if (!target) return;
          const merge = target.session !== null;
          const ask = merge
            ? `Gộp ${table.name} vào ${target.name}?`
            : `Chuyển ${table.name} sang ${target.name}?`;
          if (confirm(ask)) {
            void run(`sessions/${session}/move`, { tableId: target.id, merge });
          }
        }}
      >
        <option value="">Chuyển hoặc gộp bàn…</option>
        {tables
          .filter((t) => t.id !== table.id)
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.session ? `Gộp vào ${t.name}` : `Sang ${t.name}`}
            </option>
          ))}
      </select>
      <button
        className={blockers.length ? btnSecondary : `${btnPrimary} min-h-16 w-full text-xl`}
        disabled={blockers.length > 0}
        onClick={() => void run(`sessions/${session}/close`)}
      >
        Đóng bàn
      </button>
      {blockers.length > 0 && (
        <p className="w-full text-sm font-semibold text-muted">
          Chưa đóng được: {blockers.join(', ')}.
        </p>
      )}
    </div>
  );
}

/** Giảm tay cần mã admin, chỉ cho đơn chưa trả (BR-27). */
function Discount({ orders, onDone }: { orders: Order[]; onDone: () => void }) {
  const [form, setForm] = useState({ orderId: '', amount: '', reason: 'REGULAR', code: '' });
  const [message, setMessage] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const open = orders.filter((o) => o.status !== 'CANCELLED' && o.paymentStatus === 'UNPAID');
  if (open.length === 0) return null;
  const orderId = open.some((o) => o.id === form.orderId) ? form.orderId : (open[0]?.id ?? '');

  const submit = async () => {
    setMessage(null);
    const amount = parseMoney(form.amount);
    if (amount === null) {
      setMessage('Số tiền giảm chưa đúng.');
      return;
    }
    try {
      await api('/admin/elevate', { json: { code: form.code } });
      await api(`/counter/orders/${orderId}/discount`, {
        json: { amount, reason: form.reason },
      });
      setForm({ ...form, amount: '', code: '' });
      setMessage('Đã giảm.');
      onDone();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      await api('/admin/lock', { method: 'POST' }).catch(() => undefined);
    }
  };

  return (
    <>
      <button
        className={btnSecondary}
        onClick={() => {
          setShown(true);
        }}
      >
        Giảm tay (cần mã admin)
      </button>
      {shown && (
        <Sheet
          label="Giảm tay"
          locked={false}
          onClose={() => {
            setShown(false);
          }}
        >
          <p className="font-display text-2xl font-bold text-brand">Giảm tay</p>
          <form
            className="space-y-3"
            aria-label="Giảm tay"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <select
              className={field}
              aria-label="Đơn được giảm"
              value={orderId}
              onChange={(e) => {
                setForm({ ...form, orderId: e.target.value });
              }}
            >
              {open.map((o) => (
                <option key={o.id} value={o.id}>
                  Đơn #{o.orderNo} · {money(o.subtotal)}
                </option>
              ))}
            </select>
            <input
              className={field}
              aria-label="Số tiền giảm"
              placeholder="Số tiền giảm"
              inputMode="numeric"
              required
              value={form.amount}
              onChange={(e) => {
                setForm({ ...form, amount: e.target.value });
              }}
            />
            <select
              className={field}
              aria-label="Lý do giảm"
              value={form.reason}
              onChange={(e) => {
                setForm({ ...form, reason: e.target.value });
              }}
            >
              <option value="REGULAR">Khách quen</option>
              <option value="COMPLAINT">Đền bù</option>
              <option value="OTHER">Khác</option>
            </select>
            <input
              className={field}
              aria-label="Mã admin để giảm"
              placeholder="Mã admin"
              type="password"
              inputMode="numeric"
              required
              value={form.code}
              onChange={(e) => {
                setForm({ ...form, code: e.target.value });
              }}
            />
            <button className={`${btnPrimary} w-full`}>Giảm</button>
          </form>
          {message && <p role="status">{message}</p>}
          <button
            className={`${btnSecondary} w-full`}
            onClick={() => {
              setShown(false);
            }}
          >
            Đóng
          </button>
        </Sheet>
      )}
    </>
  );
}
