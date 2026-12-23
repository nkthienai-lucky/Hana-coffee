import { useCallback, useEffect, useState } from 'react';
import type { Menu } from '../../shared/api';
import { api, ApiError, errorText } from '../api';
import InventoryAdmin from '../menu/InventoryAdmin';
import MenuAdmin from '../menu/MenuAdmin';
import PromoAdmin from '../menu/PromoAdmin';
import ReportsAdmin from '../menu/ReportsAdmin';
import TablesAdmin from '../menu/TablesAdmin';

const toggle = (off: boolean) =>
  `min-h-12 rounded-xl border px-4 ${off ? 'border-amber-500 bg-amber-200' : ''}`;

const SECTIONS = ['Món và tùy chọn', 'Bàn', 'Khuyến mãi', 'Doanh thu', 'Kho'] as const;

/** Bật tắt nhận đơn và hết món (máy quầy); sửa thực đơn cần mã admin (BR-20). */
export default function ShopPanel({ accepting, version }: { accepting: boolean; version: number }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [admin, setAdmin] = useState(false);
  const [section, setSection] = useState<(typeof SECTIONS)[number]>(SECTIONS[0]);

  const fail = useCallback((error: unknown) => {
    setMessage(errorText(error));
    // Quyền admin hết sau 5 phút.
    if (error instanceof ApiError && error.code === 'HC-AUTH-104') setAdmin(false);
  }, []);
  const load = useCallback(() => {
    api<Menu>('/menu').then(
      (next) => {
        setMenu(next);
        setLoadError(null);
      },
      (error: unknown) => {
        setLoadError(errorText(error));
      },
    );
  }, []);
  useEffect(load, [load, version]);

  const patch = (path: string, json: unknown) => {
    setMessage(null);
    api(`/counter/${path}`, { method: 'PATCH', json }).then(load, fail);
  };

  const options = new Map(
    menu?.categories
      .flatMap((c) => c.items)
      .flatMap((i) => i.optionGroups)
      .flatMap((g) => g.options)
      .map((o) => [o.id, o]),
  );

  return (
    <section
      className="mx-auto max-w-3xl space-y-4 rounded-2xl border bg-white p-4"
      aria-label="Thực đơn"
    >
      {(message ?? loadError) && <p role="alert">{message ?? loadError}</p>}
      <button
        className={toggle(!accepting)}
        onClick={() => {
          patch('accepting-orders', { accepting: !accepting });
        }}
      >
        {accepting ? 'Đang nhận đơn QR (bấm để tạm ngừng)' : 'Đã ngừng nhận đơn QR (bấm để mở)'}
      </button>

      <h2 className="font-bold text-brand">Báo tạm hết (bấm để đổi)</h2>
      <div className="flex flex-wrap gap-2">
        {menu?.categories
          .flatMap((c) => c.items)
          .map((item) => (
            <button
              key={item.id}
              className={toggle(item.soldOut)}
              aria-pressed={item.soldOut}
              onClick={() => {
                patch(`items/${item.id}/sold-out`, { soldOut: !item.soldOut });
              }}
            >
              {item.name}
              {item.soldOut && ' · hết'}
            </button>
          ))}
        {[...options.values()].map((option) => (
          <button
            key={option.id}
            className={toggle(option.soldOut)}
            aria-pressed={option.soldOut}
            onClick={() => {
              patch(`options/${option.id}/sold-out`, { soldOut: !option.soldOut });
            }}
          >
            Tùy chọn {option.name}
            {option.soldOut && ' · hết'}
          </button>
        ))}
      </div>

      {admin ? (
        <>
          <button
            className="underline"
            onClick={() => {
              api('/admin/lock', { method: 'POST' }).then(() => {
                setAdmin(false);
              }, fail);
            }}
          >
            Khóa quyền admin
          </button>
          <nav className="flex flex-wrap gap-2 border-b pb-2" aria-label="Mục quản lý">
            {SECTIONS.map((name) => (
              <button
                key={name}
                className={`min-h-12 rounded-xl px-4 ${section === name ? 'bg-brand text-cream' : 'border'}`}
                aria-current={section === name ? 'page' : undefined}
                onClick={() => {
                  setSection(name);
                }}
              >
                {name}
              </button>
            ))}
          </nav>
          {section === 'Món và tùy chọn' && <MenuAdmin onError={fail} />}
          {section === 'Bàn' && <TablesAdmin onError={fail} />}
          {section === 'Khuyến mãi' && <PromoAdmin onError={fail} />}
          {section === 'Doanh thu' && <ReportsAdmin onError={fail} />}
          {section === 'Kho' && <InventoryAdmin onError={fail} />}
        </>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            api('/admin/elevate', { json: { code } }).then(() => {
              setCode('');
              setMessage(null);
              setAdmin(true);
            }, fail);
          }}
        >
          <input
            className="rounded-xl border p-2"
            aria-label="Mã admin"
            placeholder="Mã admin"
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
            required
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
          />
          <button className="rounded-xl border px-4 py-2">Sửa thực đơn và bàn</button>
        </form>
      )}
    </section>
  );
}
