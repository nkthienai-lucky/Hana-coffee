import { useEffect, useState } from 'react';
import type { Menu, Order, Quote } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { orderTotal, orderable } from '../../shared/price';
import { api, ApiError, errorText, money } from '../api';
import { CartLines, defaultOptions, priced, type CartLine, syncCart } from '../cart';
import { useLive } from '../useLive';
import OrderQr from './OrderQr';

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
        setCart((current) => syncCart(current, next));
        setMenuError(null);
      },
      (error: unknown) => {
        setMenuError(errorText(error));
      },
    );
  useEffect(() => {
    void loadMenu();
  }, []);

  // Giá có khuyến mãi do server tính (BR-26); chưa có báo giá thì hiện tạm tính.
  const [promoCode, setPromoCode] = useState('');
  const [quoted, setQuoted] = useState<{ key: string; quote?: Quote; error?: string } | null>(null);
  const cartItems = cart.map((l) => ({
    itemId: l.item.id,
    optionIds: l.optionIds,
    quantity: l.quantity,
    note: l.note.trim() || undefined,
  }));
  const quoteBody = JSON.stringify({
    items: cart.map((l) => ({ itemId: l.item.id, optionIds: l.optionIds, quantity: l.quantity })),
    promoCode: promoCode.trim() || undefined,
  });
  // Tăng khi server từ chối giá, để hỏi lại dù giỏ và thực đơn không đổi (khuyến mãi vừa hết).
  const [quoteRound, setQuoteRound] = useState(0);
  const quoteKey = `${String(quoteRound)}|${quoteBody}|${menu ? JSON.stringify(menu.categories) : ''}`;
  useEffect(() => {
    if (cart.length === 0) return;
    const timer = window.setTimeout(() => {
      api<Quote>('/guest/quote', { json: JSON.parse(quoteBody) as unknown }).then(
        (quote) => {
          setQuoted({ key: quoteKey, quote });
        },
        (error: unknown) => {
          setQuoted({ key: quoteKey, error: errorText(error) });
        },
      );
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [quoteBody, quoteKey, cart.length]);
  const current = cart.length > 0 && quoted?.key === quoteKey ? quoted : null;
  const total = current?.quote?.total ?? orderTotal(cart.map(priced));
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
          items: cartItems,
          promoCode: promoCode.trim() || undefined,
          expectedTotal: total,
        },
      });
      changeCart([]);
      setPromoCode('');
      setSentId(order.id);
      window.scrollTo({ top: 0 }); // thẻ đơn nằm đầu trang
      await orders.refresh();
    } catch (error) {
      setMessage(errorText(error));
      setQuoteRound((n) => n + 1);
      // Giá, món hoặc tùy chọn đã đổi: tải lại thực đơn và giữ giỏ.
      if (
        error instanceof ApiError &&
        ['HC-ORD-302', 'HC-ORD-303', 'HC-ORD-304'].includes(error.code)
      ) {
        await loadMenu();
        setKey(crypto.randomUUID());
      }
    } finally {
      setSending(false);
    }
  };

  if (!menu) return <p className="p-6 text-center">{menuError ?? message ?? 'Đang tải…'}</p>;

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pb-0">
      <header className="-mx-4 -mt-4 flex items-center gap-3 bg-brand p-4 text-cream">
        <img src="/icon-192.png" alt="" className="size-14 rounded-xl" />
        <span className="grow">
          <span className="block text-xl font-bold">{menu.shop.name}</span>
          {menu.shop.address && <span className="block text-xs">{menu.shop.address}</span>}
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-cream px-3 py-1 font-semibold text-brand">
          {tableName}
        </span>
      </header>
      {!menu.acceptingOrders && (
        <p className="rounded-xl bg-amber-100 p-2">Quán đang tạm ngừng nhận đơn.</p>
      )}

      {orders.failure !== null && <p role="alert">{errorText(orders.failure)}</p>}

      {orders.data?.orders.map((order) => (
        <section
          key={order.id}
          className="rounded-xl border-2 border-brand bg-white p-3"
          data-testid="my-order"
        >
          <p className="font-semibold">
            Đơn #{order.orderNo}: {STATUS[order.status]}
          </p>
          <p>{money(order.total)}</p>
          {order.status !== 'SERVED' && order.status !== 'CANCELLED' && (
            <details>
              <summary className="min-h-11 py-2 underline">Mã nhận món</summary>
              <OrderQr orderId={order.id} />
            </details>
          )}
          {order.status === 'PENDING' && order.paymentStatus === 'UNPAID' && (
            <button
              className="min-h-11 underline"
              onClick={() => {
                if (!confirm(`Hủy đơn #${String(order.orderNo)}?`)) return;
                api(`/guest/orders/${order.id}/cancel`, { method: 'POST' }).then(
                  () => orders.refresh(),
                  (error: unknown) => {
                    setMessage(errorText(error));
                    void orders.refresh();
                  },
                );
              }}
            >
              Hủy đơn
            </button>
          )}
        </section>
      ))}

      <CallButtons />

      {menu.categories.map((category) => (
        <section key={category.id}>
          <h2 className="mb-2 text-lg font-bold text-brand">{category.name}</h2>
          <ul className="space-y-2">
            {category.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border bg-white p-3 shadow-sm"
              >
                {item.imagePath && (
                  <img
                    src={item.imagePath}
                    alt=""
                    loading="lazy"
                    className="size-20 shrink-0 rounded-xl object-cover"
                  />
                )}
                <span className="grow font-semibold">
                  {item.name}
                  <span className="block font-normal text-brand">{money(item.basePrice)}</span>
                </span>
                <button
                  className="min-h-11 min-w-11 rounded-xl bg-brand px-3 text-xl text-cream disabled:bg-gray-200 disabled:text-sm disabled:text-gray-600"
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

      <footer className="sticky bottom-0 -mx-4 space-y-2 rounded-t-2xl border-t bg-white p-4 shadow-[0_-4px_16px_rgb(0_0_0/0.08)]">
        {notice !== null && <p role="status">{notice}</p>}
        <CartLines cart={cart} disabled={sending} onChange={changeCart} />
        {cart.length > 0 && (
          <input
            className="w-full rounded-xl border px-2 py-1 uppercase"
            aria-label="Mã giảm giá"
            placeholder="Mã giảm giá (nếu có)"
            maxLength={20}
            disabled={sending}
            value={promoCode}
            onChange={(e) => {
              setPromoCode(e.target.value);
              setKey(crypto.randomUUID());
            }}
          />
        )}
        {current?.error && <p role="alert">{current.error}</p>}
        {current?.quote && current.quote.discount > 0 && (
          <p className="text-sm">
            {current.quote.promotionName}: −{money(current.quote.discount)}
          </p>
        )}
        <button
          className="w-full rounded-xl bg-brand py-3 text-lg font-semibold text-cream disabled:bg-gray-300 disabled:text-gray-700"
          disabled={sending || cart.length === 0 || !menu.acceptingOrders}
          onClick={() => void send()}
        >
          Gửi đơn · {money(total)}
        </button>
      </footer>
    </main>
  );
}

function CallButtons() {
  const [message, setMessage] = useState<string | null>(null);
  const call = (kind: 'STAFF' | 'BILL') => {
    api('/guest/calls', { json: { kind } }).then(
      () => {
        setMessage('Đã báo quán, nhân viên sẽ tới ngay.');
      },
      (error: unknown) => {
        setMessage(errorText(error));
      },
    );
  };
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        {(
          [
            ['STAFF', 'Gọi nhân viên'],
            ['BILL', 'Xin tính tiền'],
          ] as const
        ).map(([kind, label]) => (
          <button
            key={kind}
            className="min-h-11 grow rounded-xl border"
            onClick={() => {
              call(kind);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {message && <p className="text-sm">{message}</p>}
    </div>
  );
}
