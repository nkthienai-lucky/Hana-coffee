import { useEffect, useState } from 'react';
import type { Checkout, Menu, Order, Quote } from '../../shared/api';
import { orderable, orderTotal } from '../../shared/price';
import { api, errorText, money } from '../api';
import Thumb from '../Thumb';
import { defaultOptions, priced, type CartLine, syncCart } from '../cart';
import { btnPrimary, btnSecondary, field, useToast } from '../ui';
import CounterCart from './CounterCart';

/** Quầy tạo đơn tại bàn hoặc mang đi (FR-06); đơn vào thẳng "Chờ pha". */
export default function NewOrder({ version }: { version: number }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [tables, setTables] = useState<Checkout['tables']>([]);
  const [tableId, setTableId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [toast, showToast] = useToast(4000);
  const [quote, setQuote] = useState<{ body: string; quote: Quote } | null>(null);
  const quoteBody = JSON.stringify({
    items: cart.map((l) => ({ itemId: l.item.id, optionIds: l.optionIds, quantity: l.quantity })),
    promoCode: promoCode.trim() || undefined,
  });
  useEffect(() => {
    if (cart.length === 0) return;
    api<Quote>('/counter/quote', { json: JSON.parse(quoteBody) as unknown }).then(
      (next) => {
        setQuote({ body: quoteBody, quote: next });
        setMessage(null);
      },
      (error: unknown) => {
        setMessage(errorText(error));
      },
    );
  }, [quoteBody, cart.length, version]);
  const current = cart.length > 0 && quote?.body === quoteBody ? quote.quote : null;

  useEffect(() => {
    const fail = (error: unknown) => {
      setMessage(errorText(error));
    };
    api<Menu>('/menu').then((next) => {
      setMenu(next);
      setCart((current) => syncCart(current, next));
    }, fail);
    api<Checkout>('/counter/tables').then((r) => {
      setTables(r.tables);
    }, fail);
  }, [version]);

  const changeCart = (next: CartLine[]) => {
    setCart(next);
    setKey(crypto.randomUUID()); // giỏ khác là đơn khác (BR-06)
  };

  const send = async () => {
    setSending(true);
    setMessage(null);
    try {
      const { order } = await api<{ order: Order }>('/counter/orders', {
        headers: { 'Idempotency-Key': key },
        json: {
          serviceType: tableId ? 'DINE_IN' : 'TAKEAWAY',
          tableId: tableId || undefined,
          promoCode: promoCode.trim() || undefined,
          items: cart.map((l) => ({
            itemId: l.item.id,
            optionIds: l.optionIds,
            quantity: l.quantity,
            note: l.note.trim() || undefined,
          })),
        },
      });
      changeCart([]);
      setPromoCode('');
      setPromoOpen(false);
      showToast(`Đã tạo đơn #${String(order.orderNo)}, ${money(order.total)}.`);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSending(false);
    }
  };

  if (!menu) return <p>{message ?? 'Đang tải thực đơn…'}</p>;

  const add = (item: Menu['categories'][number]['items'][number]) => {
    const optionIds = defaultOptions(item);
    // Chạm lại món chưa sửa gì thì tăng số ly, không thêm dòng mới.
    const same = cart.findIndex(
      (l) =>
        l.item.id === item.id &&
        !l.note &&
        l.quantity < 20 &&
        l.optionIds.join() === optionIds.join(),
    );
    changeCart(
      same < 0
        ? [...cart, { item, optionIds, quantity: 1, note: '' }]
        : cart.map((l, i) => (i === same ? { ...l, quantity: l.quantity + 1 } : l)),
    );
  };
  const active = menu.categories.some((c) => c.id === category) ? category : null;
  const subtotal = orderTotal(cart.map(priced));
  const chip = (on: boolean) =>
    `min-h-12 rounded-full px-5 font-semibold ${on ? 'bg-brand text-cream' : 'border bg-white'}`;

  return (
    <section className="grid gap-3 md:h-full md:grid-cols-[1fr_380px]" aria-label="Tạo đơn">
      {toast}
      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Nhóm món">
          {[{ id: null, name: 'Tất cả' }, ...menu.categories].map((c) => (
            <button
              key={c.id ?? ''}
              className={chip(active === c.id)}
              aria-pressed={active === c.id}
              onClick={() => {
                setCategory(c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 grow grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] content-start gap-2 overflow-y-auto">
          {menu.categories
            .filter((c) => active === null || c.id === active)
            .flatMap((c) => c.items)
            .map((item) => {
              const picked = cart
                .filter((l) => l.item.id === item.id)
                .reduce((sum, l) => sum + l.quantity, 0);
              return (
                <button
                  key={item.id}
                  className="shadow-card relative rounded-2xl bg-white p-2 text-left transition active:scale-[.97] disabled:opacity-40 disabled:grayscale"
                  disabled={!orderable(item) || sending}
                  onClick={() => {
                    add(item);
                  }}
                >
                  <Thumb
                    name={item.name}
                    imagePath={item.imagePath}
                    className="mb-2 h-20 w-full rounded-xl"
                  />
                  <span className="line-clamp-2 min-h-10 text-sm leading-5 font-bold">
                    {item.name}
                  </span>
                  <span className="block font-extrabold text-brand">
                    {orderable(item) ? money(item.basePrice) : 'Tạm hết'}
                  </span>
                  {picked > 0 && (
                    <span className="absolute top-1 right-1 grid min-w-8 place-items-center rounded-full bg-brand px-1 py-1 text-sm font-extrabold text-cream">
                      ×{picked}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      <div className="shadow-card flex min-h-0 flex-col rounded-3xl bg-white">
        <div
          className="flex shrink-0 gap-2 overflow-x-auto border-b p-3"
          role="group"
          aria-label="Khách ngồi"
        >
          {[{ id: '', name: 'Mang đi' }, ...tables].map((table) => (
            <button
              key={table.id}
              className={`${chip(tableId === table.id)} shrink-0`}
              aria-pressed={tableId === table.id}
              onClick={() => {
                setTableId(table.id);
                setKey(crypto.randomUUID());
              }}
            >
              {table.name}
            </button>
          ))}
        </div>
        <div className="min-h-24 grow overflow-y-auto px-3">
          <CounterCart cart={cart} disabled={sending} onChange={changeCart} />
        </div>
        <div className="shrink-0 space-y-2 border-t p-3">
          {message && (
            <p role="alert" className="font-semibold text-red-700">
              {message}
            </p>
          )}
          {promoOpen || promoCode ? (
            <input
              className={`${field} uppercase`}
              aria-label="Mã giảm giá"
              placeholder="Mã giảm giá (nếu có)"
              maxLength={20}
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value);
                setKey(crypto.randomUUID());
              }}
            />
          ) : (
            <button
              className={`${btnSecondary} w-full`}
              onClick={() => {
                setPromoOpen(true);
              }}
            >
              + Mã giảm giá
            </button>
          )}
          {current && current.discount > 0 && (
            <>
              <p className="flex justify-between text-muted">
                <span>Tạm tính</span>
                <span>{money(subtotal)}</span>
              </p>
              <p className="flex justify-between font-semibold text-green-700">
                <span>{current.promotionName}</span>
                <span>−{money(current.discount)}</span>
              </p>
            </>
          )}
          <button
            className={`${btnPrimary} min-h-16 w-full text-xl`}
            disabled={sending || cart.length === 0}
            onClick={() => void send()}
          >
            Tạo đơn · {money(current?.total ?? subtotal)}
          </button>
        </div>
      </div>
    </section>
  );
}
