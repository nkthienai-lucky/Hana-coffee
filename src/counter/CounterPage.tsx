import { useEffect, useMemo, useRef, useState } from 'react';
import type { Board, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { api, ApiError, errorText } from '../api';
import Cup from '../Cup';
import { useLive } from '../useLive';
import CheckoutPanel, { TAKEAWAY } from './CheckoutPanel';
import NewOrder, { type Refill } from './NewOrder';
import ScanDelivery from './ScanDelivery';
import Activate from './Activate';
import Icon from './Icon';
import OrderCard from './OrderCard';
import PrintSlip, { type PrintRequest } from './PrintSlip';
import ShopPanel from './ShopPanel';
import { useBell } from './useBell';

// Chưa đăng nhập, hoặc máy đã bị thu hồi.
const NO_ACCESS = ['HC-AUTH-101', 'HC-AUTH-105'];

type Tab = 'orders' | 'new' | 'checkout';
const TABS = [
  ['orders', 'Đơn', 'orders'],
  ['new', 'Tạo đơn', 'plus'],
  ['checkout', 'Bàn và thu tiền', 'table'],
] as const;

const COLUMNS: {
  status: OrderStatus;
  title: string;
  next: OrderStatus;
  action: string;
  stripe: string;
  button: string;
  empty: string;
}[] = [
  {
    status: 'PENDING',
    title: 'Đơn mới',
    next: 'CONFIRMED',
    action: 'Nhận',
    stripe: 'border-amber-600',
    button: 'bg-amber-700',
    empty: 'Chưa có đơn mới',
  },
  {
    status: 'CONFIRMED',
    title: 'Chờ pha',
    next: 'PREPARING',
    action: 'Bắt đầu',
    stripe: 'border-sky-700',
    button: 'bg-sky-700',
    empty: 'Không có đơn chờ pha',
  },
  {
    status: 'PREPARING',
    title: 'Đang pha',
    next: 'READY',
    action: 'Xong',
    stripe: 'border-brand',
    button: 'bg-brand',
    empty: 'Chưa pha đơn nào',
  },
  {
    status: 'READY',
    title: 'Chờ giao',
    next: 'SERVED',
    action: 'Đã giao',
    stripe: 'border-green-700',
    button: 'bg-green-700',
    empty: 'Không có đơn chờ giao',
  },
];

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
  const [cancelError, setCancelError] = useState<string | null>(null);
  // Bàn của đơn đang tạo và phiếu đang xem nằm ở đây để đổi tab không mất.
  const [tableId, setTableId] = useState('');
  const [bill, setBill] = useState<{ id: string | null; orderId?: string | undefined; n: number }>({
    id: null,
    n: 0,
  });
  const [refill, setRefill] = useState<Refill | null>(null);
  // Chặn chạm đúp: đơn đang gửi bị khóa; thẻ vừa chuyển cột thì khóa cả bảng một nhịp.
  const sending = useRef(new Set<string>());
  const [busy, setBusy] = useState<string[]>([]);
  const [settling, setSettling] = useState(0);
  useEffect(() => {
    if (!settling) return;
    const timer = window.setTimeout(() => {
      setSettling(0);
    }, 600);
    return () => {
      window.clearTimeout(timer);
    };
  }, [settling]);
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

  const move = async (
    order: Order,
    steps: OrderStatus[],
    reason?: string,
    adminCode?: string,
  ): Promise<boolean> => {
    if (sending.current.has(order.id)) return false;
    sending.current.add(order.id);
    setBusy([...sending.current]);
    setMessage(null);
    setCancelError(null);
    let failed: string | null = null;
    let paid = false;
    try {
      if (adminCode) await api('/admin/elevate', { json: { code: adminCode } });
      let from = order.status;
      for (const to of steps) {
        const result = await api<{ order: Order }>(`/counter/orders/${order.id}/transition`, {
          json: { from, to, reason },
        });
        // Đơn vừa được trả ở nơi khác: hủy xong phải hoàn tiền, không làm lại đơn chưa trả.
        paid = result.order.paymentStatus === 'REFUND_DUE';
        from = to;
      }
    } catch (error) {
      failed = errorText(error);
    }
    if (adminCode) await api('/admin/lock', { method: 'POST' }).catch(() => undefined);
    // Sai mã admin thì giữ bảng hủy mở để nhập lại.
    // Báo cả ở đầu trang, phòng khi bảng hủy đã đóng trong lúc chờ.
    setMessage(failed);
    if (failed && steps[0] === 'CANCELLED') setCancelError(failed);
    else {
      setRejecting(null);
    }
    await board.refresh();
    sending.current.delete(order.id);
    setBusy([...sending.current]);
    setSettling((n) => n + 1);
    if (paid) setMessage('Đơn đã được trả tiền: hoàn lại cho khách, rồi tạo đơn mới nếu cần.');
    return failed === null && !paid;
  };

  const openBill = (id: string, orderId?: string) => {
    setBill((last) => ({ id, orderId, n: last.n + 1 }));
    setTab('checkout');
    setPanel(false);
  };
  const collect = (order: Order) => {
    openBill(order.tableId ?? TAKEAWAY, order.id);
  };
  const redo = (order: Order) => {
    setRefill((last) => ({ order, n: (last?.n ?? 0) + 1 }));
    setTableId(order.tableId ?? '');
    setTab('new');
  };

  const pendingCount = board.data?.orders.filter((o) => o.status === 'PENDING').length ?? 0;
  const pill = 'rounded-full px-3 py-1 text-sm font-semibold';

  return (
    <main className="flex h-dvh overflow-hidden">
      <div className="bg-brand-deep flex w-22 shrink-0 flex-col items-center gap-2 overflow-y-auto py-3 text-cream">
        <img src="/icon-192.png" alt="Quầy" className="mb-2 size-12 rounded-2xl" />
        <nav className="flex flex-col gap-2">
          {TABS.map(([id, label, icon]) => (
            <button
              key={id}
              className={`relative flex min-h-18 w-18 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-xs leading-tight font-semibold ${tab === id && !panel ? 'bg-cream text-brand' : ''}`}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => {
                setTab(id);
                setPanel(false);
              }}
            >
              <Icon name={icon} />
              {label}
              {id === 'orders' && pendingCount > 0 && (
                <span
                  className="absolute top-1 right-1 grid min-w-6 place-items-center rounded-full bg-amber-300 px-1 text-sm font-extrabold text-ink"
                  aria-hidden="true"
                >
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </nav>
        <button
          className={`mt-auto flex min-h-18 w-18 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold ${panel ? 'bg-cream text-brand' : 'border border-cream/30 bg-transparent'}`}
          aria-expanded={panel}
          onClick={() => {
            setPanel((open) => !open);
          }}
        >
          <Icon name="menu" />
          Thực đơn
        </button>
      </div>

      <div className="flex min-w-0 grow flex-col">
        <header className="flex min-h-16 flex-wrap items-center gap-2 border-b bg-white px-4 py-2">
          <h1 className="font-display text-2xl font-bold text-brand">
            {TABS.find(([id]) => id === tab)?.[1]}
          </h1>
          <span className="text-lg font-semibold text-muted tabular-nums">
            {new Date(now).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
          </span>
          <span
            className={`${pill} ${board.connected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
          >
            {board.connected ? '● Đã kết nối' : '○ Kết nối chậm, đang tự cập nhật.'}
          </span>
          {board.data && !board.data.acceptingOrders && (
            <span className={`${pill} bg-amber-200`}>Đang ngừng nhận đơn QR.</span>
          )}
          {board.data && board.data.lowStock.length > 0 && (
            <span className={`${pill} bg-amber-100`}>
              Sắp hết: {board.data.lowStock.join(', ')}.
            </span>
          )}
          <span className="ml-auto flex gap-2">
            {tab === 'orders' && board.data && (
              <ScanDelivery orders={board.data.orders} onServe={(o) => void move(o, ['SERVED'])} />
            )}
            {!bell.on && (
              <button
                className="flex min-h-12 animate-pulse items-center gap-2 rounded-2xl bg-amber-300 px-4 font-extrabold"
                onClick={bell.enable}
              >
                <Icon name="bell" />
                Bật chuông
              </button>
            )}
            {bell.on && (
              <button
                className={`flex min-h-12 items-center gap-2 rounded-2xl border px-4 font-semibold ${bell.muted ? 'bg-amber-300' : ''}`}
                aria-pressed={bell.muted}
                onClick={bell.toggleMute}
              >
                <Icon name="bell" />
                {bell.muted ? 'Chuông đang tắt' : 'Chuông đang bật'}
              </button>
            )}
          </span>
        </header>
        {board.data && board.data.calls.length > 0 && (
          <div className="flex max-h-40 shrink-0 flex-wrap gap-2 overflow-auto border-b bg-amber-50 px-4 py-2">
            {board.data.calls.map((call) => (
              <p
                key={call.id}
                className="flex animate-[pulse_1s_ease-in-out_2] items-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-100 py-1 pr-1 pl-4"
              >
                <button
                  className="min-h-12 text-lg font-extrabold underline decoration-amber-600 underline-offset-4"
                  title="Mở phiếu của bàn"
                  onClick={() => {
                    openBill(call.tableName);
                  }}
                >
                  {call.tableName}: {call.kind === 'BILL' ? 'xin tính tiền' : 'gọi nhân viên'}
                </button>
                <button
                  className="min-h-12 rounded-xl border bg-white px-3 font-semibold"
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
          </div>
        )}
        {message && (
          <p role="status" className="bg-amber-100 px-4 py-2 font-semibold">
            {message}
          </p>
        )}
        {board.failure !== null && (
          <p role="alert" className="bg-red-100 px-4 py-2 font-semibold">
            {errorText(board.failure)}
          </p>
        )}

        <div className="min-h-0 grow overflow-auto p-3">
          {/* Giữ cả hai trong trang để giỏ đang chọn không mất khi sang xem đơn mới. */}
          {board.data && (
            <div className={tab === 'new' ? 'h-full' : 'hidden'}>
              <NewOrder
                active={tab === 'new'}
                version={version}
                tableId={tableId}
                onTable={setTableId}
                refill={refill}
                onCollect={collect}
                onPrint={(order) => {
                  setPrint({ path: `orders/${order.id}`, kind: 'kitchen' });
                }}
              />
            </div>
          )}
          {board.data && (
            <div className={tab === 'checkout' ? 'h-full' : 'hidden'}>
              <CheckoutPanel
                active={tab === 'checkout'}
                version={version}
                calls={board.data.calls}
                selected={bill.id}
                pickedOrder={bill.orderId}
                focus={bill.n}
                onSelect={(id) => {
                  setBill((last) => ({ id, n: last.n }));
                }}
                onAddItems={(id) => {
                  setTableId(id);
                  setTab('new');
                }}
              />
            </div>
          )}
          <div className={`gap-3 md:h-full md:grid-cols-4 ${tab === 'orders' ? 'grid' : 'hidden'}`}>
            {COLUMNS.map((column) => {
              const orders = board.data?.orders.filter((o) => o.status === column.status) ?? [];
              return (
                <section
                  key={column.status}
                  aria-label={column.title}
                  className={`flex min-h-0 flex-col rounded-2xl border-t-4 bg-brand-soft/50 ${column.stripe}`}
                >
                  <h2 className="flex h-11 shrink-0 items-center justify-between px-3 text-lg font-extrabold">
                    {column.title}
                    <span className="grid min-w-8 place-items-center rounded-full bg-white px-2 text-base tabular-nums">
                      {orders.length}
                    </span>
                  </h2>
                  <div className="min-h-0 grow space-y-2 overflow-y-auto p-2 pt-0">
                    {board.data && orders.length === 0 && (
                      <p className="py-10 text-center text-muted">
                        <Cup
                          name={column.title}
                          className="mx-auto mb-2 w-16 opacity-30 grayscale"
                        />
                        {column.empty}
                      </p>
                    )}
                    {orders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        now={now}
                        action={column.action}
                        actionClass={column.button}
                        cancelling={rejecting === order.id}
                        cancelError={cancelError}
                        disabled={settling > 0 || busy.includes(order.id)}
                        onAdvance={() => void move(order, [column.next])}
                        onQuick={
                          order.status === 'CONFIRMED'
                            ? () => void move(order, ['PREPARING', 'READY'])
                            : undefined
                        }
                        onCollect={() => {
                          collect(order);
                        }}
                        onPrint={() => {
                          setPrint({ path: `orders/${order.id}`, kind: 'kitchen' });
                        }}
                        onAskCancel={() => {
                          setCancelError(null);
                          setRejecting(order.id);
                        }}
                        onCancel={(reason, adminCode, again) => {
                          void move(order, ['CANCELLED'], reason, adminCode).then((ok) => {
                            if (ok && again) redo(order);
                          });
                        }}
                        onCloseCancel={() => {
                          setRejecting(null);
                        }}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>

      {panel && board.data && (
        <ShopPanel
          accepting={board.data.acceptingOrders}
          version={menuVersion}
          onClose={() => {
            setPanel(false);
          }}
        />
      )}
      {print && (
        <PrintSlip
          request={print}
          onClose={() => {
            setPrint(null);
          }}
        />
      )}
    </main>
  );
}
