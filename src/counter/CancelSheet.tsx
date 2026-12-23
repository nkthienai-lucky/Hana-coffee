import { useState } from 'react';
import Sheet from '../Sheet';
import { btnDanger, btnSecondary, field } from '../ui';

const REJECT_REASONS = [
  ['OUT_OF_STOCK', 'Hết món'],
  ['NO_CUSTOMER', 'Không có khách'],
  ['SHOP_CLOSED', 'Quán đóng'],
] as const;

/** Mọi lần hủy có lý do; đơn đã bắt đầu pha cần mã admin (BR-09). */
export default function CancelSheet({
  title,
  needsAdmin,
  onCancel,
  onClose,
}: {
  title: string;
  needsAdmin: boolean;
  onCancel: (reason: string, adminCode?: string) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState('');
  const [other, setOther] = useState('');
  const locked = needsAdmin && !/^\d{6}$/.test(code);
  const cancel = (reason: string) => {
    onCancel(reason, needsAdmin ? code : undefined);
  };
  return (
    <Sheet label={title} locked={false} onClose={onClose}>
      <p className="font-display text-2xl font-bold text-brand">{title}</p>
      <div className="space-y-3" role="group" aria-label="Lý do hủy">
        {needsAdmin && (
          <label className="block font-semibold">
            Đơn đã pha, cần mã admin
            <input
              className={field}
              aria-label="Mã admin để hủy"
              placeholder="6 số"
              type="password"
              inputMode="numeric"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
              }}
            />
          </label>
        )}
        <div className="grid grid-cols-2 gap-2">
          {REJECT_REASONS.map(([reason, label]) => (
            <button
              key={reason}
              className={`${btnDanger} min-h-14`}
              disabled={locked}
              onClick={() => {
                cancel(reason);
              }}
            >
              {label}
            </button>
          ))}
          <button className={`${btnSecondary} min-h-14`} onClick={onClose}>
            Không hủy
          </button>
        </div>
        <input
          className={field}
          aria-label="Lý do khác"
          placeholder="Lý do khác"
          maxLength={200}
          value={other}
          onChange={(e) => {
            setOther(e.target.value);
          }}
        />
        <button
          className={`${btnDanger} w-full`}
          disabled={locked || other.trim() === ''}
          onClick={() => {
            cancel(`OTHER:${other.trim()}`);
          }}
        >
          Hủy vì lý do khác
        </button>
      </div>
    </Sheet>
  );
}
