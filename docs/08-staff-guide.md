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
1. Mở app Hana trên máy tính bảng, kiểm thấy **● Đã kết nối**.
2. Bấm **Bật chuông**. Bấm **Thực đơn** (góc dưới thanh bên trái): nếu thấy **Đã ngừng nhận đơn QR (bấm để mở)** thì bấm để mở.
3. Vào **Bàn và thu tiền**, nhập **Tiền đầu ca** (số tiền lẻ trong hộc), bấm **Mở ca**.

## 2. Đơn khách gọi bằng QR (tab **Đơn**)
- Đơn mới kêu chuông: bấm **Nhận**, hoặc **Từ chối** và chọn lý do.
- Đi tiếp theo nút lớn dưới thẻ đơn cho tới khi giao. Thẻ viền đỏ là đơn chờ quá 10 phút.
- Món làm nhanh: ở **Chờ pha** bấm **Pha xong** để chuyển thẳng sang **Chờ giao** (sau đó hủy phải có mã admin).
- **Chưa trả · Thu** trên thẻ: mở ngay phiếu thu của đơn đó.
- Nút hình máy in trên thẻ: in phiếu pha chế.
- Giao món: có thể bấm **Quét QR giao đơn** rồi quét **Mã nhận món** trên máy khách.
- Khách gọi: dải vàng ở trên cùng; chạm tên bàn để mở phiếu; làm xong bấm **Đã xử lý**.
- **Hủy đơn**: nút **⋯** trên thẻ, luôn chọn lý do. Đơn đã bắt đầu pha cần **mã admin**.
- Nhập sai: tick **Hủy rồi làm lại đơn này** trước khi chọn lý do, món sẽ được đưa lại vào **Tạo đơn** (đơn đã trả thì không có ô này).

## 3. Khách gọi tại quầy (tab **Tạo đơn**)
Chọn món, chọn bàn (hoặc **Mang đi**), bấm **Tạo đơn**; nút ghi rõ đơn sẽ vào đâu. Tạo xong có nút **Thu tiền** và **In phiếu pha**.
Gọi thêm cho bàn đang ngồi: ở phiếu của bàn bấm **+ Thêm món**. Sang tab khác xem đơn mới, giỏ đang chọn vẫn còn.

## 4. Thu tiền (tab **Bàn và thu tiền**)
1. Chọn bàn (hoặc **Mang đi cần xử lý**, rồi tick đúng đơn khách đang trả). Cần giấy thì **In phiếu tạm tính** (đơn mang đi: **In phiếu đơn #…**).
2. Bấm **Tiền mặt** hoặc **Chuyển khoản**.
3. Nhận đủ tiền rồi **bấm "Đã nhận …đ"**. Chưa bấm thì đơn vẫn là chưa trả.
   - Tiền mặt: cầm tiền rồi bấm.
   - Chuyển khoản: cho khách quét mã, **chỉ bấm khi app ngân hàng của quán báo tiền vào.** Ảnh chụp của khách không phải bằng chứng.
4. Khách về hẳn thì bấm **Đóng bàn**. Nút mờ nghĩa là chưa đóng được, dòng bên dưới ghi lý do.

Khách đổi cách trả: bấm **Đổi cách trả**. Đổi hoặc gộp bàn: ô **Chuyển hoặc gộp bàn…**.
Đơn đã trả mà hủy: trả tiền cho khách, rồi nhờ admin ghi **Đã hoàn**.

## 5. Hết món, quá tải
Bấm **Thực đơn** ở góc dưới bên trái (xong bấm **Đóng**):
- Bấm tên món hoặc tùy chọn để báo hết, bấm lần nữa để bán lại.
- Đông quá thì bấm **Đang nhận đơn QR (bấm để tạm ngừng)**; hết đông thì bấm **Đã ngừng nhận đơn QR (bấm để mở)**.

## Việc của chủ quán
Mở `/chu` trên điện thoại riêng; thanh dưới có **Hôm nay · Thực đơn · Doanh thu · Kho · Thêm**.
- **Ảnh món**: **Thực đơn**, chạm vào món, bấm **Chụp / chọn ảnh**. Ảnh tự cắt vuông.
- **Tên, địa chỉ, số điện thoại** in trên phiếu: **Thêm**, **Thông tin quán**.
- **Sao lưu** hằng tuần: **Thêm**, **Sao lưu**, làm lúc quán đã nghỉ. Cất tệp ở nơi riêng.

## 6. Cuối ca
Đếm tiền trong hộc, vào **Bàn và thu tiền**, nhập **Tiền đếm được**, bấm **Chốt ca**.

## 7. Khi có sự cố
| Thấy gì | Làm gì |
| :--- | :--- |
| **○ Kết nối chậm** | App tự cập nhật vài giây một lần, vẫn dùng được. Nếu kèm báo **Mất mạng** thì xem dòng dưới |
| Mất mạng hẳn | Ghi đơn và tiền ra giấy, dùng thực đơn giấy. Có mạng lại thì nhập ở **Tạo đơn**, bấm tiếp các nút trên thẻ đơn cho tới khi giao (đơn đã pha rồi, đừng pha lại), rồi thu tiền |
| Máy báo đã bị thu hồi hoặc đòi mã kích hoạt | Gọi chủ quán lấy mã mới |
| Chuông không kêu | Bấm **Bật chuông** (hoặc **Chuông đang tắt** để bật lại), tăng âm lượng máy, để app mở trên màn hình |
| Máy in không in | Đọc đơn trên màn hình; in lại không đổi số tiền |
