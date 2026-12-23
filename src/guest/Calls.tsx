import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import Sheet from '../Sheet';

const CHOICES = [
  ['STAFF', 'Gọi nhân viên', 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4'],
  ['BILL', 'Xin tính tiền', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
] as const;

type Kind = (typeof CHOICES)[number][0];

export default function Calls({
  called,
  onCalled,
  onClose,
}: {
  called: Kind[];
  onCalled: (kind: Kind) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState<Kind | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(onClose, 2000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [done, onClose]);

  const call = (kind: Kind) => {
    setBusy(kind);
    setError(null);
    api('/guest/calls', { json: { kind } }).then(
      () => {
        setBusy(null);
        setDone(true);
        onCalled(kind);
      },
      (failure: unknown) => {
        setBusy(null);
        setError(errorText(failure));
      },
    );
  };

  return (
    <Sheet label="Gọi quán" locked={false} onClose={onClose}>
      <span className="mx-auto block h-1 w-10 rounded-full bg-black/20" />
      <h2 className="font-display text-2xl font-bold text-brand">Bạn cần gì?</h2>
      {done && (
        <p className="rounded-2xl bg-green-50 p-4 text-center font-semibold text-green-900">
          ✓ Đã báo quán, nhân viên sẽ tới ngay.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {CHOICES.map(([kind, label, path]) => {
        const sent = called.includes(kind);
        return (
          <button
            key={kind}
            className="flex min-h-16 w-full items-center gap-4 rounded-2xl border px-4 text-left font-semibold disabled:opacity-60"
            disabled={busy !== null || sent}
            onClick={() => {
              call(kind);
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-7 text-brand"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={path} />
            </svg>
            <span className="grow">{label}</span>
            {busy === kind && (
              <span className="size-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
            )}
            {sent && <span className="text-sm text-muted">Đã gọi</span>}
          </button>
        );
      })}
    </Sheet>
  );
}
