# Mã lỗi và logging

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-ERR-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [interface-and-protocol-spec.md](interface-and-protocol-spec.md) · [ui-ux-spec.md](ui-ux-spec.md) |

## 1. Cấu trúc
`HC-<MIỀN>-<NNN>`: `AUTH` 1xx · `TBL` 2xx · `ORD` 3xx · `PAY` 4xx · `PRM` 6xx · `SHF` 7xx · `NET` 5xx · `SYS` 9xx.

```ts
interface AppError {
  code: string;
  httpStatus: number;
  message: string;                 // tiếng Việt, người dùng đọc được
  retryable: boolean;
  details?: Record<string, string | number | boolean | string[]>;
}
```

## 2. Danh mục

| Mã | HTTP | Thử lại | Khi nào | Người dùng thấy |
| :--- | :--- | :--- | :--- | :--- |
| **HC-AUTH-101** | 401 | Không | Chưa đăng nhập hoặc phiên hết hạn | Phiên đã hết, vui lòng đăng nhập lại. |
| **HC-AUTH-102** | 401 | Có | Mã admin sai | Mã chưa đúng. |
| **HC-AUTH-103** | 423 | Không | Khóa do sai 5 lần | Tạm khóa 15 phút. Admin mở khóa bằng Google. |
| **HC-AUTH-104** | 403 | Không | Không đủ quyền | Thao tác này cần mã admin. |
| **HC-AUTH-105** | 401 | Không | Máy đã bị thu hồi | Máy này không còn quyền. Kích hoạt lại bằng mã mới của admin. |
| **HC-AUTH-106** | 410 | Không | Mã kích hoạt máy sai, hết hạn hoặc đã dùng | Mã không dùng được, tạo mã mới. |
| **HC-AUTH-107** | 401 | Không | Phiên khách hết hạn hoặc thiếu | Quét lại mã QR trên bàn. |
| **HC-AUTH-108** | 409 | Không | Chưa đặt mã admin | Chưa đặt mã admin. Chủ quán đặt ở trang /chu. |
| **HC-TBL-201** | 410 | Không | Mã bàn sai hoặc đã đổi | Mã bàn không còn dùng, nhờ nhân viên hỗ trợ. |
| **HC-TBL-202** | 409 | Không | Đóng bàn khi còn đơn hoặc tiền chưa xong | Bàn còn đơn chưa xong hoặc chưa thanh toán. |
| **HC-TBL-203** | 409 | Không | Bàn đích đang có khách, hoặc bàn nguồn có khoản đang chờ | Chưa chuyển được bàn. |
| **HC-ORD-301** | 409 | Không | Quán tắt nhận đơn | Quán đang tạm ngừng nhận đơn. |
| **HC-ORD-302** | 400 | Không | Dữ liệu sai, thiếu tùy chọn bắt buộc | Đơn chưa hợp lệ, kiểm tra lại lựa chọn. |
| **HC-ORD-303** | 409 | Không | Món hoặc tùy chọn tạm hết | {món} vừa hết. Chọn món khác nhé. |
| **HC-ORD-304** | 409 | Không | Giá vừa thay đổi | Giá vừa cập nhật, tổng mới là {tổng}. |
| **HC-ORD-305** | 409 | Không | Trạng thái đã bị người khác đổi | Đơn vừa được cập nhật ở máy khác. |
| **HC-ORD-306** | 429 | Có | Vượt giới hạn đơn | Bàn đang có nhiều đơn chờ, đợi quán nhận nhé. |
| **HC-ORD-307** | 404 | Không | Không có đơn hoặc không phải của máy này | Không tìm thấy đơn. |
| **HC-ORD-308** | 409 | Không | `Idempotency-Key` đã dùng bởi máy khác | Đơn chưa gửi được, hãy thử lại từ giỏ hàng. |
| **HC-ORD-309** | 409 | Không | Giảm tay không hợp lệ (đã trả, có khoản đang chờ, vượt tạm tính) | Không giảm được đơn này. |
| **HC-PAY-401** | 409 | Không | Đơn đã trả hoặc đang ở khoản khác | Đơn này đã có khoản thanh toán. |
| **HC-PAY-402** | 409 | Không | Chưa cài tài khoản ngân hàng | Chưa cài tài khoản nhận tiền. |
| **HC-PAY-403** | 401 | Không | Chữ ký webhook sai | Chỉ ghi log |
| **HC-PAY-404** | — | Không | Tiền vào không khớp, chuyển `REVIEW` | Có giao dịch cần đối soát. |
| **HC-PAY-405** | 409 | Không | Xác nhận hoặc hủy một khoản không còn chờ | Khoản thu này đã bị hủy hoặc đã xử lý, chưa ghi nhận thêm. Kiểm tra lại phiếu. |
| **HC-PRM-601** | 409 | Không | Mã giảm giá sai, hết hạn hoặc chưa đủ điều kiện | Mã giảm giá không dùng được. |
| **HC-SHF-701** | 409 | Không | Đã có ca đang mở | Đang có ca mở. |
| **HC-SHF-702** | 409 | Không | Chưa có ca để chốt | Chưa mở ca. |
| **HC-NET-501** | — | Có | Trình duyệt mất mạng | Mất mạng. Giỏ hàng vẫn được giữ. |
| **HC-NET-502** | — | Có | WebSocket đứt, đang hỏi lại định kỳ | Kết nối chậm, đang tự cập nhật. |
| **HC-SYS-901** | 500 | Có | Lỗi không lường trước | Có lỗi, vui lòng thử lại. |
| **HC-SYS-902** | 503 | Không | D1 báo hết quota ngày | Hệ thống tạm ngừng, vui lòng gọi món tại quầy. |
| **HC-SYS-903** | 400 | Không | Dữ liệu sai ngoài phạm vi đơn hàng, thiếu `Idempotency-Key` | Yêu cầu chưa hợp lệ. |
| **HC-SYS-904** | 403 | Không | `Origin` không trùng nguồn | Yêu cầu bị từ chối. |
| **HC-SYS-905** | 404 | Không | Không có đối tượng (quầy, chủ quán) | Không tìm thấy. |
| **HC-SYS-906** | 409 | Không | Chưa có secret `ZALO_BOT_TOKEN` hoặc Zalo từ chối đăng ký webhook | Chưa cài bot Zalo. |

`HC-ORD-307` cố ý không phân biệt "không tồn tại" với "không phải của bạn".

Nếu hết quota request của Worker, Cloudflare tự trả trang lỗi 1027 và app không can thiệp được. PWA quầy phải nhận ra phản hồi không phải JSON và hướng dẫn bán bằng giấy.

`details`: `HC-ORD-303` → `{itemNames: string[]}`; `HC-ORD-304` → `{total: number}`.

## 3. Logging
- Một dòng JSON cho mỗi yêu cầu lỗi: `ts`, `requestId`, `route`, `code`, `status`, `durationMs`.
- **Cấm ghi**: cookie, token, mã admin, mã bàn, số tài khoản, nội dung webhook, ghi chú và biệt danh của khách.
- Lỗi 5xx kèm `requestId` trên màn hình để tra log.
