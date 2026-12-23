import type { Board } from '../../shared/api';

/** `null` khi mã bàn không còn dùng; `false` khi đã có yêu cầu đang chờ (BR-32). */
export async function createCall(
  db: D1Database,
  tableCode: string,
  kind: 'STAFF' | 'BILL',
  now: number,
): Promise<boolean | null> {
  const table = await db
    .prepare('SELECT id FROM dining_tables WHERE qr_code = ? AND active = 1')
    .bind(tableCode)
    .first<string>('id');
  if (!table) return null;
  const result = await db
    .prepare(
      'INSERT OR IGNORE INTO table_calls (id, table_id, kind, created_at) VALUES (?, ?, ?, ?)',
    )
    .bind(`cal_${crypto.randomUUID()}`, table, kind, now)
    .run();
  return result.meta.changes > 0;
}

export async function openCalls(db: D1Database): Promise<Board['calls']> {
  const { results } = await db
    .prepare(
      `SELECT c.id, t.name AS tableName, c.kind, c.created_at AS createdAt FROM table_calls c
       JOIN dining_tables t ON t.id = c.table_id WHERE c.done_at IS NULL ORDER BY c.created_at`,
    )
    .all<Board['calls'][number]>();
  return results;
}

export async function finishCall(db: D1Database, id: string, now: number): Promise<void> {
  await db
    .prepare('UPDATE table_calls SET done_at = ? WHERE id = ? AND done_at IS NULL')
    .bind(now, id)
    .run();
}
