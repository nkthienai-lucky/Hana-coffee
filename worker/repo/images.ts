const audit = (db: D1Database, actor: string, action: string, id: string, now: number) =>
  db
    .prepare(
      `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
       SELECT ?, ?, 'item_image', ?, ? WHERE changes() > 0`,
    )
    .bind(actor, action, id, now);

export async function saveImage(
  db: D1Database,
  itemId: string,
  mime: string,
  data: string,
  actor: string,
  now: number,
) {
  const [updated] = await db.batch([
    db
      .prepare('UPDATE items SET image_path = ? WHERE id = ?')
      .bind(`/api/images/${itemId}?v=${String(now)}`, itemId),
    db
      .prepare(
        `INSERT INTO item_images (item_id, mime, data, updated_at)
         SELECT ?1, ?2, ?3, ?4 WHERE changes() > 0
         ON CONFLICT(item_id) DO UPDATE SET mime = ?2, data = ?3, updated_at = ?4`,
      )
      .bind(itemId, mime, data, now),
    audit(db, actor, 'UPDATE', itemId, now),
  ]);
  return Boolean(updated?.meta.changes);
}

export async function removeImage(db: D1Database, itemId: string, actor: string, now: number) {
  await db.batch([
    db
      .prepare('UPDATE items SET image_path = NULL WHERE id = ? AND image_path IS NOT NULL')
      .bind(itemId),
    audit(db, actor, 'DELETE', itemId, now),
    db.prepare('DELETE FROM item_images WHERE item_id = ?').bind(itemId),
  ]);
}

export const getImage = (db: D1Database, itemId: string) =>
  db
    .prepare('SELECT mime, data FROM item_images WHERE item_id = ?')
    .bind(itemId)
    .first<{ mime: string; data: string }>();
