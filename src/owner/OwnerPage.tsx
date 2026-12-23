import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, errorText } from '../api';
import { Alert, Confirm, Loading } from '../menu/kit';
import InventoryAdmin from '../menu/InventoryAdmin';
import MenuAdmin from '../menu/MenuAdmin';
import PromoAdmin from '../menu/PromoAdmin';
import ReportsAdmin from '../menu/ReportsAdmin';
import TablesAdmin from '../menu/TablesAdmin';
import { btnPrimary } from '../ui';
import AdminCode from './AdminCode';
import BackupButton from './BackupButton';
import BankForm from './BankForm';
import Devices, { type Device } from './Devices';
import ShopForm from './ShopForm';
import Today from './Today';
import ZaloLinks from './ZaloLinks';
import './owner.css';

const ON_COUNTER =
  'Trình duyệt này đang là máy quầy nên không quản trị được. Dùng điện thoại khác, hoặc xóa dữ liệu trang web rồi đăng nhập lại.';

const LOGIN_ERRORS: Record<string, string> = {
  'HC-AUTH-101': 'Đăng nhập chưa xong, thử lại.',
  'HC-AUTH-104': 'Tài khoản Google này không được phép.',
};

const TABS = [
  ['', 'Hôm nay', 'M3 11 12 3l9 8M5 10v11h5v-6h4v6h5V10'],
  ['thuc-don', 'Thực đơn', 'M5 8h12v5a6 6 0 0 1-12 0zM17 9h2a2.5 2.5 0 0 1 0 5h-2M4 21h15'],
  ['doanh-thu', 'Doanh thu', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
  ['kho', 'Kho', 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'],
  ['them', 'Thêm', 'M5 12h.01M12 12h.01M19 12h.01'],
] as const;

const MORE: [string, [string, string, string][]][] = [
  [
    'Quán',
    [
      ['quan', 'Thông tin quán', 'Tên, địa chỉ, số điện thoại'],
      ['tai-khoan', 'Tài khoản nhận tiền', 'Để khách quét mã chuyển khoản'],
      ['ban', 'Bàn và mã QR', 'Thêm bàn, in mã gọi món'],
      ['khuyen-mai', 'Khuyến mãi', 'Giảm giá, giờ vàng, mã'],
    ],
  ],
  [
    'Máy và bảo mật',
    [
      ['may', 'Máy quầy', 'Kích hoạt hoặc khóa máy'],
      ['ma-admin', 'Mã admin', '6 số cho việc quan trọng ở quầy'],
    ],
  ],
  [
    'Khác',
    [
      ['zalo', 'Báo cáo qua Zalo', 'Nhận doanh thu mỗi ngày'],
      ['sao-luu', 'Sao lưu', 'Tải dữ liệu về máy'],
    ],
  ],
];

const readRoute = () => location.hash.replace(/^#\/?/, '');

/** Đường dẫn sau dấu # để nút Back của Android quay về đúng màn trước. */
function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const change = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', change);
    return () => {
      window.removeEventListener('hashchange', change);
    };
  }, []);
  return route;
}

/** Trang của admin trên điện thoại riêng. */
export default function OwnerPage() {
  const route = useRoute();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [message, setMessage] = useState<string | null>(
    () => LOGIN_ERRORS[new URLSearchParams(location.search).get('loi') ?? ''] ?? null,
  );

  const fail = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.code === 'HC-AUTH-101') setSignedOut(true);
    else if (error instanceof ApiError && error.code === 'HC-AUTH-104') setMessage(ON_COUNTER);
    else setMessage(errorText(error));
  }, []);

  // Lỗi thường đã hiện ngay trong màn con; ở đây chỉ xử lý lỗi đăng nhập.
  const authFail = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && /^HC-AUTH-10[14]$/.test(error.code)) fail(error);
    },
    [fail],
  );

  const load = useCallback(() => {
    api('/owner/me')
      .then(() => api<{ devices: Device[] }>('/owner/devices'))
      .then((r) => {
        setDevices(r.devices);
      }, fail);
  }, [fail]);
  useEffect(load, [load]);

  if (signedOut) {
    return (
      <main className="bg-hero grid min-h-dvh place-items-center p-6 text-center text-cream">
        <div className="w-full max-w-sm space-y-4">
          <img src="/icon-192.png" alt="" className="mx-auto size-28 rounded-3xl" />
          <h1 className="font-display text-3xl font-bold">Chủ quán</h1>
          <p>Xem doanh thu và quản lý quán</p>
          {message && <p role="alert">{message}</p>}
          <a
            className="block min-h-14 rounded-2xl bg-cream py-4 font-extrabold text-brand"
            href="/api/auth/google/start"
          >
            Đăng nhập bằng Google
          </a>
        </div>
      </main>
    );
  }
  if (!devices) {
    return (
      <main className="mx-auto max-w-md p-4">
        {message ? <Alert>{message}</Alert> : <Loading label="Đang tải…" />}
      </main>
    );
  }

  const [section = '', sub = ''] = route.split('/');
  const tab = TABS.find(([id]) => id === section) ?? TABS[0];
  const subRow = MORE.flatMap(([, rows]) => rows).find(([id]) => id === sub);
  const title = section === 'them' && subRow ? subRow[1] : tab[1];

  const screens: Record<string, ReactNode> = {
    quan: <ShopForm />,
    'tai-khoan': <BankForm />,
    ban: <TablesAdmin onError={authFail} />,
    'khuyen-mai': <PromoAdmin onError={authFail} />,
    may: <Devices devices={devices} reload={load} onError={authFail} />,
    'ma-admin': <AdminCode onError={authFail} />,
    zalo: <ZaloLinks />,
    'sao-luu': <BackupButton />,
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pb-28">
      <header className="bg-hero -mx-4 -mt-4 flex items-center gap-3 rounded-b-3xl px-5 py-4 text-cream">
        {section === 'them' && subRow ? (
          <a href="#/them" className="grid min-h-12 min-w-12 place-items-center text-2xl">
            <span aria-hidden="true">‹</span>
            <span className="sr-only">Quay lại</span>
          </a>
        ) : (
          <img src="/icon-192.png" alt="" className="size-12 rounded-2xl" />
        )}
        <h1 className="font-display grow text-2xl font-bold">{title}</h1>
      </header>
      <Alert>{message}</Alert>

      {tab[0] === '' && <Today devices={devices} fail={fail} />}
      {tab[0] === 'thuc-don' && <MenuAdmin onError={authFail} />}
      {tab[0] === 'doanh-thu' && <ReportsAdmin onError={authFail} />}
      {tab[0] === 'kho' && <InventoryAdmin onError={authFail} />}
      {tab[0] === 'them' &&
        (screens[sub] ?? (
          <nav className="space-y-4" aria-label="Thêm">
            {MORE.map(([group, rows]) => (
              <section key={group}>
                <h2 className="mb-1 px-2 text-sm font-semibold text-muted">{group}</h2>
                <ul className="shadow-card divide-y overflow-hidden rounded-3xl bg-white">
                  {rows.map(([id, label, hint]) => (
                    <li key={id}>
                      <a
                        href={`#/them/${id}`}
                        className="flex min-h-16 items-center justify-between gap-3 px-4 py-2"
                      >
                        <span>
                          <span className="block font-semibold">{label}</span>
                          <span className="block text-sm text-muted">{hint}</span>
                        </span>
                        <span aria-hidden="true" className="text-xl text-muted">
                          ›
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <button
              type="button"
              className={`${btnPrimary} w-full`}
              onClick={() => {
                setLeaving(true);
              }}
            >
              Đăng xuất
            </button>
          </nav>
        ))}

      {leaving && (
        <Confirm
          title="Đăng xuất?"
          action="Đăng xuất"
          onClose={() => {
            setLeaving(false);
          }}
          onConfirm={() => {
            api('/auth/google/logout', { method: 'POST' }).then(() => {
              setSignedOut(true);
            }, fail);
          }}
        />
      )}

      <nav
        className="owner-nav fixed inset-x-0 bottom-0 z-20 border-t bg-white"
        aria-label="Mục chính"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map(([id, label, path]) => (
            <li key={id}>
              <a
                href={`#/${id}`}
                aria-current={tab[0] === id ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${tab[0] === id ? 'text-brand' : 'text-muted'}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={tab[0] === id ? 2.4 : 1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={path} />
                </svg>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
