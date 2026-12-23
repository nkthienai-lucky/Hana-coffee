import type {
  AdminMenu,
  BankAccount,
  DailyReport,
  Inventory,
  ShiftSummary,
} from '../../shared/api';
import { businessDate } from '../../shared/businessDate';
import { money } from '../api';
import { Loading } from '../menu/kit';
import { addDays, TopItems } from '../menu/ReportsAdmin';
import { card, EmptyState } from '../ui';
import type { Device } from './Devices';
import { useData } from './useData';

/** Màn đầu: hôm nay bán được gì và việc nào cần làm. */
export default function Today({
  devices,
  fail,
}: {
  devices: Device[];
  fail: (error: unknown) => void;
}) {
  const today = businessDate(Date.now());
  const report = useData<DailyReport>(`/owner/reports/daily?date=${today}`, fail);
  const before = useData<DailyReport>(`/owner/reports/daily?date=${addDays(today, -1)}`, fail);
  const shifts = useData<{ shifts: ShiftSummary[] }>('/owner/shifts', fail);
  const inventory = useData<Inventory>('/owner/inventory', fail);
  const menu = useData<AdminMenu>('/owner/menu', fail);
  const settings = useData<{ bank: BankAccount | null }>('/owner/settings', fail);

  const low = inventory?.ingredients.filter((i) => i.active && i.stock <= i.lowThreshold) ?? [];
  const soldOut = [
    ...(menu?.items.filter((i) => i.active && i.soldOut) ?? []),
    ...(menu?.options.filter((o) => o.active && o.soldOut) ?? []),
  ];
  const todo: [string, string][] = [];
  if (report?.reviewCount)
    todo.push([`Có ${String(report.reviewCount)} khoản tiền cần kiểm tra ở quầy`, '#/doanh-thu']);
  if (low.length) todo.push([`Sắp hết: ${low.map((i) => i.name).join(', ')}`, '#/kho']);
  if (soldOut.length)
    todo.push([`Đang báo hết: ${soldOut.map((i) => i.name).join(', ')}`, '#/thuc-don']);
  if (settings && !settings.bank)
    todo.push(['Chưa có tài khoản nhận chuyển khoản', '#/them/tai-khoan']);
  if (!devices.some((d) => d.revokedAt === null)) todo.push(['Chưa có máy quầy nào', '#/them/may']);
  const open = shifts?.shifts.find((s) => s.closedAt === null);
  const change = report && before ? report.net - before.net : null;

  return (
    <div className="space-y-4">
      {!report ? (
        <Loading label="Đang tải doanh thu hôm nay…" />
      ) : (
        <a href="#/doanh-thu" className="bg-hero block rounded-3xl p-5 text-cream">
          <p className="text-sm opacity-80">
            Hôm nay {today.slice(8)}/{today.slice(5, 7)} bán được
          </p>
          <p className="font-display text-4xl font-bold">{money(report.net)}</p>
          {change !== null && (
            <p className="text-sm">
              {change === 0
                ? 'Bằng hôm qua'
                : `${change > 0 ? '▲ Hơn' : '▼ Kém'} hôm qua ${money(Math.abs(change))}`}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            {[
              ['Tiền mặt', money(report.cash)],
              ['Chuyển khoản', money(report.bank)],
              ['Số đơn', String(report.orderCount)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="opacity-80">{label}</dt>
                <dd className="font-extrabold">{value}</dd>
              </div>
            ))}
          </dl>
        </a>
      )}

      <section className="space-y-2" aria-label="Cần chú ý">
        <h2 className="font-display text-xl font-bold">Cần chú ý</h2>
        {todo.map(([text, href]) => (
          <a
            key={text}
            href={href}
            className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-2 font-semibold"
          >
            {text} <span aria-hidden="true">›</span>
          </a>
        ))}
        {todo.length === 0 && report && menu && inventory && settings && (
          <p className={`${card} font-semibold text-green-700`}>Mọi thứ đang ổn ✓</p>
        )}
      </section>

      {open && (
        <div className={card}>
          <p className="font-semibold">Ca đang mở</p>
          <p className="text-sm text-muted">Từ {new Date(open.openedAt).toLocaleString('vi-VN')}</p>
          <p>
            Đầu ca {money(open.openingCash)} · trong hộc phải có{' '}
            <strong>{money(open.expectedCash)}</strong>
          </p>
        </div>
      )}

      {report && (
        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold">Bán chạy hôm nay</h2>
          {report.topItems.length === 0 ? (
            <EmptyState>Hôm nay chưa bán ly nào.</EmptyState>
          ) : (
            <div className={card}>
              <TopItems items={report.topItems} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
