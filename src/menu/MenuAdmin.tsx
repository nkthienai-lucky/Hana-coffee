import { useCallback, useEffect, useState } from 'react';
import type { AdminMenu } from '../../shared/api';
import { parseMoney } from '../../shared/price';
import { api, errorText, money } from '../api';
import PhotoField from './PhotoField';

type Item = AdminMenu['items'][number];

const BAD_MONEY = 'Giá chưa đúng. Gõ số đồng, ví dụ 10000 hoặc 10.000.';
const input = 'w-full rounded-xl border p-2';
const primary = 'rounded-xl bg-brand px-4 py-2 text-white';

/** Sửa thực đơn (FR-01). Dùng ở `/chu` và trên quầy sau khi nhập mã admin. */
export default function MenuAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [menu, setMenu] = useState<AdminMenu | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);

  const fail = useCallback(
    (error: unknown) => {
      setMessage(errorText(error));
      onError?.(error);
    },
    [onError],
  );
  const load = useCallback(() => {
    api<AdminMenu>('/owner/menu').then(setMenu, fail);
  }, [fail]);
  useEffect(load, [load]);

  const save = async (path: string, method: 'POST' | 'PATCH', json: unknown) => {
    setMessage(null);
    try {
      await api(`/owner/${path}`, { method, json });
      load();
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  };

  if (!menu) return <p>{message ?? 'Đang tải thực đơn…'}</p>;

  return (
    <div className="space-y-6">
      {message && <p role="alert">{message}</p>}

      <section className="space-y-2">
        <h2 className="font-semibold">Món</h2>
        {menu.categories.map((category) => (
          <div key={category.id}>
            <p className="text-sm font-semibold">{category.name}</p>
            <ul className="space-y-1">
              {menu.items
                .filter((i) => i.categoryId === category.id)
                .map((item) => (
                  <li key={item.id} className="flex justify-between rounded-xl border p-2">
                    <span className={item.active ? '' : 'text-gray-500 line-through'}>
                      {item.name} · {money(item.basePrice)}
                    </span>
                    <button
                      className="underline"
                      aria-label={`Sửa ${item.name}`}
                      onClick={() => {
                        setEditing(item);
                      }}
                    >
                      Sửa
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <button
          className={primary}
          disabled={menu.categories.length === 0}
          onClick={() => {
            setEditing('new');
          }}
        >
          Thêm món
        </button>
        {editing && (
          <ItemForm
            key={editing === 'new' ? 'new' : editing.id}
            menu={menu}
            item={
              editing === 'new' ? null : (menu.items.find((i) => i.id === editing.id) ?? editing)
            }
            onPhoto={load}
            onClose={() => {
              setEditing(null);
            }}
            onSave={async (fields) => {
              const done =
                editing === 'new'
                  ? await save('items', 'POST', { ...fields, sortOrder: menu.items.length + 1 })
                  : await save(`items/${editing.id}`, 'PATCH', fields);
              if (done) setEditing(null);
            }}
          />
        )}
      </section>

      <AddForm
        title="Thêm nhóm món"
        label="Tên nhóm món"
        onAdd={(name) =>
          save('categories', 'POST', { name, sortOrder: menu.categories.length + 1 })
        }
      />

      <section className="space-y-2">
        <h2 className="font-semibold">Tùy chọn (size, topping…)</h2>
        {menu.optionGroups.map((group) => (
          <div key={group.id} className="space-y-1 rounded-xl border p-2">
            <p className="font-semibold">
              {group.name}
              <span className="font-normal">
                {' '}
                (chọn {group.minSelect}–{group.maxSelect}){group.active ? '' : ' · đang ẩn'}
              </span>
              <button
                className="float-right font-normal underline"
                aria-label={`${group.active ? 'Ẩn' : 'Hiện'} nhóm ${group.name}`}
                onClick={() => {
                  void save(`option-groups/${group.id}`, 'PATCH', { active: !group.active });
                }}
              >
                {group.active ? 'Ẩn nhóm' : 'Hiện nhóm'}
              </button>
            </p>
            <ul>
              {menu.options
                .filter((o) => o.groupId === group.id)
                .map((o) => (
                  <li key={o.id} className="flex justify-between">
                    <span>
                      {o.name} +{money(o.priceDelta)}
                      {o.active ? '' : ' · đang ẩn'}
                    </span>
                    <button
                      className="ml-auto mr-3 underline"
                      aria-label={`${o.active ? 'Ẩn' : 'Hiện'} ${o.name}`}
                      onClick={() => {
                        void save(`options/${o.id}`, 'PATCH', { active: !o.active });
                      }}
                    >
                      {o.active ? 'Ẩn' : 'Hiện'}
                    </button>
                    <button
                      className="underline"
                      aria-label={`Đổi giá ${o.name}`}
                      onClick={() => {
                        const value = prompt(`Giá thêm của ${o.name} (đồng)`, String(o.priceDelta));
                        if (value === null) return;
                        const priceDelta = parseMoney(value);
                        if (priceDelta === null) setMessage(BAD_MONEY);
                        else void save(`options/${o.id}`, 'PATCH', { priceDelta });
                      }}
                    >
                      Đổi giá
                    </button>
                  </li>
                ))}
            </ul>
            <AddForm
              title={`Thêm vào ${group.name}`}
              label="Tên tùy chọn"
              withPrice
              onAdd={(name, priceDelta) =>
                save('options', 'POST', { groupId: group.id, name, priceDelta })
              }
            />
          </div>
        ))}
        <AddForm
          title="Thêm nhóm tùy chọn (chọn tối đa 1)"
          label="Tên nhóm tùy chọn"
          onAdd={(name) => save('option-groups', 'POST', { name, minSelect: 0, maxSelect: 1 })}
        />
      </section>
    </div>
  );
}

function ItemForm({
  menu,
  item,
  onSave,
  onClose,
  onPhoto,
}: {
  menu: AdminMenu;
  item: Item | null;
  onSave: (fields: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
  onPhoto: () => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(String(item?.basePrice ?? ''));
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? menu.categories[0]?.id ?? '');
  const [groupIds, setGroupIds] = useState(item?.groupIds ?? []);
  const [active, setActive] = useState(item?.active ?? true);
  const [description, setDescription] = useState(item?.description ?? '');

  return (
    <form
      className="space-y-2 rounded-xl border p-3"
      aria-label={item ? `Sửa ${item.name}` : 'Món mới'}
      onSubmit={(event) => {
        event.preventDefault();
        const basePrice = parseMoney(price);
        if (basePrice !== null)
          void onSave({
            name,
            basePrice,
            categoryId,
            groupIds,
            active,
            description: description.trim() || null,
          });
      }}
    >
      <label className="block">
        Tên món
        <input
          className={input}
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <label className="block">
        Mô tả ngắn (khách thấy)
        <input
          className={input}
          maxLength={200}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
      </label>
      <label className="block">
        Giá (đồng)
        <input
          className={input}
          required
          inputMode="numeric"
          pattern="(\d+|\d{1,3}([.,]\d{3})+)"
          title={BAD_MONEY}
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
          }}
        />
      </label>
      <label className="block">
        Nhóm món
        <select
          className={input}
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
          }}
        >
          {menu.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {menu.optionGroups.map((group) => (
        <label key={group.id} className="mr-3 inline-block">
          <input
            type="checkbox"
            checked={groupIds.includes(group.id)}
            onChange={(e) => {
              setGroupIds(
                e.target.checked
                  ? [...groupIds, group.id]
                  : groupIds.filter((id) => id !== group.id),
              );
            }}
          />{' '}
          {group.name}
        </label>
      ))}
      <label className="block">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => {
            setActive(e.target.checked);
          }}
        />{' '}
        Đang bán
      </label>
      {item ? (
        <PhotoField itemId={item.id} imagePath={item.imagePath} onSaved={onPhoto} />
      ) : (
        <p className="text-sm">Lưu món trước, rồi bấm Sửa để thêm ảnh.</p>
      )}
      <div className="flex gap-2">
        <button className={primary}>Lưu món</button>
        <button type="button" className="rounded-xl border px-4 py-2" onClick={onClose}>
          Thôi
        </button>
      </div>
    </form>
  );
}

function AddForm({
  title,
  label,
  withPrice = false,
  onAdd,
}: {
  title: string;
  label: string;
  withPrice?: boolean;
  onAdd: (name: string, price: number) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('0');
  return (
    <form
      className="flex flex-wrap gap-2"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        void onAdd(name, parseMoney(price) ?? 0).then((done) => {
          if (done) {
            setName('');
            setPrice('0');
          }
        });
      }}
    >
      <input
        className="grow rounded-xl border p-2"
        aria-label={label}
        placeholder={label}
        required
        maxLength={60}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
        }}
      />
      {withPrice && (
        <input
          className="w-28 rounded-xl border p-2"
          aria-label="Giá thêm"
          required
          inputMode="numeric"
          pattern="(\d+|\d{1,3}([.,]\d{3})+)"
          title={BAD_MONEY}
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
          }}
        />
      )}
      <button className="rounded-xl border px-4 py-2">Thêm</button>
    </form>
  );
}
