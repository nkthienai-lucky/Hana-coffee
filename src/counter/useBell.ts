import { useCallback, useEffect, useRef, useState } from 'react';

function beep(audio: AudioContext) {
  for (const [delay, frequency] of [
    [0, 880],
    [0.25, 1175],
  ] as const) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + delay;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.4, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.22);
  }
}

/**
 * Chuông khi có đơn mới (FR-05, FR-15). Trình duyệt chỉ cho phát âm sau một lần chạm,
 * nên nhân viên bấm "Bật chuông" mỗi lần mở màn; cùng lúc giữ màn hình không tắt.
 */
export function useBell(pendingIds: string[] | null) {
  const audio = useRef<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!pendingIds) return;
    const fresh = seen.current && pendingIds.some((id) => !seen.current?.has(id));
    seen.current = new Set([...(seen.current ?? []), ...pendingIds]);
    if (fresh && audio.current && !muted) beep(audio.current);
  }, [pendingIds, muted]);

  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | undefined;
    const keepAwake = () => {
      if (document.hidden || !('wakeLock' in navigator)) return;
      void audio.current?.resume();
      navigator.wakeLock.request('screen').then(
        (next) => {
          lock = next;
        },
        () => undefined,
      );
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release();
    };
  }, [on]);

  const enable = useCallback(() => {
    audio.current ??= new AudioContext();
    void audio.current.resume();
    beep(audio.current);
    setOn(true);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  return { on, muted, enable, toggleMute };
}
