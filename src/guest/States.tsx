import type { ReactNode } from 'react';

/** Màn hình đầy trang: lỗi, mã sai. */
export function Notice({
  title,
  detail,
  children,
  art,
}: {
  title: string;
  detail?: string;
  art?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-8 text-center">
      <img src="/icon-192.png" alt="" className="size-20 rounded-3xl" />
      {art}
      <h1 className="font-display text-2xl font-bold text-brand">{title}</h1>
      {detail && <p className="text-muted">{detail}</p>}
      {children}
    </main>
  );
}

export function Loading() {
  return (
    <main className="guest mx-auto max-w-md" aria-busy="true">
      <p className="sr-only">Đang tải…</p>
      <div className="bg-hero h-36 rounded-b-[2rem]" />
      <div className="space-y-3 p-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer flex gap-3 rounded-[20px] bg-white p-3">
            <div className="size-24 rounded-2xl bg-brand-soft" />
            <div className="grow space-y-3 py-2">
              <div className="h-4 w-3/4 rounded-full bg-brand-soft" />
              <div className="h-3 w-1/2 rounded-full bg-brand-soft" />
              <div className="h-4 w-1/4 rounded-full bg-brand-soft" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

export function SpilledCup() {
  return (
    <svg viewBox="0 0 160 90" className="w-44" aria-hidden="true">
      <path d="M8 76 Q40 62 76 74 T150 74 Q130 86 80 86 T8 76Z" fill="#c08a5c" opacity=".55" />
      <path d="M62 38 L122 26 L134 62 L78 76Z" fill="#f6e7e4" stroke="#6e0d16" strokeWidth="3" />
      <path d="M120 24 L136 66" stroke="#6e0d16" strokeWidth="7" strokeLinecap="round" />
      <path d="M62 38 L30 20" stroke="#8a1620" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
