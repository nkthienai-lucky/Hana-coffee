/** Khuyến mãi (BR-26): server chọn đúng một mức giảm lớn nhất. */
export interface Promotion {
  id: string;
  name: string;
  kind: 'PERCENT' | 'AMOUNT';
  value: number;
  minTotal: number;
  code: string | null;
  startsAt: number | null;
  endsAt: number | null;
  daysMask: number; // bit 0 = thứ Hai
  fromMinute: number | null;
  toMinute: number | null;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function running(p: Promotion, now: number): boolean {
  if (p.startsAt !== null && now < p.startsAt) return false;
  if (p.endsAt !== null && now > p.endsAt) return false;
  const local = new Date(now + VN_OFFSET_MS);
  if ((p.daysMask & (1 << ((local.getUTCDay() + 6) % 7))) === 0) return false;
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const from = p.fromMinute ?? 0;
  const to = p.toMinute ?? 24 * 60;
  // Khung giờ qua nửa đêm, ví dụ 22:00 đến 02:00.
  return from <= to ? minute >= from && minute < to : minute >= from || minute < to;
}

const amountOf = (p: Promotion, subtotal: number) =>
  Math.min(subtotal, p.kind === 'PERCENT' ? Math.floor((subtotal * p.value) / 100) : p.value);

export interface Discount {
  discount: number;
  promotionId: string | null;
  promotionName: string | null;
}

/** `null` khi khách nhập mã nhưng mã không dùng được (HC-PRM-601). */
export function bestDiscount(
  promotions: readonly Promotion[],
  subtotal: number,
  now: number,
  code?: string,
): Discount | null {
  const eligible = promotions.filter((p) => subtotal >= p.minTotal && running(p, now));
  const wanted = code?.trim().toUpperCase();
  if (wanted && !eligible.some((p) => p.code === wanted)) return null;
  let best: Discount = { discount: 0, promotionId: null, promotionName: null };
  for (const p of eligible) {
    if (p.code !== null && p.code !== wanted) continue;
    const discount = amountOf(p, subtotal);
    if (discount > best.discount) best = { discount, promotionId: p.id, promotionName: p.name };
  }
  return best;
}
