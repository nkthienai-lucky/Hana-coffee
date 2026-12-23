import type { MenuItem } from '../shared/api';
import { defaultOptions, syncCart } from '../shared/cart';

export { defaultOptions, syncCart };

export interface CartLine {
  item: MenuItem;
  optionIds: string[];
  quantity: number;
  note: string;
}

export const priced = (line: CartLine) => ({
  basePrice: line.item.basePrice,
  priceDeltas: line.item.optionGroups
    .flatMap((g) => g.options)
    .filter((o) => line.optionIds.includes(o.id))
    .map((o) => o.priceDelta),
  quantity: line.quantity,
});
