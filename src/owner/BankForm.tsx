import { useEffect, useState } from 'react';
import type { BankAccount } from '../../shared/api';
import { api, errorText } from '../api';

const BANKS = [
  ['970436', 'Vietcombank'],
  ['970415', 'VietinBank'],
  ['970418', 'BIDV'],
  ['970405', 'Agribank'],
  ['970422', 'MB'],
  ['970407', 'Techcombank'],
  ['970416', 'ACB'],
  ['970432', 'VPBank'],
  ['970423', 'TPBank'],
  ['970403', 'Sacombank'],
] as const;

/** Tài khoản nhận chuyển khoản, dùng để dựng VietQR (FR-08). */
export default function BankForm() {
  const [bank, setBank] = useState<BankAccount>({
    bin: BANKS[0][0],
    accountNumber: '',
    accountName: '',
  });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ bank: BankAccount | null }>('/owner/settings').then(
      (r) => {
        if (r.bank) setBank(r.bank);
      },
      (error: unknown) => {
        setMessage(errorText(error));
      },
    );
  }, []);

  return (
    <form
      className="space-y-2"
      aria-label="Tài khoản nhận tiền"
      onSubmit={(event) => {
        event.preventDefault();
        api('/owner/settings', { method: 'PATCH', json: { bank } }).then(
          () => {
            setMessage('Đã lưu. Hãy quét thử mã bằng app ngân hàng trước khi dùng.');
          },
          (error: unknown) => {
            setMessage(errorText(error));
          },
        );
      }}
    >
      {message && <p role="status">{message}</p>}
      <label className="block">
        Ngân hàng
        <select
          className="mt-1 w-full rounded-xl border p-2"
          value={bank.bin}
          onChange={(e) => {
            setBank({ ...bank, bin: e.target.value });
          }}
        >
          {BANKS.map(([bin, name]) => (
            <option key={bin} value={bin}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Số tài khoản
        <input
          className="mt-1 w-full rounded-xl border p-2"
          required
          pattern="[0-9A-Za-z]{4,19}"
          value={bank.accountNumber}
          onChange={(e) => {
            setBank({ ...bank, accountNumber: e.target.value });
          }}
        />
      </label>
      <label className="block">
        Tên chủ tài khoản
        <input
          className="mt-1 w-full rounded-xl border p-2"
          required
          maxLength={50}
          value={bank.accountName}
          onChange={(e) => {
            setBank({ ...bank, accountName: e.target.value });
          }}
        />
      </label>
      <button className="w-full rounded-xl border py-2">Lưu tài khoản</button>
    </form>
  );
}
