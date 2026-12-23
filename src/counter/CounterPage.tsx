import { useState } from 'react';
import type { Board, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { api, ApiError, errorText, money } from '../api';
import { useLive } from '../useLive';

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
  const board = useLive({
    role: 'counter',
    load: () => api<Board>('/counter/board'),
    pollMs: 5_000,
    connectedPollMs: 60_000,
    stopOn: 'HC-AUTH-101',
  });
  const [message, setMessage] = useState<string | null>(null);

  if (board.failure instanceof ApiError && board.failure.code === 'HC-AUTH-101') {
    return <Login onLogin={onLogin} />;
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
      </header>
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

function Login({ onLogin }: { onLogin: () => void }) {
  const [token, setToken] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mx-auto max-w-sm space-y-3 p-6"
      onSubmit={(event) => {
        event.preventDefault();
        api('/dev/counter-login', { json: { token } }).then(onLogin, (error: unknown) => {
          setMessage(errorText(error));
        });
      }}
    >
      <label className="block">
        Token quầy (tạm, M0)
        <input
          className="mt-1 w-full rounded border p-2"
          type="password"
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
          }}
        />
      </label>
      {message && <p role="alert">{message}</p>}
      <button className="w-full rounded bg-emerald-700 py-2 text-white">Vào quầy</button>
    </form>
  );
}
