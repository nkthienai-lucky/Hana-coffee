import { useCallback, useEffect, useState } from 'react';
import { parseMoney } from '../../shared/price';
import { api, errorText, money } from '../api';

interface Shift {
  id: string;
  openedAt: number;
  openingCash: number;
}

/** Mở và chốt ca (FR-14). Máy quầy chỉ nhập số đếm được, không thấy số phải có (BR-29). */
export default function ShiftBar() {
  const [shift, setShift] = useState<Shift | null | undefined>(undefined);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ shift: Shift | null }>('/counter/shifts/current').then(
      (r) => {
        setShift(r.shift);
      },
      (error: unknown) => {
        setMessage(errorText(error));
      },
    );
  }, []);
  useEffect(load, [load]);

  if (shift === undefined) return <p>{message ?? 'Đang tải ca…'}</p>;

  const submit = () => {
    const value = parseMoney(amount);
    if (value === null) {
      setMessage('Số tiền chưa đúng.');
      return;
    }
    const request = shift
      ? api('/counter/shifts/close', { json: { countedCash: value } })
      : api('/counter/shifts/open', { json: { openingCash: value } });
    request.then(
      () => {
        setAmount('');
        setMessage(shift ? `Đã chốt ca, đếm được ${money(value)}.` : 'Đã mở ca.');
        load();
      },
      (error: unknown) => {
        setMessage(errorText(error));
        load();
      },
    );
  };

  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2"
      aria-label="Ca làm"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <span className="grow">
        {shift
          ? `Ca mở lúc ${new Date(shift.openedAt).toLocaleTimeString('vi-VN')}, đầu ca ${money(shift.openingCash)}`
          : 'Chưa mở ca'}
      </span>
      <input
        className="w-40 rounded-xl border p-2"
        aria-label={shift ? 'Tiền đếm được' : 'Tiền đầu ca'}
        placeholder={shift ? 'Tiền đếm được' : 'Tiền đầu ca'}
        inputMode="numeric"
        required
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
        }}
      />
      <button className="rounded-xl border px-4 py-2">{shift ? 'Chốt ca' : 'Mở ca'}</button>
      {message && <p className="w-full">{message}</p>}
    </form>
  );
}
