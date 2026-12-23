import { describe, expect, it } from 'vitest';
import { bestDiscount, type Promotion } from '../../shared/promotion';

const base: Promotion = {
  id: 'a',
  name: 'A',
  kind: 'PERCENT',
  value: 10,
  minTotal: 0,
  code: null,
  startsAt: null,
  endsAt: null,
  daysMask: 127,
  fromMinute: null,
  toMinute: null,
};
// Thứ Tư 2026-12-23, 15:00 giờ Việt Nam.
const now = Date.UTC(2026, 11, 23, 8, 0);

describe('khuyến mãi (BR-26)', () => {
  it('TC-32: chỉ một mức lớn nhất, không vượt tạm tính', () => {
    const big: Promotion = { ...base, id: 'b', name: 'B', kind: 'AMOUNT', value: 90000 };
    expect(bestDiscount([base, big], 50000, now)).toMatchObject({
      discount: 50000,
      promotionName: 'B',
    });
    expect(bestDiscount([base], 35000, now)?.discount).toBe(3500);
  });

  it('TC-32: giờ vàng, thứ trong tuần và đơn tối thiểu', () => {
    const golden = { ...base, fromMinute: 14 * 60, toMinute: 16 * 60 };
    expect(bestDiscount([golden], 100000, now)?.discount).toBe(10000);
    expect(bestDiscount([golden], 100000, now + 2 * 3600_000)?.discount).toBe(0);
    expect(bestDiscount([{ ...base, daysMask: 1 << 2 }], 100000, now)?.discount).toBe(10000);
    expect(bestDiscount([{ ...base, daysMask: 1 }], 100000, now)?.discount).toBe(0);
    expect(bestDiscount([{ ...base, minTotal: 200000 }], 100000, now)?.discount).toBe(0);
  });

  it('TC-32: mã sai, hết hạn hoặc chưa đủ điều kiện bị từ chối', () => {
    const coded = { ...base, code: 'HANA10', endsAt: now + 1000 };
    expect(bestDiscount([coded], 100000, now)?.discount).toBe(0);
    expect(bestDiscount([coded], 100000, now, ' hana10 ')?.discount).toBe(10000);
    expect(bestDiscount([coded], 100000, now + 2000, 'HANA10')).toBeNull();
    expect(bestDiscount([coded], 100000, now, 'KHAC')).toBeNull();
  });
});
