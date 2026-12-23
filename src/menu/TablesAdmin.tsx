import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DiningTable } from '../../shared/api';
import { api } from '../api';
import Sheet from '../Sheet';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, field } from '../ui';
import { Alert, Confirm, Loading, SheetTitle, useAction } from './kit';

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
  const [selected, setSelected] = useState<string | null>(null);
  const [rotating, setRotating] = useState<DiningTable | null>(null);
  const [printing, setPrinting] = useState<DiningTable[] | null>(null);
  const [count, setCount] = useState('5');
  const { busy, error, setError, fail, run, toast } = useAction(onError);

  const load = useCallback(() => {
    api<{ tables: DiningTable[] }>('/owner/tables').then((r) => {
      setTables(r.tables);
    }, fail);
  }, [fail]);
  useEffect(load, [load]);

  if (!tables) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải danh sách bàn…" />;
  const active = tables.filter((t) => t.active);
  const table = tables.find((t) => t.id === selected) ?? null;
  const save = (path: string, method: 'POST' | 'PATCH', json: unknown, done: string) =>
    run(async () => {
      await api(`/owner/${path}`, { method, json });
      load();
    }, done);
  /** Tạo liền nhiều bàn, đánh số tiếp sau số lớn nhất đang có. */
  const createMany = () => {
    const last = Math.max(0, ...tables.map((t) => Number(/^Bàn (\d+)$/.exec(t.name)?.[1] ?? 0)));
    void run(async () => {
      try {
        for (let n = 1; n <= Number(count); n += 1)
          await api('/owner/tables', {
            json: { name: `Bàn ${String(last + n)}`, sortOrder: tables.length + n },
          });
      } finally {
        load();
      }
    }, `Đã tạo ${count} bàn`);
  };
  const close = () => {
    setSelected(null);
    setError(null);
  };

  return (
    <section className="space-y-3" aria-label="Bàn và mã QR">
      {toast}
      {selected === null && <Alert>{error}</Alert>}
      {tables.length === 0 && <EmptyState>Chưa có bàn. Thêm bàn để có mã QR gọi món.</EmptyState>}
      <ul className="grid grid-cols-3 gap-3">
        {tables.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className={`shadow-card flex aspect-square w-full flex-col items-center justify-center rounded-3xl bg-white p-2 text-center ${t.active ? '' : 'opacity-50'}`}
              onClick={() => {
                setError(null);
                setSelected(t.id);
              }}
            >
              <span className="font-display text-xl font-bold text-brand">{t.name}</span>
              <span className="text-xs text-muted">{t.active ? 'Xem mã QR' : 'Đang ẩn'}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${btnSecondary} w-full`}
        onClick={() => {
          setError(null);
          setSelected('new');
        }}
      >
        Thêm bàn
      </button>
      <form
        className="flex items-end gap-2"
        aria-label="Tạo nhanh nhiều bàn"
        onSubmit={(event) => {
          event.preventDefault();
          createMany();
        }}
      >
        <label className="block grow font-semibold">
          Số bàn cần tạo nhanh
          <input
            className={field}
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            required
            value={count}
            onChange={(e) => {
              setCount(e.target.value);
            }}
          />
        </label>
        <button className={btnSecondary} disabled={busy}>
          {busy ? 'Đang tạo…' : 'Tạo nhanh'}
        </button>
      </form>
      <button
        type="button"
        className={`${btnPrimary} w-full`}
        disabled={active.length === 0}
        onClick={() => {
          setPrinting(active);
        }}
      >
        In tất cả mã QR
      </button>

      {selected === 'new' && (
        <Sheet label="Thêm bàn" locked={busy} onClose={close}>
          <NameForm
            title="Bàn mới"
            initial={`Bàn ${String(tables.length + 1)}`}
            busy={busy}
            error={error}
            onClose={close}
            onSave={async (name) => {
              if (
                await save(
                  'tables',
                  'POST',
                  { name, sortOrder: tables.length + 1 },
                  `Đã thêm ${name}`,
                )
              )
                close();
            }}
          />
        </Sheet>
      )}
      {table && (
        <Sheet key={table.id} label={table.name} locked={busy} onClose={close}>
          <NameForm
            title={table.name}
            initial={table.name}
            busy={busy}
            error={error}
            onClose={close}
            onSave={async (name) => {
              if (await save(`tables/${table.id}`, 'PATCH', { name }, `Đã đổi tên thành ${name}`))
                close();
            }}
          >
            {table.active && (
              <img
                className="mx-auto w-52"
                src={qrImage(tableUrl(table))}
                alt={`Mã QR ${table.name}`}
              />
            )}
          </NameForm>
          {table.active && (
            <button
              type="button"
              className={`${btnPrimary} w-full`}
              onClick={() => {
                setSelected(null);
                setPrinting([table]);
              }}
            >
              In bàn này
            </button>
          )}
          <button
            type="button"
            className={`${btnSecondary} w-full`}
            aria-label={`${table.active ? 'Ẩn' : 'Dùng lại'} ${table.name}`}
            disabled={busy}
            onClick={() => {
              void save(
                `tables/${table.id}`,
                'PATCH',
                { active: !table.active },
                table.active ? `Đã ẩn ${table.name}` : `Đã dùng lại ${table.name}`,
              );
            }}
          >
            {table.active ? 'Ẩn bàn' : 'Dùng lại bàn'}
          </button>
          <button
            type="button"
            className={`${btnDanger} w-full`}
            aria-label={`Đổi mã ${table.name}`}
            disabled={busy}
            onClick={() => {
              setSelected(null);
              setRotating(table);
            }}
          >
            Đổi mã QR
          </button>
        </Sheet>
      )}
      {rotating && (
        <Confirm
          danger
          title={`Đổi mã ${rotating.name}?`}
          detail="Mã QR đã in của bàn này sẽ hết dùng được. Bạn phải in và dán lại mã mới."
          action="Đổi mã"
          onClose={() => {
            setRotating(null);
          }}
          onConfirm={() => {
            void save(
              `tables/${rotating.id}/rotate-code`,
              'POST',
              undefined,
              'Đã đổi mã, nhớ in lại',
            );
          }}
        />
      )}

      {printing &&
        createPortal(
          <div className="print-sheet fixed inset-0 z-10 overflow-auto bg-white p-4">
            <p className="mb-4 flex gap-4 print:hidden">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  window.print();
                }}
              >
                In khổ A4
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  setPrinting(null);
                }}
              >
                Đóng
              </button>
            </p>
            <p className="mb-4 rounded-2xl bg-amber-50 p-3 font-semibold print:hidden">
              Mã QR trỏ tới <span className="break-all">{location.origin}</span>. Kiểm tra đúng địa
              chỉ quán dùng thật trước khi in.
            </p>
            <div className="grid grid-cols-2 gap-4">
              {printing.map((t) => (
                <figure
                  key={t.id}
                  className="break-inside-avoid rounded-3xl border-4 border-brand p-4 text-center"
                >
                  <img src="/icon-192.png" alt="HANA Coffee" className="mx-auto size-20" />
                  <p className="font-display mt-2 text-4xl font-bold text-brand">{t.name}</p>
                  <img
                    className="mx-auto w-48"
                    src={qrImage(tableUrl(t))}
                    alt={`Mã QR ${t.name}`}
                  />
                  <figcaption className="text-lg font-semibold">Quét để gọi món</figcaption>
                </figure>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}

function NameForm({
  title,
  initial,
  busy,
  error,
  onSave,
  onClose,
  children,
}: {
  title: string;
  initial: string;
  busy: boolean;
  error: string | null;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [name, setName] = useState(initial);
  return (
    <form
      className="space-y-3"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(name);
      }}
    >
      <SheetTitle onClose={onClose}>{title}</SheetTitle>
      {children}
      <div className="flex items-end gap-2">
        <label className="block grow font-semibold">
          Tên bàn
          <input
            className={field}
            required
            maxLength={60}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </label>
        <button className={btnSecondary} disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu'}
        </button>
      </div>
      <Alert>{error}</Alert>
    </form>
  );
}
