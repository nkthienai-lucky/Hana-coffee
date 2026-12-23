import { useEffect, useRef, useState } from 'react';

interface Detector {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}
type DetectorClass = new (options: { formats: string[] }) => Detector;

/** Đọc QR bằng camera, dùng bộ đọc sẵn có của Chrome trên Android. */
export default function Scanner({ onFound }: { onFound: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  const supported = 'BarcodeDetector' in window;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    found.current = onFound;
  }, [onFound]);

  useEffect(() => {
    if (!supported) return;
    const Detector = (window as unknown as { BarcodeDetector: DetectorClass }).BarcodeDetector;
    const detector = new Detector({ formats: ['qr_code'] });
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const closed = () => stopped;
    const scan = async () => {
      if (stopped || !video.current) return;
      const [code] = await detector.detect(video.current).catch(() => []);
      if (closed()) return; // đã đóng trong lúc đang đọc: bỏ kết quả
      if (code) found.current(code.rawValue);
      else timer = window.setTimeout(() => void scan(), 300);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(async (next) => {
        stream = next;
        if (stopped || !video.current) {
          next.getTracks().forEach((t) => {
            t.stop();
          });
          return;
        }
        video.current.srcObject = next;
        await video.current.play();
        void scan();
      })
      .catch(() => {
        stream?.getTracks().forEach((t) => {
          t.stop();
        });
        setFailed(true);
      });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => {
        t.stop();
      });
    };
  }, [supported]);

  if (!supported) return <p role="alert">Máy này không quét được QR. Hãy tìm theo số đơn.</p>;
  if (failed) return <p role="alert">Không mở được camera. Hãy cho phép camera rồi thử lại.</p>;
  return <video ref={video} className="w-full max-w-sm rounded-xl border" muted playsInline />;
}
