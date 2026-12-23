import { useState } from 'react';
import { api, errorText, money } from '../api';

/** Số chưa trả của các đơn gọi từ máy này, kèm nút xin tính tiền (BR-32). */
export default function Unpaid({
  total,
  called,
  onCalled,
}: {
  total: number;
  called: boolean;
  onCalled: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="shadow-card flex flex-wrap items-center gap-3 rounded-[20px] bg-white p-3">
      <span className="grow">
        <span className="block text-xs text-muted">Chưa trả (đơn từ máy này)</span>
        <span className="text-lg font-extrabold">{money(total)}</span>
      </span>
      <button
        className="min-h-11 rounded-full border border-brand px-4 font-semibold text-brand disabled:opacity-60"
        disabled={busy || called}
        onClick={() => {
          setBusy(true);
          setError(null);
          api('/guest/calls', { json: { kind: 'BILL' } }).then(
            () => {
              setBusy(false);
              onCalled();
            },
            (failure: unknown) => {
              setBusy(false);
              setError(errorText(failure));
            },
          );
        }}
      >
        {called ? 'Đã báo quán' : 'Xin tính tiền'}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
