import { useEffect, useState } from 'react';
import type { Checkout, Menu, Order, Quote } from '../../shared/api';
import { orderable, orderTotal } from '../../shared/price';
import { api, errorText, money } from '../api';
import Thumb from '../Thumb';
import { CartLines, defaultOptions, priced, type CartLine, syncCart } from '../cart';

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
      setMessage(`Đã tạo đơn #${String(order.orderNo)}, ${money(order.total)}.`);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSending(false);
    }
  };

  if (!menu) return <p>{message ?? 'Đang tải thực đơn…'}</p>;

  return (
    <section className="grid gap-4 md:grid-cols-2" aria-label="Tạo đơn">
      <div className="space-y-3">
        {menu.categories.map((category) => (
          <div key={category.id}>
            <h2 className="font-display mb-2 text-xl font-bold text-brand">{category.name}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
              {category.items.map((item) => (
                <button
                  key={item.id}
                  className="shadow-card rounded-2xl bg-white p-2 text-left text-sm font-semibold disabled:opacity-40"
                  disabled={!orderable(item) || sending}
                  onClick={() => {
                    changeCart([
                      ...cart,
                      { item, optionIds: defaultOptions(item), quantity: 1, note: '' },
                    ]);
                  }}
                >
                  <Thumb
                    name={item.name}
                    imagePath={item.imagePath}
                    className="mb-2 h-24 w-full rounded-xl"
                  />
                  <span className="block">{item.name}</span>
                  <span className="block font-extrabold text-brand">{money(item.basePrice)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="shadow-card space-y-3 self-start rounded-3xl bg-white p-4 md:sticky md:top-3">
        <label className="block">
          Khách ngồi
          <select
            className="mt-1 w-full rounded-xl border p-2"
            value={tableId}
            onChange={(e) => {
              setTableId(e.target.value);
              setKey(crypto.randomUUID());
            }}
          >
            <option value="">Mang đi</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {message && <p role="status">{message}</p>}
        <CartLines cart={cart} disabled={sending} onChange={changeCart} />
        <input
          className="w-full rounded-xl border p-2 uppercase"
          aria-label="Mã giảm giá"
          placeholder="Mã giảm giá (nếu có)"
          maxLength={20}
          value={promoCode}
          onChange={(e) => {
            setPromoCode(e.target.value);
            setKey(crypto.randomUUID());
          }}
        />
        {current && current.discount > 0 && (
          <p>
            {current.promotionName}: −{money(current.discount)}
          </p>
        )}
        <button
          className="bg-hero min-h-14 w-full rounded-2xl text-lg font-extrabold text-cream disabled:bg-none disabled:bg-gray-300 disabled:text-gray-700"
          disabled={sending || cart.length === 0}
          onClick={() => void send()}
        >
          Tạo đơn · {money(current?.total ?? orderTotal(cart.map(priced)))}
        </button>
      </div>
    </section>
  );
}
