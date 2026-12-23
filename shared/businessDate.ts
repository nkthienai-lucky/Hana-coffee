const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Việt Nam không có giờ mùa hè

/** BR-15: ngày kinh doanh bắt đầu lúc `cutoff` (HH:MM) giờ Việt Nam. */
export function businessDate(epochMs: number, cutoff = '04:00'): string {
  const [hours = 0, minutes = 0] = cutoff.split(':').map(Number);
  const shifted = epochMs + VN_OFFSET_MS - (hours * 60 + minutes) * 60_000;
  return new Date(shifted).toISOString().slice(0, 10);
}

/** Mốc bắt đầu (ms) của ngày kinh doanh `date` (YYYY-MM-DD). */
export const businessDayStart = (date: string, cutoff = '04:00'): number =>
  Date.parse(`${date}T${cutoff}:00+07:00`);
