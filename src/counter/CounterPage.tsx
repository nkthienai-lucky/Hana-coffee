import { useState } from 'react';
import type { Board, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { api, ApiError, errorText, money } from '../api';
import { useLive } from '../useLive';
import ShopPanel from './ShopPanel';

// Chưa đăng nhập, hoặc máy đã bị thu hồi.
const NO_ACCESS = ['HC-AUTH-101', 'HC-AUTH-105'];

const COLUMNS: { status: OrderStatus; title: string; next: OrderStatus; action: string }[] = [
  { status: 'PENDING', title: 'Đơn mới', next: 'CONFIRMED', action: 'Nhận' },
  { status: 'CONFIRMED', title: 'Chờ pha', next: 'PREPARING', action: 'Bắt đầu' },
  { status: 'PREPARING', title: 'Đang pha', next: 'READY', action: 'Xong' },
  { status: 'READY', title: 'Chờ giao', next: 'SERVED', action: 'Đã giao' },
];

export default function CounterPage() {
  const [session, setSession] = useState(0);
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
  const [menuVersion, setMenuVersion] = useState(0);
  const board = useLive({
    role: 'counter',
    load: () => api<Board>('/counter/board'),
    pollMs: 5_000,
    connectedPollMs: 60_000,
    stopOn: NO_ACCESS,
    onMessage: (type) => {
      if (type === 'menu.changed' || type === 'resync') setMenuVersion((v) => v + 1);
    },
  });
  const [message, setMessage] = useState<string | null>(null);

  if (board.failure instanceof ApiError && NO_ACCESS.includes(board.failure.code)) {
    const revoked = board.failure.code === 'HC-AUTH-105';
    return <Activate notice={revoked ? board.failure.message : null} onDone={onLogin} />;
  }

  const move = async (order: Order, to: OrderStatus, reason?: string) => {
    setMessage(null);
    try {
      await api(`/counter/orders/${order.id}/transition`, {
        json: { from: order.status, to, reason },
      });
    } catch (error) {
      setMessage(errorText(error));
    }
    await board.refresh();
  };

  return (
    <main className="space-y-3 p-4">
      <header className="flex gap-4 font-semibold">
        <span>Quầy</span>
        <span>{board.connected ? '● Đang kết nối' : '○ Kết nối chậm, đang tự cập nhật.'}</span>
        <button
          className="ml-auto rounded border px-3 font-normal"
          aria-expanded={panel}
          onClick={() => {
            setPanel((open) => !open);
          }}
        >
          Thực đơn
        </button>
      </header>
      {board.data && !board.data.acceptingOrders && (
        <p className="rounded bg-amber-100 p-2">Đang ngừng nhận đơn QR.</p>
      )}
      {panel && board.data && (
        <ShopPanel accepting={board.data.acceptingOrders} version={menuVersion} />
      )}
      {message && <p role="status">{message}</p>}
      {board.failure !== null && <p role="alert">{errorText(board.failure)}</p>}
      <div className="grid gap-3 md:grid-cols-4">
        {COLUMNS.map((column) => (
          <section key={column.status} aria-label={column.title} className="space-y-2">
            <h2 className="font-semibold">{column.title}</h2>
            {board.data?.orders
              .filter((o) => o.status === column.status)
              .map((order) => (
                <article key={order.id} className="rounded border p-3">
                  <p className="font-semibold">
                    #{order.orderNo} {order.tableName ?? 'Mang đi'}
                  </p>
                  <ul>
                    {order.items.map((line, i) => (
                      <li key={i}>
                        {line.quantity} {line.name} {line.options.map((o) => o.name).join(', ')}
                      </li>
                    ))}
                  </ul>
                  <p>{money(order.total)}</p>
                  <div className="mt-2 flex gap-2">
                    {order.status === 'PENDING' && (
                      <button
                        className="rounded border px-4 py-2"
                        onClick={() => void move(order, 'CANCELLED', 'NO_CUSTOMER')}
                      >
                        Từ chối
                      </button>
                    )}
                    <button
                      className="grow rounded bg-emerald-700 px-4 py-2 text-white"
                      onClick={() => void move(order, column.next)}
                    >
                      {column.action}
                    </button>
                  </div>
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
    <main className="mx-auto max-w-sm space-y-6 p-6">
      {message && <p role="alert">{message}</p>}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit('/device/activate', { code, label });
        }}
      >
        <h1 className="font-semibold">Kích hoạt máy quầy</h1>
        <label className="block">
          Mã kích hoạt
          <input
            className="mt-1 w-full rounded border p-2 uppercase"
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
            className="mt-1 w-full rounded border p-2"
            required
            maxLength={40}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
        </label>
        <button className="w-full rounded bg-emerald-700 py-2 text-white">Kích hoạt</button>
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
              className="mt-1 w-full rounded border p-2"
              type="password"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
              }}
            />
          </label>
          <button className="w-full rounded border py-2">Vào quầy</button>
        </form>
      )}
    </main>
  );
}
