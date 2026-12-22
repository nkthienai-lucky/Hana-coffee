# ADR-005: Google cho chủ quán, ghép máy và PIN cho nhân viên

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-005` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DEPRECATED` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](../specs/functional-spec.md) · [ADR-001](ADR-001-zero-cost-platform.md) |

> Được thay bằng [ADR-007](ADR-007-single-admin.md).

## 1. Bối cảnh
Máy quầy dùng chung, nhân viên thay đổi thường xuyên, cần biết ai hủy đơn. Gói Free chỉ cho 10 ms CPU mỗi request, không đủ để băm mật khẩu đúng chuẩn.

## 2. Phương án

| Phương án | Nhận xét |
| :--- | :--- |
| Email và mật khẩu tự làm | Phải giảm độ mạnh của phép băm để vừa 10 ms; không chấp nhận |
| Mọi nhân viên đăng nhập Google | An toàn, nhưng phiền trên máy dùng chung |
| **Chủ quán dùng Google; máy được ghép; nhân viên nhập PIN** | Không lưu mật khẩu; đổi người nhanh |

## 3. Quyết định
- **Chủ quán**: Google OAuth, chỉ nhận tài khoản có trong danh sách cho phép (secret `OWNER_EMAILS`), lưu theo `sub`.
- **Máy quầy**: chủ quán tạo QR ghép dùng một lần, hết hạn sau 5 phút. Máy giữ token ngẫu nhiên 256 bit, DB chỉ lưu SHA-256.
- **Nhân viên**: PIN 6 số, lưu `HMAC-SHA256(PIN_PEPPER, staffId + ":" + pin)`, khóa sau 5 lần sai.

## 4. Hệ quả
- PIN 6 số chỉ có một triệu khả năng. Lớp bảo vệ chính là máy đã ghép, khóa sau 5 lần, và `PIN_PEPPER` nằm ngoài DB. Nếu lộ **cả** DB lẫn `PIN_PEPPER` thì mọi PIN phải đặt lại.
- Mất máy: thu hồi trong app, hiệu lực ngay.
- Mất tài khoản Google: sửa secret `OWNER_EMAILS` qua Cloudflare.
