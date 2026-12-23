import { useEffect, useRef, type ReactNode } from 'react';

/** Bảng trượt từ đáy. Dùng <dialog> để có sẵn phím Escape, giữ và trả tiêu điểm. */
export default function Sheet({
  label,
  locked,
  onClose,
  children,
}: {
  label: string;
  locked: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog?.open) dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-[min(28rem,100%)] overflow-auto rounded-t-[2rem] bg-white p-0 text-ink backdrop:bg-black/45"
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
      onClick={(event) => {
        // Bấm ra nền mờ: sự kiện rơi vào chính dialog, không phải nội dung.
        if (event.target === event.currentTarget && !locked) onClose();
      }}
    >
      <div className="space-y-3 p-5">{children}</div>
    </dialog>
  );
}
