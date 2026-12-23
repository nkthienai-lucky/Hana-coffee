import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorText } from '../api';
import BankForm from './BankForm';
import MenuAdmin from '../menu/MenuAdmin';
import PromoAdmin from '../menu/PromoAdmin';
import InventoryAdmin from '../menu/InventoryAdmin';
import ReportsAdmin from '../menu/ReportsAdmin';
import ZaloLinks from './ZaloLinks';
import TablesAdmin from '../menu/TablesAdmin';

interface Device {
  id: string;
  label: string;
  createdAt: number;
  revokedAt: number | null;
}

const ON_COUNTER =
  'Trình duyệt này đang là máy quầy nên không quản trị được. Dùng điện thoại khác, hoặc xóa dữ liệu trang web rồi đăng nhập lại.';

const LOGIN_ERRORS: Record<string, string> = {
  'HC-AUTH-101': 'Đăng nhập chưa xong, thử lại.',
  'HC-AUTH-104': 'Tài khoản Google này không được phép.',
};

/** Trang của admin trên điện thoại riêng: kích hoạt máy, mã admin, thu hồi máy. */
export default function OwnerPage() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [adminCode, setAdminCode] = useState('');
  const [message, setMessage] = useState<string | null>(
    () => LOGIN_ERRORS[new URLSearchParams(location.search).get('loi') ?? ''] ?? null,
  );

  const fail = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.code === 'HC-AUTH-101') setSignedOut(true);
    else if (error instanceof ApiError && error.code === 'HC-AUTH-104') setMessage(ON_COUNTER);
    else setMessage(errorText(error));
  }, []);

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
      <main className="mx-auto max-w-sm space-y-4 p-6 text-center">
        {message && <p role="alert">{message}</p>}
        <a className="block rounded bg-emerald-700 py-3 text-white" href="/api/auth/google/start">
          Đăng nhập bằng Google
        </a>
      </main>
    );
  }
  if (!devices) return <p className="p-6 text-center">{message ?? 'Đang tải…'}</p>;

  return (
    <main className="mx-auto max-w-sm space-y-6 p-6">
      <header className="flex justify-between">
        <h1 className="font-semibold">Chủ quán</h1>
        <button
          className="text-sm underline"
          onClick={() => {
            api('/auth/google/logout', { method: 'POST' }).then(() => {
              setSignedOut(true);
            }, fail);
          }}
        >
          Đăng xuất
        </button>
      </header>
      {message && <p role="status">{message}</p>}

      <section className="space-y-2">
        <h2 className="font-semibold">Kích hoạt máy quầy</h2>
        <button
          className="w-full rounded bg-emerald-700 py-2 text-white"
          onClick={() => {
            api<{ code: string }>('/owner/devices/activation-codes', { method: 'POST' }).then(
              (r) => {
                setCode(r.code);
              },
              fail,
            );
          }}
        >
          Tạo mã
        </button>
        {code && (
          <p>
            Nhập mã <strong data-testid="activation-code">{code}</strong> trên máy quầy trong 5
            phút.
          </p>
        )}
      </section>

      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          api('/owner/admin-code', { method: 'PUT', json: { code: adminCode } }).then(() => {
            setAdminCode('');
            setMessage('Đã đặt mã admin.');
          }, fail);
        }}
      >
        <label className="block font-semibold">
          Mã admin mới (6 số)
          <input
            className="mt-1 w-full rounded border p-2 font-normal"
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
            required
            value={adminCode}
            onChange={(e) => {
              setAdminCode(e.target.value);
            }}
          />
        </label>
        <button className="w-full rounded border py-2">Đặt mã</button>
      </form>

      <details>
        <summary className="font-semibold">Doanh thu và ca</summary>
        <div className="pt-3">
          <ReportsAdmin />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Kho nguyên liệu</summary>
        <div className="pt-3">
          <InventoryAdmin />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Báo cáo qua Zalo</summary>
        <div className="pt-3">
          <ZaloLinks />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Thực đơn</summary>
        <div className="pt-3">
          <MenuAdmin />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Bàn và mã QR</summary>
        <div className="pt-3">
          <TablesAdmin />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Khuyến mãi</summary>
        <div className="pt-3">
          <PromoAdmin />
        </div>
      </details>

      <details>
        <summary className="font-semibold">Tài khoản nhận tiền</summary>
        <div className="pt-3">
          <BankForm />
        </div>
      </details>

      <section className="space-y-2">
        <h2 className="font-semibold">Máy đã kích hoạt</h2>
        <button className="text-sm underline" onClick={load}>
          Tải lại
        </button>
        <ul className="space-y-2">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between rounded border p-3">
              <span>
                {d.label}
                <span className="block text-sm">
                  {new Date(d.createdAt).toLocaleString('vi-VN')}
                </span>
              </span>
              {d.revokedAt === null ? (
                <button
                  className="rounded border px-3 py-1"
                  onClick={() => {
                    if (confirm(`Thu hồi ${d.label}?`)) {
                      api(`/owner/devices/${d.id}/revoke`, { method: 'POST' }).then(load, fail);
                    }
                  }}
                >
                  Thu hồi
                </button>
              ) : (
                <span className="text-sm">Đã thu hồi</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
