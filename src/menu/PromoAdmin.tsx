import { useCallback, useEffect, useState } from 'react';
import type { Promotion } from '../../shared/promotion';
import { api, money } from '../api';
import Sheet from '../Sheet';
import { btnPrimary, card, EmptyState, field } from '../ui';
import {
  Alert,
  amountOf,
  chip,
  Loading,
  MoneyInput,
  SheetTitle,
  Switch,
  Tabs,
  useAction,
} from './kit';

type Row = Promotion & { active: boolean };
const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const EVERY_DAY = 127;

const minutes = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return time ? h * 60 + m : null;
};
const clock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

function sentence(p: Omit<Promotion, 'id' | 'startsAt' | 'endsAt' | 'name'>): string {
  const parts = [p.minTotal > 0 ? `Đơn từ ${money(p.minTotal)}` : 'Mọi đơn'];
  if (p.fromMinute !== null && p.toMinute !== null)
    parts.push(`${clock(p.fromMinute)}–${clock(p.toMinute)}`);
  if (p.daysMask !== EVERY_DAY)
    parts.push(DAYS.filter((_, i) => p.daysMask & (1 << i)).join(', ') || 'không ngày nào');
  parts.push(p.code ? `nhập mã ${p.code}` : 'tự áp dụng');
  return parts.join(' · ');
}

/** Khuyến mãi (FR-17), cần quyền admin. */
export default function PromoAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [adding, setAdding] = useState(false);
  const { busy, error, setError, fail, run, toast } = useAction(onError);

  const load = useCallback(() => {
    api<{ promotions: Row[] }>('/owner/promotions').then((r) => {
      setRows(r.promotions);
    }, fail);
  }, [fail]);
  useEffect(load, [load]);

  if (!rows) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải khuyến mãi…" />;
  const close = () => {
    setAdding(false);
    setError(null);
  };

  return (
    <section className="space-y-3" aria-label="Khuyến mãi">
      {toast}
      {!adding && <Alert>{error}</Alert>}
      {rows.length === 0 && <EmptyState>Chưa có khuyến mãi nào.</EmptyState>}
      <ul className="space-y-3">
        {rows.map((p) => (
          <li key={p.id} className={`${card} flex items-center gap-3`}>
            <span
              className={`font-display shrink-0 text-2xl font-bold ${p.active ? 'text-brand' : 'text-muted'}`}
            >
              -{p.kind === 'PERCENT' ? `${String(p.value)}%` : money(p.value)}
            </span>
            <span className="min-w-0 grow">
              <span className="block font-semibold">{p.name}</span>
              <span className="block text-sm text-muted">{sentence(p)}</span>
              {!p.active && <span className="text-sm text-red-700">Đang tắt</span>}
            </span>
            <Switch
              checked={p.active}
              label={`Bật ${p.name}`}
              disabled={busy}
              onChange={(active) =>
                void run(
                  async () => {
                    await api(`/owner/promotions/${p.id}`, { method: 'PATCH', json: { active } });
                    load();
                  },
                  active ? `Đã bật ${p.name}` : `Đã tắt ${p.name}`,
                )
              }
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${btnPrimary} w-full`}
        onClick={() => {
          setError(null);
          setAdding(true);
        }}
      >
        Tạo khuyến mãi
      </button>
      {adding && (
        <Sheet label="Khuyến mãi mới" locked={busy} onClose={close}>
          <PromoForm
            busy={busy}
            error={error}
            onClose={close}
            onSave={(fields) => {
              void run(async () => {
                await api('/owner/promotions', { json: fields });
                load();
                setAdding(false);
              }, `Đã tạo ${fields.name}`);
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

function PromoForm({
  busy,
  error,
  onSave,
  onClose,
}: {
  busy: boolean;
  error: string | null;
  onSave: (fields: Omit<Promotion, 'id' | 'startsAt' | 'endsAt'>) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [value, setValue] = useState('');
  const [minTotal, setMinTotal] = useState('');
  const [useCode, setUseCode] = useState(false);
  const [code, setCode] = useState('');
  const [timed, setTimed] = useState(false);
  const [from, setFrom] = useState('14:00');
  const [to, setTo] = useState('16:00');
  const [daysMask, setDaysMask] = useState(EVERY_DAY);

  const amount = kind === 'PERCENT' ? Number(value) || null : amountOf(value);
  const min = minTotal ? amountOf(minTotal) : 0;
  const valid =
    amount !== null &&
    amount > 0 &&
    (kind !== 'PERCENT' || amount <= 100) &&
    min !== null &&
    daysMask > 0;
  const fields = {
    name,
    kind,
    value: amount ?? 0,
    minTotal: min ?? 0,
    code: useCode ? code.trim().toUpperCase() || null : null,
    fromMinute: timed ? minutes(from) : null,
    toMinute: timed ? minutes(to) : null,
    daysMask,
  };

  return (
    <form
      className="space-y-3"
      aria-label="Thêm khuyến mãi"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave(fields);
      }}
    >
      <SheetTitle onClose={onClose}>Khuyến mãi mới</SheetTitle>
      <label className="block font-semibold">
        Tên khuyến mãi
        <input
          className={field}
          required
          maxLength={60}
          placeholder="Giờ vàng buổi chiều"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <Tabs
        label="Kiểu giảm"
        items={[
          ['PERCENT', 'Giảm %'],
          ['AMOUNT', 'Giảm tiền'],
        ]}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setValue('');
        }}
      />
      {kind === 'PERCENT' ? (
        <label className="block font-semibold">
          Giảm bao nhiêu phần trăm
          <input
            className={field}
            aria-label="Mức giảm"
            type="number"
            min={1}
            max={100}
            required
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
            }}
          />
        </label>
      ) : (
        <MoneyInput label="Mức giảm" required value={value} onChange={setValue} />
      )}
      <MoneyInput
        label="Đơn tối thiểu (bỏ trống nếu không cần)"
        value={minTotal}
        onChange={setMinTotal}
      />
      <div className="flex items-center justify-between">
        <span className="font-semibold">Khách phải nhập mã</span>
        <Switch checked={useCode} label="Cần mã" onChange={setUseCode} />
      </div>
      {useCode && (
        <input
          className={`${field} uppercase`}
          aria-label="Mã khuyến mãi"
          placeholder="VD: HANA10 (3 đến 20 chữ, số)"
          required
          pattern="[A-Za-z0-9]{3,20}"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
          }}
        />
      )}
      <div className="flex items-center justify-between">
        <span className="font-semibold">Chỉ trong giờ vàng</span>
        <Switch checked={timed} label="Chỉ trong giờ vàng" onChange={setTimed} />
      </div>
      {timed && (
        <div className="flex items-center gap-2">
          <input
            className={field}
            type="time"
            aria-label="Từ giờ"
            required
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
            }}
          />
          đến
          <input
            className={field}
            type="time"
            aria-label="Đến giờ"
            required
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
            }}
          />
        </div>
      )}
      <fieldset>
        <legend className="font-semibold">Ngày áp dụng</legend>
        <div className="mt-1 flex flex-wrap gap-1">
          {DAYS.map((day, i) => {
            const on = (daysMask & (1 << i)) !== 0;
            return (
              <button
                type="button"
                key={day}
                className={`${chip(on)} min-w-12 px-2!`}
                aria-pressed={on}
                onClick={() => {
                  setDaysMask(daysMask ^ (1 << i));
                }}
              >
                {day}
              </button>
            );
          })}
        </div>
      </fieldset>
      {valid && (
        <p className="rounded-2xl bg-brand-soft p-3">
          <strong>Giảm {kind === 'PERCENT' ? `${String(amount)}%` : money(amount)}</strong> ·{' '}
          {sentence(fields)}
        </p>
      )}
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy || !valid}>
        {busy ? 'Đang lưu…' : 'Thêm khuyến mãi'}
      </button>
    </form>
  );
}
