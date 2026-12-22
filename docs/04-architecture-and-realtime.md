# 04 — Kiến trúc và realtime

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-04` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [ADR-001](adr/ADR-001-zero-cost-platform.md) · [ADR-002](adr/ADR-002-d1-source-of-truth-do-broadcast.md) · [interface-and-protocol-spec.md](specs/interface-and-protocol-spec.md) |

## 1. Tổng thể

```mermaid
flowchart LR
    K[Điện thoại khách] -->|HTTPS| W
    Q[Máy quầy] -->|HTTPS| W
    C[Chủ quán] -->|HTTPS| W
    B[payOS / SePay - M2] -->|Webhook| W
    subgraph CF[Cloudflare Free]
        S[Static assets: React PWA]
        W[Worker: API]
        H[Durable Object: ShopHub]
        D[(D1)]
        W -->|đọc, ghi| D
        W -->|báo thay đổi| H
    end
    K -.->|tải trang| S
    H -.->|WebSocket| Q
    H -.->|WebSocket| K
```

| Thành phần | Trách nhiệm | Không làm |
| :--- | :--- | :--- |
| Static assets | Trang khách, quầy, chủ quán, ảnh món | Logic nghiệp vụ |
| Worker | Xác thực, quy tắc, tính tiền, ghi D1 | Giữ trạng thái trong bộ nhớ |
| D1 | Nguồn chân lý duy nhất | — |
| `ShopHub` | Giữ WebSocket, phát tín hiệu "có thay đổi" | Lưu đơn, cấp số đơn |

## 2. Tạo đơn

1. Khách gửi mã món, mã tùy chọn, số lượng, kèm `Idempotency-Key`.
2. Worker kiểm quán đang nhận đơn, giới hạn (`BR-13`), món còn bán (`BR-14`).
3. Worker đọc giá từ D1 và tính tổng (`BR-01`).
4. Lấy số đơn bằng một câu `INSERT … ON CONFLICT DO UPDATE … RETURNING`.
5. Một `batch()` ghi phiên bàn (nếu chưa mở), đơn, dòng món, nhật ký. Lỗi ở đâu thì cả lô bị hủy. Số đơn đã lấy có thể bị bỏ trống; điều đó chấp nhận được.
6. Báo `ShopHub`. Bước này lỗi thì đơn vẫn thành công.

## 3. Realtime và dự phòng

- Tin nhắn chỉ là **gợi ý tải lại**: `{type, orderId, version}`. Máy nhận xong gọi API lấy dữ liệu thật, nên mất tin không làm sai dữ liệu.
- Dùng Hibernation API: khi không có sự kiện, kết nối vẫn mở mà không tính thời gian chạy.
- Nối lại sau 1, 2, 4, 8, tối đa 30 giây, có độ lệch ngẫu nhiên; mỗi lần nối lại phải tải lại dữ liệu.

| Tình huống | Quầy | Khách |
| :--- | :--- | :--- |
| WebSocket sống | Tức thì, tải lại toàn bộ mỗi 60 giây | Tức thì |
| WebSocket mất | Hỏi lại mỗi 5 giây | Hỏi lại mỗi 10 giây khi trang đang mở |
| Mất mạng | Dải cảnh báo, giữ dữ liệu cũ, khóa nút ghi | Giữ giỏ hàng, cho gửi lại |

## 4. Bấm đồng thời
Hai nhân viên cùng bấm "Nhận": cả hai chạy `UPDATE … WHERE status = 'PENDING'`; chỉ một câu đổi được dòng, câu còn lại nhận `HC-ORD-305` và màn hình tự tải lại (`BR-07`).

## 5. Cấu trúc thư mục dự kiến từ `M0`

```text
hana-coffee/
├── src/            React: guest/, counter/, owner/, ui/
├── worker/         routes/, domain/, repo/, hub/ShopHub.ts, index.ts
├── shared/         types, Zod schema, trạng thái đơn, tính giá, VietQR
├── migrations/     0001_init.sql …
├── tests/          unit/, worker/, e2e/
├── docs/  scripts/  .github/  .agents/  .claude/
└── wrangler.jsonc
```

## 6. An toàn
- Cookie `HttpOnly; Secure; SameSite=Lax`; mọi yêu cầu ghi kiểm tra `Origin`.
- CSP chỉ cho `'self'`; ảnh món phục vụ cùng nguồn.
- Secret (`SESSION_SECRET`, `PIN_PEPPER`, `OWNER_EMAILS`, khóa payOS/SePay, Google OAuth) lưu bằng Worker secrets.
- Một Cron Trigger mỗi giờ chạy chốt ngày (`UC-09`) và gửi báo cáo Zalo (`UC-15`).
- Secret `ZALO_BOT_TOKEN`, `ZALO_WEBHOOK_SECRET` cho bot báo cáo; in phiếu dùng hộp thoại in của trình duyệt.
- Tên món và ghi chú luôn hiển thị như văn bản thường.
