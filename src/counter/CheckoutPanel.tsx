import qrcode from 'qrcode-generator';
import { parseMoney } from '../../shared/price';
import { useCallback, useEffect, useState } from 'react';
import type { Checkout, Order, Payment } from '../../shared/api';
import { api, errorText, money } from '../api';
import ShiftBar from './ShiftBar';
import PrintSlip, { type PrintRequest } from './PrintSlip';

type Table = Checkout['tables'][number];
const TAKEAWAY = 'takeaway';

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
export default function CheckoutPanel({ version }: { version: number }) {
  const [data, setData] = useState<Checkout | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [print, setPrint] = useState<PrintRequest | null>(null);

  const load = useCallback(() => {
    api<Checkout>('/counter/tables').then(setData, (error: unknown) => {
      setMessage(errorText(error));
    });
  }, []);
  useEffect(load, [load, version]);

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

  if (!data) return <p>{message ?? 'Đang tải…'}</p>;
  const table = data.tables.find((t) => t.id === selected) ?? null;
  const orders = selected === TAKEAWAY ? data.takeaway : (table?.orders ?? []);

  return (
    <section className="grid gap-4 md:grid-cols-[1fr_2fr]" aria-label="Bàn và thu tiền">
      <div className="md:col-span-2">
        <ShiftBar />
      </div>
      <ul className="grid grid-cols-2 content-start gap-3">
        {data.tables.map((t) => (
          <li key={t.id}>
            <button
              className={`shadow-card flex min-h-28 w-full flex-col items-center justify-center rounded-3xl border-2 p-3 ${t.session ? 'bg-hero text-cream' : 'bg-white'} ${selected === t.id ? 'border-amber-400' : 'border-transparent'}`}
              onClick={() => {
                setSelected(t.id);
                setMessage(null);
              }}
            >
              <span className="font-display text-2xl font-bold">{t.name}</span>
              <span className="text-sm font-semibold">{tableState(t)}</span>
            </button>
          </li>
        ))}
        <li className="col-span-2">
          <button
            className={`shadow-card flex min-h-14 w-full items-center justify-between rounded-2xl border-2 bg-white px-4 font-semibold ${selected === TAKEAWAY ? 'border-amber-400' : 'border-transparent'}`}
            onClick={() => {
              setSelected(TAKEAWAY);
              setMessage(null);
            }}
          >
            <span>Mang đi cần xử lý</span>
            <span>{data.takeaway.length}</span>
          </button>
        </li>
      </ul>

      <div className="space-y-3">
        {message && <p role="alert">{message}</p>}
        {selected === null && (
          <p className="rounded-3xl border-2 border-dashed p-10 text-center text-gray-600">
            Chọn một bàn để xem phiếu tính tiền.
          </p>
        )}
        {selected !== null && (
          <Bill
            key={`bill-${selected}`}
            title={table?.name ?? 'Mang đi cần xử lý'}
            orders={orders}
            payments={data.payments.filter((p) =>
              p.orderIds.some((id) => orders.some((o) => o.id === id)),
            )}
            busy={busy}
            run={run}
          />
        )}
        {orders.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {table?.session ? (
              <button
                className="rounded-xl border px-4 py-2"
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
                  className="rounded-xl border px-4 py-2"
                  onClick={() => {
                    setPrint({ path: `orders/${o.id}`, kind: 'bill' });
                  }}
                >
                  In phiếu đơn #{o.orderNo}
                </button>
              ))
            )}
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
        <Discount key={`discount-${selected ?? ''}`} orders={orders} onDone={load} />
        {table?.session && <TableActions table={table} tables={data.tables} run={run} />}
        {owed(orders) > 0 && (
          <div className="space-y-2 rounded-xl border border-red-600 p-3">
            <p>Hoàn tiền cho khách ngoài app, rồi nhập mã admin và ghi từng đơn.</p>
            <input
              className="rounded-xl border p-2"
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
                  className="block rounded-xl border px-4 py-2"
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
  orders,
  payments,
  busy,
  run,
}: {
  title: string;
  orders: Order[];
  payments: Payment[];
  busy: boolean;
  run: (path: string, json?: unknown) => Promise<void>;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const waiting = new Set(payments.flatMap((p) => p.orderIds));
  const payable = orders.filter(
    (o) =>
      o.status !== 'CANCELLED' && o.paymentStatus === 'UNPAID' && o.total > 0 && !waiting.has(o.id),
  );
  const chosen = payable.filter((o) => !skipped.includes(o.id));
  const total = chosen.reduce((sum, o) => sum + o.total, 0);
  const pay = (method: Payment['method']) =>
    void run('payments', { orderIds: chosen.map((o) => o.id), method });

  return (
    <div className="shadow-card space-y-3 rounded-3xl bg-white p-5">
      <h2 className="font-display text-2xl font-bold text-brand">{title}</h2>
      <p className="text-sm">Phiếu tạm tính — không phải hóa đơn</p>
      {orders.length === 0 && <p>Chưa có đơn.</p>}
      {orders.map((order) => (
        <label key={order.id} className="flex gap-2 border-t pt-2">
          {payable.includes(order) && (
            <input
              type="checkbox"
              checked={!skipped.includes(order.id)}
              onChange={(e) => {
                setSkipped(
                  e.target.checked
                    ? skipped.filter((id) => id !== order.id)
                    : [...skipped, order.id],
                );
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

      {chosen.length > 0 && (
        <div className="space-y-2 border-t pt-2">
          <p className="flex items-baseline justify-between text-lg font-semibold">
            Cần thu <span className="text-3xl font-extrabold text-brand">{money(total)}</span>
          </p>
          <div className="flex gap-2">
            <button
              className="bg-hero min-h-14 grow rounded-2xl text-lg font-extrabold text-cream disabled:opacity-50"
              disabled={busy}
              onClick={() => {
                pay('CASH');
              }}
            >
              Tiền mặt
            </button>
            <button
              className="bg-hero min-h-14 grow rounded-2xl text-lg font-extrabold text-cream disabled:opacity-50"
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
        <div key={payment.id} className="space-y-2 rounded-xl border-2 border-brand p-3">
          <p className="font-semibold">
            {payment.method === 'CASH' ? 'Thu tiền mặt' : `Chuyển khoản · ${payment.payCode}`}
          </p>
          {payment.vietQr && (
            <>
              <img className="w-56" src={qrImage(payment.vietQr)} alt="Mã VietQR" />
              <p className="text-sm">
                Chỉ bấm khi app ngân hàng của quán báo tiền vào. Ảnh của khách không phải bằng
                chứng.
              </p>
            </>
          )}
          <div className="flex gap-2">
            <button
              className="grow rounded-xl bg-brand py-3 text-white"
              disabled={busy}
              onClick={() => void run(`payments/${payment.id}/confirm`, {})}
            >
              Đã nhận {money(payment.amount)}
            </button>
            <button
              className="rounded-xl border px-4"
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
  return (
    <div className="flex flex-wrap gap-2">
      <select
        className="rounded-xl border p-2"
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
        className="rounded-xl border px-4 py-2"
        onClick={() => void run(`sessions/${session}/close`)}
      >
        Đóng bàn
      </button>
    </div>
  );
}

/** Giảm tay cần mã admin, chỉ cho đơn chưa trả (BR-27). */
function Discount({ orders, onDone }: { orders: Order[]; onDone: () => void }) {
  const [form, setForm] = useState({ orderId: '', amount: '', reason: 'REGULAR', code: '' });
  const [message, setMessage] = useState<string | null>(null);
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
    <details>
      <summary>Giảm tay (cần mã admin)</summary>
      <form
        className="mt-2 flex flex-wrap gap-2"
        aria-label="Giảm tay"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <select
          className="rounded-xl border p-2"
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
          className="w-32 rounded-xl border p-2"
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
          className="rounded-xl border p-2"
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
          className="w-32 rounded-xl border p-2"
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
        <button className="rounded-xl border px-4 py-2">Giảm</button>
      </form>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
