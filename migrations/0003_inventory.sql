-- FR-18: kho nguyên liệu (BR-33, BR-34). Chỉ thêm bảng.
CREATE TABLE ingredients (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  unit          TEXT NOT NULL,
  stock         INTEGER NOT NULL DEFAULT 0,
  low_threshold INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE recipe_lines (
  owner_type    TEXT NOT NULL CHECK (owner_type IN ('ITEM', 'OPTION')),
  owner_id      TEXT NOT NULL,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (owner_type, owner_id, ingredient_id)
) WITHOUT ROWID;

CREATE TABLE stock_moves (
  id            INTEGER PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  delta         INTEGER NOT NULL,
  reason        TEXT NOT NULL CHECK (reason IN ('RECEIVE', 'COUNT', 'ORDER')),
  order_id      TEXT,
  actor         TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX ix_stock_moves_order ON stock_moves(order_id);

-- Số tồn luôn đi cùng sổ biến động.
CREATE TRIGGER stock_moves_apply AFTER INSERT ON stock_moves
BEGIN
  UPDATE ingredients SET stock = stock + NEW.delta WHERE id = NEW.ingredient_id;
END;
