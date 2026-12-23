import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { parseMoney } from '../../shared/price';
import { errorText } from '../api';
import Sheet from '../Sheet';
import { btnDanger, btnPrimary, btnSecondary, field, useToast } from '../ui';

/** Một lần gọi server: khóa nút khi đang chạy, báo xong bằng toast, giữ lỗi để hiện tại chỗ. */
export function useAction(onError?: (error: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, show] = useToast();
  // Giữ `fail` cố định dù nơi gọi truyền hàm mới mỗi lần vẽ, để effect tải dữ liệu không lặp.
  const handler = useRef(onError);
  useEffect(() => {
    handler.current = onError;
  });
  const fail = useCallback((cause: unknown) => {
    setError(errorText(cause));
    handler.current?.(cause);
  }, []);
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (done) show(done);
      return true;
    } catch (cause) {
      fail(cause);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, fail, run, toast };
}

export const Alert = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-2xl bg-red-50 p-3 font-semibold text-red-700">
      {children}
    </p>
  ) : null;

export const Loading = ({ label }: { label: string }) => (
  <div className="space-y-3" aria-label={label}>
    <p className="text-muted">{label}</p>
    {[0, 1, 2].map((n) => (
      <div key={n} className="h-16 animate-pulse rounded-3xl bg-black/5" />
    ))}
  </div>
);

export function SheetTitle({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-2xl font-bold text-brand">{children}</h2>
      <button
        type="button"
        className="min-h-12 min-w-12 text-xl"
        aria-label="Đóng"
        onClick={onClose}
      >
        ✕
      </button>
    </div>
  );
}

export function Confirm({
  title,
  detail,
  action,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  detail?: string;
  action: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet label={title} locked={false} onClose={onClose}>
      <SheetTitle onClose={onClose}>{title}</SheetTitle>
      {detail && <p>{detail}</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={btnSecondary} onClick={onClose}>
          Thôi
        </button>
        <button
          type="button"
          className={danger ? btnDanger : btnPrimary}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {action}
        </button>
      </div>
    </Sheet>
  );
}

/** Ô tiền tự chấm hàng nghìn khi gõ; `parseMoney` đọc lại được. */
export function MoneyInput({
  label,
  value,
  onChange,
  required = false,
  suffix = 'đ',
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  suffix?: string;
}) {
  return (
    <label className="block font-semibold">
      {label}
      <span className="relative block">
        <input
          className={`${field} pr-10`}
          aria-label={label}
          inputMode="numeric"
          required={required}
          value={value}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
            onChange(digits && Number(digits).toLocaleString('vi-VN'));
          }}
        />
        <span className="absolute top-1/2 right-4 -translate-y-1/2 pt-0.5 font-normal text-muted">
          {suffix}
        </span>
      </span>
    </label>
  );
}

export const moneyText = (value: number) => value.toLocaleString('vi-VN');
export const amountOf = (text: string) => parseMoney(text);

export function Switch({
  checked,
  label,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="grid min-h-12 min-w-14 shrink-0 place-items-center disabled:opacity-50"
      onClick={() => {
        onChange(!checked);
      }}
    >
      <span
        className={`block h-7 w-12 rounded-full p-1 transition ${checked ? 'bg-green-700' : 'bg-gray-300'}`}
      >
        <span
          className={`block size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : ''}`}
        />
      </span>
    </button>
  );
}

export const chip = (on: boolean) =>
  `min-h-12 shrink-0 rounded-full px-4 text-sm font-semibold ${on ? 'bg-brand text-cream' : 'border bg-white'}`;

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly (readonly [T, string])[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div className="flex gap-1 rounded-full bg-brand-soft p-1" role="group" aria-label={label}>
      {items.map(([id, text]) => (
        <button
          type="button"
          key={id}
          className={`min-h-12 grow rounded-full px-3 font-semibold ${value === id ? 'bg-brand text-cream' : 'text-brand'}`}
          aria-pressed={value === id}
          onClick={() => {
            onChange(id);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
