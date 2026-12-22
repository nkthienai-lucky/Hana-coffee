# ADR-002: D1 là nguồn chân lý, Durable Object chỉ phát tin

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-002` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [04-architecture-and-realtime.md](../04-architecture-and-realtime.md) · [interface-and-protocol-spec.md](../specs/interface-and-protocol-spec.md) |

## 1. Bối cảnh
Quầy phải thấy đơn mới trong 2 giây. Mất một đơn tệ hơn nhiều so với chậm vài giây.

## 2. Phương án

| Phương án | Ưu | Nhược |
| :--- | :--- | :--- |
| Chỉ hỏi lại định kỳ | Đơn giản nhất, vẫn trong quota | Chậm tới 5 giây; tốn request cả khi vắng khách |
| Durable Object giữ toàn bộ dữ liệu | Nhất quán mạnh, ít thành phần | Khó truy vấn báo cáo và sao lưu bằng công cụ D1 |
| **D1 giữ dữ liệu, Durable Object phát tín hiệu** | Nhanh; realtime hỏng thì vẫn bán được | Hai thành phần; tín hiệu có thể mất |

## 3. Quyết định
Chọn phương án thứ ba, luôn kèm hỏi lại định kỳ làm dự phòng.
- Tin nhắn chỉ báo "có thay đổi", không chứa dữ liệu đơn.
- Bắt buộc dùng WebSocket Hibernation API. `accept()` thường tính thời gian chạy suốt lúc kết nối và sẽ ăn hết quota 13.000 GB-giây mỗi ngày.
- Làm phần hỏi lại **trước**, WebSocket sau. Như vậy đường dự phòng luôn được kiểm thử.

## 4. Hệ quả
- Mỗi tin kéo theo một lần gọi API; đã tính trong ngân sách ở `DOC-06`.
- Thứ tự tin không quan trọng vì máy nhận luôn lấy trạng thái mới nhất.
