import { useEffect, useRef, useState } from 'react';
import { unitPrice } from '../../shared/price';
import { money } from '../api';
import { priced, type CartLine } from '../cart';

const QUICK_NOTES = ['Ít đá', 'Không đá', 'Ít ngọt'];
const step =
  'grid size-11 place-items-center rounded-full border bg-white text-xl disabled:opacity-40';

/** Giỏ ở quầy: gọn hơn giỏ khách, ghi chú mở khi cần. */
export default function CounterCart({
  cart,
  disabled,
  last,
  onChange,
}: {
  cart: CartLine[];
  disabled: boolean;
  /** Dòng vừa thêm: cuộn tới và tô sáng. */
  last: { index: number; n: number } | null;
  onChange: (next: CartLine[]) => void;
}) {
  const [noting, setNoting] = useState<CartLine['item'] | null>(null);
  const set = (index: number, patch: Partial<CartLine>) => {
    onChange(cart.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (last) list.current?.children[last.index]?.scrollIntoView({ block: 'nearest' });
  }, [last]);
  if (cart.length === 0)
    return <p className="py-10 text-center text-muted">Chạm món để thêm vào đơn</p>;

  return (
    <ul ref={list} className="divide-y">
      {cart.map((line, index) => {
        const name = line.item.name;
        return (
          <li
            key={index}
            className={`space-y-2 py-2 ${last?.index === index ? 'bg-amber-50' : ''}`}
          >
            <p className="flex items-center gap-2 font-bold">
              <span className="grow">{name}</span>
              <span className="tabular-nums">{money(unitPrice(priced(line)) * line.quantity)}</span>
              <button
                className="size-11 text-lg text-muted"
                aria-label={`Bỏ ${name}`}
                disabled={disabled}
                onClick={() => {
                  onChange(cart.filter((_, i) => i !== index));
                }}
              >
                ✕
              </button>
            </p>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {line.item.optionGroups.map((group) =>
                group.options.map((option) => {
                  const on = line.optionIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      disabled={disabled || (option.soldOut && !on)}
                      aria-pressed={on}
                      className={`min-h-11 rounded-full border px-4 text-sm disabled:opacity-40 ${on ? 'border-brand bg-brand-soft font-bold text-brand' : 'bg-white'}`}
                      onClick={() => {
                        const inGroup = new Set(group.options.map((o) => o.id));
                        const others =
                          group.maxSelect === 1
                            ? line.optionIds.filter((id) => !inGroup.has(id))
                            : line.optionIds.filter((id) => id !== option.id);
                        const removes = on && (group.maxSelect > 1 || group.minSelect === 0);
                        set(index, { optionIds: removes ? others : [...others, option.id] });
                      }}
                    >
                      {option.name}
                    </button>
                  );
                }),
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                className={step}
                aria-label={`Bớt ${name}`}
                disabled={disabled || line.quantity <= 1}
                onClick={() => {
                  set(index, { quantity: line.quantity - 1 });
                }}
              >
                −
              </button>
              <span
                className="min-w-8 text-center text-lg font-extrabold"
                aria-label={`Số ly ${name}`}
              >
                {line.quantity}
              </span>
              <button
                className={step}
                aria-label={`Tăng ${name}`}
                disabled={disabled || line.quantity >= 20}
                onClick={() => {
                  set(index, { quantity: line.quantity + 1 });
                }}
              >
                +
              </button>
              {noting !== line.item && !line.note && (
                <button
                  className="ml-auto min-h-11 px-2 font-semibold text-brand"
                  disabled={disabled}
                  onClick={() => {
                    setNoting(line.item);
                  }}
                >
                  + Ghi chú
                </button>
              )}
            </div>
            {(noting === line.item || line.note) && (
              <>
                <input
                  className="min-h-11 w-full rounded-xl border px-3"
                  aria-label={`Ghi chú ${name}`}
                  placeholder="Ghi chú (ít đá…)"
                  maxLength={100}
                  disabled={disabled}
                  value={line.note}
                  onChange={(e) => {
                    setNoting(line.item);
                    set(index, { note: e.target.value });
                  }}
                />
                <div className="flex gap-2">
                  {QUICK_NOTES.map((note) => (
                    <button
                      key={note}
                      className="min-h-11 rounded-full border bg-white px-3 text-sm"
                      disabled={disabled}
                      onClick={() => {
                        setNoting(line.item);
                        const next = line.note ? `${line.note}, ${note.toLowerCase()}` : note;
                        set(index, { note: next.slice(0, 100) });
                      }}
                    >
                      {note}
                    </button>
                  ))}
                </div>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
