import { useCallback, useState } from 'react';
import type { Order } from '../../shared/api';
import Sheet from '../Sheet';
import { btnPrimary, btnSecondary } from '../ui';
import Icon from './Icon';
import Scanner from './Scanner';

const STATUS: Partial<Record<Order['status'], string>> = {
  PENDING: 'chưa được nhận',
  CONFIRMED: 'đang chờ pha',
  PREPARING: 'đang pha',
  READY: 'chờ giao',
};

/** FR-19: quét mã trên máy khách để giao đúng đơn. Quét không tự đổi gì (BR-35). */
export default function ScanDelivery({
  orders,
  onServe,
}: {
  orders: Order[];
  onServe: (order: Order) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const found = useCallback((value: string) => {
    setCode(value);
  }, []);
  const order = orders.find((o) => o.id === code);
  const close = () => {
    setOpen(false);
    setCode(null);
  };

  return (
    <>
      <button
        className={`${btnSecondary} flex items-center gap-2`}
        aria-label="Quét QR giao đơn"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="scan" />
        Quét QR
      </button>
      {open && (
        <Sheet label="Quét QR giao đơn" locked={false} onClose={close}>
          <p className="font-display text-2xl font-bold text-brand">Quét mã nhận món</p>
          {code === null && <Scanner onFound={found} />}
          {code !== null && !order && <p role="alert">Không thấy mã này trong các đơn đang làm.</p>}
          {order && (
            <div className="space-y-2">
              <p className="text-lg font-semibold">
                Đơn #{order.orderNo} · {order.tableName ?? 'Mang đi'} · {STATUS[order.status]}
              </p>
              <ul>
                {order.items.map((line, i) => (
                  <li key={i}>
                    {line.quantity} {line.name} {line.options.map((o) => o.name).join(', ')}
                  </li>
                ))}
              </ul>
              {order.status === 'READY' && (
                <button
                  className={`${btnPrimary} min-h-14 w-full`}
                  onClick={() => {
                    onServe(order);
                    close();
                  }}
                >
                  Đã giao đơn #{order.orderNo}
                </button>
              )}
            </div>
          )}
          <div className="flex gap-2">
            {code !== null && (
              <button
                className={`${btnSecondary} grow`}
                onClick={() => {
                  setCode(null);
                }}
              >
                Quét tiếp
              </button>
            )}
            <button className={`${btnSecondary} grow`} onClick={close}>
              Đóng
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
