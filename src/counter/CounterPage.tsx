import { useEffect, useMemo, useState } from 'react';
import type { Board, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { api, ApiError, errorText, money } from '../api';
import { useLive } from '../useLive';
import CheckoutPanel from './CheckoutPanel';
import NewOrder from './NewOrder';
import ScanDelivery from './ScanDelivery';
import PrintSlip, { type PrintRequest } from './PrintSlip';
import ShopPanel from './ShopPanel';
import { useBell } from './useBell';

// Chưa đăng nhập, hoặc máy đã bị thu hồi.
const NO_ACCESS = ['HC-AUTH-101', 'HC-AUTH-105'];

type Tab = 'orders' | 'new' | 'checkout';
const TABS: [Tab, string][] = [
  ['orders', 'Đơn'],
  ['new', 'Tạo đơn'],
  ['checkout', 'Bàn và thu tiền'],
];

const COLUMNS: { status: OrderStatus; title: string; next: OrderStatus; action: string }[] = [
  { status: 'PENDING', title: 'Đơn mới', next: 'CONFIRMED', action: 'Nhận' },
  { status: 'CONFIRMED', title: 'Chờ pha', next: 'PREPARING', action: 'Bắt đầu' },
  { status: 'PREPARING', title: 'Đang pha', next: 'READY', action: 'Xong' },
  { status: 'READY', title: 'Chờ giao', next: 'SERVED', action: 'Đã giao' },
];

const REJECT_REASONS = [
  ['OUT_OF_STOCK', 'Hết món'],
  ['NO_CUSTOMER', 'Không có khách'],
  ['SHOP_CLOSED', 'Quán đóng'],
] as const;

/** Chờ quá 2 phút và quá 10 phút đổi màu viền, kèm số phút (SPEC-UX-01 §4). */
const waiting = (minutes: number) =>
  minutes >= 10 ? 'border-2 border-red-600' : minutes >= 2 ? 'border-2 border-amber-500' : '';

/** Cài lên máy tính bảng (FR-15): chỉ màn quầy khai báo manifest, máy khách thì không. */
function useInstallable() {
  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    document.head.append(link);
    return () => {
      link.remove();
    };
  }, []);
}

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, everyMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [everyMs]);
  return now;
}

export default function CounterPage() {
  const [session, setSession] = useState(0);
  useInstallable();
  return (
    <CounterBoard
      key={session}
      onLogin={() => {
        setSession((s) => s + 1);
      }}
    />
  );
}

function CounterBoard({ onLogin }: { onLogin: () => void }) {
  const [panel, setPanel] = useState(false);
  const [tab, setTab] = useState<Tab>('orders');
  const [version, setVersion] = useState(0);
  const [menuVersion, setMenuVersion] = useState(0);
  const board = useLive({
    role: 'counter',
    load: () => api<Board>('/counter/board'),
    pollMs: 5_000,
    connectedPollMs: 60_000,
    stopOn: NO_ACCESS,
    onMessage: (type) => {
      setVersion((v) => v + 1);
      if (type === 'menu.changed' || type === 'resync') setMenuVersion((v) => v + 1);
    },
  });
  const [message, setMessage] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const now = useNow(15_000);
  const pending = useMemo(
    // Chuông cho đơn mới và cả khi khách gọi.
    () =>
      board.data
        ? [
            ...board.data.orders.filter((o) => o.status === 'PENDING').map((o) => o.id),
            ...board.data.calls.map((c) => c.id),
          ]
        : null,
    [board.data],
  );
  const bell = useBell(pending);
  const [print, setPrint] = useState<PrintRequest | null>(null);

  if (board.failure instanceof ApiError && NO_ACCESS.includes(board.failure.code)) {
    const revoked = board.failure.code === 'HC-AUTH-105';
    return <Activate notice={revoked ? board.failure.message : null} onDone={onLogin} />;
  }

  const move = async (order: Order, to: OrderStatus, reason?: string, adminCode?: string) => {
    setMessage(null);
    try {
      if (adminCode) await api('/admin/elevate', { json: { code: adminCode } });
      await api(`/counter/orders/${order.id}/transition`, {
        json: { from: order.status, to, reason },
      });
    } catch (error) {
      setMessage(errorText(error));
    }
    if (adminCode) await api('/admin/lock', { method: 'POST' }).catch(() => undefined);
    setRejecting(null);
    await board.refresh();
  };

  return (
    <main className="space-y-3 p-4">
      <header className="bg-hero -mx-4 -mt-4 flex flex-wrap items-center gap-3 rounded-b-3xl px-4 py-3 font-semibold text-cream">
        <img src="/icon-192.png" alt="" className="size-11 rounded-lg" />
        <span className="font-display text-xl">Quầy</span>
        <nav className="flex gap-1 font-normal">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              className={`min-h-12 rounded-xl px-4 ${tab === id ? 'bg-cream font-bold text-brand' : 'border border-cream/40 bg-transparent'}`}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => {
                setTab(id);
                setPanel(false);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <span>{board.connected ? '● Đang kết nối' : '○ Kết nối chậm, đang tự cập nhật.'}</span>
        {!bell.on && (
          <button
            className="ml-auto min-h-12 rounded-xl bg-amber-300 px-4 text-ink"
            onClick={bell.enable}
          >
            Bật chuông
          </button>
        )}
        {bell.on && (
          <button
            className={`ml-auto min-h-12 rounded-xl border border-cream/40 px-4 font-normal ${bell.muted ? 'bg-amber-300 text-ink' : 'bg-transparent'}`}
            aria-pressed={bell.muted}
            onClick={bell.toggleMute}
          >
            {bell.muted ? 'Chuông đang tắt' : 'Chuông đang bật'}
          </button>
        )}
        <button
          className={`min-h-12 rounded-xl px-4 ${panel ? 'bg-cream font-bold text-brand' : 'border border-cream/40 bg-transparent'}`}
          aria-expanded={panel}
          onClick={() => {
            setPanel((open) => !open);
          }}
        >
          Thực đơn
        </button>
      </header>
      {board.data && !board.data.acceptingOrders && (
        <p className="rounded-xl bg-amber-100 p-2">Đang ngừng nhận đơn QR.</p>
      )}
      {board.data && board.data.lowStock.length > 0 && (
        <p className="rounded-xl bg-amber-100 p-2">Sắp hết: {board.data.lowStock.join(', ')}.</p>
      )}
      {panel && board.data && (
        <ShopPanel accepting={board.data.acceptingOrders} version={menuVersion} />
      )}
      {message && <p role="status">{message}</p>}
      {board.failure !== null && <p role="alert">{errorText(board.failure)}</p>}
      {board.data?.calls.map((call) => (
        <p
          key={call.id}
          className="flex gap-3 rounded-xl border-2 border-amber-500 bg-amber-100 p-2"
        >
          <span className="grow font-semibold">
            {call.tableName}: {call.kind === 'BILL' ? 'xin tính tiền' : 'gọi nhân viên'}
          </span>
          <button
            className="rounded-xl border bg-white px-4 py-1"
            onClick={() => {
              api(`/counter/calls/${call.id}/done`, { method: 'POST' }).then(
                () => board.refresh(),
                (error: unknown) => {
                  setMessage(errorText(error));
                },
              );
            }}
          >
            Đã xử lý
          </button>
        </p>
      ))}
      {print && (
        <PrintSlip
          request={print}
          onClose={() => {
            setPrint(null);
          }}
        />
      )}
      {/* Mở bảng thực đơn chỉ ẩn đi, để không mất giỏ đang nhập hay phiếu đang thu. */}
      <div className={panel ? 'hidden' : ''}>
        {tab === 'new' && <NewOrder version={version} />}
        {tab === 'checkout' && <CheckoutPanel version={version} />}
      </div>
      {!panel && tab === 'orders' && board.data && (
        <ScanDelivery orders={board.data.orders} onServe={(o) => void move(o, 'SERVED')} />
      )}
      <div className={`gap-3 md:grid-cols-4 ${tab === 'orders' && !panel ? 'grid' : 'hidden'}`}>
        {COLUMNS.map((column) => (
          <section
            key={column.status}
            aria-label={column.title}
            className="min-h-64 space-y-2 rounded-3xl bg-brand-soft/60 p-2"
          >
            <h2 className="font-display flex items-center justify-between px-2 pt-1 text-xl font-bold text-brand">
              {column.title}
              <span className="grid min-w-8 place-items-center rounded-full bg-brand px-2 font-sans text-sm text-cream">
                {board.data?.orders.filter((o) => o.status === column.status).length}
              </span>
            </h2>
            {board.data?.orders
              .filter((o) => o.status === column.status)
              .map((order) => (
                <article
                  key={order.id}
                  className={`shadow-card rounded-2xl border bg-white p-3 ${waiting((now - order.createdAt) / 60_000)}`}
                >
                  <p className="flex items-baseline justify-between text-2xl font-bold">
                    <span>
                      #{order.orderNo} {order.tableName ?? 'Mang đi'}
                    </span>
                    <span className="text-base font-normal">
                      {Math.max(0, Math.floor((now - order.createdAt) / 60_000))} phút
                    </span>
                  </p>
                  <ul className="my-1 text-lg">
                    {order.items.map((line, i) => (
                      <li key={i}>
                        <strong className="text-brand">{line.quantity}</strong> {line.name}{' '}
                        {line.options.map((o) => o.name).join(', ')}
                        {line.note && <em className="block text-sm">Ghi chú: {line.note}</em>}
                      </li>
                    ))}
                  </ul>
                  <p className="flex justify-between">
                    <span>{money(order.total)}</span>
                    <button
                      className="text-sm underline"
                      aria-label={`In phiếu pha chế đơn ${String(order.orderNo)}`}
                      onClick={() => {
                        setPrint({ path: `orders/${order.id}`, kind: 'kitchen' });
                      }}
                    >
                      In phiếu pha
                    </button>
                  </p>
                  <div className="mt-2 flex gap-2">
                    {order.status === 'PENDING' && (
                      <button
                        className="min-h-14 rounded-xl border px-4"
                        aria-expanded={rejecting === order.id}
                        onClick={() => {
                          setRejecting(rejecting === order.id ? null : order.id);
                        }}
                      >
                        Từ chối
                      </button>
                    )}
                    <button
                      className="min-h-14 grow rounded-xl bg-brand px-4 text-lg font-semibold text-cream"
                      onClick={() => void move(order, column.next)}
                    >
                      {column.action}
                    </button>
                  </div>
                  {order.status !== 'PENDING' && (
                    <button
                      className="mt-2 text-sm underline"
                      aria-label={`Hủy đơn ${String(order.orderNo)}`}
                      aria-expanded={rejecting === order.id}
                      onClick={() => {
                        setRejecting(rejecting === order.id ? null : order.id);
                      }}
                    >
                      Hủy đơn
                    </button>
                  )}
                  {rejecting === order.id && (
                    <CancelForm
                      needsAdmin={order.status === 'PREPARING' || order.status === 'READY'}
                      onCancel={(reason, adminCode) =>
                        void move(order, 'CANCELLED', reason, adminCode)
                      }
                    />
                  )}
                </article>
              ))}
          </section>
        ))}
      </div>
    </main>
  );
}

// Đăng nhập thử bằng token chỉ có ở cục bộ; server cũng chặn ở nơi khác.
const DEV_LOGIN = location.hostname === 'localhost';

function Activate({ notice, onDone }: { notice: string | null; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('Máy quầy');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState<string | null>(notice);
  const submit = (path: string, json: unknown) => {
    api(path, { json }).then(onDone, (error: unknown) => {
      setMessage(errorText(error));
    });
  };
  return (
    <main className="shadow-card mx-auto my-8 max-w-sm space-y-6 rounded-3xl bg-white p-6">
      <img src="/icon-192.png" alt="" className="mx-auto size-24 rounded-3xl" />
      {message && <p role="alert">{message}</p>}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit('/device/activate', { code, label });
        }}
      >
        <h1 className="font-display text-center text-2xl font-bold text-brand">
          Kích hoạt máy quầy
        </h1>
        <label className="block">
          Mã kích hoạt
          <input
            className="mt-1 w-full rounded-xl border p-2 uppercase"
            autoCapitalize="characters"
            autoComplete="off"
            required
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
          />
        </label>
        <label className="block">
          Tên máy
          <input
            className="mt-1 w-full rounded-xl border p-2"
            required
            maxLength={40}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
        </label>
        <button className="bg-hero min-h-12 w-full rounded-2xl font-extrabold text-cream">
          Kích hoạt
        </button>
        <p className="text-sm">Chủ quán tạo mã ở trang /chu trên điện thoại của mình.</p>
      </form>
      {DEV_LOGIN && (
        <form
          className="space-y-3 border-t pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit('/dev/counter-login', { token });
          }}
        >
          <label className="block">
            Token quầy (chỉ để thử)
            <input
              className="mt-1 w-full rounded-xl border p-2"
              type="password"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
              }}
            />
          </label>
          <button className="w-full rounded-xl border py-2">Vào quầy</button>
        </form>
      )}
    </main>
  );
}

/** Mọi lần hủy có lý do; đơn đã bắt đầu pha cần mã admin (BR-09). */
function CancelForm({
  needsAdmin,
  onCancel,
}: {
  needsAdmin: boolean;
  onCancel: (reason: string, adminCode?: string) => void;
}) {
  const [code, setCode] = useState('');
  const [other, setOther] = useState('');
  const locked = needsAdmin && !/^\d{6}$/.test(code);
  const cancel = (reason: string) => {
    onCancel(reason, needsAdmin ? code : undefined);
  };
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Lý do hủy">
      {needsAdmin && (
        <input
          className="w-full rounded-xl border px-2 py-1"
          aria-label="Mã admin để hủy"
          placeholder="Mã admin"
          type="password"
          inputMode="numeric"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
          }}
        />
      )}
      {REJECT_REASONS.map(([reason, label]) => (
        <button
          key={reason}
          className="rounded-xl border border-red-600 px-3 py-2 disabled:opacity-40"
          disabled={locked}
          onClick={() => {
            cancel(reason);
          }}
        >
          {label}
        </button>
      ))}
      <input
        className="grow rounded-xl border px-2"
        aria-label="Lý do khác"
        placeholder="Lý do khác"
        maxLength={200}
        value={other}
        onChange={(e) => {
          setOther(e.target.value);
        }}
      />
      <button
        className="rounded-xl border border-red-600 px-3 py-2 disabled:opacity-40"
        disabled={locked || other.trim() === ''}
        onClick={() => {
          cancel(`OTHER:${other.trim()}`);
        }}
      >
        Hủy vì lý do khác
      </button>
    </div>
  );
}
