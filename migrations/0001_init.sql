-- Hana Coffee — D1 schema v1 (DOC-05). M0 chép file này thành migrations/0001_init.sql.
-- Quy ước: tiền = INTEGER VND (BR-02); thời gian = epoch ms UTC; ID = chuỗi ngẫu nhiên do server sinh.

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,               -- JSON
  updated_at INTEGER NOT NULL
);

CREATE TABLE staff (                      -- chỉ có một admin
  id              TEXT PRIMARY KEY,
  display_name    TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'OWNER' CHECK (role = 'OWNER'),
  google_sub      TEXT UNIQUE,
  admin_code_hmac TEXT,                   -- BR-20
  failed_count    INTEGER NOT NULL DEFAULT 0,
  locked_until    INTEGER,
  active          INTEGER NOT NULL DEFAULT 1,
  created_at      INTEGER NOT NULL
);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,
  label        TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,      -- SHA-256 của token thiết bị
  paired_by    TEXT NOT NULL REFERENCES staff(id),
  created_at   INTEGER NOT NULL,
  revoked_at   INTEGER
);

CREATE TABLE dining_tables (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  qr_code    TEXT NOT NULL UNIQUE,        -- BR-04
  active     INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE items (
  id          TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  name        TEXT NOT NULL,
  description TEXT,
  image_path  TEXT,                       -- ảnh tĩnh trong assets
  base_price  INTEGER NOT NULL CHECK (base_price >= 0),
  sold_out    INTEGER NOT NULL DEFAULT 0, -- BR-14
  active      INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE option_groups (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,               -- Size, Đường, Đá, Topping
  min_select INTEGER NOT NULL DEFAULT 0,
  max_select INTEGER NOT NULL DEFAULT 1,
  CHECK (min_select >= 0 AND max_select >= min_select)
);

CREATE TABLE options (
  id          TEXT PRIMARY KEY,
  group_id    TEXT NOT NULL REFERENCES option_groups(id),
  name        TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0,
  is_default  INTEGER NOT NULL DEFAULT 0,
  sold_out    INTEGER NOT NULL DEFAULT 0,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE item_option_groups (
  item_id    TEXT NOT NULL REFERENCES items(id),
  group_id   TEXT NOT NULL REFERENCES option_groups(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (item_id, group_id)
) WITHOUT ROWID;

CREATE TABLE table_sessions (
  id        TEXT PRIMARY KEY,
  table_id  TEXT NOT NULL REFERENCES dining_tables(id),
  opened_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE UNIQUE INDEX ux_session_open ON table_sessions(table_id) WHERE closed_at IS NULL; -- BR-24
CREATE INDEX ix_session_table ON table_sessions(table_id);

CREATE TABLE counters (
  business_date TEXT PRIMARY KEY,         -- YYYY-MM-DD theo giờ chốt ngày (BR-15)
  last_no       INTEGER NOT NULL
);

CREATE TABLE promotions (                 -- BR-26
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('PERCENT','AMOUNT')),
  value       INTEGER NOT NULL CHECK (value > 0),
  min_total   INTEGER NOT NULL DEFAULT 0,
  code        TEXT UNIQUE,                -- NULL = tự áp
  starts_at   INTEGER,
  ends_at     INTEGER,
  days_mask   INTEGER NOT NULL DEFAULT 127, -- bit 0 = thứ Hai
  from_minute INTEGER,                    -- giờ vàng, phút trong ngày
  to_minute   INTEGER,
  active      INTEGER NOT NULL DEFAULT 1,
  CHECK (kind <> 'PERCENT' OR value <= 100)
);

CREATE TABLE orders (
  id              TEXT PRIMARY KEY,
  business_date   TEXT NOT NULL,
  order_no        INTEGER NOT NULL,
  source          TEXT NOT NULL CHECK (source IN ('QR','COUNTER')),
  service_type    TEXT NOT NULL CHECK (service_type IN ('DINE_IN','TAKEAWAY')),
  session_id      TEXT REFERENCES table_sessions(id),
  guest_id        TEXT,                   -- mã ẩn danh theo thiết bị
  nickname        TEXT,                   -- tùy chọn, xóa khi chốt ngày (BR-16)
  note            TEXT,
  status          TEXT NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','CONFIRMED','PREPARING','READY','SERVED','CANCELLED')),
  payment_status  TEXT NOT NULL DEFAULT 'UNPAID'
                  CHECK (payment_status IN ('UNPAID','PAID','REFUND_DUE','REFUNDED')),
  subtotal        INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount        INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  promotion_id    TEXT REFERENCES promotions(id),
  promotion_name  TEXT,                   -- bản chụp (BR-26)
  total           INTEGER NOT NULL CHECK (total >= 0),
  cancel_reason   TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,   -- BR-06
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  UNIQUE (business_date, order_no),
  CHECK (status <> 'CANCELLED' OR cancel_reason IS NOT NULL)
);
CREATE INDEX ix_orders_session ON orders(session_id);
CREATE INDEX ix_orders_guest ON orders(guest_id, created_at);
CREATE INDEX ix_orders_live ON orders(status, created_at)
  WHERE status IN ('PENDING','CONFIRMED','PREPARING','READY');

CREATE TABLE order_items (
  id         TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL REFERENCES orders(id),
  item_id    TEXT NOT NULL,
  name       TEXT NOT NULL,               -- bản chụp (BR-03)
  options    TEXT NOT NULL DEFAULT '[]',  -- JSON [{group,name,priceDelta}]
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  note       TEXT
);
CREATE INDEX ix_order_items_order ON order_items(order_id);

CREATE TABLE payments (
  id             TEXT PRIMARY KEY,
  pay_code       TEXT NOT NULL UNIQUE,    -- nội dung chuyển khoản, vd HC7K2M9Q
  method         TEXT NOT NULL CHECK (method IN ('CASH','BANK_MANUAL','PAYOS','SEPAY')),
  amount         INTEGER NOT NULL CHECK (amount > 0),
  status         TEXT NOT NULL DEFAULT 'WAITING'
                 CHECK (status IN ('WAITING','PAID','EXPIRED','VOID','REVIEW')),
  confirmed_device TEXT REFERENCES devices(id), -- NULL khi webhook xác nhận
  note           TEXT,                    -- ghi chú khi xác nhận tay
  created_at     INTEGER NOT NULL,
  paid_at        INTEGER
);

CREATE TABLE payment_orders (
  payment_id TEXT NOT NULL REFERENCES payments(id),
  order_id   TEXT NOT NULL REFERENCES orders(id),
  PRIMARY KEY (payment_id, order_id)
) WITHOUT ROWID;
CREATE INDEX ix_payment_orders_order ON payment_orders(order_id);

CREATE TABLE webhook_events (
  provider       TEXT NOT NULL CHECK (provider IN ('PAYOS','SEPAY')),
  provider_tx_id TEXT NOT NULL,
  payment_id     TEXT REFERENCES payments(id),
  amount         INTEGER NOT NULL,
  outcome        TEXT NOT NULL CHECK (outcome IN ('MATCHED','REVIEW','IGNORED')),
  received_at    INTEGER NOT NULL,
  PRIMARY KEY (provider, provider_tx_id)  -- BR-11 chống trùng
) WITHOUT ROWID;

CREATE TABLE order_events (               -- chỉ thêm, không sửa (BR-19)
  id         INTEGER PRIMARY KEY,
  order_id   TEXT NOT NULL REFERENCES orders(id),
  type       TEXT NOT NULL,               -- STATUS | PAYMENT | CANCEL | REFUND | DISCOUNT
  from_value TEXT,
  to_value   TEXT,
  actor      TEXT NOT NULL,               -- device:<id> | admin | guest | system
  reason     TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_order_events_order ON order_events(order_id);

CREATE TABLE shifts (                     -- BR-29
  id           TEXT PRIMARY KEY,
  opened_at    INTEGER NOT NULL,
  opening_cash INTEGER NOT NULL CHECK (opening_cash >= 0),
  closed_at    INTEGER,
  counted_cash INTEGER CHECK (counted_cash >= 0)
);
CREATE UNIQUE INDEX ux_shift_open ON shifts((closed_at IS NULL)) WHERE closed_at IS NULL;

CREATE TABLE table_calls (                -- BR-32
  id         TEXT PRIMARY KEY,
  table_id   TEXT NOT NULL REFERENCES dining_tables(id),
  kind       TEXT NOT NULL CHECK (kind IN ('STAFF','BILL')),
  created_at INTEGER NOT NULL,
  done_at    INTEGER
);
CREATE UNIQUE INDEX ux_call_open ON table_calls(table_id, kind) WHERE done_at IS NULL;

CREATE TABLE report_deliveries (          -- BR-30
  business_date TEXT PRIMARY KEY,
  attempts      INTEGER NOT NULL DEFAULT 0,
  sent_at       INTEGER
);

CREATE TABLE audit_log (                  -- chỉ thêm (BR-19)
  id         INTEGER PRIMARY KEY,
  actor      TEXT NOT NULL,               -- device:<id> | admin | system
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT,
  detail     TEXT,                        -- JSON, không chứa dữ liệu khách
  created_at INTEGER NOT NULL
);

CREATE TABLE zalo_link_codes (            -- ADR-006: một lần, hạn 10 phút
  code_hash  TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);

CREATE TABLE device_activation_codes (    -- UC-08: một lần, hạn 5 phút
  code_hash  TEXT PRIMARY KEY,
  created_by TEXT NOT NULL REFERENCES staff(id),
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);
