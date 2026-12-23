import { useEffect, useState } from 'react';
import type { Menu, MenuItem, Order } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { orderTotal, unitPrice, orderable } from '../../shared/price';
import { api, ApiError, errorText, money } from '../api';
import { useLive } from '../useLive';

const STATUS: Record<OrderStatus, string> = {
  PENDING: 'Đã gửi, chờ quán nhận',
  CONFIRMED: 'Quán đã nhận',
  PREPARING: 'Đang pha',
  READY: 'Đã xong',
  SERVED: 'Đã phục vụ',
  CANCELLED: 'Đã hủy',
};

interface CartLine {
  item: MenuItem;
  optionIds: string[];
  quantity: number;
  note: string;
}

const priced = (line: CartLine) => ({
  basePrice: line.item.basePrice,
  priceDeltas: line.item.optionGroups
    .flatMap((g) => g.options)
    .filter((o) => line.optionIds.includes(o.id))
    .map((o) => o.priceDelta),
  quantity: line.quantity,
});

const defaultOptions = (item: MenuItem) =>
  item.optionGroups.flatMap((group) => {
    const usable = group.options.filter((o) => !o.soldOut);
    const preset = usable.filter((o) => o.isDefault);
    return (preset.length >= group.minSelect ? preset : usable.slice(0, group.minSelect)).map(
      (o) => o.id,
    );
  });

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
    <main className="mx-auto max-w-md space-y-4 p-4 pb-40">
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

      <footer className="fixed inset-x-0 bottom-0 mx-auto max-w-md space-y-2 border-t bg-white p-4">
        {notice !== null && <p role="status">{notice}</p>}
        <div className="max-h-[40vh] space-y-2 overflow-auto">
          {cart.map((line, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="grow">
                {line.item.name} · {money(unitPrice(priced(line)))}
              </span>
              {line.item.optionGroups.map((group) =>
                group.options.map((option) => {
                  const on = line.optionIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      disabled={sending || (option.soldOut && !on)}
                      aria-pressed={on}
                      className={`rounded border px-2 py-1 ${on ? 'bg-emerald-100' : ''}`}
                      onClick={() => {
                        const inGroup = new Set(group.options.map((o) => o.id));
                        const others =
                          group.maxSelect === 1
                            ? line.optionIds.filter((id) => !inGroup.has(id))
                            : line.optionIds.filter((id) => id !== option.id);
                        const removes = on && (group.maxSelect > 1 || group.minSelect === 0);
                        const next = removes ? others : [...others, option.id];
                        changeCart(
                          cart.map((l, i) => (i === index ? { ...l, optionIds: next } : l)),
                        );
                      }}
                    >
                      {option.name}
                    </button>
                  );
                }),
              )}
              <span className="flex items-center gap-2">
                {(
                  [
                    [-1, '−', 'Bớt'],
                    [1, '+', 'Tăng'],
                  ] as const
                ).map(([step, sign, label]) => (
                  <button
                    key={sign}
                    className="rounded border px-3 py-1 disabled:opacity-40"
                    aria-label={`${label} ${line.item.name}`}
                    disabled={sending || line.quantity + step < 1 || line.quantity + step > 20}
                    onClick={() => {
                      changeCart(
                        cart.map((l, i) =>
                          i === index ? { ...l, quantity: l.quantity + step } : l,
                        ),
                      );
                    }}
                  >
                    {sign}
                  </button>
                ))}
                <span aria-label={`Số ly ${line.item.name}`}>{line.quantity}</span>
              </span>
              <button
                aria-label={`Bỏ ${line.item.name}`}
                disabled={sending}
                onClick={() => {
                  changeCart(cart.filter((_, i) => i !== index));
                }}
              >
                ✕
              </button>
              <input
                className="w-full rounded border px-2 py-1"
                aria-label={`Ghi chú ${line.item.name}`}
                placeholder="Ghi chú (ít đá…)"
                maxLength={100}
                disabled={sending}
                value={line.note}
                onChange={(e) => {
                  changeCart(
                    cart.map((l, i) => (i === index ? { ...l, note: e.target.value } : l)),
                  );
                }}
              />
            </div>
          ))}
        </div>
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
