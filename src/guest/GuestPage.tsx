import { useEffect, useState } from 'react';
import type { Menu, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { orderTotal, orderable } from '../../shared/price';
import { api, ApiError, errorText, money } from '../api';
import { CartLines, defaultOptions, priced, type CartLine } from '../cart';
import { useLive } from '../useLive';

const STATUS: Record<OrderStatus, string> = {
  PENDING: 'Đã gửi, chờ quán nhận',
  CONFIRMED: 'Quán đã nhận',
  PREPARING: 'Đang pha',
  READY: 'Đã xong',
  SERVED: 'Đã phục vụ',
  CANCELLED: 'Đã hủy',
};

export default function GuestPage({ code }: { code: string }) {
  const [tableName, setTableName] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    api<{ table: { name: string } }>('/guest/enter', { json: { code } }).then(
      (r) => {
        setTableName(r.table.name);
      },
      (error: unknown) => {
        setFailed(errorText(error));
      },
    );
  }, [code]);

  if (failed) return <p className="p-6 text-center">{failed}</p>;
  if (tableName === null) return <p className="p-6 text-center">Đang tải…</p>;
  return <Ordering tableName={tableName} />;
}

function Ordering({ tableName }: { tableName: string }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const orders = useLive({
    role: 'guest',
    load: () => api<{ orders: Order[] }>('/guest/orders'),
    pollMs: 10_000,
    connectedPollMs: 60_000,
    stopOn: ['HC-AUTH-107'],
    onMessage: (type) => {
      if (['menu.changed', 'shop.changed', 'resync'].includes(type)) void loadMenu();
    },
  });

  // Lỗi tải thực đơn để riêng: tải lại được thì tự hết, không che thông báo gửi đơn.
  const [menuError, setMenuError] = useState<string | null>(null);
  const loadMenu = () =>
    api<Menu>('/menu').then(
      (next) => {
        setMenu(next);
        setMenuError(null);
      },
      (error: unknown) => {
        setMenuError(errorText(error));
      },
    );
  useEffect(() => {
    void loadMenu();
  }, []);

  const total = orderTotal(cart.map(priced));
  // Thông báo đã gửi chỉ còn đúng khi đơn vẫn chờ quán nhận.
  const sent = orders.data?.orders.find((o) => o.id === sentId);
  const notice =
    message ??
    menuError ??
    (sentId !== null && (sent?.status ?? 'PENDING') === 'PENDING' ? STATUS.PENDING : null);

  const changeCart = (next: CartLine[]) => {
    setCart(next);
    setKey(crypto.randomUUID()); // giỏ khác là đơn khác
  };

  const send = async () => {
    setSending(true);
    setMessage(null);
    setSentId(null);
    try {
      const { order } = await api<{ order: Order }>('/guest/orders', {
        headers: { 'Idempotency-Key': key },
        json: {
          items: cart.map((l) => ({
            itemId: l.item.id,
            optionIds: l.optionIds,
            quantity: l.quantity,
            note: l.note.trim() || undefined,
          })),
          expectedTotal: total,
        },
      });
      changeCart([]);
      setSentId(order.id);
      await orders.refresh();
    } catch (error) {
      setMessage(errorText(error));
      // Giá hoặc món đã đổi: tải lại thực đơn và giữ giỏ.
      if (error instanceof ApiError && ['HC-ORD-303', 'HC-ORD-304'].includes(error.code)) {
        const fresh = await api<Menu>('/menu');
        const items = new Map(fresh.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
        setMenu(fresh);
        changeCart(cart.map((l) => ({ ...l, item: items.get(l.item.id) ?? l.item })));
      }
    } finally {
      setSending(false);
    }
  };

  if (!menu) return <p className="p-6 text-center">{menuError ?? message ?? 'Đang tải…'}</p>;

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pb-0">
      <header className="flex justify-between text-lg font-semibold">
        <span>{menu.shop.name}</span>
        <span>{tableName}</span>
      </header>
      {!menu.acceptingOrders && (
        <p className="rounded bg-amber-100 p-2">Quán đang tạm ngừng nhận đơn.</p>
      )}

      {orders.failure !== null && <p role="alert">{errorText(orders.failure)}</p>}

      {orders.data?.orders.map((order) => (
        <section key={order.id} className="rounded border p-3" data-testid="my-order">
          <p className="font-semibold">
            Đơn #{order.orderNo}: {STATUS[order.status]}
          </p>
          <p>{money(order.total)}</p>
        </section>
      ))}

      {menu.categories.map((category) => (
        <section key={category.id}>
          <h2 className="mb-2 font-semibold">{category.name}</h2>
          <ul className="space-y-2">
            {category.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between rounded border p-3">
                <span>
                  {item.name}
                  <span className="block text-sm">{money(item.basePrice)}</span>
                </span>
                <button
                  className="rounded bg-emerald-700 px-4 py-2 text-white disabled:bg-gray-400"
                  disabled={!orderable(item) || sending}
                  aria-label={`Thêm ${item.name}`}
                  onClick={() => {
                    changeCart([
                      ...cart,
                      { item, optionIds: defaultOptions(item), quantity: 1, note: '' },
                    ]);
                  }}
                >
                  {orderable(item) ? '+' : 'Tạm hết'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <footer className="sticky bottom-0 -mx-4 space-y-2 border-t bg-white p-4">
        {notice !== null && <p role="status">{notice}</p>}
        <CartLines cart={cart} disabled={sending} onChange={changeCart} />
        <button
          className="w-full rounded bg-emerald-700 py-3 text-white disabled:bg-gray-400"
          disabled={sending || cart.length === 0 || !menu.acceptingOrders}
          onClick={() => void send()}
        >
          Gửi đơn · {money(total)}
        </button>
      </footer>
    </main>
  );
}
