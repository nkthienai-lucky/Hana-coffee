import type { Quote } from '../../shared/api';
import { orderTotal, unitPrice } from '../../shared/price';
import type { z } from 'zod';
import type { quoteSchema } from '../../shared/schemas';
import { loadMenu } from '../repo/menu';
import { activePromotions } from '../repo/promotions';
import { priceLines, priceOrder } from './createOrder';

/** Tính thử giá giỏ hàng, không ghi gì (SPEC-API-01). */
export async function quoteCart(
  db: D1Database,
  input: z.infer<typeof quoteSchema>,
  now = Date.now(),
): Promise<Quote> {
  const [{ menu }, promotions] = await Promise.all([loadMenu(db), activePromotions(db)]);
  const lines = priceLines(menu, input).map((l) => ({ ...l, unitPrice: unitPrice(l) }));
  const price = priceOrder(orderTotal(lines), promotions, now, input.promoCode);
  return {
    subtotal: price.subtotal,
    discount: price.discount,
    promotionName: price.promotionName,
    total: price.total,
  };
}
