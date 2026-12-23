import { useCallback, useEffect, useState } from 'react';
import type { Menu } from '../../shared/api';
import { api, ApiError, errorText } from '../api';
import InventoryAdmin from '../menu/InventoryAdmin';
import MenuAdmin from '../menu/MenuAdmin';
import PromoAdmin from '../menu/PromoAdmin';
import ReportsAdmin from '../menu/ReportsAdmin';
import TablesAdmin from '../menu/TablesAdmin';
import Thumb from '../Thumb';
import { btnPrimary, btnSecondary, field } from '../ui';

const SECTIONS = ['Món và tùy chọn', 'Bàn', 'Khuyến mãi', 'Doanh thu', 'Kho'] as const;

/** Bật tắt nhận đơn và hết món (máy quầy); sửa thực đơn cần mã admin (BR-20). */
export default function ShopPanel({
  accepting,
  version,
  onClose,
}: {
  accepting: boolean;
  version: number;
  onClose: () => void;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [admin, setAdmin] = useState(false);
  const [search, setSearch] = useState('');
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

  const wanted = search.trim().toLocaleLowerCase('vi');
  const soldRow = (soldOut: boolean) =>
    `flex min-h-14 w-full items-center gap-3 rounded-2xl border px-2 text-left font-semibold ${soldOut ? 'border-amber-500 bg-amber-100' : 'bg-white'}`;
  const state = (soldOut: boolean) => (
    <span
      className={`ml-auto shrink-0 rounded-full px-3 py-1 text-sm ${soldOut ? 'bg-amber-300' : 'bg-green-100 text-green-800'}`}
    >
      {soldOut ? 'Hết' : 'Còn'}
    </span>
  );

  // Không dùng <dialog> modal: tờ in mã QR nằm ngoài cây này và phải bấm được.
  return (
    <div
      className="fixed inset-0 z-[8] flex justify-end bg-black/45"
      onClick={(event) => {
        // Đang quản lý thì chỉ đóng bằng nút, để không mất nội dung đang nhập.
        if (event.target === event.currentTarget && !admin) onClose();
      }}
      onKeyDown={(event) => {
        // Escape trong bảng con thì chỉ đóng bảng con.
        const nested = event.target instanceof Element && event.target.closest('dialog');
        if (event.key === 'Escape' && !nested && !admin) onClose();
      }}
    >
      <section
        className={`animate-rise flex h-full w-full flex-col bg-page ${admin ? 'max-w-3xl' : 'max-w-[35rem]'}`}
        aria-label="Thực đơn"
      >
        <div className="flex shrink-0 items-center justify-between border-b bg-white px-4 py-2">
          <h2 className="font-display text-2xl font-bold text-brand">
            {admin ? 'Quản lý' : 'Bán hàng'}
          </h2>
          <button className={btnSecondary} autoFocus onClick={onClose}>
            Đóng ✕
          </button>
        </div>
        <div className="min-h-0 grow space-y-4 overflow-y-auto p-4">
          {(message ?? loadError) && (
            <p role="alert" className="rounded-2xl bg-red-100 p-3 font-semibold text-red-900">
              {message ?? loadError}
            </p>
          )}
          {!admin && (
            <>
              <button
                className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left font-bold ${accepting ? 'bg-green-700 text-white' : 'bg-amber-300'}`}
                onClick={() => {
                  patch('accepting-orders', { accepting: !accepting });
                }}
              >
                <span
                  className={`flex h-7 w-12 shrink-0 rounded-full bg-black/25 p-1 ${accepting ? 'justify-end' : 'justify-start'}`}
                  aria-hidden="true"
                >
                  <span className="size-5 rounded-full bg-white" />
                </span>
                {accepting
                  ? 'Đang nhận đơn QR (bấm để tạm ngừng)'
                  : 'Đã ngừng nhận đơn QR (bấm để mở)'}
              </button>

              <h3 className="text-lg font-extrabold text-brand">Báo tạm hết (bấm để đổi)</h3>
              <input
                className={field}
                type="search"
                aria-label="Tìm món"
                placeholder="Tìm món…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
              />
              {menu?.categories.map((category) => {
                const items = category.items.filter((i) =>
                  i.name.toLocaleLowerCase('vi').includes(wanted),
                );
                if (items.length === 0) return null;
                return (
                  <div key={category.id} className="space-y-2">
                    <h4 className="font-bold text-muted">{category.name}</h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          className={soldRow(item.soldOut)}
                          aria-pressed={item.soldOut}
                          onClick={() => {
                            patch(`items/${item.id}/sold-out`, { soldOut: !item.soldOut });
                          }}
                        >
                          <Thumb
                            name={item.name}
                            imagePath={item.imagePath}
                            className="size-11 shrink-0 rounded-xl"
                          />
                          {item.name} {state(item.soldOut)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {options.size > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-muted">Tùy chọn</h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[...options.values()]
                      .filter((o) => o.name.toLocaleLowerCase('vi').includes(wanted))
                      .map((option) => (
                        <button
                          key={option.id}
                          className={soldRow(option.soldOut)}
                          aria-pressed={option.soldOut}
                          onClick={() => {
                            patch(`options/${option.id}/sold-out`, { soldOut: !option.soldOut });
                          }}
                        >
                          <span className="pl-2">Tùy chọn {option.name}</span>{' '}
                          {state(option.soldOut)}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}

          {admin && (
            <>
              <button
                className={btnSecondary}
                onClick={() => {
                  api('/admin/lock', { method: 'POST' }).then(() => {
                    setAdmin(false);
                  }, fail);
                }}
              >
                Khóa quyền admin
              </button>
              <p className="text-sm text-muted">Quyền quản lý tự khóa sau 5 phút.</p>
              <nav
                className="sticky -top-4 z-[1] flex gap-2 overflow-x-auto border-b bg-page py-2"
                aria-label="Mục quản lý"
              >
                {SECTIONS.map((name) => (
                  <button
                    key={name}
                    className={`min-h-12 shrink-0 rounded-full px-4 font-semibold ${section === name ? 'bg-brand text-cream' : 'border bg-white'}`}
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
          )}
        </div>
        {!admin && (
          <form
            className="flex shrink-0 gap-2 border-t bg-white p-3"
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
              className="min-h-12 w-40 rounded-2xl border px-3"
              aria-label="Mã admin"
              placeholder="Mã admin 6 số"
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              required
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
              }}
            />
            <button className={`${btnPrimary} grow`}>Sửa thực đơn và bàn</button>
          </form>
        )}
      </section>
    </div>
  );
}
