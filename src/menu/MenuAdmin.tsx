import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
import PhotoField, { PhotoPick } from './PhotoField';

type Item = AdminMenu['items'][number];
type Option = AdminMenu['options'][number];
type Group = AdminMenu['optionGroups'][number];
/** Món mới lấy sẵn nhóm và size/topping của món trước, khỏi chọn lại. */
type Seed = { categoryId: string; groupIds: string[] };
type Editing =
  | { kind: 'item'; id: string | null; seed?: Seed; saved?: string }
  | { kind: 'category'; id: string | null }
  | { kind: 'option'; id: string | null; groupId: string }
  | { kind: 'group'; id: string | null };
type Save = (
  path: string,
  method: 'POST' | 'PATCH',
  json: unknown,
  done: string,
) => Promise<{ id?: string } | null>;

const SUGGESTED = ['Cà phê', 'Trà', 'Trà sữa', 'Nước ép'];
const link = 'min-h-12 px-3 text-sm text-brand underline';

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

  const addCategory = (name: string) =>
    save(
      'categories',
      'POST',
      { name, sortOrder: menu.categories.length + 1 },
      `Đã thêm nhóm ${name}`,
    );
  const addSizes = async () => {
    const group = await save(
      'option-groups',
      'POST',
      { name: 'Size', minSelect: 1, maxSelect: 1 },
      'Đã tạo nhóm Size',
    );
    if (!group?.id) return;
    for (const [index, [name, priceDelta]] of (
      [
        ['M', 0],
        ['L', 5000],
      ] as const
    ).entries())
      if (
        !(await save(
          'options',
          'POST',
          { groupId: group.id, name, priceDelta, sortOrder: index + 1 },
          `Đã thêm size ${name}`,
        ))
      )
        return;
  };
  const seedFrom = (): Seed => {
    const inCategory = menu.items.filter((i) => category === null || i.categoryId === category);
    const last = [...(inCategory.length ? inCategory : menu.items)]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .at(-1);
    return {
      categoryId: category ?? last?.categoryId ?? menu.categories.find((c) => c.active)?.id ?? '',
      groupIds: last?.groupIds ?? [],
    };
  };
  /** Đổi chỗ với hàng xóm rồi đánh lại số thứ tự cho những dòng lệch. */
  const move = (
    resource: 'categories' | 'items',
    list: { id: string; sortOrder: number }[],
    id: string,
    step: -1 | 1,
  ) => {
    const next = [...list];
    const from = next.findIndex((row) => row.id === id);
    const [picked] = next.splice(from, 1);
    if (!picked) return;
    next.splice(from + step, 0, picked);
    void run(async () => {
      try {
        for (const [index, row] of next.entries())
          if (row.sortOrder !== index + 1)
            await api(`/owner/${resource}/${row.id}`, {
              method: 'PATCH',
              json: { sortOrder: index + 1 },
            });
      } finally {
        await load();
      }
    }, 'Đã đổi thứ tự');
  };
  const arrows = (
    resource: 'categories' | 'items',
    list: { id: string; sortOrder: number }[],
    id: string,
  ) => {
    const at = list.findIndex((row) => row.id === id);
    return (
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            [-1, '↑ Đưa lên', at <= 0],
            [1, '↓ Đưa xuống', at < 0 || at === list.length - 1],
          ] as const
        ).map(([step, text, atEnd]) => (
          <button
            type="button"
            key={step}
            className={btnSecondary}
            disabled={busy || atEnd}
            onClick={() => {
              move(resource, list, id, step);
            }}
          >
            {text}
          </button>
        ))}
      </div>
    );
  };

  const row = (item: Item) => (
    <li key={item.id} className="shadow-card flex items-center gap-2 rounded-2xl bg-white p-2">
      {!item.imagePath && (
        <PhotoPick itemId={item.id} name={item.name} onSaved={() => void load()} onError={fail} />
      )}
      <button
        type="button"
        className="flex min-h-14 min-w-0 grow items-center gap-3 text-left"
        aria-label={`Sửa ${item.name}`}
        onClick={() => {
          open({ kind: 'item', id: item.id });
        }}
      >
        {item.imagePath && (
          <Thumb
            name={item.name}
            imagePath={item.imagePath}
            className="size-14 shrink-0 rounded-xl"
          />
        )}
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
          {menu.categories.length === 0 ? (
            <div className={`${card} space-y-3`}>
              <p className="font-semibold">
                Bước đầu: tạo nhóm món. Chạm một gợi ý hoặc tự đặt tên.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED.map((name) => (
                  <button
                    type="button"
                    key={name}
                    className={chip(false)}
                    disabled={busy}
                    onClick={() => void addCategory(name)}
                  >
                    + {name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`${btnPrimary} w-full`}
                onClick={() => {
                  open({ kind: 'category', id: null });
                }}
              >
                Thêm nhóm món
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`${btnPrimary} w-full`}
              onClick={() => {
                open({ kind: 'item', id: null, seed: seedFrom() });
              }}
            >
              Thêm món
            </button>
          )}
          {menu.categories.length > 0 && menu.items.length === 0 && (
            <EmptyState>Chưa có món nào. Bấm “Thêm món”.</EmptyState>
          )}
          {menu.categories
            .filter((c) => category === null || c.id === category)
            .map((c) => (
              <section key={c.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold">
                    {c.name}
                    {!c.active && <span className="text-sm text-muted"> · đang ẩn</span>}
                  </h3>
                  <button
                    type="button"
                    className={link}
                    aria-label={`Sửa nhóm món ${c.name}`}
                    onClick={() => {
                      open({ kind: 'category', id: c.id });
                    }}
                  >
                    Sửa nhóm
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
          {menu.categories.length > 0 && (
            <button
              type="button"
              className={`${btnSecondary} w-full`}
              onClick={() => {
                open({ kind: 'category', id: null });
              }}
            >
              Thêm nhóm món
            </button>
          )}
        </>
      )}

      {tab === 'options' && (
        <>
          {menu.optionGroups.length === 0 && (
            <EmptyState>Chưa có size hay topping. Thêm một nhóm để bắt đầu.</EmptyState>
          )}
          {!menu.optionGroups.some((g) => g.name.toLocaleLowerCase('vi') === 'size') && (
            <button
              type="button"
              className={`${btnSecondary} w-full`}
              disabled={busy}
              onClick={() => void addSizes()}
            >
              Tạo sẵn Size M/L (L thêm 5.000đ, sửa được)
            </button>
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
              {group.active &&
                group.minSelect > 0 &&
                !menu.options.some((o) => o.groupId === group.id && o.active) && (
                  <Alert>Chưa có tùy chọn, món dùng nhóm này sẽ không đặt được.</Alert>
                )}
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
            seed={editing.seed ?? seedFrom()}
            saved={editing.saved}
            busy={busy}
            error={error}
            save={save}
            onPhoto={() => void load()}
            addCategory={addCategory}
            onCreated={(id, name) => {
              setEditing({ kind: 'item', id, saved: name });
            }}
            onNext={(seed) => {
              open({ kind: 'item', id: null, seed });
            }}
            onClose={close}
          >
            {editing.id &&
              menu.items.some((i) => i.id === editing.id && i.active) &&
              arrows(
                'items',
                menu.items.filter(
                  (i) =>
                    i.active &&
                    i.categoryId === menu.items.find((x) => x.id === editing.id)?.categoryId,
                ),
                editing.id,
              )}
          </ItemForm>
        </Sheet>
      )}
      {editing && editing.kind !== 'item' && (
        <Sheet label="Sửa thực đơn" locked={busy} onClose={close}>
          {editing.kind === 'category' && (
            <NameForm
              title={editing.id ? 'Sửa nhóm món' : 'Nhóm món mới'}
              label="Tên nhóm món"
              initial={menu.categories.find((c) => c.id === editing.id)?.name ?? ''}
              busy={busy}
              error={error}
              onClose={close}
              onSave={async (name) => {
                const done = await (editing.id
                  ? save(`categories/${editing.id}`, 'PATCH', { name }, `Đã lưu nhóm ${name}`)
                  : addCategory(name));
                if (done) close();
              }}
            >
              {menu.categories
                .filter((c) => c.id === editing.id)
                .map((c) => (
                  <div key={c.id} className="space-y-3">
                    {arrows('categories', menu.categories, c.id)}
                    <button
                      type="button"
                      className={`${btnSecondary} w-full`}
                      disabled={busy}
                      onClick={() => {
                        void save(
                          `categories/${c.id}`,
                          'PATCH',
                          { active: !c.active },
                          c.active ? `Đã ẩn nhóm ${c.name}` : `Đã hiện nhóm ${c.name}`,
                        ).then((done) => {
                          if (done) close();
                        });
                      }}
                    >
                      {c.active ? 'Ẩn nhóm khỏi thực đơn' : 'Hiện lại nhóm'}
                    </button>
                  </div>
                ))}
            </NameForm>
          )}
          {editing.kind === 'group' && (
            <GroupForm
              group={menu.optionGroups.find((g) => g.id === editing.id) ?? null}
              busy={busy}
              error={error}
              save={save}
              onCreated={(groupId) => {
                open({ kind: 'option', id: null, groupId });
              }}
              onClose={close}
            />
          )}
          {editing.kind === 'option' && (
            <OptionForm
              option={menu.options.find((o) => o.id === editing.id) ?? null}
              groupId={editing.groupId}
              nextOrder={menu.options.filter((o) => o.groupId === editing.groupId).length + 1}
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
  seed,
  saved,
  busy,
  error,
  save,
  onPhoto,
  addCategory,
  onCreated,
  onNext,
  onClose,
  children,
}: {
  menu: AdminMenu;
  item: Item | null;
  seed: Seed;
  saved: string | undefined;
  busy: boolean;
  error: string | null;
  save: Save;
  onPhoto: () => void;
  addCategory: (name: string) => Promise<{ id?: string } | null>;
  onCreated: (id: string, name: string) => void;
  onNext: (seed: Seed) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item ? moneyText(item.basePrice) : '');
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? seed.categoryId);
  const [groupIds, setGroupIds] = useState(item?.groupIds ?? seed.groupIds);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const createCategory = async () => {
    const wanted = newCategory?.trim();
    if (!wanted) return;
    const created = await addCategory(wanted);
    if (!created?.id) return;
    setCategoryId(created.id);
    setNewCategory(null);
  };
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
        const submitter = event.nativeEvent.submitter as HTMLButtonElement | null;
        const again = submitter?.value === 'next';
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
          if (!created) return;
          if (again) {
            setName('');
            setPrice('');
            setDescription('');
            setAdded(name);
            nameInput.current?.focus();
          } else if (created.id)
            onCreated(created.id, name); // giữ bảng mở để chụp ảnh ngay
          else onClose();
        })();
      }}
    >
      <SheetTitle onClose={onClose}>{item ? item.name : 'Món mới'}</SheetTitle>
      {saved && (
        <div className="space-y-2 rounded-2xl bg-green-50 p-3">
          <p role="status" className="font-semibold text-green-800">
            Đã lưu {saved} ✓ Thêm ảnh bên dưới hoặc nhập món tiếp.
          </p>
          <button
            type="button"
            className={`${btnSecondary} w-full`}
            onClick={() => {
              onNext({ categoryId, groupIds });
            }}
          >
            Thêm món tiếp
          </button>
        </div>
      )}
      {added && (
        <p role="status" className="rounded-2xl bg-green-50 p-3 font-semibold text-green-800">
          Đã lưu {added} ✓ Nhập món tiếp theo.
        </p>
      )}
      {item ? (
        <PhotoField itemId={item.id} imagePath={item.imagePath} onSaved={onPhoto} />
      ) : (
        <p className="text-sm text-muted">Lưu món xong là thêm ảnh được ngay.</p>
      )}
      <label className="block font-semibold">
        Tên món
        <input
          ref={nameInput}
          className={field}
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <MoneyInput label="Giá" required value={price} onChange={setPrice} />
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
              {!c.active && ' (ẩn)'}
            </button>
          ))}
          {newCategory === null && (
            <button
              type="button"
              className={chip(false)}
              onClick={() => {
                setNewCategory('');
              }}
            >
              + Nhóm mới
            </button>
          )}
        </div>
        {newCategory !== null && (
          <div className="mt-2 flex items-end gap-2">
            <input
              className={field}
              aria-label="Tên nhóm món mới"
              placeholder="Tên nhóm món mới"
              maxLength={60}
              autoFocus
              value={newCategory}
              onChange={(e) => {
                setNewCategory(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault(); // Enter ở đây không được lưu cả món
                if (!e.repeat && !busy) void createCategory();
              }}
            />
            <button
              type="button"
              className={btnSecondary}
              disabled={busy}
              onClick={() => void createCategory()}
            >
              Tạo
            </button>
          </div>
        )}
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
      {children}
      <div className="sticky bottom-0 space-y-2 bg-white py-2">
        <Alert>{error}</Alert>
        {!item && (
          <button className={`${btnPrimary} w-full`} value="next" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu & thêm món tiếp'}
          </button>
        )}
        <button className={`${item ? btnPrimary : btnSecondary} w-full`} disabled={busy}>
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
  children,
}: {
  title: string;
  label: string;
  initial: string;
  busy: boolean;
  error: string | null;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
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
      {children}
    </form>
  );
}

function GroupForm({
  group,
  busy,
  error,
  save,
  onCreated,
  onClose,
}: {
  group: Group | null;
  busy: boolean;
  error: string | null;
  save: Save;
  onCreated: (id: string) => void;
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
          if (!done) return;
          // Nhóm mới chưa có gì để chọn: mở luôn ô thêm tùy chọn.
          if (!group && done.id) onCreated(done.id);
          else onClose();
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
  nextOrder,
  busy,
  error,
  save,
  onClose,
}: {
  option: Option | null;
  groupId: string;
  nextOrder: number;
  busy: boolean;
  error: string | null;
  save: Save;
  onClose: () => void;
}) {
  const [name, setName] = useState(option?.name ?? '');
  const [price, setPrice] = useState(moneyText(option?.priceDelta ?? 0));
  const [added, setAdded] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  return (
    <form
      className="space-y-3"
      aria-label={option ? `Sửa ${option.name}` : 'Tùy chọn mới'}
      onSubmit={(event) => {
        event.preventDefault();
        const priceDelta = amountOf(price || '0');
        if (priceDelta === null) return;
        const submitter = event.nativeEvent.submitter as HTMLButtonElement | null;
        const again = submitter?.value === 'next';
        void (async () => {
          const done = await (option
            ? save(`options/${option.id}`, 'PATCH', { name, priceDelta }, `Đã lưu ${name}`)
            : save(
                'options',
                'POST',
                { groupId, name, priceDelta, sortOrder: nextOrder },
                `Đã thêm ${name}`,
              ));
          if (!done) return;
          if (!again) {
            onClose();
            return;
          }
          setName('');
          setPrice(moneyText(0));
          setAdded(name);
          nameInput.current?.focus();
        })();
      }}
    >
      <SheetTitle onClose={onClose}>{option ? option.name : 'Tùy chọn mới'}</SheetTitle>
      {added && (
        <p role="status" className="rounded-2xl bg-green-50 p-3 font-semibold text-green-800">
          Đã thêm {added} ✓
        </p>
      )}
      <label className="block font-semibold">
        Tên tùy chọn
        <input
          ref={nameInput}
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
      {!option && (
        <button className={`${btnPrimary} w-full`} value="next" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu & thêm tiếp'}
        </button>
      )}
      <button className={`${option ? btnPrimary : btnSecondary} w-full`} disabled={busy}>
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
