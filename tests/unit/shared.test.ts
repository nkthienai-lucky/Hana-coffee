import { syncCart } from '../../shared/cart';
import { readFileSync } from 'node:fs';
import { orderable, parseMoney } from '../../shared/price';
import { describe, expect, it } from 'vitest';
import { businessDate } from '../../shared/businessDate';
import { mayTransition } from '../../shared/order';
import { orderTotal } from '../../shared/price';
import { buildVietQr, crc16 } from '../../shared/vietqr';

describe('shared', () => {
  it('TC-02: tổng tiền là số nguyên', () => {
    expect(orderTotal([{ basePrice: 35000, priceDeltas: [7000, 5000], quantity: 3 }])).toBe(141000);
  });

  it('chuỗi VietQR khớp mẫu SPEC-API-01', () => {
    expect(crc16('123456789')).toBe('29B1');
    const payload = buildVietQr({
      bin: '970436',
      account: '0123456789',
      amount: 55000,
      content: 'HC7K2M9Q',
    });
    expect(readFileSync('docs/specs/interface-and-protocol-spec.md', 'utf8')).toContain(payload);
  });

  it('BR-15: ngày kinh doanh đổi lúc 04:00 giờ Việt Nam', () => {
    expect(businessDate(Date.parse('2026-12-22T03:59:00+07:00'))).toBe('2026-12-21');
    expect(businessDate(Date.parse('2026-12-22T04:01:00+07:00'))).toBe('2026-12-22');
  });

  it('BR-09: quyền hủy theo trạng thái', () => {
    expect(mayTransition('PENDING', 'CANCELLED', 'guest')).toBe(true);
    expect(mayTransition('CONFIRMED', 'CANCELLED', 'guest')).toBe(false);
    expect(mayTransition('PREPARING', 'CANCELLED', 'counter')).toBe(false);
    expect(mayTransition('PREPARING', 'CANCELLED', 'admin')).toBe(true);
    expect(mayTransition('PENDING', 'SERVED', 'admin')).toBe(false);
  });

  it('migration 0001 khớp schema-v1.sql', () => {
    // M0 chép nguyên schema; từ M1 thay đổi bằng migration mới.
    expect(readFileSync('migrations/0001_init.sql', 'utf8')).toBe(
      readFileSync('docs/specs/schema-v1.sql', 'utf8'),
    );
  });
});

describe('thực đơn', () => {
  it('đọc số tiền kiểu Việt, từ chối chuỗi mơ hồ', () => {
    expect(parseMoney('10.000')).toBe(10000);
    expect(parseMoney(' 35000 ')).toBe(35000);
    for (const bad of ['', '10.5', '1.0000', '-1', 'abc']) expect(parseMoney(bad)).toBeNull();
  });

  it('hết mọi tùy chọn bắt buộc thì món không gọi được', () => {
    const group = (minSelect: number) => ({ minSelect, options: [{ soldOut: true }] });
    expect(orderable({ soldOut: false, optionGroups: [group(1)] })).toBe(false);
    expect(orderable({ soldOut: false, optionGroups: [group(0)] })).toBe(true);
  });
});

describe('giỏ khi thực đơn đổi', () => {
  it('bỏ tùy chọn đã ẩn và chọn lại mặc định của nhóm bắt buộc', () => {
    const option = (id: string, isDefault = false) => ({
      id,
      name: id,
      priceDelta: 0,
      isDefault,
      soldOut: false,
    });
    const item = (options: ReturnType<typeof option>[]) => ({
      id: 'i',
      name: 'i',
      description: null,
      imagePath: null,
      basePrice: 1000,
      soldOut: false,
      optionGroups: [{ id: 'g', name: 'g', minSelect: 1, maxSelect: 1, options }],
    });
    const cart = [
      { item: item([option('m', true), option('l')]), optionIds: ['l'], quantity: 1, note: '' },
    ];
    const menu = {
      shop: { name: 'x' },
      acceptingOrders: true,
      categories: [{ id: 'c', name: 'c', items: [item([option('m', true)])] }],
    };
    expect(syncCart(cart, menu)[0]?.optionIds).toEqual(['m']);
  });
});
