import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Slip } from '../../shared/api';
import { api, errorText, money } from '../api';

export interface PrintRequest {
  path: string;
  /** Phiếu pha chế không ghi tiền. */
  kind: 'bill' | 'kitchen';
}

/** Phiếu 58 hoặc 80 mm, in qua hộp thoại của Android (FR-16, BR-18, BR-31). */
export default function PrintSlip({
  request,
  onClose,
}: {
  request: PrintRequest;
  onClose: () => void;
}) {
  const [slip, setSlip] = useState<Slip | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [width, setWidth] = useState(() => localStorage.getItem('slip-width') ?? '80');
  const bill = request.kind === 'bill';

  useEffect(() => {
    api<Slip>(`/counter/print/${request.path}`).then(setSlip, (error: unknown) => {
      setMessage(errorText(error));
    });
  }, [request.path]);

  return createPortal(
    <div className="print-sheet fixed inset-0 z-10 overflow-auto bg-white p-2">
      <style>{`@media print { @page { size: ${width}mm auto; margin: 0; } }`}</style>
      <p className="mb-3 flex gap-3 print:hidden">
        <button
          className="min-h-12 rounded-xl bg-brand px-6 font-bold text-white disabled:opacity-50"
          disabled={!slip}
          onClick={() => {
            window.print();
          }}
        >
          In
        </button>
        <select
          className="rounded-xl border px-2"
          aria-label="Khổ giấy"
          value={width}
          onChange={(e) => {
            setWidth(e.target.value);
            localStorage.setItem('slip-width', e.target.value);
          }}
        >
          <option value="58">58 mm</option>
          <option value="80">80 mm</option>
        </select>
        <button className="rounded-xl border px-4" onClick={onClose}>
          Đóng
        </button>
      </p>
      {message && <p role="alert">{message}</p>}
      {slip && (
        <div
          data-testid="slip"
          className="mx-auto space-y-1 p-1 text-sm break-words"
          style={{ width: width === '58' ? '48mm' : '72mm' }}
        >
          <p className="text-center font-semibold">{slip.shopName}</p>
          {bill && slip.shopAddress && <p className="text-center text-xs">{slip.shopAddress}</p>}
          {bill && slip.shopPhone && <p className="text-center text-xs">ĐT: {slip.shopPhone}</p>}
          <p className="text-center">{bill ? 'PHIẾU TẠM TÍNH' : 'PHIẾU PHA CHẾ'}</p>
          {bill && <p className="text-center text-xs">Phiếu tạm tính — không phải hóa đơn</p>}
          <p className="font-semibold">{slip.title}</p>
          {slip.orders.map((order) => (
            <div key={order.id} className="border-t border-black pt-1">
              <p>
                Đơn #{order.orderNo} ·{' '}
                {new Date(order.createdAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {bill && order.paymentStatus === 'PAID' && ' · ĐÃ TRẢ'}
              </p>
              {order.items.map((line, i) => (
                <div key={i} className="flex justify-between gap-1">
                  <span>
                    {line.quantity} {line.name} {line.options.map((o) => o.name).join(', ')}
                    {line.note && <em className="block">({line.note})</em>}
                  </span>
                  {bill && <span>{money(line.unitPrice * line.quantity)}</span>}
                </div>
              ))}
              {order.note && <p>Ghi chú: {order.note}</p>}
              {bill && order.discount > 0 && (
                <p className="flex justify-between">
                  <span>{order.promotionName ?? 'Giảm giá'}</span>
                  <span>−{money(order.discount)}</span>
                </p>
              )}
            </div>
          ))}
          {bill && <Totals orders={slip.orders} />}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Đơn đã trả không được cộng vào số phải thu, tránh thu hai lần. */
function Totals({ orders }: { orders: Slip['orders'] }) {
  const sum = (list: Slip['orders']) => list.reduce((total, o) => total + o.total, 0);
  const paid = sum(orders.filter((o) => o.paymentStatus === 'PAID'));
  const rows: [string, number][] = [['Tổng', sum(orders)]];
  if (paid > 0) rows.push(['Đã trả', paid], ['Còn phải trả', sum(orders) - paid]);
  return (
    <div className="border-t border-black pt-1 text-base font-semibold">
      {rows.map(([label, value]) => (
        <p key={label} className="flex justify-between">
          <span>{label}</span>
          <span>{money(value)}</span>
        </p>
      ))}
    </div>
  );
}
