import { useState } from 'react';
import Sheet from '../Sheet';
import { btnDanger, btnSecondary, field } from '../ui';

const REJECT_REASONS = [
  ['OUT_OF_STOCK', 'Hết món'],
  ['NO_CUSTOMER', 'Không có khách'],
  ['SHOP_CLOSED', 'Quán đóng'],
  ['MISTAKE', 'Nhập nhầm'],
  ['CUSTOMER_CHANGED', 'Khách đổi ý'],
] as const;

/** Mọi lần hủy có lý do; đơn đã bắt đầu pha cần mã admin (BR-09). */
export default function CancelSheet({
  title,
  needsAdmin,
  canRedo,
  error,
  busy,
  onCancel,
  onClose,
}: {
  title: string;
  needsAdmin: boolean;
  canRedo: boolean;
  error: string | null;
  busy: boolean;
  onCancel: (reason: string, adminCode?: string, again?: boolean) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState('');
  const [other, setOther] = useState('');
  const [again, setAgain] = useState(false);
  const locked = busy || (needsAdmin && !/^\d{6}$/.test(code));
  const cancel = (reason: string) => {
    onCancel(reason, needsAdmin ? code : undefined, again);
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
        {error && (
          <p role="alert" className="font-semibold text-red-700">
            {error}
          </p>
        )}
        {canRedo && (
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              className="size-6 accent-brand"
              checked={again}
              onChange={(e) => {
                setAgain(e.target.checked);
              }}
            />
            Hủy rồi làm lại đơn này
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
