import type { MenuItem } from '../../shared/api';
import { money } from '../api';
import Thumb from '../Thumb';

/** Món được gọi nhiều, tính từ đơn thật 14 ngày qua (BR-38); chưa đủ số ly thì không hiện. */
export default function Bestsellers({
  items,
  disabled,
  onPick,
}: {
  items: MenuItem[];
  disabled: boolean;
  onPick: (item: MenuItem, button: HTMLElement) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Được gọi nhiều">
      <h2 className="font-display mb-2 text-xl font-bold text-brand">Được gọi nhiều</h2>
      <ul className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              className="shadow-card flex h-full w-full flex-col gap-1 rounded-2xl bg-white p-2 text-left disabled:opacity-60"
              disabled={disabled}
              aria-label={`Gọi nhiều: ${item.name}`}
              onClick={(e) => {
                onPick(item, e.currentTarget);
              }}
            >
              <Thumb
                name={item.name}
                imagePath={item.imagePath}
                className="h-20 w-full rounded-xl"
              />
              <span className="text-sm leading-snug font-semibold">{item.name}</span>
              <span className="mt-auto text-sm font-extrabold text-brand">
                {money(item.basePrice)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
