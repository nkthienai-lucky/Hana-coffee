/* Kiểm đặc tả chạy được: ràng buộc của schema-v1.sql và chuỗi VietQR mẫu trong SPEC-API-01.
 * Chỉ dùng thư viện có sẵn của Node >= 22.13. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function checkSchema() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(read('docs/specs/schema-v1.sql'));

  // BR-15: bộ đếm số đơn tăng nguyên tử
  const next = db.prepare(
    `INSERT INTO counters VALUES ('2026-12-22', 1)
     ON CONFLICT(business_date) DO UPDATE SET last_no = last_no + 1 RETURNING last_no`,
  );
  assert.deepEqual([1, 2, 3].map(() => next.get().last_no), [1, 2, 3]);

  // BR-24: mỗi bàn tối đa một phiên mở
  db.exec(`INSERT INTO dining_tables VALUES ('t1', 'Bàn 1', 'code', 1, 0)`);
  db.exec(`INSERT INTO table_sessions VALUES ('s1', 't1', 1, NULL)`);
  assert.throws(() => db.exec(`INSERT INTO table_sessions VALUES ('s2', 't1', 2, NULL)`), /UNIQUE/);
  db.exec(`UPDATE table_sessions SET closed_at = 3 WHERE id = 's1'`);
  db.exec(`INSERT INTO table_sessions VALUES ('s2', 't1', 4, NULL)`);

  const add = db.prepare(
    `INSERT INTO orders (id, business_date, order_no, source, service_type, total, status,
       idempotency_key, created_at, updated_at)
     VALUES (?, '2026-12-22', ?, 'QR', 'DINE_IN', 55000, ?, ?, 1, 1)`,
  );
  add.run('o1', 1, 'PENDING', 'k1');
  assert.throws(() => add.run('o2', 2, 'PENDING', 'k1'), /UNIQUE/); // BR-06
  assert.throws(() => add.run('o3', 1, 'PENDING', 'k3'), /UNIQUE/); // BR-15
  assert.throws(() => add.run('o4', 4, 'CANCELLED', 'k4'), /CHECK/); // BR-09: hủy phải có lý do

  // BR-07: chuyển trạng thái có điều kiện, người bấm sau không ghi đè
  const confirm = db.prepare(
    `UPDATE orders SET status = 'CONFIRMED' WHERE id = 'o1' AND status = 'PENDING'`,
  );
  assert.equal(confirm.run().changes, 1);
  assert.equal(confirm.run().changes, 0);

  // BR-11: webhook gửi lặp chỉ được ghi một lần
  const hook = db.prepare(
    `INSERT OR IGNORE INTO webhook_events VALUES ('SEPAY', '92704', NULL, 55000, 'REVIEW', 1)`,
  );
  assert.equal(hook.run().changes, 1);
  assert.equal(hook.run().changes, 0);

  // Bảng quầy phải đọc qua index, không quét cả bảng orders
  const plan = db
    .prepare(
      `EXPLAIN QUERY PLAN SELECT * FROM orders
       WHERE status IN ('PENDING','CONFIRMED','PREPARING','READY')`,
    )
    .all()
    .map((r) => r.detail)
    .join(' ');
  assert.match(plan, /ix_orders_live/);
  return db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'`).get().n;
}

const tlv = (id, value) => id + String(value.length).padStart(2, '0') + value;

function crc16(text) {
  let crc = 0xffff;
  for (const byte of Buffer.from(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildVietQr({ bin, account, amount, content }) {
  const receiver = tlv('00', bin) + tlv('01', account);
  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', tlv('00', 'A000000727') + tlv('01', receiver) + tlv('02', 'QRIBFTTA')) +
    tlv('53', '704') +
    tlv('54', String(amount)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', content)) +
    '6304';
  return body + crc16(body);
}

function checkVietQr() {
  assert.equal(crc16('123456789'), '29B1'); // giá trị kiểm chuẩn của CRC-16/CCITT-FALSE
  const payload = buildVietQr({
    bin: '970436',
    account: '0123456789',
    amount: 55000,
    content: 'HC7K2M9Q',
  });
  assert.ok(
    read('docs/specs/interface-and-protocol-spec.md').includes(payload),
    `Chuỗi VietQR mẫu trong SPEC-API-01 không khớp, giá trị đúng: ${payload}`,
  );
}

const tables = checkSchema();
checkVietQr();
console.log(`[validate-spec] OK: ${tables} bảng, ràng buộc và chuỗi VietQR mẫu đều đúng.`);
