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
            void send(async () =>
              api(`/owner/items/${itemId}/image`, {
                method: 'PUT',
                json: { data: await shrink(file) },
              }),
            );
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
