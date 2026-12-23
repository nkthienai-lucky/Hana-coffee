-- Ảnh món lưu trong D1 (không dùng R2 vì đòi thẻ, BR-21). Chỉ thêm bảng.
CREATE TABLE item_images (
  item_id    TEXT PRIMARY KEY REFERENCES items(id),
  mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/webp')),
  data       TEXT NOT NULL,               -- base64, tối đa khoảng 200 KB
  updated_at INTEGER NOT NULL
);
