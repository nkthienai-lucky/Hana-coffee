import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tải lại khi có tin WebSocket; hỏi lại định kỳ để mất WebSocket không mất dữ liệu (BR-17).
 */
export function useLive<T>(options: {
  role: 'guest' | 'counter';
  load: () => Promise<T>;
  pollMs: number;
  connectedPollMs: number;
}) {
  const { role, pollMs, connectedPollMs } = options;
  const load = useRef(options.load);
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [connected, setConnected] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setData(await load.current());
      setFailure(null);
    } catch (error) {
      setFailure(error);
    }
  }, []);

  useEffect(() => {
    load.current = options.load;
  });

  useEffect(() => {
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let ping: number | undefined;
    let delay = 1000;
    let stopped = false;
    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${scheme}://${location.host}/api/ws?role=${role}`);
      socket.onopen = () => {
        delay = 1000;
        setConnected(true);
        ping = window.setInterval(() => socket?.send('ping'), 30_000);
        void refresh();
      };
      socket.onmessage = (event) => {
        if (event.data !== 'pong') void refresh();
      };
      socket.onclose = () => {
        setConnected(false);
        window.clearInterval(ping);
        if (stopped) return;
        retry = window.setTimeout(connect, delay * (0.8 + Math.random() * 0.4));
        delay = Math.min(delay * 2, 30_000);
      };
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(ping);
      socket?.close();
    };
  }, [role, refresh]);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void refresh();
      },
      connected ? connectedPollMs : pollMs,
    );
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [connected, pollMs, connectedPollMs, refresh]);

  return { data, failure, connected, refresh };
}
