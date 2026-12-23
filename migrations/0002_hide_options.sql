-- #43: ẩn tùy chọn và nhóm tùy chọn mà không xóa (đơn cũ giữ bản chụp).
ALTER TABLE option_groups ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1));
ALTER TABLE options ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1));
