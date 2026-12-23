import { useEffect, useState } from 'react';
import { api } from '../api';
import { Alert, Confirm, useAction } from '../menu/kit';
import { btnDanger, btnPrimary, card, EmptyState } from '../ui';

export interface Device {
  id: string;
  label: string;
  createdAt: number;
  revokedAt: number | null;
}

const LIFETIME = 5 * 60;

/** Kích hoạt và thu hồi máy quầy. */
export default function Devices({
  devices,
  reload,
  onError,
}: {
  devices: Device[];
  reload: () => void;
  onError: (error: unknown) => void;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [revoking, setRevoking] = useState<Device | null>(null);
  const { busy, error, run, toast } = useAction(onError);
  useEffect(() => {
    if (!code) return;
    const end = Date.now() + LIFETIME * 1000;
    const tick = () => {
      setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [code]);

  return (
    <div className="space-y-4">
      {toast}
      <Alert>{error}</Alert>
      <section className={`${card} space-y-3`}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Trên máy tính bảng ở quầy, mở <strong>{location.host}/quay</strong>
          </li>
          <li>Bấm “Tạo mã” ở đây</li>
          <li>Gõ mã vào máy quầy trong 5 phút</li>
        </ol>
        <button
          type="button"
          className={`${btnPrimary} w-full`}
          disabled={busy}
          onClick={() => {
            void run(async () => {
              const r = await api<{ code: string }>('/owner/devices/activation-codes', {
                method: 'POST',
              });
              setCode(r.code);
            });
          }}
        >
          Tạo mã
        </button>
        {code && (
          <div className="rounded-2xl bg-brand-soft p-4 text-center">
            <strong
              data-testid="activation-code"
              className="block text-4xl font-extrabold tracking-widest text-brand"
            >
              {code}
            </strong>
            <span className="text-sm">
              {left > 0
                ? `Còn ${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, '0')}`
                : 'Mã đã hết hạn, hãy tạo mã mới.'}
            </span>
          </div>
        )}
      </section>

      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Máy đã kích hoạt</h2>
        <button type="button" className="min-h-12 px-3 text-brand underline" onClick={reload}>
          Tải lại
        </button>
      </div>
      {devices.length === 0 && <EmptyState>Chưa có máy nào.</EmptyState>}
      <ul className="space-y-2">
        {devices.map((d) => (
          <li
            key={d.id}
            className={`${card} flex items-center justify-between gap-3 ${d.revokedAt === null ? '' : 'opacity-60'}`}
          >
            <span>
              <span className="block font-semibold">{d.label}</span>
              <span className="text-sm text-muted">
                Từ {new Date(d.createdAt).toLocaleString('vi-VN')}
              </span>
            </span>
            {d.revokedAt === null ? (
              <button
                type="button"
                className={btnDanger}
                onClick={() => {
                  setRevoking(d);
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
      {revoking && (
        <Confirm
          danger
          title={`Thu hồi ${revoking.label}?`}
          detail="Máy này sẽ bị khóa ngay và phải nhập mã mới mới dùng lại được."
          action="Thu hồi máy"
          onClose={() => {
            setRevoking(null);
          }}
          onConfirm={() => {
            void run(async () => {
              await api(`/owner/devices/${revoking.id}/revoke`, { method: 'POST' });
              reload();
            }, `Đã thu hồi ${revoking.label}`);
          }}
        />
      )}
    </div>
  );
}
