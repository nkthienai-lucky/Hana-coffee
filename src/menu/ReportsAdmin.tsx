import { useEffect, useState } from 'react';
import type { DailyReport, ShiftSummary } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { api, money } from '../api';
import { btnSecondary, card, EmptyState, field } from '../ui';
import { Alert, chip, Loading, useAction } from './kit';

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const shortDay = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;
const dailyReport = (date: string) => api<DailyReport>(`/owner/reports/daily?date=${date}`);

export function TopItems({ items }: { items: DailyReport['topItems'] }) {
  const most = Math.max(1, ...items.map((i) => i.quantity));
  return (
    <ol className="space-y-3">
      {items.map((item) => (
        <li key={item.name}>
          <span className="flex justify-between gap-2">
            <span className="font-semibold">{item.name}</span>
            <span className="shrink-0 text-sm">
              {item.quantity} ly · {money(item.amount)}
            </span>
          </span>
          <span
            className="mt-1 block h-2 rounded-full bg-brand"
            style={{ width: `${String((item.quantity / most) * 100)}%` }}
          />
        </li>
      ))}
    </ol>
  );
}

export function ShiftBadge({ shift }: { shift: ShiftSummary }) {
  const d = shift.difference;
  const [text, tone] =
    shift.closedAt === null
      ? ['Đang mở', 'bg-amber-100 text-amber-900']
      : !d
        ? ['Khớp ✓', 'bg-green-100 text-green-800']
        : [`${d < 0 ? 'Thiếu' : 'Dư'} ${money(Math.abs(d))}`, 'bg-red-100 text-red-700'];
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{text}</span>;
}

/** Doanh thu ngày và các ca (FR-11, FR-14), cần quyền admin. */
export default function ReportsAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [today] = useState(() => businessDate(Date.now()));
  const [date, setDate] = useState(today);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [week, setWeek] = useState<DailyReport[]>([]);
  const [shifts, setShifts] = useState<ShiftSummary[]>([]);
  const [round, setRound] = useState(0);
  const { error: message, setError, fail } = useAction(onError);

  useEffect(() => {
    dailyReport(date).then((r) => {
      setReport(r);
      setError(null);
    }, fail);
  }, [date, round, fail, setError]);
  useEffect(() => {
    Promise.all(Array.from({ length: 7 }, (_, i) => dailyReport(addDays(today, i - 6)))).then(
      setWeek,
      fail,
    );
    api<{ shifts: ShiftSummary[] }>('/owner/shifts').then((r) => {
      setShifts(r.shifts);
    }, fail);
  }, [today, round, fail]);

  const top = Math.max(1, ...week.map((d) => d.net));
  const shown = report?.date === date ? report : null;

  return (
    <section className="space-y-3" aria-label="Doanh thu">
      <Alert>{message}</Alert>
      <div className="flex flex-wrap gap-2">
        {(
          [
            [today, 'Hôm nay'],
            [addDays(today, -1), 'Hôm qua'],
          ] as const
        ).map(([d, label]) => (
          <button
            type="button"
            key={d}
            className={chip(date === d)}
            aria-pressed={date === d}
            onClick={() => {
              setDate(d);
            }}
          >
            {label}
          </button>
        ))}
        <input
          type="date"
          className={`${field} mt-0! w-auto grow`}
          aria-label="Ngày báo cáo"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
      </div>

      {week.length > 0 && (
        <div className={card}>
          <h3 className="font-semibold">7 ngày gần đây</h3>
          <div className="mt-2 flex h-36 items-end gap-2">
            {week.map((d) => (
              <button
                type="button"
                key={d.date}
                className="flex h-full min-w-0 grow flex-col justify-end gap-1"
                aria-label={`Ngày ${shortDay(d.date)}: ${money(d.net)}`}
                aria-pressed={d.date === date}
                onClick={() => {
                  setDate(d.date);
                }}
              >
                <span
                  className={`block min-h-1 rounded-t-lg ${d.date === date ? 'bg-brand' : 'bg-brand/30'}`}
                  style={{ height: `${String(Math.max(0, d.net / top) * 80)}%` }}
                />
                <span className="text-xs">{shortDay(d.date)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!shown && !message && <Loading label="Đang tải doanh thu…" />}
      {shown && (
        <div data-testid="report" className="space-y-3">
          <div className="bg-hero rounded-3xl p-5 text-cream">
            <p className="text-sm opacity-80">Doanh thu ngày {shortDay(shown.date)}</p>
            <p className="font-display text-4xl font-bold">{money(shown.net)}</p>
          </div>
          {shown.orderCount === 0 && shown.cancelledCount === 0 ? (
            <EmptyState>Ngày này chưa bán đơn nào.</EmptyState>
          ) : (
            <dl className="grid grid-cols-2 gap-3">
              {[
                ['Tiền mặt', money(shown.cash)],
                ['Chuyển khoản', money(shown.bank)],
                ['Số đơn', String(shown.orderCount)],
                ['Đơn hủy', String(shown.cancelledCount)],
                ['Đã hoàn tiền', money(shown.refunded)],
              ].map(([label, value]) => (
                <div key={label} className={card}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-xl font-extrabold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {shown.topItems.length > 0 && (
            <div className={`${card} space-y-2`}>
              <h3 className="font-semibold">Món bán nhiều</h3>
              <TopItems items={shown.topItems} />
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          className={`${btnSecondary} grow`}
          onClick={() => {
            setRound((n) => n + 1);
          }}
        >
          Tải lại
        </button>
        <a
          className={`${btnSecondary} flex grow items-center justify-center`}
          href={`/api/owner/reports/daily?date=${date}&format=csv`}
        >
          Tải file Excel (CSV)
        </a>
      </div>

      <h3 className="font-display text-xl font-bold">Các ca</h3>
      {shifts.length === 0 && <EmptyState>Chưa có ca nào.</EmptyState>}
      <ul className="space-y-2">
        {shifts.map((s) => (
          <li key={s.id} className={`${card} space-y-1`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{new Date(s.openedAt).toLocaleString('vi-VN')}</span>
              <ShiftBadge shift={s} />
            </div>
            <p className="text-sm text-muted">
              Đầu ca {money(s.openingCash)} · phải có {money(s.expectedCash)}
              {s.countedCash !== null && ` · đếm được ${money(s.countedCash)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
