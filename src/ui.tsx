import { useEffect, useState, type ReactNode } from 'react';

/** Thành phần dùng chung (SPEC-UX-01). Chỉ dùng class Tailwind và token trong index.css. */
export const btnPrimary =
  'bg-hero min-h-12 rounded-2xl px-5 font-extrabold text-cream transition active:scale-[.97] disabled:bg-none disabled:bg-gray-300 disabled:text-gray-700';
export const btnSecondary =
  'min-h-12 rounded-2xl border bg-white px-4 font-semibold transition active:scale-[.97] disabled:opacity-50';
export const btnDanger =
  'min-h-12 rounded-2xl border border-red-700 bg-white px-4 font-semibold text-red-700 transition active:scale-[.97] disabled:opacity-50';
export const field = 'mt-1 min-h-12 w-full rounded-2xl border bg-white px-4 font-normal';
export const card = 'shadow-card rounded-3xl bg-white p-4';

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="space-y-3 rounded-3xl border-2 border-dashed p-6 text-center text-muted">
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Thông báo ngắn nổi ở đáy, tự ẩn. `id` đổi thì hiện lại dù chữ giống nhau. */
export function useToast(ms = 3000) {
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, ms);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toast, ms]);
  const show = (text: string) => {
    setToast((last) => ({ id: (last?.id ?? 0) + 1, text }));
  };
  const node = toast && (
    <p
      key={toast.id}
      role="status"
      className="animate-rise fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-2xl bg-ink p-3 text-center font-semibold text-white shadow-lg"
    >
      {toast.text}
    </p>
  );
  return [node, show] as const;
}
