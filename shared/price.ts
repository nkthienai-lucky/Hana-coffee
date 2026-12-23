export interface PricedLine {
  basePrice: number;
  priceDeltas: readonly number[];
  quantity: number;
}

export const unitPrice = (line: Omit<PricedLine, 'quantity'>): number =>
  line.priceDeltas.reduce((sum, delta) => sum + delta, line.basePrice);

export const orderTotal = (lines: readonly PricedLine[]): number =>
  lines.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0);
