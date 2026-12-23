# 05 — Mô hình dữ liệu

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-05` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [schema-v1.sql](specs/schema-v1.sql) · [functional-spec.md](specs/functional-spec.md) |

[schema-v1.sql](specs/schema-v1.sql) là bản chuẩn. Tài liệu này chỉ giải thích lý do. `npm run validate:spec` nạp file đó vào SQLite và thử vi phạm các ràng buộc chính.

## 1. Quan hệ

```mermaid
erDiagram
    CATEGORIES ||--o{ ITEMS : "chứa"
    ITEMS }o--o{ OPTION_GROUPS : "dùng"
    OPTION_GROUPS ||--o{ OPTIONS : "gồm"
    DINING_TABLES ||--o{ TABLE_SESSIONS : "có"
    TABLE_SESSIONS ||--o{ ORDERS : "gom"
    ORDERS ||--|{ ORDER_ITEMS : "gồm"
    ORDERS ||--o{ ORDER_EVENTS : "ghi"
    PAYMENTS }o--|{ ORDERS : "trả cho"
    PAYMENTS ||--o{ WEBHOOK_EVENTS : "khớp"
    STAFF ||--o{ DEVICES : "kích hoạt"
    PROMOTIONS ||--o{ ORDERS : "giảm"
    DINING_TABLES ||--o{ TABLE_CALLS : "gọi"
```

## 2. Quyết định đáng chú ý

| Quyết định | Lý do |
| :--- | :--- |
| Tiền là số nguyên VND | VND không có phần lẻ; tránh sai số số thực |
| `order_items` chép tên, tùy chọn, giá | Sửa thực đơn không làm đổi đơn cũ và báo cáo (`BR-03`) |
| `items` không có khóa ngoại từ `order_items` | Lịch sử không phụ thuộc thực đơn hiện tại |
| Trạng thái đơn và trạng thái tiền là hai cột | Trả sau và trả trước dùng chung một mô hình (`BR-08`) |
| `payments` nối nhiều đơn | Một lần trả cho cả bàn |
| Index riêng phần `ix_orders_live` | Màn quầy chỉ đọc đơn đang xử lý, không quét lịch sử |
| Chỉ mục duy nhất cho phiên đang mở | Cơ sở dữ liệu chặn hai phiên cùng bàn (`BR-24`) |
| `ix_orders_guest`, `ix_session_table` | Trang khách hỏi lại thường xuyên và kiểm `BR-13`, không được quét lịch sử |
| Ít index | Mỗi index bị đụng tới tính thêm một dòng ghi vào quota |

## 3. Khóa trong `settings`

| Khóa | Mặc định | Ghi chú |
| :--- | :--- | :--- |
| `shop` | `{"name":"Hana Coffee"}` | Tên hiện cho khách |
| `accepting_orders` | `false` | Công tắc nhận đơn QR (`BR-23`) |
| `pay_mode` | `"POSTPAY"` | `M1` chỉ dùng giá trị này; `"PREPAY"` làm ở `M2` (`OD-02`) |
| `day_cutoff` | `"04:00"` | Giờ chốt ngày (`OD-07`) |
| `bank` | `null` | `{bin, accountNumber, accountName}` |
| `zalo_chat_ids` | `[]` | Admin đã liên kết nhận báo cáo (`BR-30`) |

## 4. Lưu giữ

| Dữ liệu | Thời hạn |
| :--- | :--- |
| Đơn, thanh toán, nhật ký | Giữ lâu dài; chủ quán xuất CSV định kỳ |
| Biệt danh, ghi chú, mã khách trong đơn | Xóa khi chốt ngày |
| `webhook_events` | 180 ngày |

## 5. Thay đổi schema
Chỉ thêm, không sửa migration đã chạy. Đổi hoặc bỏ cột theo ba lần phát hành: thêm cột mới, chuyển dữ liệu và code, rồi mới bỏ cột cũ.

Sau `schema-v1.sql`: `0002` thêm `option_groups.active` và `options.active` (mặc định 1) để ẩn tùy chọn mà không xóa.

`0003` thêm `ingredients`, `recipe_lines`, `stock_moves`; trigger giữ `ingredients.stock` bằng tổng biến động (`BR-33`, `BR-34`).

`0004` thêm `item_images` (ảnh món dạng base64, `BR-36`).
