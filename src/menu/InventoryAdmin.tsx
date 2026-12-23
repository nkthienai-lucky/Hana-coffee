import { useCallback, useEffect, useState } from 'react';
import type { AdminMenu, Inventory } from '../../shared/api';
import { api, errorText } from '../api';

const field = 'rounded-xl border p-2';
const button = 'rounded-xl border px-3 py-2';
const whole = (value: string) => (/^\d{1,9}$/.test(value.trim()) ? Number(value) : null);

/** Kho nguyên liệu và định lượng (FR-18), cần quyền admin. */
export default function InventoryAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [data, setData] = useState<Inventory | null>(null);
  const [menu, setMenu] = useState<AdminMenu | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('g');
  const [threshold, setThreshold] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (error: unknown) => {
      setMessage(errorText(error));
      onError?.(error);
    },
    [onError],
  );
  const load = useCallback(() => {
    api<Inventory>('/owner/inventory').then(setData, fail);
    api<AdminMenu>('/owner/menu').then(setMenu, fail);
  }, [fail]);
  useEffect(load, [load]);

  if (!data || !menu) return <p>{message ?? 'Đang tải kho…'}</p>;

  const send = (path: string, method: string, json: unknown, done?: () => void) => {
    setMessage(null);
    setBusy(true); // mạng chậm mà bấm hai lần sẽ nhập kho hai lần
    api(`/owner/${path}`, { method, json })
      .then(() => {
        done?.();
        load();
      }, fail)
      .finally(() => {
        setBusy(false);
      });
  };
  const stock = (id: string, type: 'RECEIVE' | 'COUNT') => {
    const quantity = whole(amounts[id] ?? '');
    if (quantity === null) {
      setMessage('Số lượng phải là số nguyên.');
      return;
    }
    send(`ingredients/${id}/moves`, 'POST', { type, quantity }, () => {
      setAmounts((current) => ({ ...current, [id]: '' }));
    });
  };

  const active = data.ingredients.filter((i) => i.active);
  const [kind, ownerId = ''] = owner.split(':');
  const lines = data.recipes.filter(
    (r) => r.ownerId === ownerId && r.ownerType === (kind === 'items' ? 'ITEM' : 'OPTION'),
  );
  // Lưu cả công thức một lần, để hai lần sửa gần nhau không ghi đè mất dòng của nhau.
  const saveRecipe = (form: HTMLFormElement) => {
    const values = new FormData(form);
    const next: { ingredientId: string; quantity: number }[] = [];
    for (const i of active) {
      const value = values.get(i.id);
      const text = typeof value === 'string' ? value.trim() : '';
      const quantity = text === '' ? 0 : whole(text);
      if (quantity === null) {
        setMessage('Số lượng phải là số nguyên.');
        return;
      }
      if (quantity > 0) next.push({ ingredientId: i.id, quantity });
    }
    // Nguyên liệu đang ẩn không có trên form nên giữ nguyên dòng cũ.
    const hidden = lines
      .filter((l) => !active.some((i) => i.id === l.ingredientId))
      .map((l) => ({ ingredientId: l.ingredientId, quantity: l.quantity }));
    send(`recipes/${kind ?? ''}/${ownerId}`, 'PUT', { lines: [...hidden, ...next] });
  };

  return (
    <section className="space-y-2" aria-label="Kho nguyên liệu">
      <h2 className="font-semibold">Kho nguyên liệu</h2>
      {message && <p role="alert">{message}</p>}
      <ul className="space-y-2">
        {data.ingredients.map((i) => (
          <li key={i.id} className="space-y-1 rounded-xl border p-2">
            <p
              className={i.active && i.stock <= i.lowThreshold ? 'font-semibold text-red-700' : ''}
            >
              {i.name}: còn {i.stock} {i.unit} (báo khi còn {i.lowThreshold})
              {i.active ? '' : ' · đang ẩn'}
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                className={`${field} w-28`}
                aria-label={`Số lượng ${i.name}`}
                inputMode="numeric"
                value={amounts[i.id] ?? ''}
                onChange={(e) => {
                  setAmounts({ ...amounts, [i.id]: e.target.value });
                }}
              />
              <button
                disabled={busy}
                className={button}
                onClick={() => {
                  stock(i.id, 'RECEIVE');
                }}
              >
                Nhập thêm
              </button>
              <button
                disabled={busy}
                className={button}
                onClick={() => {
                  stock(i.id, 'COUNT');
                }}
              >
                Đếm được
              </button>
              <button
                disabled={busy}
                className="underline"
                onClick={() => {
                  send(`ingredients/${i.id}`, 'PATCH', { active: !i.active });
                }}
              >
                {i.active ? 'Ẩn' : 'Hiện'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <form
        className="flex flex-wrap gap-2"
        aria-label="Thêm nguyên liệu"
        onSubmit={(event) => {
          event.preventDefault();
          const lowThreshold = whole(threshold || '0');
          if (lowThreshold === null) {
            setMessage('Số lượng phải là số nguyên.');
            return;
          }
          send('ingredients', 'POST', { name, unit, lowThreshold }, () => {
            setName('');
            setThreshold('');
          });
        }}
      >
        <input
          className={field}
          aria-label="Tên nguyên liệu"
          placeholder="Tên nguyên liệu"
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <select
          className={field}
          aria-label="Đơn vị"
          value={unit}
          onChange={(e) => {
            setUnit(e.target.value);
          }}
        >
          {['g', 'ml', 'cái'].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <input
          className={`${field} w-32`}
          aria-label="Báo khi còn"
          placeholder="Báo khi còn"
          inputMode="numeric"
          value={threshold}
          onChange={(e) => {
            setThreshold(e.target.value);
          }}
        />
        <button className={button} disabled={busy}>
          Thêm nguyên liệu
        </button>
      </form>

      <h3 className="font-semibold">Định lượng mỗi ly</h3>
      <select
        className={field}
        aria-label="Món hoặc tùy chọn"
        value={owner}
        onChange={(e) => {
          setOwner(e.target.value);
        }}
      >
        <option value="">Chọn món hoặc tùy chọn…</option>
        {menu.items.map((item) => (
          <option key={item.id} value={`items:${item.id}`}>
            {item.name}
          </option>
        ))}
        {menu.options.map((option) => (
          <option key={option.id} value={`options:${option.id}`}>
            Tùy chọn {menu.optionGroups.find((g) => g.id === option.groupId)?.name}: {option.name}
          </option>
        ))}
      </select>
      {owner && (
        <form
          key={`${owner}-${JSON.stringify(lines)}`}
          className="space-y-1"
          aria-label="Định lượng"
          onSubmit={(event) => {
            event.preventDefault();
            saveRecipe(event.currentTarget);
          }}
        >
          {active.map((i) => (
            <label key={i.id} className="flex items-center gap-2">
              <span className="grow">
                {i.name} ({i.unit})
              </span>
              <input
                className={`${field} w-24`}
                name={i.id}
                aria-label={`Định lượng ${i.name}`}
                inputMode="numeric"
                defaultValue={lines.find((l) => l.ingredientId === i.id)?.quantity ?? ''}
              />
            </label>
          ))}
          <button className={button} disabled={busy}>
            Lưu định lượng
          </button>
        </form>
      )}
    </section>
  );
}
