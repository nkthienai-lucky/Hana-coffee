import { useRef, useEffect, useState } from 'react';
import type { Checkout, Menu, Order, Quote } from '../../shared/api';
import { orderable, orderTotal } from '../../shared/price';
import { api, errorText, money } from '../api';
import Thumb from '../Thumb';
import { defaultOptions, priced, type CartLine, syncCart } from '../cart';
import { btnPrimary, btnSecondary, field } from '../ui';
import CounterCart from './CounterCart';

/** Đơn vừa hủy cần nạp lại vào giỏ; `n` đổi mỗi lần. */
export interface Refill {
  order: Order;
  n: number;
}

/** Ghép lại theo tên món và id tùy chọn; món không còn bán thì bỏ qua. */
function linesOf(order: Order, menu: Menu) {
  const items = menu.categories.flatMap((c) => c.items);
  const lines: CartLine[] = [];
  const missing: string[] = [];
  for (const line of order.items) {
    const item = items.find((i) => (line.itemId ? i.id === line.itemId : i.name === line.name));
    if (!item || !orderable(item)) {
      missing.push(line.name);
      continue;
    }
    const options = item.optionGroups.flatMap((g) =>
      g.options.map((o) => ({ ...o, group: g.name })),
    );
    const optionIds = line.options.flatMap((picked) => {
      const found = options.find(
        (o) => o.id === picked.id || (o.group === picked.group && o.name === picked.name),
      );
      return found && !found.soldOut ? [found.id] : [];
    });
    if (optionIds.length < line.options.length) missing.push(`tùy chọn của ${line.name}`);
    lines.push({ item, optionIds, quantity: line.quantity, note: line.note ?? '' });
  }
  return { lines, missing };
}

/** Quầy tạo đơn tại bàn hoặc mang đi (FR-06); đơn vào thẳng "Chờ pha". */
export default function NewOrder({
  active: shown,
  version,
  tableId,
  onTable,
  refill,
  onCollect,
  onPrint,
}: {
  active: boolean;
  version: number;
  tableId: string;
  onTable: (id: string) => void;
  refill: Refill | null;
  onCollect: (order: Order) => void;
  onPrint: (order: Order) => void;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [tables, setTables] = useState<Checkout['tables']>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [created, setCreated] = useState<Order | null>(null);
  const [last, setLast] = useState<{ index: number; n: number } | null>(null);
  const [applied, setApplied] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [stash, setStash] = useState<CartLine[] | null>(null);
  const tableRef = useRef(tableId);
  useEffect(() => {
    tableRef.current = tableId;
  }, [tableId]);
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
  }, [version, shown]);

  if (refill && menu && refill.n !== applied) {
    const { lines, missing } = linesOf(refill.order, menu);
    setApplied(refill.n);
    // Giỏ đang làm dở được giữ lại để lấy lại, mã giảm giá không theo sang đơn làm lại.
    setStash(cart.length > 0 ? cart : null);
    setPromoCode('');
    setPromoOpen(false);
    setCart(lines);
    setKey(crypto.randomUUID());
    setCreated(null);
    setLast(null);
    setNotice(
      `Đã đưa món của đơn #${String(refill.order.orderNo)} vào giỏ.` +
        (missing.length ? ` Không còn: ${missing.join(', ')}.` : ''),
    );
  }

  // Đổi bàn là đơn khác (BR-06), kể cả khi bàn được chọn từ phiếu tính tiền.
  const [keyTable, setKeyTable] = useState(tableId);
  if (keyTable !== tableId) {
    setKeyTable(tableId);
    setKey(crypto.randomUUID());
  }

  const changeCart = (next: CartLine[]) => {
    setCart(next);
    setKey(crypto.randomUUID()); // giỏ khác là đơn khác (BR-06)
  };

  const send = async () => {
    const sentTo = tableId;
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
      setCreated(order);
      setLast(null);
      setNotice(null);
      // Đơn sau không tự vào bàn cũ; bàn vừa được chọn trong lúc gửi thì giữ.
      if (tableRef.current === sentTo) onTable('');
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
    setCreated(null);
    setNotice(null);
    setLast((prev) => ({ index: same < 0 ? cart.length : same, n: (prev?.n ?? 0) + 1 }));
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
          className="grid max-h-44 shrink-0 grid-cols-3 gap-2 overflow-y-auto border-b p-3"
          role="group"
          aria-label="Khách ngồi"
        >
          {[{ id: '', name: 'Mang đi', session: null }, ...tables].map((table) => (
            <button
              key={table.id}
              className={`min-h-12 rounded-2xl px-2 leading-tight font-semibold ${tableId === table.id ? 'bg-brand text-cream' : table.session ? 'border-2 border-brand bg-brand-soft text-brand' : 'border bg-white'}`}
              aria-pressed={tableId === table.id}
              onClick={() => {
                onTable(table.id);
              }}
            >
              {table.name}
              {table.session && <span className="block text-xs font-normal">có khách</span>}
            </button>
          ))}
        </div>
        <div className="min-h-24 grow overflow-y-auto px-3">
          {created && (
            <div className="my-2 space-y-2 rounded-2xl border-2 border-green-700 bg-green-50 p-3">
              <p role="status" className="font-bold">
                Đã tạo đơn #{created.orderNo}, {money(created.total)}.
              </p>
              <div className="flex gap-2">
                <button
                  className={`${btnPrimary} grow`}
                  onClick={() => {
                    setCreated(null);
                    onCollect(created);
                  }}
                >
                  Thu tiền
                </button>
                <button
                  className={btnSecondary}
                  onClick={() => {
                    onPrint(created);
                  }}
                >
                  In phiếu pha
                </button>
              </div>
            </div>
          )}
          {stash && (
            <button
              className="m-2 min-h-12 rounded-xl border border-brand px-3 font-semibold text-brand"
              onClick={() => {
                changeCart(stash);
                setStash(null);
                setNotice(null);
              }}
            >
              Lấy lại giỏ đang làm dở ({stash.length} dòng)
            </button>
          )}
          {notice && (
            <p role="status" className="my-2 rounded-2xl bg-amber-100 p-3 font-semibold">
              {notice}
            </p>
          )}
          <CounterCart cart={cart} disabled={sending} last={last} onChange={changeCart} />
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
            Tạo đơn · {tables.find((x) => x.id === tableId)?.name ?? 'Mang đi'} ·{' '}
            {money(current?.total ?? subtotal)}
          </button>
        </div>
      </div>
    </section>
  );
}
