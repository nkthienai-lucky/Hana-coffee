import type { Menu, MenuItem } from './api';

export const defaultOptions = (item: MenuItem) =>
  item.optionGroups.flatMap((group) => {
    const usable = group.options.filter((o) => !o.soldOut);
    const preset = usable.filter((o) => o.isDefault);
    return (preset.length >= group.minSelect ? preset : usable.slice(0, group.minSelect)).map(
      (o) => o.id,
    );
  });

/** Thực đơn đổi (món, giá, tùy chọn bị ẩn): cập nhật giỏ để khách không kẹt với lựa chọn cũ. */
export function syncCart<T extends { item: MenuItem; optionIds: string[] }>(
  cart: T[],
  menu: Menu,
): T[] {
  const items = new Map(menu.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  return cart.map((line) => {
    const item = items.get(line.item.id);
    if (!item) return line; // món bị ẩn: giữ lại để server báo và khách tự bỏ
    const defaults = defaultOptions(item);
    const optionIds = item.optionGroups.flatMap((group) => {
      const ids = new Set(group.options.map((o) => o.id));
      const kept = line.optionIds.filter((id) => ids.has(id));
      return kept.length >= group.minSelect ? kept : defaults.filter((id) => ids.has(id));
    });
    return { ...line, item, optionIds };
  });
}

/** Chọn hoặc bỏ một tùy chọn theo giới hạn của nhóm. */
export function toggleOption(
  optionIds: string[],
  group: MenuItem['optionGroups'][number],
  optionId: string,
): string[] {
  const inGroup = new Set(group.options.map((o) => o.id));
  const on = optionIds.includes(optionId);
  const others =
    group.maxSelect === 1
      ? optionIds.filter((id) => !inGroup.has(id))
      : optionIds.filter((id) => id !== optionId);
  return on && (group.maxSelect > 1 || group.minSelect === 0) ? others : [...others, optionId];
}

/** Thêm vào giỏ: trùng món, tùy chọn và ghi chú thì cộng số ly (tối đa 20). */
export function addLine<
  T extends { item: MenuItem; optionIds: string[]; quantity: number; note: string },
>(cart: T[], line: T): T[] {
  const same = (l: T) =>
    l.item.id === line.item.id &&
    l.note.trim() === line.note.trim() &&
    [...l.optionIds].sort().join() === [...line.optionIds].sort().join();
  const index = cart.findIndex((l) => same(l) && l.quantity + line.quantity <= 20);
  if (index < 0) return [...cart, line];
  return cart.map((l, i) => (i === index ? { ...l, quantity: l.quantity + line.quantity } : l));
}
