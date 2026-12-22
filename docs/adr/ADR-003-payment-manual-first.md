# ADR-003: Xác nhận tiền bằng tay trước, tự động sau

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-003` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [interface-and-protocol-spec.md](../specs/interface-and-protocol-spec.md) · [RES-01](../research/2026-12-22-zero-cost-feasibility.md) |

## 1. Bối cảnh
VietQR cho phép điền sẵn số tiền và nội dung mà không tốn phí. Phần khó là **biết tiền đã vào**: việc này cần một dịch vụ đọc biến động tài khoản.

## 2. Phương án (kiểm ngày 2026-12-22)

| Phương án | Miễn phí tới đâu | Điều kiện, điểm trừ |
| :--- | :--- | :--- |
| **VietQR + nhân viên xác nhận** | Không giới hạn | Cần nhìn app ngân hàng; có thể nhầm |
| **payOS** | Cá nhân và hộ kinh doanh dùng KienlongBank hoặc MSB: gói 1.000 giao dịch, nhận lại nhiều lần | Phụ thuộc ngân hàng; hết phần miễn phí thì từ 350đ mỗi giao dịch; không có môi trường thử |
| SePay | 50 giao dịch mỗi tháng | Chưa tới 2 giao dịch mỗi ngày; vượt thì tính phí; có chế độ thử và tài liệu webhook rõ ràng |
| VNPay, MoMo và cổng tương tự | — | Chưa khảo sát phí; loại khỏi vòng đầu vì mục tiêu 0đ |

Các trang của payOS mô tả gói miễn phí không hoàn toàn giống nhau giữa các bài. Phải xem lại trong tài khoản thật trước khi bật.

## 3. Quyết định
1. `M1`: tiền mặt và VietQR tự dựng, nhân viên xác nhận.
2. `M2`: thêm webhook sau interface `PaymentProvider`. Ưu tiên payOS nếu chủ quán dùng được KienlongBank hoặc MSB (`OD-03`). SePay hợp để thử nghiệm.
3. Xác nhận tay luôn còn, kể cả khi đã tự động.

## 4. Hệ quả
- Sai số tiền, sai mã luôn vào `REVIEW`, không tự đoán.
- Đổi nhà cung cấp không đụng tới phần đơn hàng.
