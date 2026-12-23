import { useEffect, useState } from 'react';
import type { Menu, Shop } from '../../shared/api';
import { api, errorText } from '../api';

const fields = [
  ['name', 'Tên quán', 60],
  ['address', 'Địa chỉ', 200],
  ['phone', 'Số điện thoại', 20],
] as const;

/** Thông tin in trên phiếu và hiện cho khách. */
export default function ShopForm() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    api<Menu>('/menu').then(
      (menu) => {
        setShop(menu.shop);
      },
      (error: unknown) => {
        setMessage(errorText(error));
      },
    );
  }, []);

  if (!shop) return <p>{message ?? 'Đang tải…'}</p>;
  return (
    <form
      className="space-y-2"
      aria-label="Thông tin quán"
      onSubmit={(event) => {
        event.preventDefault();
        api('/owner/shop', { method: 'PUT', json: shop }).then(
          () => {
            setMessage('Đã lưu.');
          },
          (error: unknown) => {
            setMessage(errorText(error));
          },
        );
      }}
    >
      {fields.map(([key, label, max]) => (
        <label key={key} className="block">
          {label}
          <input
            className="w-full rounded-xl border p-3"
            required={key === 'name'}
            maxLength={max}
            value={shop[key] ?? ''}
            onChange={(e) => {
              setShop({ ...shop, [key]: e.target.value });
            }}
          />
        </label>
      ))}
      <button className="w-full rounded-xl border py-3">Lưu thông tin quán</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
