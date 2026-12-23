import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '../api';

/** Liên kết Zalo của admin để nhận báo cáo (FR-21). */
export default function ZaloLinks() {
  const [links, setLinks] = useState<string[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fail = useCallback((error: unknown) => {
    setMessage(errorText(error));
  }, []);
  const load = useCallback(() => {
    api<{ links: string[] }>('/owner/zalo/links').then((r) => {
      setLinks(r.links);
    }, fail);
  }, [fail]);
  useEffect(load, [load]);

  return (
    <div className="space-y-2">
      {message && <p role="alert">{message}</p>}
      <button
        className="w-full rounded-xl border py-2"
        onClick={() => {
          setMessage(null);
          api<{ code: string }>('/owner/zalo/link-code', { method: 'POST' }).then((r) => {
            setCode(r.code);
          }, fail);
        }}
      >
        Tạo mã liên kết
      </button>
      {code && (
        <p>
          Nhắn mã <b>{code}</b> cho bot Zalo của quán trong 10 phút, rồi bấm Tải lại.
        </p>
      )}
      <button className="underline" onClick={load}>
        Tải lại
      </button>
      <ul className="space-y-1">
        {links.map((id) => (
          <li key={id} className="flex justify-between rounded-xl border p-2">
            <span>Tài khoản …{id.slice(-6)}</span>
            <button
              className="underline"
              onClick={() => {
                api(`/owner/zalo/links/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(
                  load,
                  fail,
                );
              }}
            >
              Gỡ
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
