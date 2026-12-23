-- Dữ liệu giả cho cục bộ và staging. Chạy lại được.
INSERT OR REPLACE INTO settings VALUES ('shop', '{"name":"Hana Coffee"}', 0);
INSERT OR REPLACE INTO settings VALUES ('accepting_orders', 'true', 0);
INSERT OR IGNORE INTO dining_tables VALUES
  ('tbl_1', 'Bàn 1', 'dev-table-1-9fK2mQ7x', 1, 1),
  ('tbl_2', 'Bàn 2', 'dev-table-2-Lp4sVn8c', 1, 2),
  ('tbl_3', 'Bàn 3', 'dev-table-3-Hq6tBd3w', 1, 3);
INSERT OR IGNORE INTO categories VALUES ('cat_tra', 'Trà', 1, 1), ('cat_cf', 'Cà phê', 2, 1);
INSERT OR IGNORE INTO items (id, category_id, name, base_price, sort_order) VALUES
  ('itm_tradao', 'cat_tra', 'Trà đào cam sả', 35000, 1),
  ('itm_travai', 'cat_tra', 'Trà vải', 35000, 2),
  ('itm_trachanh', 'cat_tra', 'Trà chanh', 20000, 3),
  ('itm_trasua', 'cat_tra', 'Trà sữa', 30000, 4),
  ('itm_den', 'cat_cf', 'Cà phê đen', 20000, 1),
  ('itm_sua', 'cat_cf', 'Cà phê sữa', 25000, 2),
  ('itm_bacxiu', 'cat_cf', 'Bạc xỉu', 28000, 3),
  ('itm_muoi', 'cat_cf', 'Cà phê muối', 30000, 4);
INSERT OR IGNORE INTO option_groups (id, name, min_select, max_select) VALUES ('grp_size', 'Size', 1, 1), ('grp_top', 'Topping', 0, 2);
INSERT OR IGNORE INTO options (id, group_id, name, price_delta, is_default, sort_order) VALUES
  ('opt_size_m', 'grp_size', 'M', 0, 1, 1),
  ('opt_size_l', 'grp_size', 'L', 7000, 0, 2),
  ('opt_tranchau', 'grp_top', 'Trân châu', 5000, 0, 1),
  ('opt_thach', 'grp_top', 'Thạch', 5000, 0, 2);
INSERT OR IGNORE INTO item_option_groups VALUES
  ('itm_tradao', 'grp_size', 1), ('itm_tradao', 'grp_top', 2),
  ('itm_trasua', 'grp_size', 1), ('itm_trasua', 'grp_top', 2);
