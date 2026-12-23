import { useEffect, useState } from 'react';
import type { Menu, Order, Quote } from '../../shared/api';
import type { OrderStatus } from '../../shared/order';
import { orderTotal, orderable } from '../../shared/price';
import { api, ApiError, errorText, money } from '../api';
import { CartLines, defaultOptions, priced, type CartLine, syncCart } from '../cart';
import { useLive } from '../useLive';
import Cup from '../Cup';
import Thumb from '../Thumb';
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
  const [category, setCategory] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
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
      setCartOpen(false);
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

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const sheet = cartOpen && cart.length > 0;
  const shown = menu.categories.filter((c) => category === null || c.id === category);
  const status = notice !== null && (
    <p role="status" className="rounded-2xl bg-brand-soft p-3 text-center font-semibold text-brand">
      {notice}
    </p>
  );

  return (
    <main className={`mx-auto min-h-dvh max-w-md ${cart.length > 0 ? 'pb-28' : 'pb-8'}`}>
      <header className="bg-hero relative overflow-hidden rounded-b-[2rem] px-5 pt-5 pb-12 text-cream">
        <div className="flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="size-12 rounded-2xl" />
          <span className="min-w-0 grow">
            <span className="block font-extrabold">{menu.shop.name}</span>
            {menu.shop.address && (
              <span className="line-clamp-2 text-xs opacity-75">{menu.shop.address}</span>
            )}
          </span>
          <span className="shrink-0 rounded-full border border-cream/40 px-4 py-1.5 text-sm font-semibold whitespace-nowrap">
            {tableName}
          </span>
        </div>
        <h1 className="font-display mt-5 text-3xl leading-tight font-bold">
          Hôm nay
          <br />
          bạn uống gì?
        </h1>
        <p className="mt-1 max-w-[60%] text-sm opacity-80">Chọn món, quán mang ra tận bàn.</p>
        <Cup name="Trà sen vàng" className="absolute right-3 bottom-7 w-28" />
      </header>

      <div className="space-y-4 px-4">
        <div className="relative -mt-6">
          <CallButtons />
        </div>
        {!menu.acceptingOrders && (
          <p className="rounded-2xl bg-amber-100 p-3">Quán đang tạm ngừng nhận đơn.</p>
        )}
        {!sheet && status}
        {orders.failure !== null && <p role="alert">{errorText(orders.failure)}</p>}

        {orders.data?.orders.map((order) => (
          <section
            key={order.id}
            className="shadow-card rounded-3xl border border-brand bg-white p-4"
            data-testid="my-order"
          >
            <p className="font-extrabold text-brand">
              Đơn #{order.orderNo}: {STATUS[order.status]}
            </p>
            <Progress status={order.status} />
            <p className="font-semibold">{money(order.total)}</p>
            {order.status !== 'SERVED' && order.status !== 'CANCELLED' && (
              <details>
                <summary className="min-h-11 py-2 underline">Mã nhận món</summary>
                <OrderQr orderId={order.id} />
              </details>
            )}
            {order.status === 'PENDING' && order.paymentStatus === 'UNPAID' && (
              <button
                className="min-h-11 text-sm text-gray-600 underline"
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

        <nav
          className="no-scrollbar sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-page px-4 py-2"
          aria-label="Nhóm món"
        >
          {[{ id: null, name: 'Tất cả' }, ...menu.categories].map((c) => (
            <button
              key={c.id ?? ''}
              className={`min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold ${category === c.id ? 'bg-brand text-cream' : 'shadow-card bg-white'}`}
              aria-pressed={category === c.id}
              onClick={() => {
                setCategory(c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </nav>

        {shown.map((group) => (
          <section key={group.id}>
            <h2 className="font-display mb-3 text-xl font-bold text-brand">{group.name}</h2>
            <ul className="grid grid-cols-2 gap-3">
              {group.items.map((item) => {
                const picked = cart
                  .filter((line) => line.item.id === item.id)
                  .reduce((sum, line) => sum + line.quantity, 0);
                return (
                  <li
                    key={item.id}
                    className="shadow-card relative flex flex-col rounded-3xl bg-white p-2"
                  >
                    <Thumb
                      name={item.name}
                      imagePath={item.imagePath}
                      className={`aspect-square w-full rounded-2xl ${orderable(item) ? '' : 'opacity-40 grayscale'}`}
                    />
                    {picked > 0 && (
                      <span className="absolute top-3 right-3 grid size-7 place-items-center rounded-full bg-brand text-sm font-extrabold text-cream">
                        {picked}
                      </span>
                    )}
                    <span className="mt-2 px-1 text-sm leading-snug font-semibold">
                      {item.name}
                    </span>
                    {item.description && (
                      <span className="line-clamp-2 px-1 text-xs text-gray-600">
                        {item.description}
                      </span>
                    )}
                    <span className="mt-auto flex items-center justify-between px-1 pt-1">
                      <span className="font-extrabold text-brand">{money(item.basePrice)}</span>
                      <button
                        className="grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-2xl leading-none text-cream disabled:bg-gray-200 disabled:px-2 disabled:text-xs disabled:text-gray-700"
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
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {cart.length > 0 && !sheet && (
        <button
          className="bg-hero fixed inset-x-3 bottom-3 z-20 mx-auto flex min-h-14 max-w-md items-center justify-between rounded-2xl px-5 font-extrabold text-cream shadow-[0_12px_30px_rgb(74_7_14/0.4)]"
          onClick={() => {
            setCartOpen(true);
          }}
        >
          <span>{count} món · Xem giỏ</span>
          <span>{money(total)}</span>
        </button>
      )}

      {sheet && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/45"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCartOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setCartOpen(false);
          }}
        >
          <div
            className="max-h-[88dvh] w-full max-w-md space-y-3 overflow-auto rounded-t-[2rem] bg-white p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Giỏ hàng"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-brand">Giỏ của bạn</h2>
              <button
                className="min-h-11 font-semibold text-brand underline"
                autoFocus
                onClick={() => {
                  setCartOpen(false);
                }}
              >
                Thêm món
              </button>
            </div>
            {status}
            {!menu.acceptingOrders && (
              <p className="rounded-2xl bg-amber-100 p-3">Quán đang tạm ngừng nhận đơn.</p>
            )}
            <CartLines cart={cart} disabled={sending} onChange={changeCart} />
            <input
              className="min-h-11 w-full rounded-2xl border px-4 uppercase placeholder:normal-case"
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
            {current?.error && <p role="alert">{current.error}</p>}
            {current?.quote && current.quote.discount > 0 && (
              <p className="text-sm">
                {current.quote.promotionName}: −{money(current.quote.discount)}
              </p>
            )}
            <button
              className="bg-hero min-h-14 w-full rounded-2xl text-lg font-extrabold text-cream disabled:bg-none disabled:bg-gray-300 disabled:text-gray-700"
              disabled={sending || !menu.acceptingOrders}
              onClick={() => void send()}
            >
              Gửi đơn · {money(total)}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

const STEPS: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'];

/** Thanh tiến độ; chữ trạng thái đã nói đủ nên phần này chỉ để nhìn. */
function Progress({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') return null;
  return (
    <span className="my-2 flex gap-1" aria-hidden="true">
      {STEPS.map((step, i) => (
        <span
          key={step}
          className={`h-1.5 grow rounded-full ${i <= STEPS.indexOf(status) ? 'bg-brand' : 'bg-brand-soft'}`}
        />
      ))}
    </span>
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
      <div className="shadow-card flex divide-x rounded-2xl bg-white">
        {(
          [
            ['STAFF', 'Gọi nhân viên'],
            ['BILL', 'Xin tính tiền'],
          ] as const
        ).map(([kind, label]) => (
          <button
            key={kind}
            className="min-h-12 grow text-sm font-semibold text-brand"
            onClick={() => {
              call(kind);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {message && <p className="pt-2 text-center text-sm">{message}</p>}
    </div>
  );
}
