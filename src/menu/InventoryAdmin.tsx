import { useCallback, useEffect, useState } from 'react';
import type { AdminMenu, Ingredient, Inventory } from '../../shared/api';
import { api } from '../api';
import Sheet from '../Sheet';
import { btnPrimary, btnSecondary, card, EmptyState, field } from '../ui';
import { Alert, chip, Loading, SheetTitle, Tabs, useAction } from './kit';

const whole = (value: string) => (/^\d{1,9}$/.test(value.trim()) ? Number(value) : null);
const BAD = 'Số lượng phải là số nguyên.';
type Editing =
  | { kind: 'RECEIVE' | 'COUNT' | 'edit'; id: string }
  | { kind: 'new' }
  | { kind: 'recipe'; owner: string; title: string };
type Send = (path: string, method: string, json: unknown, done: string) => Promise<void>;

/** Kho nguyên liệu và định lượng (FR-18), cần quyền admin. */
export default function InventoryAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [data, setData] = useState<Inventory | null>(null);
  const [menu, setMenu] = useState<AdminMenu | null>(null);
  const [tab, setTab] = useState<'stock' | 'recipe'>('stock');
  const [editing, setEditing] = useState<Editing | null>(null);
  const { busy, error, setError, fail, run, toast } = useAction(onError);

  const load = useCallback(() => {
    api<Inventory>('/owner/inventory').then(setData, fail);
    api<AdminMenu>('/owner/menu').then(setMenu, fail);
  }, [fail]);
  useEffect(load, [load]);

  if (!data || !menu) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải kho…" />;

  const open = (next: Editing) => {
    setError(null);
    setEditing(next);
  };
  const close = () => {
    setEditing(null);
    setError(null);
  };
  // `run` khóa nút: mạng chậm mà bấm hai lần sẽ nhập kho hai lần.
  const send: Send = async (path, method, json, done) => {
    const ok = await run(async () => {
      await api(`/owner/${path}`, { method, json });
      load();
    }, done);
    if (ok) setEditing(null);
  };

  const low = (i: Ingredient) => i.active && i.stock <= i.lowThreshold;
  const sorted = [...data.ingredients].sort(
    (a, b) => Number(b.active) - Number(a.active) || Number(low(b)) - Number(low(a)),
  );
  const current =
    editing && 'id' in editing ? data.ingredients.find((i) => i.id === editing.id) : null;

  const owners = [
    ...menu.items.map((i) => ({ owner: `items:${i.id}`, title: i.name })),
    ...menu.options.map((o) => ({
      owner: `options:${o.id}`,
      title: `${menu.optionGroups.find((g) => g.id === o.groupId)?.name ?? 'Tùy chọn'}: ${o.name}`,
    })),
  ];
  const linesOf = (owner: string) => {
    const [kind, ownerId = ''] = owner.split(':');
    return data.recipes.filter(
      (r) => r.ownerId === ownerId && r.ownerType === (kind === 'items' ? 'ITEM' : 'OPTION'),
    );
  };

  return (
    <section className="space-y-3" aria-label="Kho nguyên liệu">
      {toast}
      <Tabs
        label="Phần của kho"
        items={[
          ['stock', 'Tồn kho'],
          ['recipe', 'Công thức'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {!editing && <Alert>{error}</Alert>}

      {tab === 'stock' && (
        <>
          {sorted.length === 0 && (
            <EmptyState>Thêm nguyên liệu để máy tự trừ kho khi bán.</EmptyState>
          )}
          <ul className="space-y-3">
            {sorted.map((i) => (
              <li key={i.id} className={`${card} space-y-3 ${i.active ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {i.name}
                      {i.active ? '' : ' · đang ẩn'}
                    </p>
                    <p
                      className={`font-display text-3xl font-bold ${low(i) ? 'text-red-700' : ''}`}
                    >
                      {i.stock.toLocaleString('vi-VN')} {i.unit}
                    </p>
                  </div>
                  {low(i) && (
                    <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-semibold text-red-700">
                      Sắp hết
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <button
                    type="button"
                    className={btnSecondary}
                    aria-label={`Nhập thêm ${i.name}`}
                    onClick={() => {
                      open({ kind: 'RECEIVE', id: i.id });
                    }}
                  >
                    Nhập thêm
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    aria-label={`Kiểm kho ${i.name}`}
                    onClick={() => {
                      open({ kind: 'COUNT', id: i.id });
                    }}
                  >
                    Kiểm kho
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    aria-label={`Sửa ${i.name}`}
                    onClick={() => {
                      open({ kind: 'edit', id: i.id });
                    }}
                  >
                    Sửa
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={`${btnPrimary} w-full`}
            onClick={() => {
              open({ kind: 'new' });
            }}
          >
            Thêm nguyên liệu
          </button>
        </>
      )}

      {tab === 'recipe' && (
        <ul className="space-y-2">
          <li className="text-sm text-muted">Mỗi ly dùng bao nhiêu? Chạm vào món để ghi.</li>
          {owners.map(({ owner, title }) => {
            const count = linesOf(owner).length;
            return (
              <li key={owner}>
                <button
                  type="button"
                  className="shadow-card flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl bg-white px-4 text-left"
                  onClick={() => {
                    open({ kind: 'recipe', owner, title });
                  }}
                >
                  <span className="font-semibold">{title}</span>
                  <span className={`text-sm ${count ? 'text-green-700' : 'text-muted'}`}>
                    {count ? `${String(count)} nguyên liệu` : 'Chưa có công thức'} ›
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Sheet label="Kho" locked={busy} onClose={close}>
          {(editing.kind === 'RECEIVE' || editing.kind === 'COUNT') && current && (
            <MoveForm
              ingredient={current}
              type={editing.kind}
              busy={busy}
              error={error}
              send={send}
              onClose={close}
            />
          )}
          {(editing.kind === 'new' || editing.kind === 'edit') && (
            <IngredientForm
              ingredient={current ?? null}
              busy={busy}
              error={error}
              send={send}
              onClose={close}
            />
          )}
          {editing.kind === 'recipe' && (
            <RecipeForm
              title={editing.title}
              ingredients={data.ingredients.filter((i) => i.active)}
              lines={linesOf(editing.owner)}
              busy={busy}
              error={error}
              onClose={close}
              onError={setError}
              onSave={(lines) => {
                const [kind, id = ''] = editing.owner.split(':');
                void send(
                  `recipes/${kind ?? ''}/${id}`,
                  'PUT',
                  { lines },
                  `Đã lưu công thức ${editing.title}`,
                );
              }}
            />
          )}
        </Sheet>
      )}
    </section>
  );
}

interface FormProps {
  busy: boolean;
  error: string | null;
  send: Send;
  onClose: () => void;
}

function MoveForm({
  ingredient,
  type,
  busy,
  error,
  send,
  onClose,
}: FormProps & { ingredient: Ingredient; type: 'RECEIVE' | 'COUNT' }) {
  const [text, setText] = useState('');
  const quantity = whole(text);
  const receive = type === 'RECEIVE';
  const { id, name, stock, unit } = ingredient;
  const after = receive ? stock + (quantity ?? 0) : quantity;
  return (
    <form
      className="space-y-3"
      aria-label={`${receive ? 'Nhập thêm' : 'Kiểm kho'} ${name}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (quantity === null) return;
        void send(`ingredients/${id}/moves`, 'POST', { type, quantity }, `Đã cập nhật ${name}`);
      }}
    >
      <SheetTitle onClose={onClose}>
        {receive ? 'Nhập thêm' : 'Kiểm kho'}: {name}
      </SheetTitle>
      <label className="block font-semibold">
        {receive ? `Mua thêm bao nhiêu (${unit})` : `Đếm được còn bao nhiêu (${unit})`}
        <input
          className={field}
          aria-label={`Số lượng ${name}`}
          inputMode="numeric"
          pattern="\d{1,9}"
          title={BAD}
          required
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
      </label>
      <p className="rounded-2xl bg-brand-soft p-3 font-semibold">
        {receive
          ? `Còn ${String(stock)} ${unit} + ${String(quantity ?? 0)} ${unit} = ${String(after)} ${unit}`
          : `Đang ghi ${String(stock)} ${unit} → sửa thành ${after === null ? '…' : String(after)} ${unit}`}
      </p>
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy || quantity === null}>
        {busy ? 'Đang lưu…' : 'Lưu'}
      </button>
    </form>
  );
}

function IngredientForm({
  ingredient,
  busy,
  error,
  send,
  onClose,
}: FormProps & { ingredient: Ingredient | null }) {
  const [name, setName] = useState(ingredient?.name ?? '');
  const [unit, setUnit] = useState(ingredient?.unit ?? 'g');
  const [threshold, setThreshold] = useState(String(ingredient?.lowThreshold ?? ''));
  return (
    <form
      className="space-y-3"
      aria-label={ingredient ? `Sửa ${ingredient.name}` : 'Thêm nguyên liệu'}
      onSubmit={(event) => {
        event.preventDefault();
        const lowThreshold = whole(threshold || '0');
        if (lowThreshold === null) return;
        void (ingredient
          ? send(`ingredients/${ingredient.id}`, 'PATCH', { name, lowThreshold }, `Đã lưu ${name}`)
          : send('ingredients', 'POST', { name, unit, lowThreshold }, `Đã thêm ${name}`));
      }}
    >
      <SheetTitle onClose={onClose}>{ingredient ? ingredient.name : 'Nguyên liệu mới'}</SheetTitle>
      <label className="block font-semibold">
        Tên nguyên liệu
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
      {!ingredient && (
        <fieldset>
          <legend className="font-semibold">Đơn vị tính</legend>
          <div className="mt-1 flex gap-2">
            {['g', 'ml', 'cái'].map((u) => (
              <button
                type="button"
                key={u}
                className={chip(unit === u)}
                aria-pressed={unit === u}
                onClick={() => {
                  setUnit(u);
                }}
              >
                {u}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label className="block font-semibold">
        Báo sắp hết khi còn ({unit})
        <input
          className={field}
          inputMode="numeric"
          pattern="\d{1,9}"
          title={BAD}
          value={threshold}
          onChange={(e) => {
            setThreshold(e.target.value);
          }}
        />
      </label>
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu'}
      </button>
      {ingredient && (
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          disabled={busy}
          onClick={() => {
            void send(
              `ingredients/${ingredient.id}`,
              'PATCH',
              { active: !ingredient.active },
              ingredient.active ? `Đã ẩn ${ingredient.name}` : `Đã hiện ${ingredient.name}`,
            );
          }}
        >
          {ingredient.active ? 'Ẩn nguyên liệu này' : 'Hiện lại'}
        </button>
      )}
    </form>
  );
}

function RecipeForm({
  title,
  ingredients,
  lines,
  busy,
  error,
  onSave,
  onError,
  onClose,
}: {
  title: string;
  ingredients: Ingredient[];
  lines: Inventory['recipes'];
  busy: boolean;
  error: string | null;
  onSave: (lines: { ingredientId: string; quantity: number }[]) => void;
  onError: (message: string) => void;
  onClose: () => void;
}) {
  // Lưu cả công thức một lần, để hai lần sửa gần nhau không ghi đè mất dòng của nhau.
  const submit = (form: HTMLFormElement) => {
    const values = new FormData(form);
    const next: { ingredientId: string; quantity: number }[] = [];
    for (const i of ingredients) {
      const value = values.get(i.id);
      const text = typeof value === 'string' ? value.trim() : '';
      const quantity = text === '' ? 0 : whole(text);
      if (quantity === null) {
        onError(BAD);
        return;
      }
      if (quantity > 0) next.push({ ingredientId: i.id, quantity });
    }
    // Nguyên liệu đang ẩn không có trên form nên giữ nguyên dòng cũ.
    const hidden = lines
      .filter((l) => !ingredients.some((i) => i.id === l.ingredientId))
      .map((l) => ({ ingredientId: l.ingredientId, quantity: l.quantity }));
    onSave([...hidden, ...next]);
  };
  return (
    <form
      className="space-y-3"
      aria-label="Định lượng"
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget);
      }}
    >
      <SheetTitle onClose={onClose}>{title}</SheetTitle>
      {ingredients.length === 0 && <p>Chưa có nguyên liệu. Thêm ở phần Tồn kho trước.</p>}
      {ingredients.map((i) => (
        <label key={i.id} className="flex items-center gap-3">
          <span className="grow">
            {i.name} ({i.unit})
          </span>
          <input
            className={`${field} w-28`}
            name={i.id}
            aria-label={`Định lượng ${i.name}`}
            inputMode="numeric"
            placeholder="0"
            defaultValue={lines.find((l) => l.ingredientId === i.id)?.quantity ?? ''}
          />
        </label>
      ))}
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy || ingredients.length === 0}>
        {busy ? 'Đang lưu…' : 'Lưu định lượng'}
      </button>
    </form>
  );
}
