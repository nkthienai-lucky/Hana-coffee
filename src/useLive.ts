import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

/**
 * Tải lại khi có tin WebSocket; hỏi lại định kỳ để mất WebSocket không mất dữ liệu (BR-17).
 */
export function useLive<T>(options: {
  role: 'guest' | 'counter';
  load: () => Promise<T>;
  /** Gọi theo loại tin; `resync` khi có thể đã lỡ tin (mở lại kết nối, thức dậy, đang hỏi định kỳ). */
  onMessage?: (type: string) => void;
  pollMs: number;
  connectedPollMs: number;
  /** Lỗi khiến việc hỏi lại và WebSocket dừng hẳn, ví dụ hết phiên. */
  stopOn: string[];
}) {
  const { role, pollMs, connectedPollMs, stopOn } = options;
  const load = useRef(options.load);
  const onMessage = useRef(options.onMessage);
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [connected, setConnected] = useState(false);
  const latest = useRef(0);
  const stopped = failure instanceof ApiError && stopOn.includes(failure.code);

  const refresh = useCallback(async () => {
    const sequence = ++latest.current;
    try {
      const next = await load.current();
      if (sequence !== latest.current) return; // phản hồi cũ về muộn
      setData(next);
      setFailure(null);
    } catch (error) {
      if (sequence === latest.current) setFailure(error);
    }
  }, []);

  useEffect(() => {
    load.current = options.load;
    onMessage.current = options.onMessage;
  });

  useEffect(() => {
    if (stopped) return;
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let ping: number | undefined;
    let pong: number | undefined;
    let delay = 1000;
    let closed = false;
    const clear = () => {
      window.clearInterval(ping);
      window.clearTimeout(pong);
      pong = undefined;
    };
    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      const current = new WebSocket(`${scheme}://${location.host}/api/ws?role=${role}`);
      socket = current;
      current.onopen = () => {
        delay = 1000;
        setConnected(true);
        ping = window.setInterval(() => {
          current.send('ping');
          // Kết nối nửa mở: không có pong thì coi như mất.
          pong ??= window.setTimeout(() => {
            current.close();
            setConnected(false);
          }, 10_000);
        }, 30_000);
        onMessage.current?.('resync');
        void refresh();
      };
      current.onmessage = (event) => {
        if (event.data === 'pong') {
          window.clearTimeout(pong);
          pong = undefined;
        } else {
          const { type } = JSON.parse(event.data as string) as { type: string };
          onMessage.current?.(type);
          void refresh();
        }
      };
      current.onclose = (event) => {
        setConnected(false);
        clear();
        if (closed) return;
        if (event.code === 4401) void refresh(); // hết quyền: tải lại để nhận mã lỗi
        retry = window.setTimeout(connect, delay * (0.8 + Math.random() * 0.4));
        delay = Math.min(delay * 2, 30_000);
      };
    };
    const wake = () => {
      if (document.hidden) return;
      onMessage.current?.('resync');
      void refresh();
    };
    connect();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.clearTimeout(retry);
      clear();
      socket?.close();
    };
  }, [role, refresh, stopped]);

  useEffect(() => {
    if (stopped) return;
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(
      () => {
        if (document.hidden) return;
        if (!connected) onMessage.current?.('resync'); // BR-17: mất WebSocket vẫn thấy hết món
        void refresh();
      },
      connected ? connectedPollMs : pollMs,
    );
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [connected, pollMs, connectedPollMs, refresh, stopped]);

  return { data, failure, connected, refresh };
}
