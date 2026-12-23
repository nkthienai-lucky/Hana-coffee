import type { MenuItem } from '../shared/api';
import { unitPrice } from '../shared/price';
import { money } from './api';

export interface CartLine {
  item: MenuItem;
  optionIds: string[];
  quantity: number;
  note: string;
}

export const priced = (line: CartLine) => ({
  basePrice: line.item.basePrice,
  priceDeltas: line.item.optionGroups
    .flatMap((g) => g.options)
    .filter((o) => line.optionIds.includes(o.id))
    .map((o) => o.priceDelta),
  quantity: line.quantity,
});

export const defaultOptions = (item: MenuItem) =>
  item.optionGroups.flatMap((group) => {
    const usable = group.options.filter((o) => !o.soldOut);
    const preset = usable.filter((o) => o.isDefault);
    return (preset.length >= group.minSelect ? preset : usable.slice(0, group.minSelect)).map(
      (o) => o.id,
    );
  });

export function CartLines({
  cart,
  disabled,
  onChange,
}: {
  cart: CartLine[];
  disabled: boolean;
  onChange: (next: CartLine[]) => void;
}) {
  return (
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
                  disabled={disabled || (option.soldOut && !on)}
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
                    onChange(cart.map((l, i) => (i === index ? { ...l, optionIds: next } : l)));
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
                className="min-h-11 min-w-11 rounded border disabled:opacity-40"
                aria-label={`${label} ${line.item.name}`}
                disabled={disabled || line.quantity + step < 1 || line.quantity + step > 20}
                onClick={() => {
                  onChange(
                    cart.map((l, i) => (i === index ? { ...l, quantity: l.quantity + step } : l)),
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
            disabled={disabled}
            onClick={() => {
              onChange(cart.filter((_, i) => i !== index));
            }}
          >
            ✕
          </button>
          <input
            className="w-full rounded border px-2 py-1"
            aria-label={`Ghi chú ${line.item.name}`}
            placeholder="Ghi chú (ít đá…)"
            maxLength={100}
            disabled={disabled}
            value={line.note}
            onChange={(e) => {
              onChange(cart.map((l, i) => (i === index ? { ...l, note: e.target.value } : l)));
            }}
          />
        </div>
      ))}
    </div>
  );
}
