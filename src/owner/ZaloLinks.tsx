import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Alert, Confirm, useAction } from '../menu/kit';
import { btnDanger, btnPrimary, btnSecondary, card, EmptyState } from '../ui';

/** Liên kết Zalo của admin để nhận báo cáo (FR-21). */
export default function ZaloLinks() {
  const [links, setLinks] = useState<string[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const { busy, error, fail, run, toast } = useAction();
  const load = useCallback(() => {
    api<{ links: string[] }>('/owner/zalo/links').then((r) => {
      setLinks(r.links);
    }, fail);
  }, []);
  useEffect(load, [load]);

  return (
    <div className="space-y-3">
      {toast}
      <Alert>{error}</Alert>
      <section className={`${card} space-y-3`}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Bấm “Tạo mã liên kết”</li>
          <li>Nhắn mã đó cho bot Zalo của quán trong 10 phút</li>
          <li>Bấm “Kiểm tra lại”</li>
        </ol>
        <button
          type="button"
          className={`${btnPrimary} w-full`}
          disabled={busy}
          onClick={() => {
            void run(async () => {
              const r = await api<{ code: string }>('/owner/zalo/link-code', { method: 'POST' });
              setCode(r.code);
            });
          }}
        >
          Tạo mã liên kết
        </button>
        {code && (
          <div className="rounded-2xl bg-brand-soft p-3 text-center">
            <b className="block text-2xl tracking-wider text-brand">{code}</b>
            <button
              type="button"
              className="min-h-12 underline"
              onClick={() => {
                void run(() => navigator.clipboard.writeText(code), 'Đã sao chép mã');
              }}
            >
              Sao chép mã
            </button>
          </div>
        )}
        <button type="button" className={`${btnSecondary} w-full`} onClick={load}>
          Kiểm tra lại
        </button>
      </section>
      {links.length === 0 && <EmptyState>Chưa có Zalo nào nhận báo cáo.</EmptyState>}
      <ul className="space-y-2">
        {links.map((id) => (
          <li key={id} className={`${card} flex items-center justify-between gap-3`}>
            <span className="font-semibold">Tài khoản …{id.slice(-6)}</span>
            <button
              type="button"
              className={btnDanger}
              onClick={() => {
                setRemoving(id);
              }}
            >
              Gỡ
            </button>
          </li>
        ))}
      </ul>
      {removing && (
        <Confirm
          danger
          title="Gỡ tài khoản Zalo này?"
          detail="Tài khoản này sẽ không nhận báo cáo nữa."
          action="Gỡ"
          onClose={() => {
            setRemoving(null);
          }}
          onConfirm={() => {
            void run(async () => {
              await api(`/owner/zalo/links/${encodeURIComponent(removing)}`, { method: 'DELETE' });
              load();
            }, 'Đã gỡ');
          }}
        />
      )}
    </div>
  );
}
