import type {
  AdminMenu,
  BankAccount,
  DailyReport,
  DiningTable,
  Inventory,
  Menu,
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

  const tables = useData<{ tables: DiningTable[] }>('/owner/tables', fail);
  const publicMenu = useData<Menu>('/menu', fail);

  // Cài đặt lần đầu. `null`: máy chủ không cho biết đã làm hay chưa (mã admin).
  const hasDevice = devices.some((d) => d.revokedAt === null);
  const steps: [string, string, boolean | null][] | null =
    menu && tables && settings && publicMenu
      ? [
          ['Thông tin quán', '#/them/quan', !!(publicMenu.shop.address || publicMenu.shop.phone)],
          ['Tạo nhóm món', '#/thuc-don', menu.categories.length > 0],
          [
            'Size và topping (nếu có)',
            '#/thuc-don',
            menu.optionGroups.length > 0 || menu.items.length > 0,
          ],
          ['Thêm món', '#/thuc-don', menu.items.some((i) => i.active)],
          ['Tạo bàn và in mã QR', '#/them/ban', tables.tables.some((t) => t.active)],
          ['Tài khoản nhận chuyển khoản', '#/them/tai-khoan', !!settings.bank],
          ['Đặt mã admin (nếu chưa đặt)', '#/them/ma-admin', null],
          ['Kích hoạt máy quầy', '#/them/may', hasDevice],
          ['Bật “Nhận đơn QR” trên máy quầy', '#/them/may', publicMenu.acceptingOrders],
        ]
      : null;
  // Đã bán được hoặc đã làm hết thì thôi nhắc; tạm ngừng nhận đơn lúc đông không tính là chưa cài.
  const setting =
    !!steps &&
    // Chỉ các bước bắt buộc để bán được: quán, nhóm, món, bàn, máy quầy.
    [0, 1, 3, 4, 7].some((i) => steps[i]?.[2] === false) &&
    !report?.orderCount;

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
  if (!setting && settings && !settings.bank)
    todo.push(['Chưa có tài khoản nhận chuyển khoản', '#/them/tai-khoan']);
  if (!setting && !hasDevice) todo.push(['Chưa có máy quầy nào', '#/them/may']);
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

      {setting && (
        <section className={`${card} space-y-2`} aria-label="Cài đặt quán">
          <h2 className="font-display text-xl font-bold">Cài đặt quán, làm lần lượt</h2>
          <ol className="divide-y">
            {steps.map(([label, href, done], index) => (
              <li key={label}>
                <a href={href} className="flex min-h-14 items-center gap-3">
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${done ? 'bg-green-700 text-white' : 'bg-brand-soft text-brand'}`}
                    aria-hidden="true"
                  >
                    {done ? '✓' : index + 1}
                  </span>
                  <span className={`grow font-semibold ${done ? 'text-muted line-through' : ''}`}>
                    {label}
                  </span>
                  {done && <span className="sr-only">đã xong</span>}
                  <span aria-hidden="true" className="text-xl text-muted">
                    ›
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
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
        {todo.length === 0 && !setting && report && menu && inventory && settings && (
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
