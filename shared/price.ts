export interface PricedLine {
  basePrice: number;
  priceDeltas: readonly number[];
  quantity: number;
}

export const unitPrice = (line: Omit<PricedLine, 'quantity'>): number =>
  line.priceDeltas.reduce((sum, delta) => sum + delta, line.basePrice);

export const orderTotal = (lines: readonly PricedLine[]): number =>
  lines.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0);

/** Món còn gọi được: chưa hết và mọi nhóm bắt buộc còn đủ tùy chọn (BR-14). */
export const orderable = (item: {
  soldOut: boolean;
  optionGroups: readonly { minSelect: number; options: readonly { soldOut: boolean }[] }[];
}): boolean =>
  !item.soldOut &&
  item.optionGroups.every((g) => g.options.filter((o) => !o.soldOut).length >= g.minSelect);

/** Đọc số tiền người Việt gõ ("10.000" là mười nghìn); `null` khi không chắc chắn. */
export function parseMoney(text: string): number | null {
  const value = text.trim();
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(value)) return null;
  return Number(value.replace(/[.,]/g, ''));
}
