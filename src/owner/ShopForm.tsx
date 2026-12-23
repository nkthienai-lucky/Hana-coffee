import { useEffect, useState } from 'react';
import type { Menu, Shop } from '../../shared/api';
import { api } from '../api';
import { Alert, Loading, useAction } from '../menu/kit';
import { btnPrimary, card, field } from '../ui';

const fields = [
  ['name', 'Tên quán', 60, 'text'],
  ['address', 'Địa chỉ', 200, 'text'],
  ['phone', 'Số điện thoại', 20, 'tel'],
] as const;

/** Thông tin in trên phiếu và hiện cho khách. */
export default function ShopForm() {
  const [shop, setShop] = useState<Shop | null>(null);
  const { busy, error, fail, run, toast } = useAction();
  useEffect(() => {
    api<Menu>('/menu').then((menu) => {
      setShop(menu.shop);
    }, fail);
  }, []);

  if (!shop) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải…" />;
  return (
    <form
      className={`${card} space-y-3`}
      aria-label="Thông tin quán"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => api('/owner/shop', { method: 'PUT', json: shop }), 'Đã lưu thông tin quán.');
      }}
    >
      {toast}
      <p className="text-muted">Hiện cho khách khi quét mã và in trên phiếu.</p>
      {fields.map(([key, label, max, type]) => (
        <label key={key} className="block font-semibold">
          {label}
          <input
            className={field}
            type={type}
            required={key === 'name'}
            maxLength={max}
            value={shop[key] ?? ''}
            onChange={(e) => {
              setShop({ ...shop, [key]: e.target.value });
            }}
          />
        </label>
      ))}
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu thông tin quán'}
      </button>
    </form>
  );
}
