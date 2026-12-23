import { getSetting } from './menu';

export const chatIds = (db: D1Database) => getSetting<string[]>(db, 'zalo_chat_ids', []);

async function saveChats(
  db: D1Database,
  ids: string[],
  actor: string,
  action: string,
  now: number,
) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('zalo_chat_ids', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`,
      )
      .bind(JSON.stringify(ids), now),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, created_at) VALUES (?, ?, 'zalo_link', ?)`,
      )
      .bind(actor, action, now),
  ]);
}

export async function saveLinkCode(db: D1Database, hash: string, expiresAt: number) {
  await db
    .prepare('INSERT INTO zalo_link_codes (code_hash, expires_at) VALUES (?, ?)')
    .bind(hash, expiresAt)
    .run();
}

/** Mã dùng một lần: chỉ yêu cầu đầu tiên đánh dấu được. */
export async function linkChat(db: D1Database, hash: string, chatId: string, now: number) {
  const claimed = await db
    .prepare(
      `UPDATE zalo_link_codes SET used_at = ?2
       WHERE code_hash = ?1 AND used_at IS NULL AND expires_at > ?2`,
    )
    .bind(hash, now)
    .run();
  if (!claimed.meta.changes) return false;
  const ids = await chatIds(db);
  if (!ids.includes(chatId)) await saveChats(db, [...ids, chatId], 'admin', 'LINK', now);
  return true;
}

export async function unlinkChat(db: D1Database, chatId: string, now: number) {
  const ids = await chatIds(db);
  if (!ids.includes(chatId)) return false;
  await saveChats(
    db,
    ids.filter((id) => id !== chatId),
    'admin',
    'UNLINK',
    now,
  );
  return true;
}
