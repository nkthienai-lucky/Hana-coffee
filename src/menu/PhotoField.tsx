import { useState } from 'react';
import { api, errorText } from '../api';
import { btnSecondary } from '../ui';

const SIZE = 480;

/** Cắt vuông và thu nhỏ ngay trên máy, để ảnh điện thoại vài MB còn vài chục KB. */
async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas
    .getContext('2d')
    ?.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
  return canvas.toDataURL('image/jpeg', 0.75).split(',')[1] ?? '';
}

const upload = async (itemId: string, file: File) =>
  api(`/owner/items/${itemId}/image`, { method: 'PUT', json: { data: await shrink(file) } });

/** Ô ảnh trống trong danh sách: chạm là chụp, khỏi mở từng món. */
export function PhotoPick({
  itemId,
  name,
  onSaved,
  onError,
}: {
  itemId: string;
  name: string;
  onSaved: () => void;
  onError: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className="relative grid size-14 shrink-0 place-items-center rounded-xl border-2 border-dashed text-center text-xs font-semibold text-brand">
      {busy ? 'Đang lưu' : '📷 Ảnh'}
      <input
        type="file"
        accept="image/*"
        disabled={busy}
        aria-label={`Thêm ảnh ${name}`}
        className="absolute inset-0 opacity-0"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          upload(itemId, file)
            .then(onSaved, onError)
            .finally(() => {
              setBusy(false);
            });
        }}
      />
    </label>
  );
}

export default function PhotoField({
  itemId,
  imagePath,
  onSaved,
}: {
  itemId: string;
  imagePath: string | null;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const send = async (request: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(null);
    try {
      await request();
      onSaved();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {imagePath && (
        <img src={imagePath} alt="" className="mx-auto size-32 rounded-3xl object-cover" />
      )}
      <label className={`${btnSecondary} relative flex items-center justify-center`}>
        {busy ? 'Đang lưu ảnh…' : imagePath ? '📷 Đổi ảnh' : '📷 Chụp / chọn ảnh'}
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          aria-label="Ảnh món"
          className="absolute inset-0 opacity-0"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            void send(() => upload(itemId, file));
          }}
        />
      </label>
      {imagePath && (
        <button
          type="button"
          className="min-h-12 w-full text-red-700 underline"
          disabled={busy}
          onClick={() => void send(() => api(`/owner/items/${itemId}/image`, { method: 'DELETE' }))}
        >
          Gỡ ảnh
        </button>
      )}
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
