import { useState } from 'react';
import { unitPrice } from '../../shared/price';
import { money } from '../api';
import { priced, type CartLine } from '../cart';
import Thumb from '../Thumb';

export const optionNames = (line: CartLine) =>
  line.item.optionGroups
    .flatMap((g) => g.options)
    .filter((o) => line.optionIds.includes(o.id))
    .map((o) => o.name)
    .join(' · ');

/** Các dòng trong giỏ của khách. */
export default function GuestCart({
  cart,
  disabled,
  problems,
  swappable,
  onChange,
  onRemove,
  onEdit,
}: {
  cart: CartLine[];
  disabled: boolean;
  /** Theo từng dòng: vì sao không gửi được. */
  problems: (string | null)[];
  /** Theo từng dòng: món còn trong thực đơn và gọi được, nên đổi tùy chọn được. */
  swappable: boolean[];
  onChange: (index: number, line: CartLine) => void;
  onRemove: (index: number) => void;
  onEdit: (index: number) => void;
}) {
  // Ô ghi chú chỉ mở khi khách cần; dòng đã có ghi chú thì luôn hiện.
  const [noting, setNoting] = useState<number[]>([]);
  return (
    <ul className="divide-y">
      {cart.map((line, index) => {
        const { item, quantity } = line;
        const problem = problems[index];
        return (
          <li key={`${item.id}-${String(index)}`} className="space-y-2 py-3">
            <div className="flex gap-3">
              <Thumb
                name={item.name}
                imagePath={item.imagePath}
                className="size-14 shrink-0 rounded-[14px]"
              />
              <span className="min-w-0 grow">
                <span className="block font-semibold">{item.name}</span>
                <span className="block text-sm text-muted">{optionNames(line)}</span>
              </span>
              <span className="font-extrabold">{money(unitPrice(priced(line)) * quantity)}</span>
            </div>
            {problem && (
              <p
                role="alert"
                className="flex flex-wrap items-center gap-x-4 rounded-[14px] bg-red-50 px-3 text-sm font-semibold text-red-700"
              >
                <span className="grow py-2">{problem}</span>
                {swappable[index] && item.optionGroups.length > 0 && (
                  <button
                    className="min-h-11 underline"
                    disabled={disabled}
                    onClick={() => {
                      onEdit(index);
                    }}
                  >
                    Đổi
                  </button>
                )}
                <button
                  className="min-h-11 underline"
                  disabled={disabled}
                  onClick={() => {
                    onRemove(index);
                  }}
                >
                  Bỏ món này
                </button>
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="flex flex-wrap items-center gap-x-4">
                {item.optionGroups.length > 0 && swappable[index] && (
                  <button
                    className="min-h-11 text-sm font-semibold text-brand underline"
                    disabled={disabled}
                    onClick={() => {
                      onEdit(index);
                    }}
                  >
                    Sửa tùy chọn
                  </button>
                )}
                {!line.note && !noting.includes(index) && (
                  <button
                    className="min-h-11 text-sm font-semibold text-brand"
                    aria-label={`Thêm ghi chú ${item.name}`}
                    disabled={disabled}
                    onClick={() => {
                      setNoting([...noting, index]);
                    }}
                  >
                    + Ghi chú
                  </button>
                )}
              </span>
              <span className="flex items-center gap-1 rounded-full border">
                <button
                  className="grid size-11 place-items-center text-xl"
                  aria-label={`${quantity === 1 ? 'Bỏ' : 'Bớt'} ${item.name}`}
                  disabled={disabled}
                  onClick={() => {
                    if (quantity === 1) onRemove(index);
                    else onChange(index, { ...line, quantity: quantity - 1 });
                  }}
                >
                  {quantity === 1 ? <Trash /> : '−'}
                </button>
                <span aria-label={`Số ly ${item.name}`} className="w-6 text-center font-extrabold">
                  {quantity}
                </span>
                <button
                  className="size-11 text-xl disabled:opacity-40"
                  aria-label={`Tăng ${item.name}`}
                  disabled={disabled || quantity >= 20}
                  onClick={() => {
                    onChange(index, { ...line, quantity: quantity + 1 });
                  }}
                >
                  +
                </button>
              </span>
            </div>
            {(line.note !== '' || noting.includes(index)) && (
              <input
                autoFocus={noting.includes(index)}
                className="min-h-11 w-full rounded-[14px] border px-3 text-sm"
                aria-label={`Ghi chú ${item.name}`}
                placeholder="Ghi chú (ít đá…)"
                maxLength={100}
                disabled={disabled}
                value={line.note}
                onChange={(e) => {
                  onChange(index, { ...line, note: e.target.value });
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Trash() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
    </svg>
  );
}
