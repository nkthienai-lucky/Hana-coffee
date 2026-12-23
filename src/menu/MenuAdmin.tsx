import { useCallback, useEffect, useState } from 'react';
import type { AdminMenu } from '../../shared/api';
import { api, money } from '../api';
import Sheet from '../Sheet';
import Thumb from '../Thumb';
import { btnPrimary, btnSecondary, card, EmptyState, field } from '../ui';
import {
  Alert,
  amountOf,
  chip,
  Loading,
  MoneyInput,
  moneyText,
  SheetTitle,
  Switch,
  Tabs,
  useAction,
} from './kit';
import PhotoField from './PhotoField';

type Item = AdminMenu['items'][number];
type Option = AdminMenu['options'][number];
type Group = AdminMenu['optionGroups'][number];
type Editing =
  | { kind: 'item'; id: string | null }
  | { kind: 'category'; id: string | null }
  | { kind: 'option'; id: string | null; groupId: string }
  | { kind: 'group'; id: string | null };
type Save = (
  path: string,
  method: 'POST' | 'PATCH',
  json: unknown,
  done: string,
) => Promise<{ id?: string } | null>;

const ruleText = (g: Group) =>
  g.minSelect > 0
    ? `Bắt buộc chọn ${String(g.minSelect)}${g.maxSelect > g.minSelect ? `, tối đa ${String(g.maxSelect)}` : ''}`
    : `Không bắt buộc, tối đa ${String(g.maxSelect)}`;

/** Sửa thực đơn (FR-01). Dùng ở `/chu` và trên quầy sau khi nhập mã admin. */
export default function MenuAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [menu, setMenu] = useState<AdminMenu | null>(null);
  const [tab, setTab] = useState<'items' | 'options'>('items');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const { busy, error, setError, fail, run, toast } = useAction(onError);

  const load = useCallback(() => api<AdminMenu>('/owner/menu').then(setMenu, fail), [fail]);
  useEffect(() => {
    void load();
  }, [load]);

  const save: Save = async (path, method, json, done) => {
    let result: { id?: string } = {};
    const ok = await run(async () => {
      result = await api(`/owner/${path}`, { method, json });
      await load();
    }, done);
    return ok ? result : null;
  };
  const open = (next: Editing) => {
    setError(null);
    setEditing(next);
  };
  const close = () => {
    setEditing(null);
    setError(null);
  };

  if (!menu) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải thực đơn…" />;

  const needle = search.trim().toLocaleLowerCase('vi');
  const found = menu.items.filter(
    (i) =>
      i.name.toLocaleLowerCase('vi').includes(needle) &&
      (category === null || i.categoryId === category),
  );
  const hidden = found.filter((i) => !i.active);

  const row = (item: Item) => (
    <li key={item.id} className="shadow-card flex items-center gap-2 rounded-2xl bg-white p-2">
      <button
        type="button"
        className="flex min-h-14 min-w-0 grow items-center gap-3 text-left"
        aria-label={`Sửa ${item.name}`}
        onClick={() => {
          open({ kind: 'item', id: item.id });
        }}
      >
        <Thumb
          name={item.name}
          imagePath={item.imagePath}
          className="size-14 shrink-0 rounded-xl"
        />
        <span className="min-w-0">
          <span className="block font-semibold">{item.name}</span>
          <span className="block font-extrabold text-brand">{money(item.basePrice)}</span>
        </span>
      </button>
      {item.active && (
        <span className="flex flex-col items-center text-xs">
          <Switch
            checked={!item.soldOut}
            label={`Còn bán ${item.name}`}
            disabled={busy}
            onChange={(on) =>
              void save(
                `items/${item.id}`,
                'PATCH',
                { soldOut: !on },
                on ? `${item.name} bán lại` : `Đã báo hết ${item.name}`,
              )
            }
          />
          {item.soldOut ? 'Hết' : 'Còn'}
        </span>
      )}
    </li>
  );

  return (
    <div className="space-y-4">
      {toast}
      <Tabs
        label="Phần của thực đơn"
        items={[
          ['items', 'Món'],
          ['options', 'Size & topping'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {!editing && <Alert>{error}</Alert>}

      {tab === 'items' && (
        <>
          <input
            type="search"
            className={field}
            aria-label="Tìm món"
            placeholder="Tìm món…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {[{ id: null, name: 'Tất cả' }, ...menu.categories].map((c) => (
              <button
                type="button"
                key={c.id ?? ''}
                className={chip(category === c.id)}
                aria-pressed={category === c.id}
                onClick={() => {
                  setCategory(c.id);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${btnPrimary} w-full`}
            disabled={menu.categories.length === 0}
            onClick={() => {
              open({ kind: 'item', id: null });
            }}
          >
            Thêm món
          </button>
          {menu.items.length === 0 && (
            <EmptyState>Chưa có món nào. Thêm nhóm món rồi thêm món.</EmptyState>
          )}
          {menu.categories
            .filter((c) => category === null || c.id === category)
            .map((c) => (
              <section key={c.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold">{c.name}</h3>
                  <button
                    type="button"
                    className="min-h-12 px-3 text-sm text-brand underline"
                    aria-label={`Đổi tên nhóm món ${c.name}`}
                    onClick={() => {
                      open({ kind: 'category', id: c.id });
                    }}
                  >
                    Đổi tên
                  </button>
                </div>
                <ul className="space-y-2">
                  {found.filter((i) => i.active && i.categoryId === c.id).map(row)}
                </ul>
              </section>
            ))}
          {hidden.length > 0 && (
            <details>
              <summary className="min-h-12 py-3 font-semibold">Đã ẩn ({hidden.length})</summary>
              <ul className="space-y-2 opacity-70">{hidden.map(row)}</ul>
            </details>
          )}
          <button
            type="button"
            className={`${btnSecondary} w-full`}
            onClick={() => {
              open({ kind: 'category', id: null });
            }}
          >
            Thêm nhóm món
          </button>
        </>
      )}

      {tab === 'options' && (
        <>
          {menu.optionGroups.length === 0 && (
            <EmptyState>Chưa có size hay topping. Thêm một nhóm để bắt đầu.</EmptyState>
          )}
          {menu.optionGroups.map((group) => (
            <section key={group.id} className={`${card} space-y-2`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold">{group.name}</h3>
                  <p className="text-sm text-muted">
                    {ruleText(group)}
                    {group.active ? '' : ' · đang ẩn'}
                  </p>
                </div>
                <button
                  type="button"
                  className="min-h-12 px-2 text-sm text-brand underline"
                  aria-label={`Sửa nhóm ${group.name}`}
                  onClick={() => {
                    open({ kind: 'group', id: group.id });
                  }}
                >
                  Sửa nhóm
                </button>
              </div>
              <ul className="divide-y">
                {menu.options
                  .filter((o) => o.groupId === group.id)
                  .map((o) => (
                    <li key={o.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        className={`flex min-h-12 grow justify-between text-left items-center ${o.active ? '' : 'text-muted line-through'}`}
                        aria-label={`Sửa tùy chọn ${o.name}`}
                        onClick={() => {
                          open({ kind: 'option', id: o.id, groupId: group.id });
                        }}
                      >
                        <span>{o.name}</span>
                        <span>+{money(o.priceDelta)}</span>
                      </button>
                      <Switch
                        checked={!o.soldOut}
                        label={`Còn ${o.name}`}
                        disabled={busy}
                        onChange={(on) =>
                          void save(
                            `options/${o.id}`,
                            'PATCH',
                            { soldOut: !on },
                            on ? `${o.name} có lại` : `Đã báo hết ${o.name}`,
                          )
                        }
                      />
                    </li>
                  ))}
              </ul>
              <button
                type="button"
                className={`${btnSecondary} w-full`}
                onClick={() => {
                  open({ kind: 'option', id: null, groupId: group.id });
                }}
              >
                Thêm vào {group.name}
              </button>
            </section>
          ))}
          <button
            type="button"
            className={`${btnPrimary} w-full`}
            onClick={() => {
              open({ kind: 'group', id: null });
            }}
          >
            Thêm nhóm tùy chọn
          </button>
        </>
      )}

      {editing?.kind === 'item' && (
        <Sheet label="Sửa món" locked={busy} onClose={close}>
          <ItemForm
            key={editing.id ?? 'new'}
            menu={menu}
            item={menu.items.find((i) => i.id === editing.id) ?? null}
            category={category}
            busy={busy}
            error={error}
            save={save}
            onPhoto={() => void load()}
            onCreated={(id) => {
              setEditing({ kind: 'item', id });
            }}
            onClose={close}
          />
        </Sheet>
      )}
      {editing && editing.kind !== 'item' && (
        <Sheet label="Sửa thực đơn" locked={busy} onClose={close}>
          {editing.kind === 'category' && (
            <NameForm
              title={editing.id ? 'Đổi tên nhóm món' : 'Nhóm món mới'}
              label="Tên nhóm món"
              initial={menu.categories.find((c) => c.id === editing.id)?.name ?? ''}
              busy={busy}
              error={error}
              onClose={close}
              onSave={async (name) => {
                const done = await (editing.id
                  ? save(`categories/${editing.id}`, 'PATCH', { name }, `Đã lưu nhóm ${name}`)
                  : save(
                      'categories',
                      'POST',
                      { name, sortOrder: menu.categories.length + 1 },
                      `Đã thêm nhóm ${name}`,
                    ));
                if (done) close();
              }}
            />
          )}
          {editing.kind === 'group' && (
            <GroupForm
              group={menu.optionGroups.find((g) => g.id === editing.id) ?? null}
              busy={busy}
              error={error}
              save={save}
              onClose={close}
            />
          )}
          {editing.kind === 'option' && (
            <OptionForm
              option={menu.options.find((o) => o.id === editing.id) ?? null}
              groupId={editing.groupId}
              busy={busy}
              error={error}
              save={save}
              onClose={close}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}

function ItemForm({
  menu,
  item,
  category,
  busy,
  error,
  save,
  onPhoto,
  onCreated,
  onClose,
}: {
  menu: AdminMenu;
  item: Item | null;
  category: string | null;
  busy: boolean;
  error: string | null;
  save: Save;
  onPhoto: () => void;
  onCreated: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item ? moneyText(item.basePrice) : '');
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? category ?? menu.categories[0]?.id ?? '',
  );
  const [groupIds, setGroupIds] = useState(item?.groupIds ?? []);
  const [active, setActive] = useState(item?.active ?? true);
  const [description, setDescription] = useState(item?.description ?? '');

  return (
    <form
      className="space-y-3"
      aria-label={item ? `Sửa ${item.name}` : 'Món mới'}
      onSubmit={(event) => {
        event.preventDefault();
        const basePrice = amountOf(price);
        if (basePrice === null) return;
        const fields = {
          name,
          basePrice,
          categoryId,
          groupIds,
          active,
          description: description.trim() || null,
        };
        void (async () => {
          if (item) {
            if (await save(`items/${item.id}`, 'PATCH', fields, `Đã lưu món ${name}`)) onClose();
            return;
          }
          const created = await save(
            'items',
            'POST',
            { ...fields, sortOrder: menu.items.length + 1 },
            `Đã thêm món ${name}`,
          );
          // Giữ bảng mở để chụp ảnh ngay cho món mới.
          if (created?.id) onCreated(created.id);
          else if (created) onClose();
        })();
      }}
    >
      <SheetTitle onClose={onClose}>{item ? item.name : 'Món mới'}</SheetTitle>
      {item ? (
        <PhotoField itemId={item.id} imagePath={item.imagePath} onSaved={onPhoto} />
      ) : (
        <p className="text-sm text-muted">Lưu món xong là thêm ảnh được ngay.</p>
      )}
      <label className="block font-semibold">
        Tên món
        <input
          className={field}
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <label className="block font-semibold">
        Mô tả ngắn (khách thấy)
        <input
          className={field}
          maxLength={200}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
      </label>
      <MoneyInput label="Giá" required value={price} onChange={setPrice} />
      <fieldset>
        <legend className="font-semibold">Nhóm món</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {menu.categories.map((c) => (
            <button
              type="button"
              key={c.id}
              className={chip(categoryId === c.id)}
              aria-pressed={categoryId === c.id}
              onClick={() => {
                setCategoryId(c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </fieldset>
      {menu.optionGroups.length > 0 && (
        <fieldset>
          <legend className="font-semibold">Khách được chọn thêm</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {menu.optionGroups.map((group) => {
              const on = groupIds.includes(group.id);
              return (
                <button
                  type="button"
                  key={group.id}
                  className={chip(on)}
                  aria-pressed={on}
                  onClick={() => {
                    setGroupIds(
                      on ? groupIds.filter((id) => id !== group.id) : [...groupIds, group.id],
                    );
                  }}
                >
                  {group.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <div className="flex items-center justify-between">
        <span className="font-semibold">Hiện trong thực đơn</span>
        <Switch checked={active} label="Đang bán" onChange={setActive} />
      </div>
      <div className="sticky bottom-0 space-y-2 bg-white py-2">
        <Alert>{error}</Alert>
        <button className={`${btnPrimary} w-full`} disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu món'}
        </button>
      </div>
    </form>
  );
}

function NameForm({
  title,
  label,
  initial,
  busy,
  error,
  onSave,
  onClose,
}: {
  title: string;
  label: string;
  initial: string;
  busy: boolean;
  error: string | null;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <form
      className="space-y-3"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(name);
      }}
    >
      <SheetTitle onClose={onClose}>{title}</SheetTitle>
      <label className="block font-semibold">
        {label}
        <input
          className={field}
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu'}
      </button>
    </form>
  );
}

function GroupForm({
  group,
  busy,
  error,
  save,
  onClose,
}: {
  group: Group | null;
  busy: boolean;
  error: string | null;
  save: Save;
  onClose: () => void;
}) {
  const [name, setName] = useState(group?.name ?? '');
  const [rule, setRule] = useState<'one' | 'optional' | 'many'>(
    !group ? 'optional' : group.maxSelect > 1 ? 'many' : group.minSelect > 0 ? 'one' : 'optional',
  );
  const [max, setMax] = useState(String(group && group.maxSelect > 1 ? group.maxSelect : 2));
  return (
    <form
      className="space-y-3"
      aria-label="Nhóm tùy chọn"
      onSubmit={(event) => {
        event.preventDefault();
        const maxSelect = rule === 'many' ? Number(max) : 1;
        const fields = {
          name,
          minSelect:
            rule === 'one' ? 1 : rule === 'many' ? Math.min(group?.minSelect ?? 0, maxSelect) : 0,
          maxSelect,
        };
        void (async () => {
          const done = await (group
            ? save(`option-groups/${group.id}`, 'PATCH', fields, `Đã lưu nhóm ${name}`)
            : save('option-groups', 'POST', fields, `Đã thêm nhóm ${name}`));
          if (done) onClose();
        })();
      }}
    >
      <SheetTitle onClose={onClose}>{group ? 'Sửa nhóm' : 'Nhóm tùy chọn mới'}</SheetTitle>
      <label className="block font-semibold">
        Tên nhóm
        <input
          className={field}
          required
          maxLength={60}
          placeholder="Size, Topping, Đường…"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <fieldset>
        <legend className="font-semibold">Khách chọn thế nào?</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {(
            [
              ['one', 'Bắt buộc chọn 1'],
              ['optional', 'Tối đa 1'],
              ['many', 'Chọn nhiều'],
            ] as const
          ).map(([id, text]) => (
            <button
              type="button"
              key={id}
              className={chip(rule === id)}
              aria-pressed={rule === id}
              onClick={() => {
                setRule(id);
              }}
            >
              {text}
            </button>
          ))}
        </div>
      </fieldset>
      {rule === 'many' && (
        <label className="block font-semibold">
          Tối đa mấy loại
          <input
            className={field}
            type="number"
            min={2}
            max={10}
            required
            value={max}
            onChange={(e) => {
              setMax(e.target.value);
            }}
          />
        </label>
      )}
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu nhóm'}
      </button>
      {group && (
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          aria-label={`${group.active ? 'Ẩn' : 'Hiện'} nhóm ${group.name}`}
          disabled={busy}
          onClick={() => {
            void save(
              `option-groups/${group.id}`,
              'PATCH',
              { active: !group.active },
              group.active ? `Đã ẩn nhóm ${group.name}` : `Đã hiện nhóm ${group.name}`,
            ).then((done) => {
              if (done) onClose();
            });
          }}
        >
          {group.active ? 'Ẩn nhóm' : 'Hiện nhóm'}
        </button>
      )}
    </form>
  );
}

function OptionForm({
  option,
  groupId,
  busy,
  error,
  save,
  onClose,
}: {
  option: Option | null;
  groupId: string;
  busy: boolean;
  error: string | null;
  save: Save;
  onClose: () => void;
}) {
  const [name, setName] = useState(option?.name ?? '');
  const [price, setPrice] = useState(moneyText(option?.priceDelta ?? 0));
  return (
    <form
      className="space-y-3"
      aria-label={option ? `Sửa ${option.name}` : 'Tùy chọn mới'}
      onSubmit={(event) => {
        event.preventDefault();
        const priceDelta = amountOf(price || '0');
        if (priceDelta === null) return;
        void (async () => {
          const done = await (option
            ? save(`options/${option.id}`, 'PATCH', { name, priceDelta }, `Đã lưu ${name}`)
            : save('options', 'POST', { groupId, name, priceDelta }, `Đã thêm ${name}`));
          if (done) onClose();
        })();
      }}
    >
      <SheetTitle onClose={onClose}>{option ? option.name : 'Tùy chọn mới'}</SheetTitle>
      <label className="block font-semibold">
        Tên tùy chọn
        <input
          className={field}
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <MoneyInput label="Giá thêm" value={price} onChange={setPrice} />
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu'}
      </button>
      {option && (
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          aria-label={`${option.active ? 'Ẩn' : 'Hiện'} ${option.name}`}
          disabled={busy}
          onClick={() => {
            void save(
              `options/${option.id}`,
              'PATCH',
              { active: !option.active },
              option.active ? `Đã ẩn ${option.name}` : `Đã hiện ${option.name}`,
            ).then((done) => {
              if (done) onClose();
            });
          }}
        >
          {option.active ? 'Ẩn khỏi thực đơn' : 'Hiện lại'}
        </button>
      )}
    </form>
  );
}
