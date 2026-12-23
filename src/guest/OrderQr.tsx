import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

/** Mã để quầy quét khi giao (BR-35): chỉ chứa mã đơn. Tải cùng trang để mở được cả khi mạng chập chờn. */
export default function OrderQr({ orderId }: { orderId: string }) {
  const src = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(orderId);
    qr.make();
    return qr.createDataURL(6, 12);
  }, [orderId]);
  return <img className="mx-auto w-48" src={src} alt="Mã QR của đơn" />;
}
