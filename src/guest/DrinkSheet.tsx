import { useState } from 'react';
import type { MenuItem } from '../../shared/api';
import { toggleOption } from '../../shared/cart';
import { orderable, unitPrice } from '../../shared/price';
import { money } from '../api';
import { priced, type CartLine } from '../cart';
import Sheet from '../Sheet';
import Thumb from '../Thumb';

const NOTES = ['Ít đá', 'Không đá', 'Ít ngọt'];
/** Các ghi chú loại trừ nhau. */
const OPPOSITE: Record<string, string> = { 'Ít đá': 'Không đá', 'Không đá': 'Ít đá' };

/** Chọn size, topping, ghi chú và số ly trước khi cho vào giỏ. */
export default function DrinkSheet({
  item,
  initial,
  editing,
  disabled,
  onSubmit,
  onClose,
}: {
  item: MenuItem;
  initial: CartLine;
  editing: boolean;
  disabled: boolean;
  onSubmit: (line: CartLine) => void;
  onClose: () => void;
}) {
  const [optionIds, setOptionIds] = useState(initial.optionIds);
  const [note, setNote] = useState(initial.note);
  const [quantity, setQuantity] = useState(initial.quantity);
  const line = { item, optionIds, note, quantity };
  const complete = item.optionGroups.every(
    (g) => g.options.filter((o) => optionIds.includes(o.id)).length >= g.minSelect,
  );
  const available = orderable(item);

  return (
    <Sheet label={item.name} locked={false} onClose={onClose}>
      <div className="relative -mx-5 -mt-5">
        <Thumb name={item.name} imagePath={item.imagePath} className="h-28 w-full" />
        <span className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-black/25" />
        <button
          className="absolute top-3 right-3 size-11 rounded-full bg-white text-xl shadow"
          aria-label="Đóng"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <h2 className="font-display text-[26px] leading-tight font-bold text-brand">{item.name}</h2>
      {item.description && <p className="text-muted">{item.description}</p>}
      <p className="font-extrabold">{money(unitPrice(priced(line)))}</p>

      {item.optionGroups.map((group) => {
        const picked = group.options.filter((o) => optionIds.includes(o.id)).length;
        const hint =
          group.minSelect === 1 && group.maxSelect === 1
            ? 'Chọn 1'
            : group.minSelect > 0
              ? `Chọn ${String(group.minSelect)} đến ${String(group.maxSelect)}`
              : `Tối đa ${String(group.maxSelect)}`;
        return (
          <fieldset key={group.id} className="space-y-2">
            <legend className="mb-1 flex w-full justify-between">
              <span className="font-extrabold">{group.name}</span>
              <span className="text-sm text-muted">{hint}</span>
            </legend>
            {group.options.map((option) => {
              const on = optionIds.includes(option.id);
              const full = group.maxSelect > 1 && picked >= group.maxSelect;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`flex min-h-13 w-full items-center gap-3 rounded-[14px] border px-4 text-left disabled:opacity-45 ${on ? 'border-brand bg-brand-soft' : ''}`}
                  aria-pressed={on}
                  disabled={disabled || (!on && (option.soldOut || full))}
                  onClick={() => {
                    setOptionIds(toggleOption(optionIds, group, option.id));
                  }}
                >
                  <span
                    className={`grid size-5 place-items-center border-2 text-xs text-cream ${group.maxSelect === 1 ? 'rounded-full' : 'rounded'} ${on ? 'border-brand bg-brand' : 'border-gray-400'}`}
                    aria-hidden="true"
                  >
                    {on ? '✓' : ''}
                  </span>
                  <span className="grow font-semibold">{option.name}</span>
                  <span className="text-sm text-muted">
                    {option.soldOut
                      ? 'Tạm hết'
                      : option.priceDelta !== 0
                        ? `${option.priceDelta > 0 ? '+' : ''}${money(option.priceDelta)}`
                        : ''}
                  </span>
                </button>
              );
            })}
          </fieldset>
        );
      })}

      <div className="flex flex-wrap gap-2">
        {NOTES.map((text) => (
          <button
            key={text}
            type="button"
            className={`min-h-11 rounded-full border px-4 text-sm ${note.includes(text) ? 'border-brand bg-brand-soft' : ''}`}
            aria-pressed={note.includes(text)}
            onClick={() => {
              const parts = note.split(', ').filter(Boolean);
              const next = parts.includes(text)
                ? parts.filter((p) => p !== text)
                : [...parts.filter((p) => p !== OPPOSITE[text]), text];
              setNote(next.join(', ').slice(0, 100));
            }}
          >
            {text}
          </button>
        ))}
      </div>

      <input
        className="min-h-12 w-full rounded-[14px] border px-4"
        aria-label={`Ghi chú ${item.name}`}
        placeholder="Ghi chú cho quán"
        maxLength={100}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      <div className="sticky bottom-0 -mx-5 -mb-5 flex items-center gap-3 border-t bg-white p-4">
        {(
          [
            [-1, '−', 'Bớt'],
            [1, '+', 'Tăng'],
          ] as const
        ).map(([step, sign, label]) => (
          <button
            key={sign}
            className={`size-12 rounded-full border text-xl disabled:opacity-40 ${step > 0 ? 'order-2' : ''}`}
            aria-label={`${label} ${item.name}`}
            disabled={quantity + step < 1 || quantity + step > 20}
            onClick={() => {
              setQuantity(quantity + step);
            }}
          >
            {sign}
          </button>
        ))}
        <span className="order-1 w-6 text-center font-extrabold">{quantity}</span>
        <button
          className="bg-hero order-3 min-h-13 grow rounded-2xl font-extrabold text-cream disabled:bg-none disabled:bg-gray-300 disabled:text-gray-700"
          disabled={disabled || !available || !complete}
          onClick={() => {
            onSubmit(line);
          }}
        >
          {!available
            ? 'Tạm hết'
            : `${editing ? 'Cập nhật' : 'Thêm vào giỏ'} · ${money(unitPrice(priced(line)) * quantity)}`}
        </button>
      </div>
    </Sheet>
  );
}
