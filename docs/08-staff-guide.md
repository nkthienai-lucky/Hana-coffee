# 08 — Hướng dẫn nhân viên tại quầy

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-08` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [functional-spec.md](specs/functional-spec.md) · [02-operations-and-service-flow.md](02-operations-and-service-flow.md) |

In trang này và để cạnh máy quầy.

## 1. Đầu ca
1. Mở app Hana trên máy tính bảng, kiểm thấy **● Đang kết nối**.
2. Bấm **Bật chuông**.
3. Vào **Bàn và thu tiền**, nhập **Tiền đầu ca** (số tiền lẻ trong hộc), bấm **Mở ca**.

## 2. Đơn khách gọi bằng QR (tab **Đơn**)
- Đơn mới kêu chuông: bấm **Nhận**, hoặc **Từ chối** và chọn lý do.
- Đi tiếp theo nút xanh trên thẻ đơn cho tới khi giao.
- **In phiếu pha** nếu cần giấy cho người pha.
- Khách gọi: làm xong bấm **Đã xử lý**.
- **Hủy đơn**: luôn chọn lý do. Đơn đã bắt đầu pha cần **mã admin**.

## 3. Khách gọi tại quầy (tab **Tạo đơn**)
Chọn món, chọn bàn (hoặc mang đi), bấm **Tạo đơn**.

## 4. Thu tiền (tab **Bàn và thu tiền**)
1. Chọn bàn (hoặc **Mang đi cần xử lý**). Cần giấy thì **In phiếu tạm tính**.
2. Bấm **Tiền mặt** hoặc **Chuyển khoản**.
3. Chuyển khoản: cho khách quét mã. **Chỉ bấm "Đã nhận" khi app ngân hàng của quán báo tiền vào.** Ảnh chụp của khách không phải bằng chứng.
4. Khách về hẳn thì bấm **Đóng bàn**.

Khách đổi cách trả: bấm **Đổi cách trả**. Đổi hoặc gộp bàn: ô **Chuyển hoặc gộp bàn…**.
Đơn đã trả mà hủy: trả tiền cho khách, rồi nhờ admin ghi **Đã hoàn**.

## 5. Hết món, quá tải
Bấm **Thực đơn** ở góc trên:
- Bấm tên món hoặc tùy chọn để báo hết, bấm lần nữa để bán lại.
- Đông quá thì bấm nút **Đang nhận đơn QR** để tạm ngừng.

## 6. Cuối ca
Đếm tiền trong hộc, vào **Bàn và thu tiền**, nhập **Tiền đếm được**, bấm **Chốt ca**.

## 7. Khi có sự cố
| Thấy gì | Làm gì |
| :--- | :--- |
| **○ Kết nối chậm** | App tự cập nhật vài giây một lần, vẫn dùng được |
| Mất mạng hẳn | Ghi đơn và tiền ra giấy, dùng thực đơn giấy. Có mạng lại thì nhập ở **Tạo đơn** và thu tiền |
| Máy báo đã bị thu hồi hoặc đòi mã kích hoạt | Gọi chủ quán lấy mã mới |
| Chuông không kêu | Bấm **Bật chuông**, tăng âm lượng máy, để app mở trên màn hình |
| Máy in không in | Đọc đơn trên màn hình; in lại không đổi số tiền |
