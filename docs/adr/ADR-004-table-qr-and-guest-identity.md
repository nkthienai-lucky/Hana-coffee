# ADR-004: QR tĩnh theo bàn, khách ẩn danh, quầy duyệt đơn

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-004` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](../specs/functional-spec.md) · [03-ux-and-wireframes.md](../03-ux-and-wireframes.md) |

## 1. Bối cảnh
QR in giấy không đổi được, nên ai chụp lại cũng dùng được từ xa. Mọi cách chặn tuyệt đối đều làm khách thật khó dùng hơn.

## 2. Phương án

| Phương án | Chặn đơn phá | Phiền cho khách |
| :--- | :--- | :--- |
| QR chứa số bàn, ví dụ `/t/5` | Không, đoán được mọi bàn | Không |
| **QR chứa mã ngẫu nhiên, quầy duyệt đơn** | Khá, đơn phá không được pha | Không |
| QR động trên màn hình | Tốt | Cần màn hình cho từng bàn, không còn 0đ |
| Bắt buộc định vị hoặc số điện thoại | Tốt hơn | Nhiều; thu dữ liệu cá nhân; định vị trong nhà hay sai |

## 3. Quyết định
- QR trỏ tới `/t/<mã 12 ký tự, bảng chữ cái 32 ký tự>`, tức 60 bit ngẫu nhiên.
- Khách nhận cookie ẩn danh, không tài khoản. Phiên bàn chỉ tạo khi có đơn đầu tiên, nên quét chơi không tốn lượt ghi.
- Đơn từ QR phải được quầy nhận. Kèm giới hạn tần suất và nút đổi mã bàn.
- Dùng camera của điện thoại, không xây trình quét trong app.

## 4. Hệ quả
- Quầy thêm một chạm mỗi đơn. Đổi lại, đây cũng là lúc xác nhận quán thật sự nhận đơn.
- Cookie bị xóa hoặc đổi trình duyệt thì khách mất màn theo dõi, đơn vẫn còn ở quầy.
- Cả bàn muốn xem tổng thì hỏi quầy; máy khách chỉ thấy đơn của mình.
