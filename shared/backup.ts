/** Dữ liệu của quán cần giữ lâu; không gồm bí mật đăng nhập (BR-37). */
export const BACKUP_TABLES = [
  'settings',
  'dining_tables',
  'categories',
  'items',
  'item_images',
  'option_groups',
  'options',
  'item_option_groups',
  'promotions',
  'table_sessions',
  'counters',
  'orders',
  'order_items',
  'order_events',
  'payments',
  'payment_orders',
  'shifts',
  'audit_log',
  'ingredients',
  'recipe_lines',
  'stock_moves',
] as const;

export interface BackupPage {
  rows: Record<string, unknown>[];
  next: number | null;
}
