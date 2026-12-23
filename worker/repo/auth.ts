/** Toàn bộ SQL của admin, máy quầy và nhật ký thay đổi. */
export const OWNER_ID = 'stf_owner';

export interface Device {
  id: string;
  label: string;
  createdAt: number;
  revokedAt: number | null;
}

const audit = (
  db: D1Database,
  actor: string,
  action: string,
  entity: string,
  entityId: string | null,
  now: number,
) =>
  db
    .prepare(
      `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(actor, action, entity, entityId, now);

/** Chỉ có một admin (BR-20): tài khoản Google mới trong danh sách cho phép thay tài khoản cũ. */
export async function saveOwner(db: D1Database, sub: string, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO staff (id, display_name, google_sub, created_at) VALUES (?1, 'Chủ quán', ?2, ?3)
       ON CONFLICT(id) DO UPDATE SET google_sub = ?2, active = 1`,
    )
    .bind(OWNER_ID, sub, now)
    .run();
}

export async function isOwner(db: D1Database, sub: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 FROM staff WHERE id = ? AND google_sub = ? AND active = 1')
    .bind(OWNER_ID, sub)
    .first();
  return row !== null;
}

export async function findDevice(db: D1Database, tokenHash: string): Promise<Device | null> {
  return db
    .prepare(
      `SELECT id, label, created_at AS createdAt, revoked_at AS revokedAt
       FROM devices WHERE token_hash = ?`,
    )
    .bind(tokenHash)
    .first<Device>();
}

/** Máy còn quyền luôn đứng đầu và không bị cắt, để lúc nào cũng thu hồi được. */
export async function listDevices(db: D1Database): Promise<Device[]> {
  const { results } = await db
    .prepare(
      `SELECT id, label, created_at AS createdAt, revoked_at AS revokedAt
       FROM devices ORDER BY (revoked_at IS NOT NULL), created_at DESC
       LIMIT max(20, (SELECT count(*) FROM devices WHERE revoked_at IS NULL))`,
    )
    .all<Device>();
  return results;
}

export async function saveActivationCode(
  db: D1Database,
  codeHash: string,
  expiresAt: number,
  now: number,
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM device_activation_codes WHERE expires_at < ?').bind(now),
    db
      .prepare(
        'INSERT INTO device_activation_codes (code_hash, created_by, expires_at) VALUES (?, ?, ?)',
      )
      .bind(codeHash, OWNER_ID, expiresAt),
  ]);
}

/** Đổi mã kích hoạt lấy một máy. Trong một batch nên mã chỉ dùng được một lần. */
export async function activateDevice(
  db: D1Database,
  device: { id: string; label: string; tokenHash: string; codeHash: string },
  now: number,
): Promise<boolean> {
  const usable = `SELECT created_by FROM device_activation_codes
     WHERE code_hash = ?1 AND used_at IS NULL AND expires_at > ?2`;
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO devices (id, label, token_hash, paired_by, created_at)
         SELECT ?3, ?4, ?5, created_by, ?2 FROM (${usable})`,
      )
      .bind(device.codeHash, now, device.id, device.label, device.tokenHash),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
         SELECT 'device:' || ?3, 'ACTIVATE', 'device', ?3, ?2 FROM (${usable})`,
      )
      .bind(device.codeHash, now, device.id),
    db
      .prepare(
        `UPDATE device_activation_codes SET used_at = ?2
         WHERE code_hash = ?1 AND used_at IS NULL AND expires_at > ?2`,
      )
      .bind(device.codeHash, now),
  ]);
  return inserted?.meta.changes !== 0;
}

export async function revokeDevice(db: D1Database, id: string, now: number): Promise<boolean> {
  const results = await db.batch([
    db
      .prepare('UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .bind(now, id),
    db
      .prepare(
        `INSERT INTO audit_log (actor, action, entity, entity_id, created_at)
         SELECT 'admin', 'REVOKE', 'device', ?, ? WHERE changes() > 0`,
      )
      .bind(id, now),
  ]);
  return results[0]?.meta.changes !== 0;
}

export async function hasAdminCode(db: D1Database): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 FROM staff WHERE id = ? AND admin_code_hmac IS NOT NULL')
    .bind(OWNER_ID)
    .first();
  return row !== null;
}

export async function setAdminCode(db: D1Database, hmac: string, now: number): Promise<void> {
  await db.batch([
    db
      .prepare(
        'UPDATE staff SET admin_code_hmac = ?, failed_count = 0, locked_until = NULL WHERE id = ?',
      )
      .bind(hmac, OWNER_ID),
    audit(db, 'admin', 'SET_ADMIN_CODE', 'staff', OWNER_ID, now),
  ]);
}

/**
 * Giữ chỗ một lần thử trước khi so mã, nên gửi song song cũng không quá 5 lần.
 * Trả `null` khi đang khóa hoặc chưa đặt mã.
 */
export async function takeAttempt(
  db: D1Database,
  now: number,
): Promise<{ hmac: string; attempt: number } | null> {
  return db
    .prepare(
      `UPDATE staff SET failed_count = failed_count + 1
       WHERE id = ?1 AND admin_code_hmac IS NOT NULL AND failed_count < 5
         AND (locked_until IS NULL OR locked_until <= ?2)
       RETURNING admin_code_hmac AS hmac, failed_count AS attempt`,
    )
    .bind(OWNER_ID, now)
    .first<{ hmac: string; attempt: number }>();
}

export async function clearAttempts(db: D1Database): Promise<void> {
  await db
    .prepare('UPDATE staff SET failed_count = 0, locked_until = NULL WHERE id = ?')
    .bind(OWNER_ID)
    .run();
}

export async function lockAdmin(db: D1Database, until: number): Promise<void> {
  await db
    .prepare('UPDATE staff SET failed_count = 0, locked_until = ? WHERE id = ?')
    .bind(until, OWNER_ID)
    .run();
}

/** Máy quầy tạm của cục bộ và staging, gỡ khi đăng nhập Google chạy trên staging. */
export async function createDevDevice(
  db: D1Database,
  id: string,
  tokenHash: string,
  now: number,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO staff (id, display_name, created_at) VALUES ('stf_dev', 'Dev', ?)`,
      )
      .bind(now),
    db
      .prepare(
        `INSERT INTO devices (id, label, token_hash, paired_by, created_at)
         VALUES (?, 'Máy thử', ?, 'stf_dev', ?)`,
      )
      .bind(id, tokenHash, now),
  ]);
}
