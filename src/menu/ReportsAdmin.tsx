import { useCallback, useEffect, useState } from 'react';
import type { DailyReport, ShiftSummary } from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { api, errorText, money } from '../api';

/** Doanh thu ngày và các ca (FR-11, FR-14), cần quyền admin. */
export default function ReportsAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [date, setDate] = useState(() => businessDate(Date.now()));
  const [report, setReport] = useState<DailyReport | null>(null);
  const [shifts, setShifts] = useState<ShiftSummary[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    const fail = (error: unknown) => {
      setMessage(errorText(error));
      onError?.(error);
    };
    api<DailyReport>(`/owner/reports/daily?date=${date}`).then((r) => {
      setReport(r);
      setMessage(null);
    }, fail);
    api<{ shifts: ShiftSummary[] }>('/owner/shifts').then((r) => {
      setShifts(r.shifts);
    }, fail);
  }, [date, onError]);
  useEffect(load, [load]);

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Doanh thu</h2>
      {message && <p role="alert">{message}</p>}
      <div className="flex gap-2">
        <input
          type="date"
          className="rounded-xl border p-2"
          aria-label="Ngày báo cáo"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
        <button className="underline" onClick={load}>
          Tải lại
        </button>
        <a
          className="self-center underline"
          href={`/api/owner/reports/daily?date=${date}&format=csv`}
        >
          Tải CSV
        </a>
      </div>
      {report && (
        <dl className="grid grid-cols-2 gap-1 rounded-xl border p-2" data-testid="report">
          <dt>Doanh thu</dt>
          <dd className="text-right font-semibold">{money(report.net)}</dd>
          <dt>Tiền mặt</dt>
          <dd className="text-right">{money(report.cash)}</dd>
          <dt>Chuyển khoản</dt>
          <dd className="text-right">{money(report.bank)}</dd>
          <dt>Hoàn</dt>
          <dd className="text-right">{money(report.refunded)}</dd>
          <dt>Số đơn</dt>
          <dd className="text-right">{report.orderCount}</dd>
          <dt>Đơn hủy</dt>
          <dd className="text-right">{report.cancelledCount}</dd>
        </dl>
      )}
      {report && report.topItems.length > 0 && (
        <ol className="list-decimal pl-5">
          {report.topItems.map((item) => (
            <li key={item.name}>
              {item.name}: {item.quantity} ly · {money(item.amount)}
            </li>
          ))}
        </ol>
      )}
      <h3 className="font-semibold">Các ca</h3>
      {shifts.length === 0 && <p>Chưa có ca.</p>}
      <ul className="space-y-1">
        {shifts.map((s) => (
          <li key={s.id} className="rounded-xl border p-2 text-sm">
            {new Date(s.openedAt).toLocaleString('vi-VN')}
            {s.closedAt === null ? ' · đang mở' : ''}
            <br />
            Đầu ca {money(s.openingCash)} · phải có {money(s.expectedCash)}
            {s.difference !== null &&
              ` · đếm ${money(s.countedCash ?? 0)} · lệch ${money(s.difference)}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
