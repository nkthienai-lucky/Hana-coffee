import { useCallback, useEffect, useRef, useState } from 'react';
import type { Menu, MenuItem, Order, Quote } from '../../shared/api';
import { addLine, lineProblem, reorderLines } from '../../shared/cart';
import { orderTotal, orderable } from '../../shared/price';
import { api, ApiError, errorText, money } from '../api';
import { defaultOptions, priced, type CartLine, syncCart } from '../cart';
import { useLive } from '../useLive';
import Bestsellers from './Bestsellers';
import Cup from '../Cup';
import Thumb from '../Thumb';
import Sheet from '../Sheet';
import Calls from './Calls';
import DrinkSheet from './DrinkSheet';
import GuestCart, { optionNames } from './GuestCart';
import OrderCard, { TITLE } from './OrderCard';
import Unpaid from './Unpaid';
import { Loading, Notice, SpilledCup } from './States';
import './guest.css';

/** Bảng đang mở: giỏ, chọn món (thêm mới hoặc sửa một dòng), gọi thêm như trước, hoặc gọi quán. */
type Open =
  | { kind: 'cart' }
  | { kind: 'calls' }
  | { kind: 'repeat'; itemId: string }
  | { kind: 'drink'; itemId: string; line?: number };

// Giỏ sống qua lần tải lại trang, riêng từng bàn; khóa gửi đơn đi cùng để không tạo đơn đôi.
interface Saved {
  cart: CartLine[];
  promoCode: string;
  key: string;
  /** Đã bấm gửi mà chưa biết server nhận hay chưa (mất mạng, tải lại trang). */
  unsure?: boolean;
}
const storageKey = (code: string) => `hc_cart:${code}`;
function restore(code: string): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(code)) ?? '') as Saved;
    if (Array.isArray(saved.cart) && saved.cart.every((l) => Array.isArray(l.item.optionGroups)))
      return saved;
  } catch {
    // Chưa lưu gì hoặc dữ liệu hỏng: bắt đầu giỏ mới.
  }
  return { cart: [], promoCode: '', key: crypto.randomUUID() };
}

/** Chấm tròn bay từ nút thêm xuống thanh giỏ. */
function fly(from: DOMRect) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  dot.style.cssText = `position:fixed;z-index:40;width:36px;height:36px;border-radius:50%;background:#6e0d16;border:3px solid #ffffdf;pointer-events:none;left:${String(from.left)}px;top:${String(from.top)}px`;
  document.body.append(dot);
  const x = 40 - from.left;
  const y = window.innerHeight - 56 - from.top;
  dot.animate(
    [{ transform: 'none' }, { transform: `translate(${String(x)}px, ${String(y)}px) scale(0.5)` }],
    { duration: 450, easing: 'cubic-bezier(.5,-0.2,.7,1)' },
  ).onfinish = () => {
    dot.remove();
  };
}

export default function GuestPage({ code }: { code: string }) {
  const [tableName, setTableName] = useState<string | null>(null);
  const [failed, setFailed] = useState<unknown>(null);

  useEffect(() => {
    api<{ table: { name: string } }>('/guest/enter', { json: { code } }).then(
      (r) => {
        setTableName(r.table.name);
      },
      (error: unknown) => {
        setFailed(error);
      },
    );
  }, [code]);

  if (failed instanceof ApiError && failed.code === 'HC-TBL-201')
    return (
      <Notice
        title="Mã bàn này không còn dùng"
        detail="Nhờ nhân viên đưa giúp mã mới."
        art={<SpilledCup />}
      />
    );
  if (failed !== null)
    return (
      <Notice title="Chưa vào được bàn" detail={errorText(failed)}>
        <button
          className="bg-hero min-h-12 rounded-2xl px-8 font-extrabold text-cream"
          onClick={() => {
            location.reload();
          }}
        >
          Thử lại
        </button>
      </Notice>
    );
  if (tableName === null) return <Loading />;
  return <Ordering code={code} tableName={tableName} />;
}

function Ordering({ code, tableName }: { code: string; tableName: string }) {
  const [saved] = useState(() => restore(code));
  const [menu, setMenu] = useState<Menu | null>(null);
  const [cart, setCart] = useState<CartLine[]>(saved.cart);
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  const [key, setKey] = useState(saved.key);
  const [open, setOpen] = useState<Open | null>(null);
  const [failedSend, setFailedSend] = useState(false);
  const [unsure, setUnsure] = useState(saved.unsure ?? false);
  const [removed, setRemoved] = useState<{ line: CartLine; index: number } | null>(null);
  const [called, setCalled] = useState<('STAFF' | 'BILL')[]>([]);
  const [announce, setAnnounce] = useState('');
  const [bumps, setBumps] = useState(0);
  const [promoOpen, setPromoOpen] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const online = useOnline();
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
  const [promoCode, setPromoCode] = useState(saved.promoCode);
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
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(code), JSON.stringify({ cart, promoCode, key, unsure }));
    } catch {
      // Trình duyệt chặn lưu: giỏ chỉ sống trong trang này.
    }
  }, [code, cart, promoCode, key, unsure]);
  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => {
      setRemoved(null);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [removed]);
  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => {
      setCelebrate(false);
    }, 1200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [celebrate]);

  const changeCart = (next: CartLine[]) => {
    setCart(next);
    setKey(crypto.randomUUID()); // giỏ khác là đơn khác
  };

  const add = (line: CartLine, from?: HTMLElement) => {
    if (from) fly(from.getBoundingClientRect());
    if ('vibrate' in navigator) navigator.vibrate(10);
    changeCart(addLine(cart, line));
    setAnnounce(`Đã thêm ${line.item.name}`);
    setBumps((n) => n + 1);
  };

  const closeSheet = useCallback(() => {
    setOpen(null);
  }, []);

  const markCalled = (kind: 'STAFF' | 'BILL') => {
    setCalled((list) => [...list, kind]);
    // Mỗi loại lời gọi có đồng hồ riêng: 30 giây sau mới gọi lại được.
    window.setTimeout(() => {
      setCalled((list) => list.filter((k) => k !== kind));
    }, 30_000);
  };

  // Giỏ mới nhất, để thao tác chờ máy chủ xong không ghi đè món khách vừa thêm.
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  /** Đưa món của một đơn về giỏ theo giá hiện tại; món không còn thì nói rõ tên. */
  const reorder = (order: Order, replace = false) => {
    if (!menu) return;
    const { added, skipped } = reorderLines(order.items, menu);
    setMessage(skipped.length > 0 ? `Không thêm được: ${skipped.join(', ')}.` : null);
    if (added.length === 0) return;
    changeCart(added.reduce(addLine<CartLine>, replace ? [] : cartRef.current));
    setBumps((n) => n + 1);
    setOpen({ kind: 'cart' });
  };

  const cancel = async (order: Order) => {
    try {
      await api(`/guest/orders/${order.id}/cancel`, { method: 'POST' });
      return true;
    } catch (error) {
      setMessage(errorText(error));
      return false;
    } finally {
      void orders.refresh();
    }
  };

  const send = async () => {
    setSending(true);
    setUnsure(true);
    setFailedSend(false);
    setRemoved(null);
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
      // Đơn trả về không còn chờ nhận nghĩa là lần gửi trước đã tới nơi từ lâu.
      if (order.status !== 'PENDING') {
        setKey(crypto.randomUUID());
        setUnsure(false);
        setMessage(
          `Đơn #${String(order.orderNo)} đã được gửi từ trước. Bấm gửi lần nữa nếu muốn gọi thêm.`,
        );
        await orders.refresh();
        return;
      }
      setUnsure(false);
      changeCart([]);
      setPromoCode('');
      setOpen(null);
      setCelebrate(true);
      setSentId(order.id);
      window.scrollTo({ top: 0 }); // thẻ đơn nằm đầu trang
      await orders.refresh();
    } catch (error) {
      // Server đã trả lời thì biết chắc đơn chưa được tạo.
      if (error instanceof ApiError) setUnsure(false);
      // Khóa đã thuộc về phiên khác (cookie hết hạn): đổi khóa để gửi được.
      if (error instanceof ApiError && error.code === 'HC-ORD-308') setKey(crypto.randomUUID());
      setMessage(errorText(error));
      setOpen({ kind: 'cart' }); // lỗi phải hiện ngay chỗ khách đang xem
      setFailedSend(true);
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

  // Cuộn qua thẻ đơn thì hiện nhãn nhỏ để quay lại.
  const ordersRef = useRef<HTMLDivElement>(null);
  const [scrolledPast, setScrolledPast] = useState(false);
  const hasCards = menu !== null && (orders.data?.orders.length ?? 0) > 0;
  useEffect(() => {
    const node = ordersRef.current;
    if (!hasCards || !node) return;
    const observer = new IntersectionObserver(([entry]) => {
      setScrolledPast(!!entry && !entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasCards]);

  // Giỏ rỗng thì đóng hẳn bảng, để lần thêm món sau không tự bật lên.
  if (open?.kind === 'cart' && cart.length === 0 && !removed) setOpen(null);

  if (!menu) {
    if (menuError === null) return <Loading />;
    return (
      <Notice title="Chưa tải được thực đơn" detail={menuError}>
        <button
          className="bg-hero min-h-12 rounded-2xl px-8 font-extrabold text-cream"
          onClick={() => void loadMenu()}
        >
          Thử lại
        </button>
      </Notice>
    );
  }

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const items = menu.categories.flatMap((c) => c.items);
  const myOrders = orders.data?.orders ?? [];
  const activeOrder = myOrders.find((o) => o.status !== 'SERVED' && o.status !== 'CANCELLED');
  const expired = orders.failure instanceof ApiError && orders.failure.code === 'HC-AUTH-107';
  const drink = open?.kind === 'drink' ? items.find((i) => i.id === open.itemId) : undefined;
  const editing = open?.kind === 'drink' && open.line !== undefined ? cart[open.line] : undefined;
  const newLine = (item: MenuItem): CartLine => ({
    item,
    optionIds: defaultOptions(item),
    quantity: 1,
    note: '',
  });
  const problems = cart.map((l) => lineProblem(l, menu));
  const blocked = problems.some((x) => x !== null);
  const unpaid = myOrders
    .filter(
      (o) => o.tableName === tableName && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED',
    )
    .reduce((sum, o) => sum + o.total, 0);
  const finished = myOrders.filter((o) => o.status === 'SERVED' || o.status === 'CANCELLED');
  const older = finished.slice(1);
  const card = (order: Order) => (
    <OrderCard
      key={order.id}
      order={order}
      justSent={order.id === sentId}
      disabled={sending}
      onReorder={() => {
        reorder(order);
      }}
      onCancel={() => {
        if (confirm(`Hủy đơn #${String(order.orderNo)}?`)) void cancel(order);
      }}
      onRedo={() => {
        const { added, skipped } = reorderLines(order.items, menu);
        // Không lấy lại được món nào thì không hủy, kẻo khách mất đơn mà giỏ vẫn trống.
        if (added.length === 0) {
          setMessage('Các món trong đơn này đã hết hoặc đổi, không sửa được. Đơn vẫn giữ nguyên.');
          return;
        }
        const lost = skipped.length > 0 ? ` Không lấy lại được: ${skipped.join(', ')}.` : '';
        if (!confirm(`Hủy đơn #${String(order.orderNo)} và đưa món về giỏ để sửa?${lost}`)) return;
        void cancel(order).then((done) => {
          // Lần gửi trước chưa rõ kết quả thì giỏ đang giữ chính các món này: thay, không cộng.
          if (done) reorder(order, unsure);
        });
      }}
    />
  );
  const repeatLine =
    open?.kind === 'repeat' ? cart.findLast((l) => l.item.id === open.itemId) : undefined;
  const art = items.filter((i) => !i.imagePath).slice(0, 3);
  const subtotal = orderTotal(cart.map(priced));
  const discount = current?.quote?.discount ?? 0;
  const paused = !menu.acceptingOrders && (
    <p className="rounded-2xl bg-amber-100 p-3">Quán đang tạm ngừng nhận đơn.</p>
  );

  return (
    <main className={`guest mx-auto min-h-dvh max-w-md ${cart.length > 0 ? 'pb-28' : 'pb-8'}`}>
      <header className="bg-hero relative overflow-hidden rounded-b-[1.75rem] px-4 pt-4 pb-5 text-cream">
        <div className="flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="size-12 rounded-2xl" />
          <span className="min-w-0 grow">
            <span className="block font-extrabold">{menu.shop.name}</span>
            {menu.shop.address && (
              <span className="block truncate text-xs opacity-80">{menu.shop.address}</span>
            )}
          </span>
          <span className="shrink-0 rounded-full border border-cream/40 px-3 py-1.5 text-sm font-semibold whitespace-nowrap">
            {tableName}
          </span>
          <button
            className="grid size-11 shrink-0 place-items-center rounded-full bg-cream text-brand"
            aria-label="Gọi quán"
            onClick={() => {
              setOpen({ kind: 'calls' });
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
            </svg>
          </button>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <h1 className="font-display text-[26px] leading-tight font-bold">Hôm nay uống gì?</h1>
          <span className="flex items-end" aria-hidden="true">
            {art.map((item, i) => (
              <Cup
                key={item.id}
                name={item.name}
                className={`-ml-5 ${i === 1 ? 'z-10 w-14' : 'w-11'}`}
              />
            ))}
          </span>
        </div>
      </header>

      <div className="space-y-4 px-4 pt-4">
        {!online && (
          <p role="alert" className="rounded-2xl bg-amber-100 p-3">
            Mất mạng, đang chờ kết nối lại…
          </p>
        )}
        {paused}
        {orders.failure !== null && (
          <p role="alert" className="rounded-2xl bg-amber-100 p-3">
            {expired ? 'Phiên đã hết. Quét lại mã QR trên bàn.' : errorText(orders.failure)}
          </p>
        )}
        {!open && (message ?? menuError) !== null && (
          <p role="alert" className="rounded-2xl bg-amber-100 p-3">
            {message ?? menuError}
          </p>
        )}

        {unpaid > 0 && (
          <Unpaid
            total={unpaid}
            called={called.includes('BILL')}
            onCalled={() => {
              markCalled('BILL');
            }}
          />
        )}

        {myOrders.length > 0 && (
          <div ref={ordersRef} className="space-y-3">
            {myOrders.filter((o) => !older.includes(o)).map(card)}
            {older.length > 0 && (
              <details>
                <summary className="min-h-11 py-2 text-sm font-semibold text-brand">
                  Đơn trước ({older.length})
                </summary>
                <div className="space-y-3">{older.map(card)}</div>
              </details>
            )}
          </div>
        )}

        <Bestsellers
          items={(menu.bestsellers ?? [])
            .flatMap((id) => items.find((i) => i.id === id) ?? [])
            .filter(orderable)}
          disabled={sending}
          onPick={(item, button) => {
            if (item.optionGroups.length > 0) setOpen({ kind: 'drink', itemId: item.id });
            else add(newLine(item), button);
          }}
        />

        {items.length === 0 ? (
          <p className="rounded-3xl border-2 border-dashed p-8 text-center text-muted">
            Quán đang cập nhật thực đơn.
          </p>
        ) : (
          <MenuSections
            categories={menu.categories}
            cart={cart}
            sending={sending}
            onOpen={(item) => {
              setOpen({ kind: 'drink', itemId: item.id });
            }}
            onAdd={(item, button) => {
              if (item.optionGroups.length === 0) add(newLine(item), button);
              else if (cart.some((l) => l.item.id === item.id))
                setOpen({ kind: 'repeat', itemId: item.id });
              else setOpen({ kind: 'drink', itemId: item.id });
            }}
            onLess={(item) => {
              const index = cart.findLastIndex((l) => l.item.id === item.id);
              const line = cart[index];
              if (!line) return;
              changeCart(
                line.quantity > 1
                  ? cart.map((l, i) => (i === index ? { ...l, quantity: l.quantity - 1 } : l))
                  : cart.filter((_, i) => i !== index),
              );
            }}
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {activeOrder && scrolledPast && (
        <button
          className="animate-rise fixed inset-x-0 top-16 z-20 mx-auto block min-h-11 w-fit rounded-full bg-ink px-5 text-sm font-semibold text-white shadow-lg"
          onClick={() => {
            ordersRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          Đơn #{activeOrder.orderNo} · {TITLE[activeOrder.status]}
        </button>
      )}

      {cart.length > 0 && (
        <button
          className="bg-hero animate-rise fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex min-h-15 max-w-md items-center gap-3 rounded-2xl px-4 font-extrabold text-cream shadow-[0_12px_30px_rgb(74_7_14/0.4)]"
          onClick={() => {
            setOpen({ kind: 'cart' });
          }}
        >
          <span
            key={bumps}
            className="bump grid size-9 place-items-center rounded-full bg-cream text-brand"
          >
            {count}
          </span>
          <span className="grow text-left">Xem giỏ</span>
          <span>{money(total)}</span>
        </button>
      )}

      {celebrate && (
        <div
          className="pointer-events-none fixed inset-0 z-50 grid place-items-center"
          aria-hidden="true"
        >
          <div className="animate-rise rounded-3xl bg-brand px-10 py-8 text-center font-extrabold text-cream shadow-2xl">
            <span className="block text-5xl">✓</span>
            Đã gửi đơn!
          </div>
        </div>
      )}

      {open?.kind === 'calls' && (
        <Calls called={called} onCalled={markCalled} onClose={closeSheet} />
      )}

      {open?.kind === 'repeat' && repeatLine && (
        <Sheet label={repeatLine.item.name} locked={false} onClose={closeSheet}>
          <h2 className="font-display text-2xl font-bold text-brand">{repeatLine.item.name}</h2>
          <p className="text-muted">
            {[optionNames(repeatLine), repeatLine.note].filter(Boolean).join(' · ')}
          </p>
          <button
            className="bg-hero min-h-14 w-full rounded-2xl font-extrabold text-cream"
            onClick={() => {
              add({ ...repeatLine, quantity: 1 });
              closeSheet();
            }}
          >
            Thêm 1 như trước
          </button>
          <button
            className="min-h-12 w-full rounded-2xl border font-semibold"
            onClick={() => {
              setOpen({ kind: 'drink', itemId: repeatLine.item.id });
            }}
          >
            Chọn khác
          </button>
        </Sheet>
      )}

      {drink && open?.kind === 'drink' && (
        <DrinkSheet
          item={drink}
          initial={editing ?? newLine(drink)}
          editing={editing !== undefined}
          disabled={sending}
          onClose={() => {
            setOpen(editing ? { kind: 'cart' } : null);
          }}
          onSubmit={(line) => {
            if (open.line !== undefined && editing) {
              changeCart(cart.map((l, i) => (i === open.line ? line : l)));
              setOpen({ kind: 'cart' });
            } else {
              add(line);
              setOpen(null);
            }
          }}
        />
      )}

      {open?.kind === 'cart' && (
        <Sheet label="Giỏ hàng" locked={sending} onClose={closeSheet}>
          <span className="mx-auto block h-1 w-10 rounded-full bg-black/20" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-brand">Giỏ của bạn</h2>
            <button
              className="min-h-11 font-semibold text-brand underline disabled:opacity-40"
              disabled={sending}
              onClick={closeSheet}
            >
              Thêm món
            </button>
          </div>
          {message !== null && (
            <p role="alert" className="rounded-2xl bg-amber-100 p-3">
              {message}
            </p>
          )}
          {paused}
          {removed && (
            <p className="flex items-center justify-between rounded-2xl bg-brand-soft px-3">
              Đã bỏ {removed.line.item.name}
              <button
                className="min-h-11 font-extrabold text-brand underline"
                disabled={sending}
                onClick={() => {
                  const next = [...cart];
                  next.splice(removed.index, 0, removed.line);
                  changeCart(next);
                  setRemoved(null);
                }}
              >
                Hoàn tác
              </button>
            </p>
          )}
          {unsure && !sending && (
            <p className="rounded-2xl bg-amber-100 p-3 text-sm font-semibold">
              Lần gửi trước chưa rõ kết quả. Xem đơn của bạn ở đầu trang trước khi gửi lại.
            </p>
          )}
          <GuestCart
            cart={cart}
            disabled={sending}
            problems={problems}
            swappable={cart.map((l) => items.some((i) => i.id === l.item.id && orderable(i)))}
            onChange={(index, line) => {
              changeCart(cart.map((l, i) => (i === index ? line : l)));
            }}
            onRemove={(index) => {
              const line = cart[index];
              if (!line) return;
              setRemoved({ line, index });
              changeCart(cart.filter((_, i) => i !== index));
            }}
            onEdit={(index) => {
              const line = cart[index];
              if (line && items.some((i) => i.id === line.item.id))
                setOpen({ kind: 'drink', itemId: line.item.id, line: index });
            }}
          />
          {promoCode !== '' || promoOpen ? (
            <input
              autoFocus={promoOpen}
              className="min-h-12 w-full rounded-[14px] border px-4 uppercase placeholder:normal-case"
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
          ) : (
            <button
              className="min-h-11 text-sm font-semibold text-brand"
              disabled={sending}
              onClick={() => {
                setPromoOpen(true);
              }}
            >
              Có mã giảm giá?
            </button>
          )}
          {current?.error && (
            <p role="alert" className="text-sm text-red-700">
              {current.error}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 -mb-5 space-y-1 border-t bg-white p-4">
            <p className="flex justify-between text-sm">
              <span>Tạm tính</span>
              <span>{money(subtotal)}</span>
            </p>
            {discount > 0 && (
              <p className="flex justify-between text-sm font-semibold text-green-800">
                <span>Giảm ({current?.quote?.promotionName})</span>
                <span>−{money(discount)}</span>
              </p>
            )}
            <p className="flex justify-between text-lg font-extrabold">
              <span>Tổng</span>
              <span>{money(total)}</span>
            </p>
            {!menu.acceptingOrders && (
              <p className="text-sm text-muted">Quán đang tạm ngừng nhận đơn nên chưa gửi được.</p>
            )}
            {blocked && (
              <p className="text-sm font-semibold text-red-700">
                Bỏ hoặc đổi món đang báo đỏ rồi mới gửi được.
              </p>
            )}
            <button
              className="bg-hero min-h-14 w-full rounded-2xl text-lg font-extrabold text-cream disabled:bg-none disabled:bg-gray-300 disabled:text-gray-700"
              disabled={sending || !menu.acceptingOrders || cart.length === 0 || blocked}
              onClick={() => void send()}
            >
              {sending ? (
                <span className="inline-flex items-center gap-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Đang gửi…
                </span>
              ) : (
                `${failedSend ? 'Thử gửi lại' : 'Gửi đơn'} · ${money(total)}`
              )}
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Thực đơn theo nhóm; chip cuộn tới nhóm và sáng theo chỗ đang xem. */
function MenuSections({
  categories,
  cart,
  sending,
  onOpen,
  onAdd,
  onLess,
}: {
  categories: Menu['categories'];
  cart: CartLine[];
  sending: boolean;
  onOpen: (item: MenuItem) => void;
  onAdd: (item: MenuItem, button: HTMLElement) => void;
  onLess: (item: MenuItem) => void;
}) {
  const [seen, setSeen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Nhóm đang xem là nhóm cuối cùng đã cuộn qua thanh chip; ở đầu trang là nhóm đầu.
    const update = () => {
      const sections = [...(root.current?.querySelectorAll('section[id]') ?? [])];
      const bottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      const passed = sections.filter((s) => s.getBoundingClientRect().top <= 140).at(-1);
      setSeen((bottom && window.scrollY > 0 ? sections.at(-1) : passed)?.id ?? null);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
    };
  }, [categories]);
  const active = categories.some((c) => `cat-${c.id}` === seen)
    ? seen
    : `cat-${categories[0]?.id ?? ''}`;

  return (
    <div ref={root} className="space-y-5">
      <nav
        className="no-scrollbar sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-page px-4 py-2 shadow-[0_6px_10px_-8px_rgb(74_7_14/0.35)]"
        aria-label="Nhóm món"
      >
        {categories.map((c) => (
          <button
            key={c.id}
            className={`min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold ${active === `cat-${c.id}` ? 'bg-brand text-cream' : 'shadow-card bg-white'}`}
            aria-current={active === `cat-${c.id}` ? 'true' : undefined}
            onClick={() => {
              document.getElementById(`cat-${c.id}`)?.scrollIntoView({ behavior: 'smooth' });
              setSeen(`cat-${c.id}`);
            }}
          >
            {c.name}
          </button>
        ))}
      </nav>
      {categories.map((group) => (
        <section key={group.id} id={`cat-${group.id}`}>
          <h2 className="font-display mb-3 text-xl font-bold text-brand">
            {group.name} <span className="text-sm text-muted">({group.items.length})</span>
          </h2>
          <ul className="space-y-3">
            {group.items.map((item) => {
              const picked = cart
                .filter((line) => line.item.id === item.id)
                .reduce((sum, line) => sum + line.quantity, 0);
              const open = orderable(item);
              const varies = item.optionGroups.some(
                (g) => g.minSelect > 0 && g.options.some((o) => o.priceDelta > 0),
              );
              return (
                <li
                  key={item.id}
                  className={`shadow-card flex min-h-28 items-center gap-3 rounded-[20px] p-2 ${open ? 'bg-white' : 'bg-gray-100'}`}
                >
                  <button
                    className="flex min-w-0 grow items-center gap-3 text-left"
                    aria-label={`Chi tiết ${item.name}`}
                    onClick={() => {
                      onOpen(item);
                    }}
                  >
                    <span className="relative shrink-0">
                      <Thumb
                        name={item.name}
                        imagePath={item.imagePath}
                        className={`size-24 rounded-2xl ${open ? '' : 'opacity-40 grayscale'}`}
                      />
                      {picked > 0 && (
                        <span className="absolute -top-1 -right-1 rounded-full bg-brand px-2 text-sm font-extrabold text-cream">
                          ×{picked}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block leading-snug font-semibold">{item.name}</span>
                      {item.description && (
                        <span className="line-clamp-2 text-xs text-muted">{item.description}</span>
                      )}
                      <span className="mt-1 block font-extrabold text-brand">
                        {varies && 'từ '}
                        {money(item.basePrice)}
                      </span>
                    </span>
                  </button>
                  <span className="flex shrink-0 items-center gap-1 self-end">
                    {item.optionGroups.length === 0 && picked > 0 && (
                      <>
                        <button
                          className="size-11 rounded-full border border-brand text-2xl leading-none text-brand disabled:opacity-40"
                          disabled={sending}
                          aria-label={`Giảm ${item.name}`}
                          onClick={() => {
                            onLess(item);
                          }}
                        >
                          −
                        </button>
                        <span className="w-6 text-center font-extrabold">{picked}</span>
                      </>
                    )}
                    <button
                      className="grid min-h-11 min-w-11 shrink-0 place-items-center self-end rounded-full bg-brand text-2xl leading-none text-cream disabled:bg-gray-200 disabled:px-3 disabled:text-xs disabled:text-gray-700"
                      disabled={!open || sending}
                      aria-label={`Thêm ${item.name}`}
                      onClick={(e) => {
                        onAdd(item, e.currentTarget);
                      }}
                    >
                      {open ? '+' : 'Tạm hết'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
