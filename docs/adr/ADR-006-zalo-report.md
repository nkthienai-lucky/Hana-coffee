# ADR-006: Báo cáo doanh thu qua Zalo Bot

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-006` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [ADR-001](ADR-001-zero-cost-platform.md) · [RES-02](../research/2026-12-22-zalo-notification.md) |

## 1. Bối cảnh
Admin muốn nhận doanh thu qua Zalo, không tốn phí (`BR-21`).

## 2. Phương án
| Phương án | Nhận xét |
| :--- | :--- |
| Zalo OA có API, hoặc ZNS | Tốn phí theo gói hoặc theo tin |
| Tự động hóa tài khoản Zalo cá nhân | Không chính thức, có nguy cơ khóa tài khoản |
| **Zalo Bot Platform** | Có gói miễn phí; cần kiểm lại hạn mức ở `M0` |

## 3. Quyết định
Cron của Worker gọi `sendMessage` của Zalo Bot sau giờ chốt ngày. Token là secret `ZALO_BOT_TOKEN`; `chat_id` của admin lưu trong `settings`, liên kết bằng mã một lần do admin tạo. Webhook kiểm `ZALO_WEBHOOK_SECRET`. Mã liên kết lưu dạng băm, dùng một lần, hạn 10 phút; chỉ phiên Google của admin tạo mã và gỡ liên kết.

## 4. Hệ quả
- Số tổng hợp đi qua máy chủ Zalo; không gửi dữ liệu khách (`BR-30`).
- Nếu gói miễn phí đổi hoặc không dùng được, báo cáo vẫn xem trong app và xuất CSV.
