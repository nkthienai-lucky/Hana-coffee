import { useCallback, useEffect, useState } from 'react';
import { parseMoney } from '../../shared/price';
import type { Promotion } from '../../shared/promotion';
import { api, errorText, money } from '../api';

type Row = Promotion & { active: boolean };
const EMPTY = { name: '', kind: 'PERCENT', value: '', minTotal: '', code: '', from: '', to: '' };

const minutes = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return time ? h * 60 + m : null;
};
const clock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

/** Khuyến mãi (FR-17), cần quyền admin. */
export default function PromoAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState<string | null>(null);

  const fail = useCallback(
    (error: unknown) => {
      setMessage(errorText(error));
      onError?.(error);
    },
    [onError],
  );
  const load = useCallback(() => {
    api<{ promotions: Row[] }>('/owner/promotions').then((r) => {
      setRows(r.promotions);
    }, fail);
  }, [fail]);
  useEffect(load, [load]);

  const set = (field: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    setForm({ ...form, [field]: e.target.value });
  };

  const add = () => {
    const value = parseMoney(form.value);
    const minTotal = form.minTotal ? parseMoney(form.minTotal) : 0;
    if (value === null || minTotal === null || (form.kind === 'PERCENT' && value > 100)) {
      setMessage('Mức giảm chưa đúng.');
      return;
    }
    setMessage(null);
    api('/owner/promotions', {
      json: {
        name: form.name,
        kind: form.kind,
        value,
        minTotal,
        code: form.code.trim().toUpperCase() || null,
        fromMinute: minutes(form.from),
        toMinute: minutes(form.to),
      },
    }).then(() => {
      setForm(EMPTY);
      load();
    }, fail);
  };

  if (!rows) return <p>{message ?? 'Đang tải khuyến mãi…'}</p>;
  const input = 'w-full rounded-xl border p-2';

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Khuyến mãi</h2>
      {message && <p role="alert">{message}</p>}
      <ul className="space-y-1">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl border p-2">
            <span className={`grow ${p.active ? '' : 'text-gray-500 line-through'}`}>
              {p.name} · giảm {p.kind === 'PERCENT' ? `${String(p.value)}%` : money(p.value)}
              {p.minTotal > 0 && ` · từ ${money(p.minTotal)}`}
              {p.code && ` · mã ${p.code}`}
              {p.fromMinute !== null &&
                p.toMinute !== null &&
                ` · ${clock(p.fromMinute)}–${clock(p.toMinute)}`}
            </span>
            <button
              className="underline"
              aria-label={`${p.active ? 'Tắt' : 'Bật'} ${p.name}`}
              onClick={() => {
                api(`/owner/promotions/${p.id}`, {
                  method: 'PATCH',
                  json: { active: !p.active },
                }).then(load, fail);
              }}
            >
              {p.active ? 'Tắt' : 'Bật'}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="space-y-2 rounded-xl border p-2"
        aria-label="Thêm khuyến mãi"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          className={input}
          aria-label="Tên khuyến mãi"
          placeholder="Tên khuyến mãi"
          required
          maxLength={60}
          value={form.name}
          onChange={set('name')}
        />
        <div className="flex gap-2">
          <select
            className="rounded-xl border p-2"
            aria-label="Kiểu giảm"
            value={form.kind}
            onChange={set('kind')}
          >
            <option value="PERCENT">Giảm %</option>
            <option value="AMOUNT">Giảm tiền</option>
          </select>
          <input
            className={input}
            aria-label="Mức giảm"
            placeholder="Mức giảm"
            inputMode="numeric"
            required
            value={form.value}
            onChange={set('value')}
          />
        </div>
        <input
          className={input}
          aria-label="Đơn tối thiểu"
          placeholder="Đơn tối thiểu (để trống nếu không cần)"
          inputMode="numeric"
          value={form.minTotal}
          onChange={set('minTotal')}
        />
        <input
          className={`${input} uppercase`}
          aria-label="Mã khuyến mãi"
          placeholder="Mã (để trống là tự áp)"
          pattern="[A-Za-z0-9]{3,20}"
          value={form.code}
          onChange={set('code')}
        />
        <div className="flex items-center gap-2">
          Giờ vàng
          <input
            className="rounded-xl border p-2"
            type="time"
            aria-label="Từ giờ"
            value={form.from}
            onChange={set('from')}
          />
          <input
            className="rounded-xl border p-2"
            type="time"
            aria-label="Đến giờ"
            value={form.to}
            onChange={set('to')}
          />
        </div>
        <button className="rounded-xl border px-4 py-2">Thêm khuyến mãi</button>
      </form>
    </section>
  );
}
