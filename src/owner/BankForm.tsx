import { useEffect, useState } from 'react';
import type { BankAccount } from '../../shared/api';
import { api } from '../api';
import { Alert, Confirm, Loading, useAction } from '../menu/kit';
import { btnPrimary, btnSecondary, card, field } from '../ui';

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

const bankName = (bin: string) => BANKS.find(([b]) => b === bin)?.[1] ?? bin;
const EMPTY: BankAccount = { bin: '', accountNumber: '', accountName: '' };

/** Tài khoản nhận chuyển khoản, dùng để dựng VietQR (FR-08). */
export default function BankForm() {
  const [saved, setSaved] = useState<BankAccount | null | undefined>(undefined);
  const [bank, setBank] = useState<BankAccount>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, error, fail, run, toast } = useAction();

  useEffect(() => {
    api<{ bank: BankAccount | null }>('/owner/settings').then((r) => {
      setSaved(r.bank);
      if (r.bank) setBank(r.bank);
    }, fail);
  }, []);

  if (saved === undefined) return error ? <Alert>{error}</Alert> : <Loading label="Đang tải…" />;

  if (saved && !editing) {
    return (
      <div className="space-y-3">
        {toast}
        <div className="bg-hero rounded-3xl p-5 text-cream">
          <p className="text-sm opacity-80">{bankName(saved.bin)}</p>
          <p className="text-2xl font-extrabold tracking-wider">{saved.accountNumber}</p>
          <p>{saved.accountName}</p>
        </div>
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          onClick={() => {
            setEditing(true);
          }}
        >
          Sửa tài khoản
        </button>
      </div>
    );
  }

  return (
    <form
      className={`${card} space-y-3`}
      aria-label="Tài khoản nhận tiền"
      onSubmit={(event) => {
        event.preventDefault();
        setAsking(true);
      }}
    >
      {toast}
      <label className="block font-semibold">
        Ngân hàng
        <select
          className={field}
          required
          value={bank.bin}
          onChange={(e) => {
            setBank({ ...bank, bin: e.target.value });
          }}
        >
          <option value="">Chọn ngân hàng…</option>
          {BANKS.map(([bin, name]) => (
            <option key={bin} value={bin}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="block font-semibold">
        Số tài khoản
        <input
          className={field}
          required
          pattern="[0-9A-Za-z]{4,19}"
          value={bank.accountNumber}
          onChange={(e) => {
            setBank({ ...bank, accountNumber: e.target.value.replace(/\s/g, '') });
          }}
        />
      </label>
      <label className="block font-semibold">
        Tên chủ tài khoản
        <input
          className={field}
          required
          maxLength={50}
          value={bank.accountName}
          onChange={(e) => {
            setBank({ ...bank, accountName: e.target.value.toLocaleUpperCase('vi') });
          }}
        />
      </label>
      <Alert>{error}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={busy}>
        {busy ? 'Đang lưu…' : 'Lưu tài khoản'}
      </button>
      {asking && (
        <Confirm
          title="Khách sẽ chuyển tiền vào đây"
          detail={`${bankName(bank.bin)} · ${bank.accountNumber} · ${bank.accountName}. Đúng chưa?`}
          action="Đúng, lưu"
          onClose={() => {
            setAsking(false);
          }}
          onConfirm={() => {
            void run(async () => {
              await api('/owner/settings', { method: 'PATCH', json: { bank } });
              setSaved(bank);
              setEditing(false);
            }, 'Đã lưu. Hãy quét thử mã bằng app ngân hàng trước khi dùng.');
          }}
        />
      )}
    </form>
  );
}
