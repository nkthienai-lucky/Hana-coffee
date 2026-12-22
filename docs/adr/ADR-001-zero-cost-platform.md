# ADR-001: Một Cloudflare Worker cho cả web và API

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-001` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [06-tech-stack-and-deployment.md](../06-tech-stack-and-deployment.md) · [RES-01](../research/2026-12-22-zero-cost-feasibility.md) |

## 1. Bối cảnh
Cần hosting, API, database và realtime với 0đ, không gắn thẻ, không ngủ đông: khách quét QR lúc 8 giờ sáng phải mở được ngay. `lingo-live` đã dùng Cloudflare Pages, nên có sẵn kinh nghiệm và tài khoản.

## 2. Phương án

| Phương án | Ưu | Nhược |
| :--- | :--- | :--- |
| **A. Workers + static assets + D1 + Durable Object** | Một nơi, một lệnh deploy; tài nguyên tĩnh miễn phí; vượt quota thì lỗi chứ không tính tiền | 10 ms CPU mỗi request; gắn với Cloudflare |
| B. Pages + Functions (như `lingo-live`) | Quen thuộc | Pages không tự định nghĩa Durable Object, phải thêm một Worker riêng |
| C. Supabase Free | Postgres, đăng nhập, realtime có sẵn | Theo ghi nhận trong `lingo-live`, dự án miễn phí bị tạm dừng sau 7 ngày không dùng |
| D. Máy tính ở quán | Chạy được khi mất Internet | Khách dùng 4G không vào được; hỏng máy là mất hệ thống |

## 3. Quyết định
Chọn **A**. Khác `lingo-live` ở chỗ dùng Workers thay vì Pages, vì cần Durable Object cho realtime và tài liệu Cloudflare khuyên dùng Durable Object cùng Workers.

## 4. Hệ quả
- Không băm mật khẩu nặng trên server vì giới hạn 10 ms CPU; xem [ADR-005](ADR-005-staff-auth.md).
- Phải canh quota như một yêu cầu sản phẩm (`NFR-06`).
- Tên miền riêng trên Workers cần đưa DNS về Cloudflare.
- Đường lui: SQL thuần và Hono giúp chuyển sang nền tảng khác mà chỉ viết lại `worker/repo` và `worker/hub`.
