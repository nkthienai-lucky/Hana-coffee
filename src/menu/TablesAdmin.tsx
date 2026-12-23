import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DiningTable } from '../../shared/api';
import { api, errorText } from '../api';

/** BR-22: đường dẫn in trên bàn là vĩnh viễn. */
const tableUrl = (table: DiningTable) => `${location.origin}/t/${table.qrCode}`;

function qrImage(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(8, 16);
}

/** Bàn và mã QR (FR-02), cần quyền admin. */
export default function TablesAdmin({ onError }: { onError?: (error: unknown) => void }) {
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sheet, setSheet] = useState(false);

  const fail = useCallback(
    (error: unknown) => {
      setMessage(errorText(error));
      onError?.(error);
    },
    [onError],
  );
  const load = useCallback(() => {
    api<{ tables: DiningTable[] }>('/owner/tables').then((r) => {
      setTables(r.tables);
    }, fail);
  }, [fail]);
  useEffect(load, [load]);

  const save = (path: string, method: 'POST' | 'PATCH', json?: unknown) => {
    setMessage(null);
    return api(`/owner/${path}`, { method, json }).then(() => {
      load();
      return true;
    }, fail);
  };

  if (!tables) return <p>{message ?? 'Đang tải danh sách bàn…'}</p>;
  const active = tables.filter((t) => t.active);

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Bàn</h2>
      {message && <p role="alert">{message}</p>}
      <ul className="space-y-1">
        {tables.map((table) => (
          <li key={table.id} className="flex items-center gap-3 rounded-xl border p-2">
            <span className={`grow ${table.active ? '' : 'text-gray-500 line-through'}`}>
              {table.name}
            </span>
            <button
              className="underline"
              aria-label={`Đổi mã ${table.name}`}
              onClick={() => {
                if (confirm(`Đổi mã ${table.name}? Mã QR đã in của bàn này sẽ hết dùng được.`)) {
                  void save(`tables/${table.id}/rotate-code`, 'POST');
                }
              }}
            >
              Đổi mã
            </button>
            <button
              className="underline"
              aria-label={`${table.active ? 'Ẩn' : 'Dùng lại'} ${table.name}`}
              onClick={() => void save(`tables/${table.id}`, 'PATCH', { active: !table.active })}
            >
              {table.active ? 'Ẩn' : 'Dùng lại'}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        aria-label="Thêm bàn"
        onSubmit={(event) => {
          event.preventDefault();
          void save('tables', 'POST', { name, sortOrder: tables.length + 1 }).then((done) => {
            if (done) setName('');
          });
        }}
      >
        <input
          className="grow rounded-xl border p-2"
          aria-label="Tên bàn"
          placeholder="Tên bàn"
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <button className="rounded-xl border px-4 py-2">Thêm</button>
      </form>
      <button
        className="rounded-xl bg-brand px-4 py-2 text-white"
        disabled={active.length === 0}
        onClick={() => {
          setSheet(true);
        }}
      >
        In mã QR
      </button>

      {sheet &&
        createPortal(
          <div className="print-sheet fixed inset-0 z-10 overflow-auto bg-white p-4">
            <p className="mb-4 flex gap-4 print:hidden">
              <button
                className="rounded-xl bg-brand px-4 py-2 text-white"
                onClick={() => {
                  window.print();
                }}
              >
                In khổ A4
              </button>
              <button
                className="rounded-xl border px-4 py-2"
                onClick={() => {
                  setSheet(false);
                }}
              >
                Đóng
              </button>
            </p>
            <div className="grid grid-cols-2 gap-4">
              {active.map((table) => (
                <figure key={table.id} className="break-inside-avoid border p-4 text-center">
                  <img src="/icon-192.png" alt="HANA Coffee" className="mx-auto size-20" />
                  <img
                    className="mx-auto w-48"
                    src={qrImage(tableUrl(table))}
                    alt={`Mã QR ${table.name}`}
                  />
                  <figcaption>
                    <span className="text-lg font-semibold">{table.name}</span>
                    <br />
                    Quét để gọi món
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
