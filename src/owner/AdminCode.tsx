import { useState } from 'react';
import { api } from '../api';
import { Alert, useAction } from '../menu/kit';
import { btnPrimary, card, field } from '../ui';

export default function AdminCode({ onError }: { onError: (error: unknown) => void }) {
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, setError, run, toast } = useAction(onError);
  const fields = [
    ['Mã admin mới (6 số)', code, setCode],
    ['Nhập lại mã', again, setAgain],
  ] as const;
  return (
    <form
      className={`${card} space-y-3`}
      aria-label="Mã admin"
      onSubmit={(event) => {
        event.preventDefault();
        if (code !== again) {
          setError('Hai lần nhập chưa giống nhau.');
          return;
        }
        void run(async () => {
          await api('/owner/admin-code', { method: 'PUT', json: { code } });
          setCode('');
          setAgain('');
        }, 'Đã đặt mã admin.');
      }}
    >
      {toast}
      <p className="text-muted">
        Máy quầy cần mã này khi hủy đơn đang pha, giảm tay, hoàn tiền hoặc sửa thực đơn.
      </p>
      {fields.map(([label, value, set]) => (
        <label key={label} className="block font-semibold">
          {label}
          <input
            className={field}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{6}"
            required
            value={value}
            onChange={(e) => {
              set(e.target.value);
            }}
          />
        </label>
      ))}
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        Đặt mã
      </button>
    </form>
  );
}
