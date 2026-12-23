import { Hono } from 'hono';
import { AppError } from '../../shared/errors';
import { BACKUP_TABLES, type BackupPage } from '../../shared/backup';
import { requireOwner } from '../auth/access';
import type { App } from '../http';

/**
 * Sao lưu do chủ quán tải về (BR-37). Đọc từng trang để mỗi request nhẹ CPU.
 * Bảng đăng nhập, thiết bị và mã dùng một lần không nằm trong danh sách.
 */
export const backup = new Hono<App>();

/** Bảng WITHOUT ROWID nhỏ, đọc theo vị trí. */
const NO_ROWID = new Set(['item_option_groups', 'payment_orders', 'recipe_lines']);

/** Không đưa vào tệp: mã QR của bàn (gọi món được) và dữ liệu khách phải xóa khi chốt ngày (BR-16). */
const HIDDEN = new Set(['_row', 'qr_code', 'nickname', 'note', 'guest_id']);

backup.get('/export/:table', async (c) => {
  await requireOwner(c);
  const table = BACKUP_TABLES.find((name) => name === c.req.param('table'));
  if (!table) throw new AppError('HC-SYS-905');
  const after = Number(c.req.query('after') ?? 0);
  if (!Number.isInteger(after) || after < 0) throw new AppError('HC-SYS-903');
  const size = table === 'item_images' ? 10 : 500;
  // Tên bảng lấy từ danh sách cố định ở trên, không lấy chuỗi của máy gửi.
  const query = NO_ROWID.has(table)
    ? `SELECT * FROM ${table} ORDER BY ${table === 'recipe_lines' ? '1, 2, 3' : '1, 2'} LIMIT ?2 OFFSET ?1`
    : `SELECT rowid AS _row, * FROM ${table} WHERE rowid > ?1 ORDER BY rowid LIMIT ?2`;
  const { results } = await c.env.DB.prepare(query).bind(after, size).all();
  const last = results.at(-1);
  const next =
    results.length < size
      ? null
      : NO_ROWID.has(table)
        ? after + results.length
        : Number(last?.['_row']);
  const kept =
    table === 'settings' ? results.filter((row) => row['key'] !== 'zalo_chat_ids') : results;
  const rows = kept.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => !HIDDEN.has(key))),
  );
  return c.json({ rows, next } satisfies BackupPage);
});
